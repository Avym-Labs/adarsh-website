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
import { httpUrlSchema, optionalHttpUrlSchema } from "@/lib/url";
import type { Json } from "@/types/database";

const albumSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(2).max(160),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(160)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(2000),
  cover_url: optionalHttpUrlSchema,
  is_published: z.enum(["true", "false"]),
  display_order: z.coerce.number().int().min(0).max(100000),
});

const imageSchema = z.object({
  id: z.string().uuid().optional(),
  album_id: z.string().uuid(),
  image_url: httpUrlSchema,
  alt_text: z.string().trim().max(300),
  display_order: z.coerce.number().int().min(0).max(100000),
});

export async function saveAlbumAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin", "editor"]);
    if (formData.getAll("media_uploading").includes("true")) {
      return actionError("Wait for the album cover upload to finish before saving.");
    }
    const parsed = albumSchema.safeParse({
      id: formData.get("id") || undefined,
      title: formData.get("title"),
      slug: formData.get("slug"),
      description: formData.get("description") ?? "",
      cover_url: formData.get("cover_url") ?? "",
      is_published: formData.get("is_published") ?? "false",
      display_order: formData.get("display_order") ?? "0",
    });
    if (!parsed.success) {
      return actionError(
        "Please provide a valid title (at least 2 characters), lowercase slug (at least 2 characters), and valid cover URL.",
      );
    }

    let existingTranslations: Json = {};
    if (parsed.data.id) {
      const { data: existing, error } = await supabase
        .from("gallery_albums")
        .select("translations")
        .eq("id", parsed.data.id)
        .maybeSingle();
      if (error) {
        console.error("Could not load gallery album translations.", error);
        return actionDbError(error, "Could not load this album before saving.");
      }
      if (!existing) {
        return actionError("This gallery album no longer exists.");
      }
      existingTranslations = existing.translations;
    }

    const { id, ...fields } = parsed.data;
    const album = {
      ...fields,
      translations: mergeTextTranslations(existingTranslations, formData, ["title", "description"]),
      cover_url: fields.cover_url || null,
      is_published: fields.is_published === "true",
    };
    const result = id
      ? await supabase.from("gallery_albums").update(album).eq("id", id).select("id").maybeSingle()
      : await supabase.from("gallery_albums").insert(album).select("id").maybeSingle();
    if (result.error) {
      console.error("Could not save gallery album.", result.error);
      return actionDbError(result.error, "Could not save this gallery album.", {
        duplicateMessage: "An album with this slug already exists. Choose a different slug.",
      });
    }
    if (!result.data) {
      return actionError("This gallery album could not be changed.");
    }

    revalidateGalleryPages();
    return actionSuccess(id ? "Album updated." : "Album saved.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error saving gallery album.", error);
    return actionError("Could not save this gallery album. Please try again.");
  }
}

export async function deleteAlbumAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin", "editor"]);
    const id = z.string().uuid().safeParse(formData.get("id"));
    if (!id.success) return actionError("Invalid gallery album.");

    const { data, error } = await supabase
      .from("gallery_albums")
      .delete()
      .eq("id", id.data)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Could not delete gallery album.", error);
      return actionDbError(error, "Could not delete this gallery album.");
    }
    if (!data) {
      return actionError("This gallery album no longer exists or cannot be deleted.");
    }

    revalidateGalleryPages();
    return actionSuccess("Album deleted.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error deleting gallery album.", error);
    return actionError("Could not delete this gallery album. Please try again.");
  }
}

export async function saveGalleryImageAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin", "editor"]);
    if (formData.getAll("media_uploading").includes("true")) {
      return actionError("Wait for the gallery image upload to finish before saving.");
    }
    const parsed = imageSchema.safeParse({
      id: formData.get("id") || undefined,
      album_id: formData.get("album_id"),
      image_url: formData.get("image_url"),
      alt_text: formData.get("alt_text") ?? "",
      display_order: formData.get("display_order") ?? "0",
    });
    if (!parsed.success) {
      return actionError("Please provide a valid gallery image URL and display order.");
    }

    let existingTranslations: Json = {};
    if (parsed.data.id) {
      const { data: existing, error } = await supabase
        .from("gallery_images")
        .select("translations")
        .eq("id", parsed.data.id)
        .maybeSingle();
      if (error) {
        console.error("Could not load gallery image translations.", error);
        return actionDbError(error, "Could not load this image before saving.");
      }
      if (!existing) {
        return actionError("This gallery image no longer exists.");
      }
      existingTranslations = existing.translations;
    }

    const { id, ...image } = parsed.data;
    const imageWithTranslations = {
      ...image,
      translations: mergeTextTranslations(existingTranslations, formData, ["alt_text"]),
    };
    const result = id
      ? await supabase
          .from("gallery_images")
          .update(imageWithTranslations)
          .eq("id", id)
          .select("id")
          .maybeSingle()
      : await supabase
          .from("gallery_images")
          .insert(imageWithTranslations)
          .select("id")
          .maybeSingle();
    if (result.error) {
      console.error("Could not save gallery image.", result.error);
      return actionDbError(result.error, "Could not save this gallery image.", {
        foreignKeyMessage: "The selected gallery album no longer exists.",
      });
    }
    if (!result.data) {
      return actionError("This gallery image could not be changed.");
    }

    revalidateGalleryPages();
    return actionSuccess(id ? "Image updated." : "Image added.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error saving gallery image.", error);
    return actionError("Could not save this gallery image. Please try again.");
  }
}

export async function deleteGalleryImageAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { supabase } = await requireAdminRole(["admin", "editor"]);
    const id = z.string().uuid().safeParse(formData.get("id"));
    if (!id.success) return actionError("Invalid gallery image.");

    const { data, error } = await supabase
      .from("gallery_images")
      .delete()
      .eq("id", id.data)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Could not delete gallery image.", error);
      return actionDbError(error, "Could not delete this gallery image.");
    }
    if (!data) {
      return actionError("This gallery image no longer exists or cannot be deleted.");
    }

    revalidateGalleryPages();
    return actionSuccess("Image deleted.");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unexpected error deleting gallery image.", error);
    return actionError("Could not delete this gallery image. Please try again.");
  }
}

function revalidateGalleryPages() {
  revalidatePath("/admin/gallery");
  for (const locale of ["en", "gu", "hi"]) {
    revalidatePath(`/${locale}`);
    revalidatePath(`/${locale}/gallery`);
  }
}
