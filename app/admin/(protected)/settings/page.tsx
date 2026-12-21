import { connection } from "next/server";
import { saveSiteSettingsAction } from "@/app/admin/settings/actions";
import { ActionForm } from "@/components/admin/action-form";
import { MediaUploadField } from "@/components/admin/media-upload-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { requireAdminRole } from "@/lib/admin/auth";
import type { Json } from "@/types/database";

function pretty(value: Json | null | undefined, fallback: Json) {
  return JSON.stringify(value ?? fallback, null, 2);
}

export const instant = false;

export default async function AdminSettingsPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin"]);
  const { data: settings, error } = await supabase
    .from("site_settings")
    .select("*")
    .eq("id", true)
    .maybeSingle();
  if (error) {
    console.error("Could not load site settings.", error);
    throw new Error("Could not load site settings.");
  }

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Site settings</h1>
      <p className="mt-2 mb-7 text-muted-foreground">
        Update the public home page, contact information, and school journey.
      </p>
      <ActionForm
        action={saveSiteSettingsAction}
        className="space-y-6 rounded-2xl border border-border bg-card p-5 shadow-soft-sm sm:p-7"
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <MediaUploadField
            label="Home hero image"
            name="hero_image_url"
            value={settings?.hero_image_url ?? ""}
            folder="site"
            kind="image"
          />
          <MediaUploadField
            label="About page banner"
            name="about_banner_image_url"
            value={settings?.about_banner_image_url ?? ""}
            folder="site"
            kind="image"
          />
          <MediaUploadField
            label="Trust image"
            name="about_image_url"
            value={settings?.about_image_url ?? ""}
            folder="site"
            kind="image"
          />
          <MediaUploadField
            label="Mission image"
            name="mission_image_url"
            value={settings?.mission_image_url ?? ""}
            folder="site"
            kind="image"
          />
          <MediaUploadField
            label="Vision image"
            name="vision_image_url"
            value={settings?.vision_image_url ?? ""}
            folder="site"
            kind="image"
          />
          <MediaUploadField
            label="Journey video poster"
            name="journey_poster_url"
            value={settings?.journey_poster_url ?? ""}
            folder="site"
            kind="image"
          />
          <label className="text-sm font-semibold">
            Operating trust name
            <input
              name="trust_name"
              maxLength={160}
              defaultValue={settings?.trust_name ?? ""}
              className="mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            />
          </label>
          <TranslationTabs
            fields={[
              { key: "motto", label: "Motto", multiline: true, maxLength: 1000 },
              { key: "vision", label: "Vision", multiline: true, maxLength: 3000 },
              { key: "mission", label: "Mission", multiline: true, maxLength: 3000 },
              { key: "trust_quote", label: "Trust quote", multiline: true, maxLength: 3000 },
            ]}
            englishValues={{
              motto: settings?.motto ?? "",
              vision: settings?.vision ?? "",
              mission: settings?.mission ?? "",
              trust_quote: settings?.trust_quote ?? "",
            }}
            translations={settings?.translations}
          />
          <label className="text-sm font-semibold sm:col-span-2">
            Journey video URL
            <input
              name="journey_video_url"
              type="url"
              maxLength={2000}
              pattern="https?://.+"
              placeholder="https://..."
              defaultValue={settings?.journey_video_url ?? ""}
              className="mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            />
          </label>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <label className="text-sm font-semibold">
            Statistics (JSON)
            <textarea
              name="stats"
              rows={8}
              required
              defaultValue={pretty(settings?.stats, [])}
              className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs font-normal"
            />
          </label>
          <label className="text-sm font-semibold">
            Timeline items (JSON)
            <textarea
              name="timeline_items"
              rows={8}
              required
              defaultValue={pretty(settings?.timeline_items, [])}
              className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs font-normal"
            />
          </label>
          <label className="text-sm font-semibold">
            Contact information (JSON)
            <textarea
              name="contact_info"
              rows={8}
              required
              defaultValue={pretty(settings?.contact_info, {})}
              className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs font-normal"
            />
          </label>
          <label className="text-sm font-semibold">
            Social links (JSON)
            <textarea
              name="social_links"
              rows={8}
              required
              defaultValue={pretty(settings?.social_links, {})}
              className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs font-normal"
            />
          </label>
        </div>
        <SubmitButton pendingLabel="Saving settings...">Save site settings</SubmitButton>
      </ActionForm>
    </div>
  );
}
