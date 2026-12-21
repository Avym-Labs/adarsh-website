"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  actionDbError,
  actionError,
  actionSuccess,
  mapAdminDbError,
  type AdminActionState,
} from "@/lib/admin/action-state";
import { requireAdminContext } from "@/lib/admin/auth";
import { mergeTextTranslations } from "@/lib/i18n/content";
import { optionalHttpUrlSchema } from "@/lib/url";
import type { Database, Json } from "@/types/database";

export type PostActionState = AdminActionState;

const postFieldsSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(180),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(180)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  excerpt: z.string().trim().max(500),
  cover_url: optionalHttpUrlSchema,
  category_id: z.union([z.literal(""), z.string().uuid()]),
  intent: z.enum(["draft", "submit", "publish"]),
});

function isJson(value: unknown): value is Json {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  ) {
    return true;
  }
  if (Array.isArray(value)) return value.every(isJson);
  if (typeof value !== "object") return false;
  return Object.values(value).every(isJson);
}

function revalidateBlog(slugs: string[]) {
  for (const locale of ["en", "gu", "hi"]) {
    revalidatePath(`/${locale}/blog`);
    for (const slug of slugs) {
      if (slug) revalidatePath(`/${locale}/blog/${slug}`);
    }
  }
  revalidatePath("/admin/posts");
}

export async function savePostAction(
  _previousState: PostActionState,
  formData: FormData,
): Promise<PostActionState> {
  const existingId = z.string().uuid().safeParse(formData.get("id"));
  const preservedExtra = existingId.success ? { id: existingId.data } : undefined;

  if (formData.getAll("media_uploading").includes("true")) {
    return actionError("Wait for the cover image upload to finish before saving.", preservedExtra);
  }
  const parsed = postFieldsSchema.safeParse({
    id: formData.get("id") || undefined,
    title: formData.get("title"),
    slug: formData.get("slug"),
    excerpt: formData.get("excerpt"),
    cover_url: formData.get("cover_url") ?? "",
    category_id: formData.get("category_id") ?? "",
    intent: formData.get("intent"),
  });
  if (!parsed.success) {
    return actionError("Review the title, slug, and other required fields.", preservedExtra);
  }

  const contentInput = formData.get("content_json");
  if (typeof contentInput !== "string" || contentInput.length > 500_000) {
    return actionError("The post content is missing or too large.", preservedExtra);
  }

  let content: unknown;
  try {
    content = JSON.parse(contentInput);
  } catch {
    return actionError("The post content is not valid editor data.", preservedExtra);
  }
  if (
    !isJson(content) ||
    typeof content !== "object" ||
    content === null ||
    Array.isArray(content) ||
    content.type !== "doc"
  ) {
    return actionError("The post content is not a valid rich-text document.", preservedExtra);
  }

  const { supabase, profile, user } = await requireAdminContext();
  if (profile.role !== "admin" && profile.role !== "teacher") {
    return actionError("Your account cannot create or edit posts.", preservedExtra);
  }
  if (parsed.data.intent === "publish" && profile.role !== "admin") {
    return actionError("Only an administrator can publish directly.", preservedExtra);
  }

  const status: Database["public"]["Enums"]["post_status"] =
    parsed.data.intent === "submit"
      ? "pending"
      : parsed.data.intent === "publish"
        ? "published"
        : "draft";
  const payload = {
    title: parsed.data.title,
    slug: parsed.data.slug,
    excerpt: parsed.data.excerpt,
    cover_url: parsed.data.cover_url,
    category_id: parsed.data.category_id || null,
    content_json: content as Json,
    status,
  };

  let previousSlug = "";
  let savedId = parsed.data.id;
  if (parsed.data.id) {
    const { data: previousPost, error: previousError } = await supabase
      .from("posts")
      .select("slug, author_id, author_name, status, translations")
      .eq("id", parsed.data.id)
      .maybeSingle();
    if (previousError) {
      console.error("Could not load the post before saving.", previousError);
      return actionError("Could not load this post for editing.", { id: parsed.data.id });
    }
    if (!previousPost) return actionError("This post no longer exists or you cannot edit it.");
    if (
      profile.role === "teacher" &&
      (previousPost.author_id !== user.id ||
        (previousPost.status !== "draft" && previousPost.status !== "pending"))
    ) {
      return actionError("You can only edit your own draft or pending posts.", {
        id: parsed.data.id,
      });
    }
    previousSlug = previousPost.slug;

    const { data, error } = await supabase
      .from("posts")
      .update({
        ...payload,
        translations: mergeTextTranslations(previousPost.translations, formData, [
          "title",
          "excerpt",
        ]),
        author_id: previousPost.author_id,
        author_name: previousPost.author_name,
      })
      .eq("id", parsed.data.id)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Could not update the post.", error);
      return actionError(
        mapAdminDbError(
          error,
          "Could not save your post. Check the slug is unique and try again.",
          {
            duplicateMessage: "A post with this slug already exists. Choose a different slug.",
            foreignKeyMessage: "The selected category is no longer available.",
          },
        ),
        { id: parsed.data.id },
      );
    }
    if (!data) {
      return actionError("You no longer have permission to edit this post.", {
        id: parsed.data.id,
      });
    }
    savedId = data.id;
  } else {
    const { data: created, error } = await supabase
      .from("posts")
      .insert({
        ...payload,
        translations: mergeTextTranslations({}, formData, ["title", "excerpt"]),
        author_id: user.id,
        author_name: profile.name,
      })
      .select("id")
      .single();
    if (error) {
      console.error("Could not create the post.", error);
      return actionDbError(
        error,
        "Could not save your post. Check the slug is unique and try again.",
        {
          duplicateMessage: "A post with this slug already exists. Choose a different slug.",
          foreignKeyMessage: "The selected category is no longer available.",
        },
      );
    }
    savedId = created.id;
  }

  revalidateBlog([previousSlug, parsed.data.slug]);
  return actionSuccess(status === "pending" ? "Post submitted for review." : "Post saved.", {
    id: savedId,
  });
}

export async function reviewPostAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const id = z.string().uuid().safeParse(formData.get("id"));
  const status = z.enum(["published", "rejected"]).safeParse(formData.get("status"));
  if (!id.success || !status.success) return actionError("Invalid post review request.");

  const { supabase, profile } = await requireAdminContext();
  if (profile.role !== "admin" && profile.role !== "principal") {
    return actionError("Your account cannot review posts.");
  }

  const { data, error } = await supabase
    .from("posts")
    .update({ status: status.data })
    .eq("id", id.data)
    .eq("status", "pending")
    .select("slug")
    .maybeSingle();

  if (error) {
    console.error("Could not review the post.", error);
    return actionDbError(error, "Could not update the post review status.");
  }
  if (!data) return actionError("This post is no longer pending or cannot be reviewed.");
  revalidateBlog([data.slug]);
  return actionSuccess(
    status.data === "published" ? "Post approved and published." : "Post rejected.",
  );
}
