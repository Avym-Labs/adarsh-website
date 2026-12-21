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

const testimonialSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  role: z.string().trim().max(120),
  batch_year: z.coerce.number().int().min(1900).max(2200).optional(),
  text: z.string().trim().min(3).max(3000),
  photo_url: optionalHttpUrlSchema,
  type: z.enum(["alumni", "parent", "student"]),
  is_visible: z.enum(["true", "false"]),
  display_order: z.coerce.number().int().min(0).max(100000),
});

const alumniSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  batch: z.coerce.number().int().min(1900).max(2200).optional(),
  achievement: z.string().trim().max(1000),
  photo_url: optionalHttpUrlSchema,
  display_order: z.coerce.number().int().min(0).max(100000),
  is_visible: z.enum(["true", "false"]),
});

function refreshCommunity() {
  for (const locale of ["en", "gu", "hi"]) {
    revalidatePath(`/${locale}`);
    revalidatePath(`/${locale}/about`);
  }
  revalidatePath("/admin/testimonials");
  revalidatePath("/admin/alumni");
}

export async function saveTestimonialAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin"]);
    if (formData.getAll("media_uploading").includes("true")) {
      return actionError("Wait for the testimonial photo upload to finish before saving.");
    }
    const parsed = testimonialSchema.safeParse({
      id: formData.get("id") || undefined,
      name: formData.get("name"),
      role: formData.get("role") ?? "",
      batch_year: formData.get("batch_year") || undefined,
      text: formData.get("text"),
      photo_url: formData.get("photo_url") ?? "",
      type: formData.get("type"),
      is_visible: formData.get("is_visible") ?? "false",
      display_order: formData.get("display_order") ?? "0",
    });
    if (!parsed.success) {
      return actionError(
        "Please provide valid testimonial details (name at least 2 characters, quote at least 3 characters).",
      );
    }

    let existingTranslations: Json = {};
    if (parsed.data.id) {
      const { data: existing, error } = await supabase
        .from("testimonials")
        .select("translations")
        .eq("id", parsed.data.id)
        .maybeSingle();
      if (error) {
        console.error("Could not load testimonial translations.", error);
        return actionDbError(error, "Could not load this testimonial before saving.");
      }
      if (!existing) {
        return actionError("This testimonial no longer exists.");
      }
      existingTranslations = existing.translations;
    }

    const { id, ...fields } = parsed.data;
    const testimonial = {
      ...fields,
      translations: mergeTextTranslations(existingTranslations, formData, ["role", "text"]),
      batch_year: fields.batch_year ?? null,
      photo_url: fields.photo_url,
      is_visible: fields.is_visible === "true",
    };
    const result = id
      ? await supabase
          .from("testimonials")
          .update(testimonial)
          .eq("id", id)
          .select("id")
          .maybeSingle()
      : await supabase.from("testimonials").insert(testimonial).select("id").maybeSingle();
    if (result.error) {
      console.error("Could not save testimonial.", result.error);
      return actionDbError(result.error, "Could not save this testimonial.");
    }
    if (!result.data) {
      return actionError("This testimonial could not be changed.");
    }
    refreshCommunity();
    return actionSuccess(id ? "Testimonial updated." : "Testimonial created.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error saving testimonial.", error);
    return actionError("Could not save this testimonial.");
  }
}

export async function deleteTestimonialAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin"]);
    const id = z.string().uuid().safeParse(formData.get("id"));
    if (!id.success) return actionError("Invalid testimonial.");

    const { data, error } = await supabase
      .from("testimonials")
      .delete()
      .eq("id", id.data)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Could not delete testimonial.", error);
      return actionDbError(error, "Could not delete this testimonial.");
    }
    if (!data) {
      return actionError("This testimonial no longer exists.");
    }
    refreshCommunity();
    return actionSuccess("Testimonial deleted.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error deleting testimonial.", error);
    return actionError("Could not delete this testimonial.");
  }
}

export async function saveAlumniAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin"]);
    if (formData.getAll("media_uploading").includes("true")) {
      return actionError("Wait for the alumni photo upload to finish before saving.");
    }
    const parsed = alumniSchema.safeParse({
      id: formData.get("id") || undefined,
      name: formData.get("name"),
      batch: formData.get("batch") || undefined,
      achievement: formData.get("achievement") ?? "",
      photo_url: formData.get("photo_url") ?? "",
      display_order: formData.get("display_order") ?? "0",
      is_visible: formData.get("is_visible") ?? "true",
    });
    if (!parsed.success) {
      return actionError("Please provide valid alumni details (name at least 2 characters).");
    }

    let existingTranslations: Json = {};
    if (parsed.data.id) {
      const { data: existing, error } = await supabase
        .from("alumni")
        .select("translations")
        .eq("id", parsed.data.id)
        .maybeSingle();
      if (error) {
        console.error("Could not load alumni translations.", error);
        return actionDbError(error, "Could not load this alumni profile before saving.");
      }
      if (!existing) {
        return actionError("This alumni profile no longer exists.");
      }
      existingTranslations = existing.translations;
    }

    const { id, ...fields } = parsed.data;
    const alumni = {
      ...fields,
      translations: mergeTextTranslations(existingTranslations, formData, ["achievement"]),
      batch: fields.batch ?? null,
      is_visible: fields.is_visible === "true",
    };
    const result = id
      ? await supabase.from("alumni").update(alumni).eq("id", id).select("id").maybeSingle()
      : await supabase.from("alumni").insert(alumni).select("id").maybeSingle();
    if (result.error) {
      console.error("Could not save alumni record.", result.error);
      return actionDbError(result.error, "Could not save this alumni record.");
    }
    if (!result.data) {
      return actionError("This alumni record could not be changed.");
    }
    refreshCommunity();
    return actionSuccess(id ? "Alumni record updated." : "Alumni record created.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error saving alumni record.", error);
    return actionError("Could not save this alumni record.");
  }
}

export async function deleteAlumniAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin"]);
    const id = z.string().uuid().safeParse(formData.get("id"));
    if (!id.success) return actionError("Invalid alumni record.");

    const { data, error } = await supabase
      .from("alumni")
      .delete()
      .eq("id", id.data)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Could not delete alumni record.", error);
      return actionDbError(error, "Could not delete this alumni record.");
    }
    if (!data) {
      return actionError("This alumni record no longer exists.");
    }
    refreshCommunity();
    return actionSuccess("Alumni record deleted.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error deleting alumni record.", error);
    return actionError("Could not delete this alumni record.");
  }
}
