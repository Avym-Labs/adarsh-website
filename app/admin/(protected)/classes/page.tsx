import { connection } from "next/server";
import {
  deleteClassAction,
  deleteStreamAction,
  deleteSubjectAction,
  saveClassAction,
  saveStreamAction,
  saveSubjectAction,
} from "@/app/admin/classes/actions";
import { ActionForm } from "@/components/admin/action-form";
import {
  ClassNodeFields,
  StreamParentFields,
  SubjectParentFields,
} from "@/components/admin/class-parent-fields";
import { DeleteRecordButton } from "@/components/admin/delete-record-button";
import { SubmitButton } from "@/components/admin/submit-button";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { requireAdminRole } from "@/lib/admin/auth";
import type { Json } from "@/types/database";

type ClassRow = {
  id: string;
  name: string;
  kind: "division" | "grade";
  parent_id: string | null;
  grade_level: number | null;
  description: string;
  display_order: number;
  is_active: boolean;
  translations: Json;
};
type StreamRow = {
  id: string;
  name: string;
  class_id: string | null;
  parent_id: string | null;
  display_order: number;
  is_active: boolean;
  translations: Json;
};
type SubjectRow = {
  id: string;
  name: string;
  class_id: string | null;
  stream_id: string | null;
  parent_id: string | null;
  syllabus_url: string | null;
  display_order: number;
  is_active: boolean;
  translations: Json;
};

function ActiveToggle({ checked }: { checked: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      <input type="checkbox" name="is_active" value="true" defaultChecked={checked} />
      Active
      <input type="hidden" name="is_active" value="false" />
    </label>
  );
}

function ClassFields({ row, divisions }: { row?: ClassRow; divisions: ClassRow[] }) {
  return (
    <>
      {row && <input type="hidden" name="id" value={row.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <TranslationTabs
          fields={[
            { key: "name", label: "Name", required: true, minLength: 1, maxLength: 120 },
            { key: "description", label: "Description", maxLength: 1000 },
          ]}
          englishValues={{ name: row?.name ?? "", description: row?.description ?? "" }}
          translations={row?.translations}
        />
        <ClassNodeFields
          currentId={row?.id}
          defaultKind={row?.kind ?? "division"}
          defaultParentId={row?.parent_id ?? ""}
          defaultGradeLevel={row?.grade_level ?? ""}
          divisions={divisions}
        />
        <label className="text-sm font-medium">
          Display order
          <input
            type="number"
            name="display_order"
            min={0}
            max={100000}
            step={1}
            defaultValue={row?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
      </div>
      <ActiveToggle checked={row?.is_active ?? true} />
      <SubmitButton pendingLabel="Saving class...">Save class node</SubmitButton>
    </>
  );
}

function StreamFields({
  row,
  classes,
  streams,
}: {
  row?: StreamRow;
  classes: ClassRow[];
  streams: StreamRow[];
}) {
  const defaultParentKind: "class" | "stream" = row ? (row.class_id ? "class" : "stream") : "class";
  const defaultParentId = row?.class_id ?? row?.parent_id ?? "";

  return (
    <>
      {row && <input type="hidden" name="id" value={row.id} />}
      <TranslationTabs
        fields={[{ key: "name", label: "Name", required: true, minLength: 1, maxLength: 120 }]}
        englishValues={{ name: row?.name ?? "" }}
        translations={row?.translations}
      />
      <StreamParentFields
        currentId={row?.id}
        defaultParentKind={defaultParentKind}
        defaultParentId={defaultParentId}
        classes={classes}
        streams={streams}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Display order
          <input
            type="number"
            name="display_order"
            min={0}
            max={100000}
            step={1}
            defaultValue={row?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <ActiveToggle checked={row?.is_active ?? true} />
      </div>
      <SubmitButton pendingLabel="Saving stream...">Save stream</SubmitButton>
    </>
  );
}

function SubjectFields({
  row,
  classes,
  streams,
  subjects,
}: {
  row?: SubjectRow;
  classes: ClassRow[];
  streams: StreamRow[];
  subjects: SubjectRow[];
}) {
  const defaultParentKind: "class" | "stream" | "subject" = row
    ? row.class_id
      ? "class"
      : row.stream_id
        ? "stream"
        : "subject"
    : "class";
  const defaultParentId = row?.class_id ?? row?.stream_id ?? row?.parent_id ?? "";

  return (
    <>
      {row && <input type="hidden" name="id" value={row.id} />}
      <TranslationTabs
        fields={[{ key: "name", label: "Name", required: true, minLength: 1, maxLength: 120 }]}
        englishValues={{ name: row?.name ?? "" }}
        translations={row?.translations}
      />
      <SubjectParentFields
        currentId={row?.id}
        defaultParentKind={defaultParentKind}
        defaultParentId={defaultParentId}
        classes={classes}
        streams={streams}
        subjects={subjects}
      />
      <label className="block text-sm font-medium">
        Syllabus URL
        <input
          type="url"
          name="syllabus_url"
          maxLength={2000}
          pattern="https?://.+"
          placeholder="https://..."
          defaultValue={row?.syllabus_url ?? ""}
          className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Display order
          <input
            type="number"
            name="display_order"
            min={0}
            max={100000}
            step={1}
            defaultValue={row?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <ActiveToggle checked={row?.is_active ?? true} />
      </div>
      <SubmitButton pendingLabel="Saving subject...">Save subject</SubmitButton>
    </>
  );
}

export const instant = false;

export default async function AdminClassesPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin"]);
  const [classResult, streamResult, subjectResult] = await Promise.all([
    supabase
      .from("classes")
      .select(
        "id, name, kind, parent_id, grade_level, description, display_order, is_active, translations",
      )
      .order("display_order"),
    supabase
      .from("streams")
      .select("id, name, class_id, parent_id, display_order, is_active, translations")
      .order("display_order"),
    supabase
      .from("subjects")
      .select(
        "id, name, class_id, stream_id, parent_id, syllabus_url, display_order, is_active, translations",
      )
      .order("display_order"),
  ]);
  if (classResult.error || streamResult.error || subjectResult.error) {
    console.error(
      "Could not load class tree.",
      classResult.error ?? streamResult.error ?? subjectResult.error,
    );
    throw new Error("Could not load class tree.");
  }
  const classes = classResult.data ?? [];
  const streams = streamResult.data ?? [];
  const subjects = subjectResult.data ?? [];
  const divisions = classes.filter((row) => row.kind === "division");

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Class tree</h1>
      <p className="mt-2 text-muted-foreground">
        Manage divisions, grades, streams, and subject nesting. Set display order to control
        sequence.
      </p>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <section>
          <h2 className="text-xl font-bold text-primary">Classes and grades</h2>
          <details className="mt-3 rounded-xl border border-border bg-card p-4">
            <summary className="cursor-pointer font-semibold">Add class node</summary>
            <ActionForm action={saveClassAction} resetOnSuccess className="mt-4 space-y-4">
              <ClassFields divisions={divisions} />
            </ActionForm>
          </details>
          <div className="mt-3 space-y-3">
            {classes.map((row) => (
              <details key={row.id} className="rounded-xl border border-border bg-card p-4">
                <summary className="cursor-pointer font-semibold">
                  {row.name}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    {row.kind}
                    {row.grade_level ? ` ${row.grade_level}` : ""}
                    {row.is_active ? "" : " · Hidden"}
                  </span>
                </summary>
                <ActionForm action={saveClassAction} className="mt-4 space-y-4">
                  <ClassFields row={row} divisions={divisions} />
                </ActionForm>
                <ActionForm action={deleteClassAction} className="mt-3 space-y-2">
                  <input type="hidden" name="id" value={row.id} />
                  <DeleteRecordButton label={`class ${row.name}`} />
                </ActionForm>
              </details>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold text-primary">Streams</h2>
          <details className="mt-3 rounded-xl border border-border bg-card p-4">
            <summary className="cursor-pointer font-semibold">Add stream</summary>
            <ActionForm action={saveStreamAction} resetOnSuccess className="mt-4 space-y-4">
              <StreamFields classes={classes} streams={streams} />
            </ActionForm>
          </details>
          <div className="mt-3 space-y-3">
            {streams.map((row) => (
              <details key={row.id} className="rounded-xl border border-border bg-card p-4">
                <summary className="cursor-pointer font-semibold">
                  {row.name}
                  {row.is_active ? "" : " · Hidden"}
                </summary>
                <ActionForm action={saveStreamAction} className="mt-4 space-y-4">
                  <StreamFields row={row} classes={classes} streams={streams} />
                </ActionForm>
                <ActionForm action={deleteStreamAction} className="mt-3 space-y-2">
                  <input type="hidden" name="id" value={row.id} />
                  <DeleteRecordButton label={`stream ${row.name}`} />
                </ActionForm>
              </details>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold text-primary">Subjects</h2>
          <details className="mt-3 rounded-xl border border-border bg-card p-4">
            <summary className="cursor-pointer font-semibold">Add subject</summary>
            <ActionForm action={saveSubjectAction} resetOnSuccess className="mt-4 space-y-4">
              <SubjectFields classes={classes} streams={streams} subjects={subjects} />
            </ActionForm>
          </details>
          <div className="mt-3 space-y-3">
            {subjects.map((row) => (
              <details key={row.id} className="rounded-xl border border-border bg-card p-4">
                <summary className="cursor-pointer font-semibold">
                  {row.name}
                  {row.is_active ? "" : " · Hidden"}
                </summary>
                <ActionForm action={saveSubjectAction} className="mt-4 space-y-4">
                  <SubjectFields
                    row={row}
                    classes={classes}
                    streams={streams}
                    subjects={subjects}
                  />
                </ActionForm>
                <ActionForm action={deleteSubjectAction} className="mt-3 space-y-2">
                  <input type="hidden" name="id" value={row.id} />
                  <DeleteRecordButton label={`subject ${row.name}`} />
                </ActionForm>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
