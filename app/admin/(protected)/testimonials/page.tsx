import { connection } from "next/server";
import { deleteTestimonialAction, saveTestimonialAction } from "@/app/admin/community/actions";
import { ActionForm } from "@/components/admin/action-form";
import { DeleteRecordButton } from "@/components/admin/delete-record-button";
import { MediaUploadField } from "@/components/admin/media-upload-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { requireAdminRole } from "@/lib/admin/auth";
import type { Json } from "@/types/database";

type Testimonial = {
  id: string;
  name: string;
  role: string;
  batch_year: number | null;
  text: string;
  photo_url: string;
  type: "alumni" | "parent" | "student";
  is_visible: boolean;
  display_order: number;
  translations: Json;
};

function TestimonialFields({ item }: { item?: Testimonial }) {
  return (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Name
          <input
            required
            minLength={2}
            maxLength={120}
            name="name"
            defaultValue={item?.name}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <TranslationTabs
          fields={[
            { key: "role", label: "Role", maxLength: 120 },
            {
              key: "text",
              label: "Quote",
              required: true,
              minLength: 3,
              multiline: true,
              maxLength: 3000,
            },
          ]}
          englishValues={{ role: item?.role ?? "", text: item?.text ?? "" }}
          translations={item?.translations}
        />
        <label className="text-sm font-medium">
          Type
          <select
            name="type"
            defaultValue={item?.type ?? "alumni"}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          >
            <option value="alumni">Alumni</option>
            <option value="parent">Parent</option>
            <option value="student">Student</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          Batch year (optional)
          <input
            type="number"
            min={1900}
            max={2200}
            name="batch_year"
            defaultValue={item?.batch_year ?? ""}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <MediaUploadField
          label="Testimonial photo"
          name="photo_url"
          value={item?.photo_url ?? ""}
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
            defaultValue={item?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            name="is_visible"
            value="true"
            defaultChecked={item?.is_visible ?? false}
          />
          Visible on website
          <input type="hidden" name="is_visible" value="false" />
        </label>
      </div>
      <SubmitButton>Save testimonial</SubmitButton>
    </>
  );
}

export const instant = false;

export default async function AdminTestimonialsPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin"]);
  const { data, error } = await supabase
    .from("testimonials")
    .select(
      "id, name, role, batch_year, text, photo_url, type, is_visible, display_order, translations",
    )
    .order("display_order");
  if (error) {
    console.error("Could not load testimonials.", error);
    throw new Error("Could not load testimonials.");
  }
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Testimonials</h1>
      <p className="mt-2 text-muted-foreground">Manage student, parent, and alumni testimonials.</p>
      <details className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft-sm">
        <summary className="cursor-pointer font-semibold">Add testimonial</summary>
        <ActionForm action={saveTestimonialAction} resetOnSuccess className="mt-5 space-y-4">
          <TestimonialFields />
        </ActionForm>
      </details>
      <div className="mt-6 space-y-4">
        {data?.map((item) => (
          <details
            key={item.id}
            className="rounded-2xl border border-border bg-card p-5 shadow-soft-sm"
          >
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 font-semibold">
              <span>
                {item.name}{" "}
                <span className="ml-2 text-xs font-normal text-muted-foreground">{item.type}</span>
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                {item.is_visible ? "Visible" : "Hidden"}
              </span>
            </summary>
            <div className="mt-5 space-y-4">
              <ActionForm action={saveTestimonialAction} className="space-y-4">
                <TestimonialFields item={item} />
              </ActionForm>
              <ActionForm action={deleteTestimonialAction} className="space-y-2">
                <input type="hidden" name="id" value={item.id} />
                <DeleteRecordButton label={`testimonial from ${item.name}`} />
              </ActionForm>
            </div>
          </details>
        ))}
        {!data?.length && (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
            No testimonials yet.
          </p>
        )}
      </div>
    </div>
  );
}
