import { connection } from "next/server";
import { deleteAlumniAction, saveAlumniAction } from "@/app/admin/community/actions";
import { ActionForm } from "@/components/admin/action-form";
import { DeleteRecordButton } from "@/components/admin/delete-record-button";
import { MediaUploadField } from "@/components/admin/media-upload-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { requireAdminRole } from "@/lib/admin/auth";
import type { Json } from "@/types/database";

type Alumni = {
  id: string;
  name: string;
  batch: number | null;
  achievement: string;
  photo_url: string;
  display_order: number;
  is_visible: boolean;
  translations: Json;
};

function AlumniFields({ item }: { item?: Alumni }) {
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
          fields={[{ key: "achievement", label: "Achievement", multiline: true, maxLength: 1000 }]}
          englishValues={{ achievement: item?.achievement ?? "" }}
          translations={item?.translations}
        />
        <label className="text-sm font-medium">
          Batch year
          <input
            type="number"
            min={1900}
            max={2200}
            name="batch"
            defaultValue={item?.batch ?? ""}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <MediaUploadField
          label="Alumni photo"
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
            defaultChecked={item?.is_visible ?? true}
          />
          Visible on website
          <input type="hidden" name="is_visible" value="false" />
        </label>
      </div>
      <SubmitButton>Save alumni record</SubmitButton>
    </>
  );
}

export const instant = false;

export default async function AdminAlumniPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin"]);
  const { data, error } = await supabase
    .from("alumni")
    .select("id, name, batch, achievement, photo_url, display_order, is_visible, translations")
    .order("display_order");
  if (error) {
    console.error("Could not load alumni records.", error);
    throw new Error("Could not load alumni records.");
  }
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Alumni</h1>
      <p className="mt-2 text-muted-foreground">Manage alumni profiles and achievements.</p>
      <details className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft-sm">
        <summary className="cursor-pointer font-semibold">Add alumni profile</summary>
        <ActionForm action={saveAlumniAction} resetOnSuccess className="mt-5 space-y-4">
          <AlumniFields />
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
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {item.batch ?? "Batch not set"}
                </span>
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                {item.is_visible ? "Visible" : "Hidden"}
              </span>
            </summary>
            <div className="mt-5 space-y-4">
              <ActionForm action={saveAlumniAction} className="space-y-4">
                <AlumniFields item={item} />
              </ActionForm>
              <ActionForm action={deleteAlumniAction} className="space-y-2">
                <input type="hidden" name="id" value={item.id} />
                <DeleteRecordButton label={`alumni profile ${item.name}`} />
              </ActionForm>
            </div>
          </details>
        ))}
        {!data?.length && (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
            No alumni profiles yet.
          </p>
        )}
      </div>
    </div>
  );
}
