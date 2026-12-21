"use server";

import { revalidatePath } from "next/cache";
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

const settingsSchema = z.object({
  hero_image_url: optionalHttpUrlSchema,
  about_banner_image_url: optionalHttpUrlSchema,
  about_image_url: optionalHttpUrlSchema,
  mission_image_url: optionalHttpUrlSchema,
  vision_image_url: optionalHttpUrlSchema,
  journey_poster_url: optionalHttpUrlSchema,
  trust_name: z.string().trim().max(160),
  trust_quote: z.string().trim().max(3000),
  motto: z.string().trim().max(1000),
  vision: z.string().trim().max(3000),
  mission: z.string().trim().max(3000),
  journey_video_url: optionalHttpUrlSchema,
});

const statsSchema = z.array(
  z.object({
    id: z.enum(["students", "teachers", "years", "results"]),
    value: z.number().int().nonnegative(),
    suffix: z.string().max(24),
  }),
);
const timelineSchema = z.array(
  z.object({
    id: z.string().min(1).max(80),
    date: z.string().max(80),
    title: z.string().min(1).max(200),
    description: z.string().max(2000),
  }),
);
const contactSchema = z.object({
  address: z.string().max(500).optional(),
  phone: z.string().max(100).optional(),
  email: z.string().max(254).optional(),
  office_hours: z.string().max(300).optional(),
  map_url: optionalHttpUrlSchema.optional(),
});
const socialSchema = z.record(z.string().max(60), optionalHttpUrlSchema);

type ParseResult<T> = { ok: true; data: T } | { ok: false; error: string };

function parseJsonField<T>(formData: FormData, key: string, schema: z.ZodType<T>): ParseResult<T> {
  const raw = formData.get(key);
  if (typeof raw !== "string" || raw.length > 50_000) {
    return { ok: false, error: `The ${key} field is missing or too large.` };
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, error: `The ${key} field must contain valid JSON.` };
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, error: `The ${key} field has an invalid structure.` };
  }
  return { ok: true, data: parsed.data };
}

export async function saveSiteSettingsAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const { supabase } = await requireAdminRole(["admin"]);

  if (formData.getAll("media_uploading").includes("true")) {
    return actionError("Wait for all image uploads to finish before saving.");
  }

  const parsed = settingsSchema.safeParse({
    hero_image_url: formData.get("hero_image_url") ?? "",
    about_banner_image_url: formData.get("about_banner_image_url") ?? "",
    about_image_url: formData.get("about_image_url") ?? "",
    mission_image_url: formData.get("mission_image_url") ?? "",
    vision_image_url: formData.get("vision_image_url") ?? "",
    journey_poster_url: formData.get("journey_poster_url") ?? "",
    trust_name: formData.get("trust_name") ?? "",
    trust_quote: formData.get("trust_quote") ?? "",
    motto: formData.get("motto") ?? "",
    vision: formData.get("vision") ?? "",
    mission: formData.get("mission") ?? "",
    journey_video_url: formData.get("journey_video_url") ?? "",
  });
  if (!parsed.success) {
    return actionError(
      "Please review the site settings fields and ensure any URLs use http or https.",
    );
  }

  const statsResult = parseJsonField(formData, "stats", statsSchema);
  if (!statsResult.ok) return actionError(statsResult.error);

  const timelineResult = parseJsonField(formData, "timeline_items", timelineSchema);
  if (!timelineResult.ok) return actionError(timelineResult.error);

  const contactResult = parseJsonField(formData, "contact_info", contactSchema);
  if (!contactResult.ok) return actionError(contactResult.error);

  const socialResult = parseJsonField(formData, "social_links", socialSchema);
  if (!socialResult.ok) return actionError(socialResult.error);

  const { data: current, error: currentError } = await supabase
    .from("site_settings")
    .select("translations")
    .eq("id", true)
    .maybeSingle();
  if (currentError) {
    console.error("Could not load site settings translations.", currentError);
    return actionError("Could not load site settings before saving.");
  }

  const { error } = await supabase.from("site_settings").upsert(
    {
      id: true,
      ...parsed.data,
      translations: mergeTextTranslations(current?.translations ?? {}, formData, [
        "motto",
        "vision",
        "mission",
        "trust_quote",
      ]),
      stats: statsResult.data as Json,
      timeline_items: timelineResult.data as Json,
      contact_info: contactResult.data as Json,
      social_links: socialResult.data as Json,
    },
    { onConflict: "id" },
  );
  if (error) {
    console.error("Could not save site settings.", error);
    return actionDbError(error, "Could not save site settings.");
  }

  for (const locale of ["en", "gu", "hi"]) {
    revalidatePath(`/${locale}`, "layout");
    revalidatePath(`/${locale}`);
    revalidatePath(`/${locale}/about`);
    revalidatePath(`/${locale}/classes`);
    revalidatePath(`/${locale}/contact`);
  }
  revalidatePath("/admin/settings");

  return actionSuccess("Site settings saved.");
}
