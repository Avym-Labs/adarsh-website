"use client";

import { useId, useState } from "react";
import { useActionFormContext } from "@/components/admin/action-form";

export type ClassOption = {
  id: string;
  name: string;
  kind: "division" | "grade";
  grade_level: number | null;
};

export type StreamOption = {
  id: string;
  name: string;
  parent_id: string | null;
};

export type SubjectOption = {
  id: string;
  name: string;
  parent_id: string | null;
};

function collectExcludedIds<T extends { id: string; parent_id: string | null }>(
  items: T[],
  currentId?: string,
): Set<string> {
  const excluded = new Set<string>();
  if (!currentId) return excluded;

  excluded.add(currentId);
  let added = true;
  while (added) {
    added = false;
    for (const item of items) {
      if (item.parent_id && excluded.has(item.parent_id) && !excluded.has(item.id)) {
        excluded.add(item.id);
        added = true;
      }
    }
  }
  return excluded;
}

export function ClassNodeFields({
  currentId,
  defaultKind = "division",
  defaultParentId = "",
  defaultGradeLevel = "",
  divisions,
}: {
  currentId?: string;
  defaultKind?: "division" | "grade";
  defaultParentId?: string;
  defaultGradeLevel?: number | string | null;
  divisions: Array<{ id: string; name: string }>;
}) {
  const kindId = useId();
  const parentIdAttr = useId();
  const gradeLevelId = useId();
  const formContext = useActionFormContext();
  const resetSignal = formContext?.resetSignal ?? 0;

  const availableDivisions = currentId
    ? divisions.filter((division) => division.id !== currentId)
    : divisions;
  const initialParentId =
    defaultKind === "grade" &&
    availableDivisions.some((division) => division.id === defaultParentId)
      ? defaultParentId
      : "";
  const initialGradeLevel =
    defaultKind === "grade" && defaultGradeLevel !== null && defaultGradeLevel !== undefined
      ? String(defaultGradeLevel)
      : "";

  const [kind, setKind] = useState<"division" | "grade">(defaultKind);
  const [parentId, setParentId] = useState(initialParentId);
  const [gradeLevel, setGradeLevel] = useState(initialGradeLevel);
  const [prevResetSignal, setPrevResetSignal] = useState(resetSignal);

  if (resetSignal !== prevResetSignal) {
    setPrevResetSignal(resetSignal);
    setKind(defaultKind);
    setParentId(initialParentId);
    setGradeLevel(initialGradeLevel);
  }

  const effectiveParentId = availableDivisions.some((division) => division.id === parentId)
    ? parentId
    : "";

  return (
    <>
      <label htmlFor={kindId} className="text-sm font-medium">
        Node type
        <select
          id={kindId}
          name="kind"
          value={kind}
          onChange={(event) => {
            const nextKind = event.target.value === "grade" ? "grade" : "division";
            setKind(nextKind);
          }}
          className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
        >
          <option value="division">Division</option>
          <option value="grade">Grade</option>
        </select>
      </label>

      {kind === "division" ? (
        <>
          <input type="hidden" name="parent_id" value="" />
          <input type="hidden" name="grade_level" value="" />
        </>
      ) : (
        <>
          <label htmlFor={parentIdAttr} className="text-sm font-medium">
            Parent division
            <select
              id={parentIdAttr}
              name="parent_id"
              value={effectiveParentId}
              onChange={(event) => setParentId(event.target.value)}
              required
              className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
            >
              <option value="">
                {availableDivisions.length ? "Select a division" : "No divisions available"}
              </option>
              {availableDivisions.map((division) => (
                <option key={division.id} value={division.id}>
                  {division.name}
                </option>
              ))}
            </select>
            {availableDivisions.length === 0 && (
              <span className="mt-1 block text-xs font-normal text-amber-700">
                Create a division first before adding a grade.
              </span>
            )}
          </label>

          <label htmlFor={gradeLevelId} className="text-sm font-medium">
            Grade level (1–12)
            <input
              id={gradeLevelId}
              type="number"
              name="grade_level"
              min={1}
              max={12}
              step={1}
              required
              value={gradeLevel}
              onChange={(event) => setGradeLevel(event.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
            />
          </label>
        </>
      )}
    </>
  );
}

export function StreamParentFields({
  currentId,
  defaultParentKind = "class",
  defaultParentId = "",
  classes,
  streams,
}: {
  currentId?: string;
  defaultParentKind?: "class" | "stream";
  defaultParentId?: string;
  classes: ClassOption[];
  streams: StreamOption[];
}) {
  const parentKindId = useId();
  const parentIdAttr = useId();
  const formContext = useActionFormContext();
  const resetSignal = formContext?.resetSignal ?? 0;

  const gradeClasses = classes.filter((item) => item.kind === "grade");
  const excludedStreamIds = collectExcludedIds(streams, currentId);
  const eligibleStreams = streams.filter((item) => !excludedStreamIds.has(item.id));

  function optionsForKind(kind: "class" | "stream") {
    return kind === "class" ? gradeClasses : eligibleStreams;
  }

  const initialOptions = optionsForKind(defaultParentKind);
  const initialParentId = initialOptions.some((item) => item.id === defaultParentId)
    ? defaultParentId
    : (initialOptions[0]?.id ?? "");

  const [parentKind, setParentKind] = useState<"class" | "stream">(defaultParentKind);
  const [parentId, setParentId] = useState(initialParentId);
  const [prevResetSignal, setPrevResetSignal] = useState(resetSignal);

  if (resetSignal !== prevResetSignal) {
    setPrevResetSignal(resetSignal);
    setParentKind(defaultParentKind);
    setParentId(initialParentId);
  }

  const activeOptions = optionsForKind(parentKind);
  const effectiveParentId = activeOptions.some((item) => item.id === parentId)
    ? parentId
    : (activeOptions[0]?.id ?? "");

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label htmlFor={parentKindId} className="text-sm font-medium">
        Parent type
        <select
          id={parentKindId}
          name="parent_kind"
          value={parentKind}
          onChange={(event) => {
            const nextKind = event.target.value === "stream" ? "stream" : "class";
            const nextOptions = optionsForKind(nextKind);
            setParentKind(nextKind);
            setParentId(nextOptions[0]?.id ?? "");
          }}
          className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
        >
          <option value="class">Class (grade)</option>
          <option value="stream">Stream</option>
        </select>
      </label>

      <label htmlFor={parentIdAttr} className="text-sm font-medium">
        Parent node
        <select
          id={parentIdAttr}
          name="parent_id"
          value={effectiveParentId}
          onChange={(event) => setParentId(event.target.value)}
          required
          className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
        >
          {activeOptions.length === 0 ? (
            <option value="">
              {parentKind === "class" ? "No grade classes available" : "No parent streams available"}
            </option>
          ) : (
            activeOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))
          )}
        </select>
        {activeOptions.length === 0 && (
          <span className="mt-1 block text-xs font-normal text-amber-700">
            {parentKind === "class"
              ? "Create a grade class before adding a stream under a class."
              : "No eligible parent streams exist. Choose Class or create another stream first."}
          </span>
        )}
      </label>
    </div>
  );
}

export function SubjectParentFields({
  currentId,
  defaultParentKind = "class",
  defaultParentId = "",
  classes,
  streams,
  subjects,
}: {
  currentId?: string;
  defaultParentKind?: "class" | "stream" | "subject";
  defaultParentId?: string;
  classes: ClassOption[];
  streams: Array<{ id: string; name: string }>;
  subjects: SubjectOption[];
}) {
  const parentKindId = useId();
  const parentIdAttr = useId();
  const formContext = useActionFormContext();
  const resetSignal = formContext?.resetSignal ?? 0;

  const gradeClasses = classes.filter((item) => item.kind === "grade");
  const excludedSubjectIds = collectExcludedIds(subjects, currentId);
  const eligibleSubjects = subjects.filter((item) => !excludedSubjectIds.has(item.id));

  function optionsForKind(kind: "class" | "stream" | "subject") {
    if (kind === "class") return gradeClasses;
    if (kind === "stream") return streams;
    return eligibleSubjects;
  }

  const initialOptions = optionsForKind(defaultParentKind);
  const initialParentId = initialOptions.some((item) => item.id === defaultParentId)
    ? defaultParentId
    : (initialOptions[0]?.id ?? "");

  const [parentKind, setParentKind] = useState<"class" | "stream" | "subject">(defaultParentKind);
  const [parentId, setParentId] = useState(initialParentId);
  const [prevResetSignal, setPrevResetSignal] = useState(resetSignal);

  if (resetSignal !== prevResetSignal) {
    setPrevResetSignal(resetSignal);
    setParentKind(defaultParentKind);
    setParentId(initialParentId);
  }

  const activeOptions = optionsForKind(parentKind);
  const effectiveParentId = activeOptions.some((item) => item.id === parentId)
    ? parentId
    : (activeOptions[0]?.id ?? "");

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label htmlFor={parentKindId} className="text-sm font-medium">
        Parent type
        <select
          id={parentKindId}
          name="parent_kind"
          value={parentKind}
          onChange={(event) => {
            const value = event.target.value;
            const nextKind: "class" | "stream" | "subject" =
              value === "stream" ? "stream" : value === "subject" ? "subject" : "class";
            const nextOptions = optionsForKind(nextKind);
            setParentKind(nextKind);
            setParentId(nextOptions[0]?.id ?? "");
          }}
          className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
        >
          <option value="class">Class (grade)</option>
          <option value="stream">Stream</option>
          <option value="subject">Subject</option>
        </select>
      </label>

      <label htmlFor={parentIdAttr} className="text-sm font-medium">
        Parent node
        <select
          id={parentIdAttr}
          name="parent_id"
          value={effectiveParentId}
          onChange={(event) => setParentId(event.target.value)}
          required
          className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
        >
          {activeOptions.length === 0 ? (
            <option value="">
              {parentKind === "class"
                ? "No grade classes available"
                : parentKind === "stream"
                  ? "No streams available"
                  : "No parent subjects available"}
            </option>
          ) : (
            activeOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))
          )}
        </select>
        {activeOptions.length === 0 && (
          <span className="mt-1 block text-xs font-normal text-amber-700">
            {parentKind === "class"
              ? "Create a grade class before adding a subject under a class."
              : parentKind === "stream"
                ? "Create a stream first or pick another parent type."
                : "No eligible parent subjects exist. Pick Class or Stream instead."}
          </span>
        )}
      </label>
    </div>
  );
}
