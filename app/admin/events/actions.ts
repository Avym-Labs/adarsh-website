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

const eventSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(200),
  kind: z.enum(["event", "activity"]),
  date: z.string().min(1).max(40),
  description: z.string().trim().max(5000),
  cover_url: optionalHttpUrlSchema,
  category: z.string().trim().max(100),
  is_published: z.enum(["true", "false"]),
  display_order: z.coerce.number().int().min(0).max(100000),
});

export async function saveEventAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin", "editor"]);
    if (formData.getAll("media_uploading").includes("true")) {
      return actionError("Wait for the event image upload to finish before saving.");
    }
    const parsed = eventSchema.safeParse({
      id: formData.get("id") || undefined,
      title: formData.get("title"),
      kind: formData.get("kind"),
      date: formData.get("date"),
      description: formData.get("description") ?? "",
      cover_url: formData.get("cover_url") ?? "",
      category: formData.get("category") ?? "",
      is_published: formData.get("is_published") ?? "false",
      display_order: formData.get("display_order") ?? "0",
    });
    if (!parsed.success || Number.isNaN(new Date(parsed.data.date).getTime())) {
      return actionError("Please provide valid event details (title at least 3 characters) and date.");
    }

    const rawDate = parsed.data.date.trim();
    const normalizedDate = /(?:Z|[+-]\d{2}:\d{2})$/i.test(rawDate)
      ? rawDate
      : rawDate.length === 16
        ? `${rawDate}:00Z`
        : `${rawDate}Z`;
    const parsedDate = new Date(normalizedDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return actionError("Please provide a valid event date and time.");
    }

    let existingTranslations: Json = {};
    if (parsed.data.id) {
      const { data: existing, error } = await supabase
        .from("events")
        .select("translations")
        .eq("id", parsed.data.id)
        .maybeSingle();
      if (error) {
        console.error("Could not load event translations.", error);
        return actionDbError(error, "Could not load this event before saving.");
      }
      if (!existing) {
        return actionError("This event no longer exists.");
      }
      existingTranslations = existing.translations;
    }

    const { id, ...fields } = parsed.data;
    const event = {
      ...fields,
      translations: mergeTextTranslations(existingTranslations, formData, [
        "title",
        "description",
        "category",
      ]),
      date: parsedDate.toISOString(),
      cover_url: fields.cover_url,
      is_published: fields.is_published === "true",
    };
    const result = id
      ? await supabase.from("events").update(event).eq("id", id).select("id").maybeSingle()
      : await supabase.from("events").insert(event).select("id").maybeSingle();
    if (result.error) {
      console.error("Could not save event or activity.", result.error);
      return actionDbError(result.error, "Could not save event or activity.");
    }
    if (!result.data) {
      return actionError("This event could not be changed.");
    }
    revalidateEventPages();
    return actionSuccess(id ? "Event updated." : "Event created.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error saving event.", error);
    return actionError("Could not save event or activity.");
  }
}

export async function deleteEventAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin", "editor"]);
    const id = z.string().uuid().safeParse(formData.get("id"));
    if (!id.success) return actionError("Invalid event record.");

    const { data, error } = await supabase
      .from("events")
      .delete()
      .eq("id", id.data)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Could not delete event or activity.", error);
      return actionDbError(error, "Could not delete this event.");
    }
    if (!data) {
      return actionError("This event no longer exists or cannot be deleted.");
    }
    revalidateEventPages();
    return actionSuccess("Event deleted.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error deleting event.", error);
    return actionError("Could not delete this event.");
  }
}

function revalidateEventPages() {
  revalidatePath("/admin/events");
  for (const locale of ["en", "gu", "hi"]) revalidatePath(`/${locale}`);
}
