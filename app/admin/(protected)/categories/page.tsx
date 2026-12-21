import { connection } from "next/server";
import { deleteCategoryAction, saveCategoryAction } from "@/app/admin/categories/actions";
import { ActionForm } from "@/components/admin/action-form";
import { DeleteRecordButton } from "@/components/admin/delete-record-button";
import { SubmitButton } from "@/components/admin/submit-button";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { requireAdminRole } from "@/lib/admin/auth";
import type { Json } from "@/types/database";

type Category = {
  id: string;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  is_active: boolean;
  translations: Json;
};

function CategoryFields({ category }: { category?: Category }) {
  return (
    <>
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <TranslationTabs
          fields={[
            { key: "name", label: "Name", required: true, minLength: 2, maxLength: 100 },
            { key: "description", label: "Description", multiline: true, maxLength: 500 },
          ]}
          englishValues={{ name: category?.name ?? "", description: category?.description ?? "" }}
          translations={category?.translations}
        />
        <label className="text-sm font-medium">
          Slug
          <input
            required
            minLength={2}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            maxLength={100}
            name="slug"
            defaultValue={category?.slug}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <label className="text-sm font-medium">
          Display order
          <input
            type="number"
            min={0}
            max={100000}
            step={1}
            name="display_order"
            defaultValue={category?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            name="is_active"
            value="true"
            defaultChecked={category?.is_active ?? true}
          />
          Active
          <input type="hidden" name="is_active" value="false" />
        </label>
      </div>
      <SubmitButton>Save category</SubmitButton>
    </>
  );
}

export const instant = false;

export default async function AdminCategoriesPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin"]);
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name, slug, description, display_order, is_active, translations")
    .order("display_order");
  if (error) {
    console.error("Could not load blog categories.", error);
    throw new Error("Could not load blog categories.");
  }
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Blog categories</h1>
      <p className="mt-2 text-muted-foreground">Manage blog categories and their display order.</p>
      <details className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft-sm">
        <summary className="cursor-pointer font-semibold">Add category</summary>
        <ActionForm action={saveCategoryAction} resetOnSuccess className="mt-5 space-y-4">
          <CategoryFields />
        </ActionForm>
      </details>
      <div className="mt-6 space-y-4">
        {categories?.map((category) => (
          <details
            key={category.id}
            className="rounded-2xl border border-border bg-card p-5 shadow-soft-sm"
          >
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 font-semibold">
              <span>
                {category.name}{" "}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  /{category.slug}
                </span>
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                {category.is_active ? "Active" : "Hidden"}
              </span>
            </summary>
            <div className="mt-5 space-y-4">
              <ActionForm action={saveCategoryAction} className="space-y-4">
                <CategoryFields category={category} />
              </ActionForm>
              <ActionForm action={deleteCategoryAction} className="space-y-2">
                <input type="hidden" name="id" value={category.id} />
                <DeleteRecordButton label={`category ${category.name}`} />
              </ActionForm>
            </div>
          </details>
        ))}
        {!categories?.length && (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
            No categories yet.
          </p>
        )}
      </div>
    </div>
  );
}
