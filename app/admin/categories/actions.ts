"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import {
  actionDbError,
  actionError,
  actionSuccess,
  type AdminActionState,
} from "@/lib/admin/action-state";
import { requireAdminRole } from "@/lib/admin/auth";
import { mergeTextTranslations } from "@/lib/i18n/content";
import type { Json } from "@/types/database";

const categorySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(500),
  display_order: z.coerce.number().int().min(0).max(100000),
  is_active: z.enum(["true", "false"]),
});

export async function saveCategoryAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin"]);
    const parsed = categorySchema.safeParse({
      id: formData.get("id") || undefined,
      name: formData.get("name"),
      slug: formData.get("slug"),
      description: formData.get("description") ?? "",
      display_order: formData.get("display_order") ?? "0",
      is_active: formData.get("is_active") ?? "true",
    });
    if (!parsed.success) {
      return actionError(
        "Please provide a valid category name (at least 2 characters) and slug (lowercase letters, numbers, and hyphens).",
      );
    }

    let existingTranslations: Json = {};
    if (parsed.data.id) {
      const { data: existing, error } = await supabase
        .from("categories")
        .select("translations")
        .eq("id", parsed.data.id)
        .maybeSingle();
      if (error) {
        console.error("Could not load category translations.", error);
        return actionDbError(error, "Could not load this category before saving.");
      }
      if (!existing) {
        return actionError("This category no longer exists.");
      }
      existingTranslations = existing.translations;
    }

    const { id, ...fields } = parsed.data;
    const category = {
      ...fields,
      translations: mergeTextTranslations(existingTranslations, formData, ["name", "description"]),
      is_active: fields.is_active === "true",
    };
    const result = id
      ? await supabase.from("categories").update(category).eq("id", id).select("id").maybeSingle()
      : await supabase.from("categories").insert(category).select("id").maybeSingle();
    if (result.error) {
      console.error("Could not save blog category.", result.error);
      return actionDbError(result.error, "Could not save this category.", {
        duplicateMessage: "A category with this slug already exists. Choose a different slug.",
      });
    }
    if (!result.data) {
      return actionError("This category could not be changed.");
    }
    revalidateCategoryPages();
    return actionSuccess(id ? "Category updated." : "Category created.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error saving category.", error);
    return actionError("Could not save this category.");
  }
}

export async function deleteCategoryAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin"]);
    const id = z.string().uuid().safeParse(formData.get("id"));
    if (!id.success) return actionError("Invalid category.");

    const { data, error } = await supabase
      .from("categories")
      .delete()
      .eq("id", id.data)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Could not delete blog category.", error);
      return actionDbError(error, "Could not delete this category.", {
        foreignKeyMessage:
          "This category is linked to existing blog posts and cannot be deleted.",
      });
    }
    if (!data) {
      return actionError("This category no longer exists.");
    }
    revalidateCategoryPages();
    return actionSuccess("Category deleted.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error deleting category.", error);
    return actionError("Could not delete this category.");
  }
}

function revalidateCategoryPages() {
  revalidatePath("/admin/categories");
  revalidatePath("/admin/posts");
  for (const locale of ["en", "gu", "hi"]) revalidatePath(`/${locale}/blog`);
}
