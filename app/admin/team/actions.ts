"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionDbError, actionError, type AdminActionState } from "@/lib/admin/action-state";
import { requireAdminRole } from "@/lib/admin/auth";
import { mergeTranslationValues } from "@/lib/i18n/content";
import {
  createStaffSchema,
  staffCategories,
  staffFormFields,
  teamSettingsSchema,
  type StaffFieldName,
} from "@/lib/admin/team-schema";

type StaffActionState = {
  error?: string;
  fieldErrors?: Partial<Record<StaffFieldName, string>>;
};

function isStaffField(value: PropertyKey | undefined): value is StaffFieldName {
  return typeof value === "string" && staffFormFields.some((field) => field === value);
}

function staffPhotoObjectFromPublicUrl(value: string) {
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  if (!projectUrl) return null;
  for (const bucket of ["avatars", "school-media"] as const) {
    const prefix = `${projectUrl}/storage/v1/object/public/${bucket}/staff/`;
    if (!value.startsWith(prefix)) continue;
    const fileName = value.slice(prefix.length);
    if (/^[\da-f-]{36}\.webp$/i.test(fileName)) {
      return { bucket, path: `staff/${fileName}` };
    }
  }
  return null;
}

async function removeStaffPhotoIfUnused(
  supabase: Awaited<ReturnType<typeof requireAdminRole>>["supabase"],
  url: string,
  excludedStaffId: string,
) {
  const object = staffPhotoObjectFromPublicUrl(url);
  if (!object) return null;
  const { data: reference, error: referenceError } = await supabase
    .from("staff")
    .select("id")
    .eq("photo_url", url)
    .neq("id", excludedStaffId)
    .limit(1)
    .maybeSingle();
  if (referenceError) return referenceError;
  if (reference) return null;

  const { error } = await supabase.storage.from(object.bucket).remove([object.path]);
  return error;
}

function revalidateTeamPages() {
  revalidatePath("/admin/team");
  for (const locale of ["en", "gu", "hi"]) {
    revalidatePath(`/${locale}`);
    revalidatePath(`/${locale}/about`);
    revalidatePath(`/${locale}/teachers`);
  }
}

export async function saveStaffAction(input: unknown): Promise<StaffActionState> {
  const parsed = createStaffSchema(new Date().getFullYear()).safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<StaffFieldName, string>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (isStaffField(field) && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return {
      fieldErrors,
      error: Object.keys(fieldErrors).length ? undefined : "Review the staff details.",
    };
  }

  const { supabase } = await requireAdminRole(["admin", "principal"]);
  const { id, ...values } = parsed.data;
  const subject =
    values.category === "principal" ||
    values.category === "higher_secondary" ||
    values.category === "secondary"
      ? values.subject || null
      : null;
  let oldStaff: {
    photo_url: string;
    category: (typeof staffCategories)[number];
    display_order: number;
    translations: import("@/types/database").Json;
  } | null = null;

  if (id) {
    const { data, error } = await supabase
      .from("staff")
      .select("photo_url, category, display_order, translations")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      console.error("Could not load the staff record before editing.", error);
      return { error: "Could not load this staff member." };
    }
    if (!data) return { error: "This staff member no longer exists." };
    oldStaff = data;
  }

  let displayOrder = oldStaff?.display_order ?? 0;
  if (!oldStaff || oldStaff.category !== values.category) {
    const { data, error } = await supabase
      .from("staff")
      .select("display_order")
      .eq("category", values.category)
      .order("display_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      console.error("Could not determine the staff display order.", error);
      return { error: "Could not prepare the staff profile for saving." };
    }
    displayOrder = (data?.display_order ?? 0) + 1;
  }

  const staff = {
    ...values,
    translations: mergeTranslationValues(oldStaff?.translations ?? {}, values.translations ?? {}, [
      "name",
      "subject",
      "qualification",
      "bio",
    ]),
    subject,
    display_order: displayOrder,
  };
  let result = id
    ? await supabase.from("staff").update(staff).eq("id", id).select("id").maybeSingle()
    : await supabase.from("staff").insert(staff).select("id").maybeSingle();

  if (result.error && (result.error.code === "42703" || result.error.code === "PGRST204")) {
    const { previous_experience: _omitted, ...legacyStaff } = staff;
    void _omitted;
    result = id
      ? await supabase.from("staff").update(legacyStaff).eq("id", id).select("id").maybeSingle()
      : await supabase.from("staff").insert(legacyStaff).select("id").maybeSingle();
  }

  if (result.error) {
    console.error("Could not save staff information.", result.error);
    return { error: "Could not save this staff profile." };
  }
  if (!result.data) return { error: "This staff profile could not be changed." };

  let toast = id ? "updated" : "created";
  if (id && oldStaff?.photo_url && oldStaff.photo_url !== values.photo_url) {
    const cleanupError = await removeStaffPhotoIfUnused(supabase, oldStaff.photo_url, id);
    if (cleanupError) {
      console.error("Could not remove the replaced staff photo.", cleanupError);
      toast = "photo-cleanup";
    }
  }

  revalidateTeamPages();
  redirect(`/admin/team?toast=${toast}`);
}

export async function deleteStaffAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return actionError("Invalid staff record.");

  const { supabase } = await requireAdminRole(["admin", "principal"]);
  const { data: staff, error: readError } = await supabase
    .from("staff")
    .select("photo_url")
    .eq("id", id.data)
    .maybeSingle();
  if (readError) {
    console.error("Could not load the staff photo before deleting the record.", readError);
    return actionDbError(readError, "Could not delete this staff member.");
  }
  if (!staff) return actionError("This staff member no longer exists.");

  const { data, error } = await supabase
    .from("staff")
    .delete()
    .eq("id", id.data)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Could not delete staff record.", error);
    return actionDbError(error, "Could not delete this staff member.");
  }
  if (!data) return actionError("This staff member could not be deleted.");

  const cleanupError = await removeStaffPhotoIfUnused(supabase, staff.photo_url, id.data);
  revalidateTeamPages();
  if (cleanupError) {
    console.error(
      "The staff member was deleted, but their avatar could not be removed.",
      cleanupError,
    );
    redirect("/admin/team?toast=delete-cleanup");
  }
  redirect("/admin/team?toast=deleted");
}

export async function setStaffActiveAction(idValue: unknown, activeValue: unknown) {
  const parsed = z.object({ id: z.string().uuid(), active: z.boolean() }).safeParse({
    id: idValue,
    active: activeValue,
  });
  if (!parsed.success) return { error: "Invalid staff visibility update." };

  const { supabase } = await requireAdminRole(["admin", "principal"]);
  const { data, error } = await supabase
    .from("staff")
    .update({ is_active: parsed.data.active })
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Could not update staff visibility.", error);
    return { error: "Could not update visibility." };
  }
  if (!data) return { error: "This staff member no longer exists." };

  revalidateTeamPages();
  return {};
}

export async function reorderStaffAction(categoryValue: unknown, idsValue: unknown) {
  const parsed = z
    .object({
      category: z.enum(staffCategories),
      ids: z.array(z.string().uuid()).max(500),
    })
    .safeParse({ category: categoryValue, ids: idsValue });
  if (!parsed.success) return { error: "Invalid staff order." };

  const { supabase } = await requireAdminRole(["admin", "principal"]);
  const { error } = await supabase.rpc("reorder_staff", {
    p_category: parsed.data.category,
    p_staff_ids: parsed.data.ids,
  });
  if (error) {
    console.error("Could not reorder staff.", error);
    return { error: "Could not save the new staff order." };
  }

  revalidateTeamPages();
  return {};
}

export async function saveTeamSettingsAction(input: unknown) {
  const parsed = teamSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Enter a whole number between 1 and 10,000." };
  }

  const { supabase } = await requireAdminRole(["admin"]);
  const { data, error } = await supabase
    .from("site_settings")
    .update({ avg_students_per_year: parsed.data.avg_students_per_year })
    .eq("id", true)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Could not save average students taught settings.", error);
    return { error: "Could not save the calculation setting." };
  }
  if (!data) return { error: "Site settings are missing; seed or initialize them first." };

  revalidateTeamPages();
  revalidatePath("/admin/team/settings");
  return { success: true };
}
