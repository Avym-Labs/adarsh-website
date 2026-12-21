import { connection } from "next/server";
import { ActionForm } from "@/components/admin/action-form";
import { DeleteRecordButton } from "@/components/admin/delete-record-button";
import { MediaUploadField } from "@/components/admin/media-upload-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { deleteNoticeAction, saveNoticeAction } from "@/app/admin/notices/actions";
import { requireAdminRole } from "@/lib/admin/auth";
import type { Json } from "@/types/database";

type NoticeFieldsProps = {
  notice?: {
    id: string;
    title: string;
    date: string;
    file_url: string | null;
    is_pinned: boolean;
    is_published: boolean;
    translations: Json;
  };
};

function NoticeFields({ notice }: NoticeFieldsProps) {
  return (
    <>
      {notice && <input type="hidden" name="id" value={notice.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <TranslationTabs
          fields={[
            { key: "title", label: "Title", required: true, minLength: 3, maxLength: 200 },
          ]}
          englishValues={{ title: notice?.title ?? "" }}
          translations={notice?.translations}
        />
        <label className="text-sm font-medium">
          Date
          <input
            required
            type="date"
            name="date"
            defaultValue={notice?.date ?? new Date().toISOString().slice(0, 10)}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <MediaUploadField
          label="PDF attachment (optional)"
          name="file_url"
          value={notice?.file_url ?? ""}
          folder="notices"
          kind="pdf"
        />
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            name="is_pinned"
            value="true"
            defaultChecked={notice?.is_pinned ?? false}
          />
          Pinned
          <input type="hidden" name="is_pinned" value="false" />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            name="is_published"
            value="true"
            defaultChecked={notice?.is_published ?? true}
          />
          Published
          <input type="hidden" name="is_published" value="false" />
        </label>
      </div>
      <SubmitButton>Save notice</SubmitButton>
    </>
  );
}

export const instant = false;

export default async function AdminNoticesPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin", "principal", "editor"]);
  const { data: notices, error } = await supabase
    .from("notices")
    .select("id, title, date, file_url, is_pinned, is_published, translations")
    .order("date", { ascending: false });
  if (error) {
    console.error("Could not load notices.", error);
    throw new Error("Could not load notices.");
  }

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Notices</h1>
      <p className="mt-2 text-muted-foreground">
        Publish school notices and attach downloadable files.
      </p>
      <details className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft-sm">
        <summary className="cursor-pointer font-semibold">Add notice</summary>
        <ActionForm action={saveNoticeAction} resetOnSuccess className="mt-5 space-y-4">
          <NoticeFields />
        </ActionForm>
      </details>
      <div className="mt-6 space-y-4">
        {notices?.map((notice) => (
          <details
            key={notice.id}
            className="rounded-2xl border border-border bg-card p-5 shadow-soft-sm"
          >
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 font-semibold">
              <span>{notice.title}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {notice.is_published ? "Published" : "Draft"}
                {notice.is_pinned ? " · Pinned" : ""}
              </span>
            </summary>
            <div className="mt-5 space-y-4">
              <ActionForm action={saveNoticeAction} className="space-y-4">
                <NoticeFields notice={notice} />
              </ActionForm>
              <ActionForm action={deleteNoticeAction} className="space-y-2">
                <input type="hidden" name="id" value={notice.id} />
                <DeleteRecordButton label={`notice ${notice.title}`} />
              </ActionForm>
            </div>
          </details>
        ))}
        {!notices?.length && (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
            No notices yet.
          </p>
        )}
      </div>
    </div>
  );
}
