"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import {
  actionDbError,
  actionError,
  actionSuccess,
  type AdminActionState,
} from "@/lib/admin/action-state";
import { requireAdminRole } from "@/lib/admin/auth";
import { mergeTextTranslations } from "@/lib/i18n/content";
import { optionalHttpUrlSchema } from "@/lib/url";
import type { Json } from "@/types/database";

const noticeSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(200),
  date: z.string().date(),
  file_url: optionalHttpUrlSchema,
  is_pinned: z.enum(["true", "false"]),
  is_published: z.enum(["true", "false"]),
});

export async function saveNoticeAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin", "principal", "editor"]);
    if (formData.getAll("media_uploading").includes("true")) {
      return actionError("Wait for the PDF upload to finish before saving.");
    }
    const parsed = noticeSchema.safeParse({
      id: formData.get("id") || undefined,
      title: formData.get("title"),
      date: formData.get("date"),
      file_url: formData.get("file_url") ?? "",
      is_pinned: formData.get("is_pinned") ?? "false",
      is_published: formData.get("is_published") ?? "false",
    });
    if (!parsed.success) {
      return actionError(
        "Please provide a valid title (at least 3 characters), date, and file URL.",
      );
    }

    let existingTranslations: Json = {};
    if (parsed.data.id) {
      const { data: existing, error } = await supabase
        .from("notices")
        .select("translations")
        .eq("id", parsed.data.id)
        .maybeSingle();
      if (error) {
        console.error("Could not load notice translations.", error);
        return actionDbError(error, "Could not load this notice before saving.");
      }
      if (!existing) {
        return actionError("This notice no longer exists.");
      }
      existingTranslations = existing.translations;
    }

    const { id, ...fields } = parsed.data;
    const notice = {
      ...fields,
      translations: mergeTextTranslations(existingTranslations, formData, ["title"]),
      file_url: fields.file_url || null,
      is_pinned: fields.is_pinned === "true",
      is_published: fields.is_published === "true",
    };
    const result = id
      ? await supabase.from("notices").update(notice).eq("id", id).select("id").maybeSingle()
      : await supabase.from("notices").insert(notice).select("id").maybeSingle();

    if (result.error) {
      console.error("Could not save the notice.", result.error);
      return actionDbError(result.error, "Could not save this notice.");
    }
    if (!result.data) {
      return actionError("This notice could not be changed.");
    }
    revalidateNoticePages();
    return actionSuccess(id ? "Notice updated." : "Notice created.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error saving notice.", error);
    return actionError("Could not save this notice.");
  }
}

export async function deleteNoticeAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin", "principal", "editor"]);
    const id = z.string().uuid().safeParse(formData.get("id"));
    if (!id.success) return actionError("Invalid notice record.");

    const { data, error } = await supabase
      .from("notices")
      .delete()
      .eq("id", id.data)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Could not delete the notice.", error);
      return actionDbError(error, "Could not delete this notice.");
    }
    if (!data) {
      return actionError("This notice no longer exists or cannot be deleted.");
    }
    revalidateNoticePages();
    return actionSuccess("Notice deleted.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error deleting notice.", error);
    return actionError("Could not delete this notice.");
  }
}

function revalidateNoticePages() {
  revalidatePath("/admin/notices");
  for (const locale of ["en", "gu", "hi"]) {
    revalidatePath(`/${locale}`);
    revalidatePath(`/${locale}/notices`);
  }
}
