import { connection } from "next/server";
import {
  deleteClassAction,
  deleteStreamAction,
  deleteSubjectAction,
  saveClassAction,
  saveStreamAction,
  saveSubjectAction,
} from "@/app/admin/classes/actions";
import { DeleteRecordButton } from "@/components/admin/delete-record-button";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { Button } from "@/components/ui/button";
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
            { key: "name", label: "Name", required: true, maxLength: 120 },
            { key: "description", label: "Description", maxLength: 1000 },
          ]}
          englishValues={{ name: row?.name ?? "", description: row?.description ?? "" }}
          translations={row?.translations}
        />
        <label className="text-sm font-medium">
          Node type
          <select
            name="kind"
            defaultValue={row?.kind ?? "division"}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          >
            <option value="division">Division</option>
            <option value="grade">Grade</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          Parent division (required for grades)
          <select
            name="parent_id"
            defaultValue={row?.parent_id ?? ""}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          >
            <option value="">No parent</option>
            {divisions.map((division) => (
              <option key={division.id} value={division.id}>
                {division.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Grade level (grades only)
          <input
            type="number"
            name="grade_level"
            min={1}
            max={12}
            defaultValue={row?.grade_level ?? ""}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <label className="text-sm font-medium">
          Display order
          <input
            type="number"
            name="display_order"
            min={0}
            defaultValue={row?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
      </div>
      <ActiveToggle checked={row?.is_active ?? true} />
      <Button type="submit">Save class node</Button>
    </>
  );
}

function ParentFields({
  row,
  classes,
  streams,
}: {
  row?: StreamRow;
  classes: ClassRow[];
  streams: StreamRow[];
}) {
  const defaultKind: "class" | "stream" = row ? (row.class_id ? "class" : "stream") : "class";
  const defaultParent = row?.class_id ?? row?.parent_id ?? "";

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-medium">
        Parent type
        <select
          name="parent_kind"
          defaultValue={defaultKind}
          className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
        >
          <option value="class">Class</option>
          <option value="stream">Stream</option>
        </select>
      </label>
      <label className="text-sm font-medium">
        Parent node
        <select
          name="parent_id"
          defaultValue={defaultParent}
          required
          className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
        >
          <optgroup label="Classes">
            {classes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Streams">
            {streams
              .filter((item) => item.id !== row?.id)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </optgroup>
        </select>
      </label>
    </div>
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
  return (
    <>
      {row && <input type="hidden" name="id" value={row.id} />}
      <TranslationTabs
        fields={[{ key: "name", label: "Name", required: true, maxLength: 120 }]}
        englishValues={{ name: row?.name ?? "" }}
        translations={row?.translations}
      />
      <ParentFields row={row} classes={classes} streams={streams} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Display order
          <input
            type="number"
            name="display_order"
            min={0}
            defaultValue={row?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <ActiveToggle checked={row?.is_active ?? true} />
      </div>
      <Button type="submit">Save stream</Button>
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
  const parentKind = row?.class_id ? "class" : row?.stream_id ? "stream" : "subject";
  const parentId = row?.class_id ?? row?.stream_id ?? row?.parent_id ?? "";
  return (
    <>
      {row && <input type="hidden" name="id" value={row.id} />}
      <TranslationTabs
        fields={[{ key: "name", label: "Name", required: true, maxLength: 120 }]}
        englishValues={{ name: row?.name ?? "" }}
        translations={row?.translations}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Parent type
          <select
            name="parent_kind"
            defaultValue={parentKind}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          >
            <option value="class">Class</option>
            <option value="stream">Stream</option>
            <option value="subject">Subject</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          Parent node
          <select
            name="parent_id"
            defaultValue={parentId}
            required
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          >
            <optgroup label="Classes">
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Streams">
              {streams.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Subjects">
              {subjects
                .filter((item) => item.id !== row?.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </optgroup>
          </select>
        </label>
      </div>
      <label className="block text-sm font-medium">
        Syllabus URL
        <input
          type="url"
          name="syllabus_url"
          maxLength={2000}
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
            defaultValue={row?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <ActiveToggle checked={row?.is_active ?? true} />
      </div>
      <Button type="submit">Save subject</Button>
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
            <form action={saveClassAction} className="mt-4 space-y-4">
              <ClassFields divisions={divisions} />
            </form>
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
                <form action={saveClassAction} className="mt-4 space-y-4">
                  <ClassFields row={row} divisions={divisions} />
                </form>
                <form action={deleteClassAction} className="mt-3">
                  <input type="hidden" name="id" value={row.id} />
                  <DeleteRecordButton label={`class ${row.name}`} />
                </form>
              </details>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold text-primary">Streams</h2>
          <details className="mt-3 rounded-xl border border-border bg-card p-4">
            <summary className="cursor-pointer font-semibold">Add stream</summary>
            <form action={saveStreamAction} className="mt-4 space-y-4">
              <StreamFields classes={classes} streams={streams} />
            </form>
          </details>
          <div className="mt-3 space-y-3">
            {streams.map((row) => (
              <details key={row.id} className="rounded-xl border border-border bg-card p-4">
                <summary className="cursor-pointer font-semibold">
                  {row.name}
                  {row.is_active ? "" : " · Hidden"}
                </summary>
                <form action={saveStreamAction} className="mt-4 space-y-4">
                  <StreamFields row={row} classes={classes} streams={streams} />
                </form>
                <form action={deleteStreamAction} className="mt-3">
                  <input type="hidden" name="id" value={row.id} />
                  <DeleteRecordButton label={`stream ${row.name}`} />
                </form>
              </details>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold text-primary">Subjects</h2>
          <details className="mt-3 rounded-xl border border-border bg-card p-4">
            <summary className="cursor-pointer font-semibold">Add subject</summary>
            <form action={saveSubjectAction} className="mt-4 space-y-4">
              <SubjectFields classes={classes} streams={streams} subjects={subjects} />
            </form>
          </details>
          <div className="mt-3 space-y-3">
            {subjects.map((row) => (
              <details key={row.id} className="rounded-xl border border-border bg-card p-4">
                <summary className="cursor-pointer font-semibold">
                  {row.name}
                  {row.is_active ? "" : " · Hidden"}
                </summary>
                <form action={saveSubjectAction} className="mt-4 space-y-4">
                  <SubjectFields
                    row={row}
                    classes={classes}
                    streams={streams}
                    subjects={subjects}
                  />
                </form>
                <form action={deleteSubjectAction} className="mt-3">
                  <input type="hidden" name="id" value={row.id} />
                  <DeleteRecordButton label={`subject ${row.name}`} />
                </form>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
