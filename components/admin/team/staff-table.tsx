"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, GripVertical } from "lucide-react";
import { ActionForm } from "@/components/admin/action-form";
import { DeleteRecordButton } from "@/components/admin/delete-record-button";
import {
  setStaffActiveAction,
  deleteStaffAction,
  reorderStaffAction,
} from "@/app/admin/team/actions";
import type { Person, PersonCategory } from "@/types";

const pageSize = 10;

const categories: Array<{ value: PersonCategory | "all"; label: string }> = [
  { value: "all", label: "All categories" },
  { value: "principal", label: "Principal" },
  { value: "higher_secondary", label: "Higher Secondary" },
  { value: "secondary", label: "Secondary" },
  { value: "clerical", label: "Clerical" },
  { value: "helper", label: "Helper" },
];

type SortField =
  | "name"
  | "category"
  | "subject"
  | "qualification"
  | "joining_year"
  | "experience_years"
  | "students_taught"
  | "display_order"
  | "is_active";

const columns: Array<{ key: SortField; label: string }> = [
  { key: "name", label: "Name" },
  { key: "category", label: "Category" },
  { key: "subject", label: "Subject" },
  { key: "qualification", label: "Qualification" },
  { key: "joining_year", label: "Joined" },
  { key: "experience_years", label: "Experience" },
  { key: "students_taught", label: "Students taught" },
  { key: "display_order", label: "Order" },
  { key: "is_active", label: "Visibility" },
];

function categoryName(category: PersonCategory) {
  return categories.find((item) => item.value === category)?.label ?? category;
}

function sortValue(person: Person, key: SortField): string | number {
  switch (key) {
    case "name":
    case "category":
    case "subject":
    case "qualification":
      return key === "category" ? categoryName(person.category) : (person[key] ?? "");
    case "joining_year":
    case "experience_years":
    case "display_order":
      return person[key];
    case "students_taught":
      return person.students_taught ?? -1;
    case "is_active":
      return person.is_active ? 1 : 0;
  }
}

function StaffRowActions({
  person,
  onFeedback,
}: {
  person: Person;
  onFeedback: (message: string) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function toggleActive() {
    startTransition(async () => {
      const result = await setStaffActiveAction(person.id, !person.is_active);
      if (result.error) {
        onFeedback(result.error);
        return;
      }
      onFeedback("Visibility updated.");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href={`/admin/team/${person.id}`}
        className="inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted"
      >
        Edit
      </Link>
      <button
        type="button"
        disabled={pending}
        onClick={toggleActive}
        className="inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted disabled:opacity-50"
      >
        {pending ? "Saving..." : person.is_active ? "Hide" : "Show"}
      </button>
      <ActionForm action={deleteStaffAction} className="inline-flex flex-col items-start gap-1">
        <input type="hidden" name="id" value={person.id} />
        <DeleteRecordButton label={`staff profile for ${person.name}`} />
      </ActionForm>
    </div>
  );
}

export function StaffTable({ staff }: { staff: Person[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<PersonCategory | "all">("all");
  const [sortField, setSortField] = useState<SortField>("display_order");
  const [ascending, setAscending] = useState(true);
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState("");
  const [isReordering, startReorder] = useTransition();
  const canReorder = category !== "all" && !query.trim() && sortField === "display_order";
  const categoryOrder = useMemo(
    () =>
      staff
        .filter((person) => person.category === category)
        .sort((left, right) => left.display_order - right.display_order),
    [category, staff],
  );
  const categoryPosition = new Map(categoryOrder.map((person, index) => [person.id, index]));

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return staff
      .filter(
        (person) =>
          (category === "all" || person.category === category) &&
          `${person.name} ${person.subject ?? ""}`.toLocaleLowerCase().includes(normalizedQuery),
      )
      .sort((left, right) => {
        const a = sortValue(left, sortField);
        const b = sortValue(right, sortField);
        const result =
          typeof a === "number" && typeof b === "number"
            ? a - b
            : String(a).localeCompare(String(b), undefined, { numeric: true });
        return ascending ? result : -result;
      });
  }, [ascending, category, query, sortField, staff]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  function changeSort(field: SortField) {
    if (sortField === field) setAscending(!ascending);
    else {
      setSortField(field);
      setAscending(true);
    }
    setPage(1);
  }

  function reorderBefore(draggedId: string, targetId: string) {
    if (!canReorder || draggedId === targetId) return;

    const ordered = [...categoryOrder];
    const from = ordered.findIndex((person) => person.id === draggedId);
    const to = ordered.findIndex((person) => person.id === targetId);
    if (from < 0 || to < 0) return;
    const [dragged] = ordered.splice(from, 1);
    ordered.splice(from < to ? to - 1 : to, 0, dragged);

    startReorder(async () => {
      const result = await reorderStaffAction(
        category,
        ordered.map((person) => person.id),
      );
      if (result.error) {
        setFeedback(result.error);
        return;
      }
      setFeedback("Staff order saved.");
      router.refresh();
    });
  }

  function moveOne(id: string, direction: -1 | 1) {
    const index = categoryPosition.get(id);
    const neighbor = index === undefined ? undefined : categoryOrder[index + direction];
    if (!neighbor) return;
    if (direction < 0) reorderBefore(id, neighbor.id);
    else reorderBefore(neighbor.id, id);
  }

  function sortButton(field: SortField, label: string) {
    return (
      <button
        type="button"
        onClick={() => changeSort(field)}
        className="inline-flex items-center gap-1 font-semibold hover:text-secondary"
      >
        {label}
        {sortField === field && <span aria-hidden="true">{ascending ? "↑" : "↓"}</span>}
      </button>
    );
  }

  return (
    <section className="mt-7 rounded-2xl border border-border bg-card p-4 shadow-soft-sm sm:p-6">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <label className="text-sm font-semibold">
          Search name or subject
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setPage(1);
            }}
            placeholder="Search the team..."
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3 font-normal"
          />
        </label>
        <label className="text-sm font-semibold">
          Category
          <select
            value={category}
            onChange={(event) => {
              setCategory(
                categories.find((item) => item.value === event.currentTarget.value)?.value ?? "all",
              );
              setPage(1);
            }}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3 font-normal"
          >
            {categories.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {canReorder && (
        <p className="mt-4 text-sm text-muted-foreground">
          Drag rows to reorder this category. Clear search and sort by the default order to enable
          reordering.
        </p>
      )}
      {feedback && (
        <p role="status" aria-live="polite" className="mt-4 text-sm text-secondary">
          {feedback}
        </p>
      )}

      {visible.length ? (
        <>
          <div className="mt-5 space-y-3 md:hidden">
            {visible.map((person) => (
              <article
                key={person.id}
                draggable={canReorder && !isReordering}
                onDragStart={(event) => event.dataTransfer.setData("text/plain", person.id)}
                onDragOver={(event) => {
                  if (canReorder) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  reorderBefore(event.dataTransfer.getData("text/plain"), person.id);
                }}
                className="rounded-xl border border-border p-4"
              >
                <div className="flex items-start gap-3">
                  {canReorder && (
                    <div className="flex flex-col items-center gap-1 text-muted-foreground">
                      <GripVertical aria-label="Drag to reorder" className="size-5" />
                      <button
                        type="button"
                        aria-label={`Move ${person.name} up`}
                        disabled={isReordering || categoryPosition.get(person.id) === 0}
                        onClick={() => moveOne(person.id, -1)}
                        className="rounded p-1 hover:bg-muted disabled:opacity-40"
                      >
                        <ChevronUp aria-hidden="true" className="size-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${person.name} down`}
                        disabled={
                          isReordering ||
                          categoryPosition.get(person.id) === categoryOrder.length - 1
                        }
                        onClick={() => moveOne(person.id, 1)}
                        className="rounded p-1 hover:bg-muted disabled:opacity-40"
                      >
                        <ChevronDown aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={person.photo_url || "/person-placeholder.svg"}
                    alt=""
                    className="size-14 rounded-full object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">{person.name}</h2>
                    <p className="text-sm text-secondary">{categoryName(person.category)}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {person.subject || person.qualification}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Joined {person.joining_year} · {person.experience_years} years
                      {person.students_taught !== undefined
                        ? ` · ${person.students_taught.toLocaleString("en-IN")} students`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  <StaffRowActions person={person} onFeedback={setFeedback} />
                </div>
              </article>
            ))}
          </div>

          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[68rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th scope="col" className="w-10 py-3" aria-label="Order" />
                  <th scope="col" className="py-3 pr-4">
                    Photo
                  </th>
                  {columns.map((column) => (
                    <th scope="col" key={column.key} className="py-3 pr-4">
                      {sortButton(column.key, column.label)}
                    </th>
                  ))}
                  <th scope="col" className="py-3">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((person) => (
                  <tr
                    key={person.id}
                    draggable={canReorder && !isReordering}
                    onDragStart={(event) => event.dataTransfer.setData("text/plain", person.id)}
                    onDragOver={(event) => {
                      if (canReorder) event.preventDefault();
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      reorderBefore(event.dataTransfer.getData("text/plain"), person.id);
                    }}
                    className="border-b border-border last:border-0"
                  >
                    <td className="py-3 pr-2 text-muted-foreground">
                      {canReorder ? (
                        <div className="flex flex-col items-center">
                          <GripVertical
                            aria-label="Drag to reorder"
                            className="size-5 cursor-grab"
                          />
                          <button
                            type="button"
                            aria-label={`Move ${person.name} up`}
                            disabled={isReordering || categoryPosition.get(person.id) === 0}
                            onClick={() => moveOne(person.id, -1)}
                            className="rounded p-1 hover:bg-muted disabled:opacity-40"
                          >
                            <ChevronUp aria-hidden="true" className="size-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${person.name} down`}
                            disabled={
                              isReordering ||
                              categoryPosition.get(person.id) === categoryOrder.length - 1
                            }
                            onClick={() => moveOne(person.id, 1)}
                            className="rounded p-1 hover:bg-muted disabled:opacity-40"
                          >
                            <ChevronDown aria-hidden="true" className="size-4" />
                          </button>
                        </div>
                      ) : (
                        <span className="sr-only">Reordering disabled</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={person.photo_url || "/person-placeholder.svg"}
                        alt=""
                        className="size-10 rounded-full object-cover"
                      />
                    </td>
                    <td className="py-3 pr-4 font-semibold">{person.name}</td>
                    <td className="py-3 pr-4">{categoryName(person.category)}</td>
                    <td className="py-3 pr-4">{person.subject || "—"}</td>
                    <td className="py-3 pr-4">{person.qualification}</td>
                    <td className="py-3 pr-4">{person.joining_year}</td>
                    <td className="py-3 pr-4">{person.experience_years} years</td>
                    <td className="py-3 pr-4">
                      {person.students_taught?.toLocaleString("en-IN") ?? "—"}
                    </td>
                    <td className="py-3 pr-4">{person.is_active ? "Active" : "Hidden"}</td>
                    <td className="py-3">
                      <StaffRowActions person={person} onFeedback={setFeedback} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {filtered.length} profile{filtered.length === 1 ? "" : "s"} · Page {page} of{" "}
              {pageCount}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-border px-3 text-sm disabled:opacity-50"
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
                Previous
              </button>
              <button
                type="button"
                disabled={page >= pageCount}
                onClick={() => setPage((value) => value + 1)}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-border px-3 text-sm disabled:opacity-50"
              >
                Next
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
        </>
      ) : (
        <p className="mt-5 rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
          {staff.length
            ? "No team members match those filters."
            : "No team profiles yet. Add the first staff member."}
        </p>
      )}
    </section>
  );
}
