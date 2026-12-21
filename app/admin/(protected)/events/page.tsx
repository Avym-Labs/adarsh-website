import { connection } from "next/server";
import { deleteEventAction, saveEventAction } from "@/app/admin/events/actions";
import { ActionForm } from "@/components/admin/action-form";
import { DeleteRecordButton } from "@/components/admin/delete-record-button";
import { MediaUploadField } from "@/components/admin/media-upload-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { requireAdminRole } from "@/lib/admin/auth";
import type { Json } from "@/types/database";

type EventRecord = {
  id: string;
  title: string;
  kind: "event" | "activity";
  date: string;
  description: string;
  cover_url: string;
  category: string;
  is_published: boolean;
  display_order: number;
  translations: Json;
};

function EventFields({ event }: { event?: EventRecord }) {
  return (
    <>
      {event && <input type="hidden" name="id" value={event.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <TranslationTabs
          fields={[
            { key: "title", label: "Title", required: true, minLength: 3, maxLength: 200 },
            { key: "category", label: "Category", maxLength: 100 },
            { key: "description", label: "Description", multiline: true, maxLength: 5000 },
          ]}
          englishValues={{
            title: event?.title ?? "",
            category: event?.category ?? "",
            description: event?.description ?? "",
          }}
          translations={event?.translations}
        />
        <label className="text-sm font-medium">
          Type
          <select
            name="kind"
            defaultValue={event?.kind ?? "event"}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          >
            <option value="event">Event</option>
            <option value="activity">Activity</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          Date and time
          <input
            required
            type="datetime-local"
            name="date"
            defaultValue={event?.date.slice(0, 16)}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <MediaUploadField
          label="Event image"
          name="cover_url"
          value={event?.cover_url ?? ""}
          folder="gallery"
          kind="image"
        />
        <label className="text-sm font-medium">
          Display order
          <input
            type="number"
            min={0}
            max={100000}
            step={1}
            name="display_order"
            defaultValue={event?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            name="is_published"
            value="true"
            defaultChecked={event?.is_published ?? true}
          />
          Published
          <input type="hidden" name="is_published" value="false" />
        </label>
      </div>
      <SubmitButton>Save event</SubmitButton>
    </>
  );
}

export const instant = false;

export default async function AdminEventsPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin", "editor"]);
  const { data: events, error } = await supabase
    .from("events")
    .select(
      "id, title, kind, date, description, cover_url, category, is_published, display_order, translations",
    )
    .order("display_order")
    .order("date", { ascending: false });
  if (error) {
    console.error("Could not load events and activities.", error);
    throw new Error("Could not load events and activities.");
  }

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Events and activities</h1>
      <p className="mt-2 text-muted-foreground">
        Manage school events and extracurricular activities.
      </p>
      <details className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft-sm">
        <summary className="cursor-pointer font-semibold">Add event or activity</summary>
        <ActionForm action={saveEventAction} resetOnSuccess className="mt-5 space-y-4">
          <EventFields />
        </ActionForm>
      </details>
      <div className="mt-6 space-y-4">
        {events?.map((event) => (
          <details
            key={event.id}
            className="rounded-2xl border border-border bg-card p-5 shadow-soft-sm"
          >
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 font-semibold">
              <span>
                {event.title}
                <span className="ml-2 text-xs font-normal capitalize text-muted-foreground">
                  {event.kind}
                </span>
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                {event.is_published ? "Published" : "Draft"}
              </span>
            </summary>
            <div className="mt-5 space-y-4">
              <ActionForm action={saveEventAction} className="space-y-4">
                <EventFields event={event} />
              </ActionForm>
              <ActionForm action={deleteEventAction} className="space-y-2">
                <input type="hidden" name="id" value={event.id} />
                <DeleteRecordButton label={`event ${event.title}`} />
              </ActionForm>
            </div>
          </details>
        ))}
        {!events?.length && (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
            No events or activities yet.
          </p>
        )}
      </div>
    </div>
  );
}
