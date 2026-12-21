"use client";

import { useId, useRef, useState, type InvalidEvent } from "react";
import type { Json } from "@/types/database";
import { storedTextTranslation, type ContentLocale } from "@/lib/i18n/content";

const locales = [
  { code: "en", label: "English" },
  { code: "gu", label: "ગુજરાતી" },
  { code: "hi", label: "हिन्दी" },
] as const;

export type TranslationField = {
  key: string;
  label: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
};

export function TranslationTabs({
  fields,
  translations = {},
  englishValues = {},
  includeEnglish = true,
  onLocalizedChange,
}: {
  fields: TranslationField[];
  translations?: Json;
  englishValues?: Record<string, string>;
  includeEnglish?: boolean;
  onLocalizedChange?: (locale: Exclude<ContentLocale, "en">, field: string, value: string) => void;
}) {
  const id = useId();
  const visibleLocales = includeEnglish
    ? locales
    : locales.filter((locale) => locale.code !== "en");
  const [activeLocale, setActiveLocale] = useState<(typeof locales)[number]["code"]>(
    includeEnglish ? "en" : "gu",
  );
  const pendingRevealRef = useRef(false);

  function handleInvalidCapture(event: InvalidEvent<HTMLDivElement>) {
    const target = event.target;
    if (
      !(
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      )
    ) {
      return;
    }

    const panel = target.closest<HTMLElement>("[data-locale]");
    const targetLocale = visibleLocales.find(
      (locale) => locale.code === panel?.dataset.locale,
    )?.code;
    if (!targetLocale || targetLocale === activeLocale) return;

    event.preventDefault();
    setActiveLocale(targetLocale);

    if (pendingRevealRef.current) return;
    pendingRevealRef.current = true;
    window.requestAnimationFrame(() => {
      pendingRevealRef.current = false;
      if (target.isConnected && !target.closest("[hidden]")) {
        target.focus();
        target.reportValidity();
      }
    });
  }

  return (
    <div className="space-y-4 sm:col-span-2" onInvalidCapture={handleInvalidCapture}>
      <div role="tablist" aria-label="Content language" className="flex flex-wrap gap-2">
        {visibleLocales.map((locale) => (
          <button
            key={locale.code}
            id={`${id}-${locale.code}-tab`}
            type="button"
            role="tab"
            aria-selected={activeLocale === locale.code}
            aria-controls={`${id}-${locale.code}-panel`}
            onClick={() => setActiveLocale(locale.code)}
            className={`min-h-10 rounded-lg border px-4 text-sm font-semibold ${
              activeLocale === locale.code
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-foreground hover:bg-muted"
            }`}
          >
            {locale.label}
          </button>
        ))}
      </div>
      {visibleLocales.map((locale) => (
        <div
          key={locale.code}
          id={`${id}-${locale.code}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-${locale.code}-tab`}
          data-locale={locale.code}
          hidden={activeLocale !== locale.code}
          className="grid gap-4 sm:grid-cols-2"
        >
          {fields.map((field) => {
            const fieldId = `${id}-${locale.code}-${field.key}`;
            const name =
              locale.code === "en" ? field.key : `translation_${locale.code}_${field.key}`;
            const value =
              locale.code === "en"
                ? (englishValues[field.key] ?? "")
                : storedTextTranslation(translations, locale.code, field.key);
            return (
              <label
                key={field.key}
                htmlFor={fieldId}
                className="block text-sm font-medium sm:col-span-2"
              >
                {field.label}
                {locale.code !== "en" && (
                  <span className="ml-2 font-normal text-muted-foreground">
                    (optional; English is shown if blank)
                  </span>
                )}
                {field.multiline ? (
                  <textarea
                    id={fieldId}
                    name={name}
                    rows={field.rows ?? 3}
                    minLength={locale.code === "en" ? field.minLength : undefined}
                    maxLength={field.maxLength}
                    required={locale.code === "en" && field.required}
                    defaultValue={value}
                    onChange={
                      locale.code === "en"
                        ? undefined
                        : (event) =>
                            onLocalizedChange?.(
                              locale.code as Exclude<ContentLocale, "en">,
                              field.key,
                              event.target.value,
                            )
                    }
                    className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2"
                  />
                ) : (
                  <input
                    id={fieldId}
                    name={name}
                    required={locale.code === "en" && field.required}
                    minLength={locale.code === "en" ? field.minLength : undefined}
                    maxLength={field.maxLength}
                    defaultValue={value}
                    onChange={
                      locale.code === "en"
                        ? undefined
                        : (event) =>
                            onLocalizedChange?.(
                              locale.code as Exclude<ContentLocale, "en">,
                              field.key,
                              event.target.value,
                            )
                    }
                    className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
                  />
                )}
              </label>
            );
          })}
        </div>
      ))}
    </div>
  );
}
