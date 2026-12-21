"use client";

import { useState, useTransition } from "react";
import { NextIntlClientProvider } from "next-intl";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { PersonCard } from "@/components/cards/person-card";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { Button } from "@/components/ui/button";
import { getExperienceYears, getStudentsTaught } from "@/lib/staff";
import {
  createStaffSchema,
  staffCategories,
  subjectStaffCategories,
  type StaffFormInput,
  type StaffFormValues,
  type StaffFieldName,
} from "@/lib/admin/team-schema";
import type { Person, PersonCategory, StaffProfile } from "@/types";
import { saveStaffAction } from "@/app/admin/team/actions";
import { storedTextTranslation } from "@/lib/i18n/content";
import type { Json } from "@/types/database";
import { AvatarUpload } from "./avatar-upload";

const categoryLabels: Record<PersonCategory, string> = {
  principal: "Principal",
  higher_secondary: "Higher Secondary",
  secondary: "Secondary",
  clerical: "Clerical",
  helper: "Helper",
};

const previewMessages = {
  componentUI: {
    person: {
      experience: "Experience",
      yearsExperience: "years experience",
      studentsTaught: "students taught",
      categories: categoryLabels,
    },
  },
};

export function StaffForm({
  staff,
  translations,
  currentYear,
  avgStudentsPerYear,
  teachingCategories,
}: {
  staff?: StaffProfile;
  translations?: Json;
  currentYear: number;
  avgStudentsPerYear: number;
  teachingCategories: readonly PersonCategory[];
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const form = useForm<StaffFormInput, unknown, StaffFormValues>({
    resolver: zodResolver(createStaffSchema(currentYear)),
    defaultValues: {
      id: staff?.id,
      name: staff?.name ?? "",
      category: staff?.category ?? "secondary",
      subject: staff?.subject ?? "",
      qualification: staff?.qualification ?? "",
      joining_year: staff?.joining_year ?? currentYear,
      previous_experience: staff?.previous_experience ?? 0,
      photo_url: staff?.photo_url ?? "",
      bio: staff?.bio ?? "",
      is_active: staff?.is_active ?? true,
    },
  });
  const [localizedValues, setLocalizedValues] = useState({
    gu: {
      name: storedTextTranslation(translations ?? {}, "gu", "name"),
      subject: storedTextTranslation(translations ?? {}, "gu", "subject"),
      qualification: storedTextTranslation(translations ?? {}, "gu", "qualification"),
      bio: storedTextTranslation(translations ?? {}, "gu", "bio"),
    },
    hi: {
      name: storedTextTranslation(translations ?? {}, "hi", "name"),
      subject: storedTextTranslation(translations ?? {}, "hi", "subject"),
      qualification: storedTextTranslation(translations ?? {}, "hi", "qualification"),
      bio: storedTextTranslation(translations ?? {}, "hi", "bio"),
    },
  });
  const watched = useWatch({ control: form.control });
  const category = watched.category ?? "secondary";
  const isTeaching = subjectStaffCategories.some((item) => item === category);
  const year = Number(watched.joining_year) || currentYear;
  const previousExperience = Math.max(0, Number(watched.previous_experience) || 0);
  const now = new Date(currentYear, 0, 1);
  const experience = getExperienceYears(year, now, previousExperience);
  const studentsTaught = getStudentsTaught(
    year,
    avgStudentsPerYear,
    category,
    now,
    teachingCategories,
  );
  const previewPerson: Person = {
    id: staff?.id ?? "staff-preview",
    name: watched.name?.trim() || "Staff name",
    category,
    subject: isTeaching ? watched.subject || undefined : undefined,
    qualification: watched.qualification || "Qualification",
    joining_year: year,
    previous_experience: previousExperience,
    experience_years: experience,
    ...(studentsTaught === null ? {} : { students_taught: studentsTaught }),
    photo_url: watched.photo_url || "/person-placeholder.svg",
    bio: watched.bio || "",
    display_order: staff?.display_order ?? 0,
    is_active: watched.is_active ?? true,
  };

  function showFieldError(field: StaffFieldName) {
    const message = form.formState.errors[field]?.message;
    return message ? (
      <p role="alert" className="mt-1 text-sm text-destructive">
        {message}
      </p>
    ) : null;
  }

  const submit = form.handleSubmit((values) => {
    form.clearErrors("root.server");
    startTransition(async () => {
      const result = await saveStaffAction({ ...values, translations: localizedValues });
      if (result?.fieldErrors) {
        for (const field of fieldNames) {
          const message = result.fieldErrors[field];
          if (message) form.setError(field, { type: "server", message });
        }
      }
      if (result?.error) {
        form.setError("root.server", { type: "server", message: result.error });
      }
      if (result && !result.error && !result.fieldErrors) {
        form.setError("root.server", {
          type: "server",
          message: "The staff profile could not be saved.",
        });
      }
    });
  });

  return (
    <form
      onSubmit={submit}
      className="grid gap-8 xl:grid-cols-[minmax(0,1.3fr)_minmax(20rem,0.7fr)]"
    >
      <div className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-soft-sm sm:p-7">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            Full name
            <input
              {...form.register("name")}
              required
              minLength={2}
              maxLength={120}
              className="mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            />
            {showFieldError("name")}
          </label>
          <label className="text-sm font-semibold">
            Category
            <select
              {...form.register("category", {
                onChange: (event) => {
                  if (!subjectStaffCategories.some((item) => item === event.target.value)) {
                    form.setValue("subject", "");
                    form.clearErrors("subject");
                  }
                },
              })}
              className="mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            >
              {staffCategories.map((item) => (
                <option key={item} value={item}>
                  {categoryLabels[item]}
                </option>
              ))}
            </select>
            {showFieldError("category")}
          </label>
          {isTeaching && (
            <label className="text-sm font-semibold">
              Subject
              <input
                {...form.register("subject")}
                required
                maxLength={120}
                className="mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              />
              {showFieldError("subject")}
            </label>
          )}
          <label className="text-sm font-semibold">
            Qualification
            <input
              {...form.register("qualification")}
              required
              maxLength={240}
              className="mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            />
            {showFieldError("qualification")}
          </label>
          <label className="text-sm font-semibold">
            Joining year
            <input
              {...form.register("joining_year", { valueAsNumber: true })}
              type="number"
              required
              min={1950}
              max={currentYear}
              className="mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            />
            {showFieldError("joining_year")}
          </label>
          <label className="text-sm font-semibold">
            Previous experience (years)
            <input
              {...form.register("previous_experience", { valueAsNumber: true })}
              type="number"
              min={0}
              max={80}
              className="mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            />
            {showFieldError("previous_experience")}
          </label>
        </div>

        <AvatarUpload
          value={watched.photo_url ?? ""}
          onChange={(photoUrl) => {
            form.setValue("photo_url", photoUrl, { shouldDirty: true, shouldValidate: true });
          }}
          onUploadingChange={setUploading}
        />
        <input type="hidden" {...form.register("photo_url")} />
        {showFieldError("photo_url")}

        <label className="block text-sm font-semibold">
          Short bio
          <textarea
            {...form.register("bio")}
            rows={4}
            maxLength={1000}
            className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2 font-normal"
          />
          {showFieldError("bio")}
        </label>

        <TranslationTabs
          includeEnglish={false}
          translations={translations}
          fields={[
            { key: "name", label: "Full name", required: true, maxLength: 120 },
            { key: "subject", label: "Subject", maxLength: 120 },
            { key: "qualification", label: "Qualification", maxLength: 240 },
            { key: "bio", label: "Short bio", multiline: true, maxLength: 1000 },
          ]}
          onLocalizedChange={(locale, field, value) =>
            setLocalizedValues((previous) => ({
              ...previous,
              [locale]: { ...previous[locale], [field]: value },
            }))
          }
        />

        <label className="flex items-center gap-3 text-sm font-semibold">
          <input
            {...form.register("is_active")}
            type="checkbox"
            className="size-4 accent-secondary"
          />
          Active and visible on the public website
        </label>
        {form.formState.errors.root?.server?.message && (
          <p role="alert" className="text-sm text-destructive">
            {form.formState.errors.root.server.message}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={uploading || isPending}>
            {isPending ? "Saving..." : staff ? "Save changes" : "Add staff member"}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.push("/admin/team")}>
            Cancel
          </Button>
        </div>
      </div>

      <aside className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-primary">Live public preview</h2>
          <p className="text-sm text-muted-foreground">
            Experience and students taught are calculated from the joining year.
          </p>
        </div>
        <NextIntlClientProvider locale="en" messages={previewMessages}>
          <PersonCard person={previewPerson} variant="spotlight" />
        </NextIntlClientProvider>
      </aside>
    </form>
  );
}

const fieldNames: StaffFieldName[] = [
  "name",
  "category",
  "subject",
  "qualification",
  "joining_year",
  "previous_experience",
  "photo_url",
  "bio",
  "is_active",
];
