"use client";

import { useActionState, useState, useTransition, type FormEvent } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import type { JSONContent } from "@tiptap/core";
import { Button } from "@/components/ui/button";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { PostContent } from "@/components/sections/post-content";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import type { Json } from "@/types/database";
import { savePostAction, type PostActionState } from "./actions";

type CategoryOption = { id: string; name: string };
type EditablePost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  cover_url: string;
  category_id: string | null;
  content_json: Json;
  translations: Json;
};

const emptyDocument: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
const initialState: PostActionState = {};

export function PostEditor({
  post,
  categories,
  canPublish,
}: {
  post?: EditablePost;
  categories: CategoryOption[];
  canPublish: boolean;
}) {
  const [state, formAction, isActionPending] = useActionState(savePostAction, initialState);
  const [isTransitionPending, startTransition] = useTransition();
  const [createdPostId, setCreatedPostId] = useState<string | undefined>(post?.id);
  const [coverUrl, setCoverUrl] = useState(post?.cover_url ?? "");
  const [preview, setPreview] = useState(false);
  const [contentJson, setContentJson] = useState(
    JSON.stringify((post?.content_json as JSONContent | undefined) ?? emptyDocument),
  );
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);

  if (state.id && state.id !== createdPostId) {
    setCreatedPostId(state.id);
  }

  const isPending = isActionPending || isTransitionPending;
  const postId = post?.id ?? state.id ?? createdPostId;
  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false, protocols: ["http", "https", "mailto"] }),
    ],
    content: (post?.content_json as JSONContent | undefined) ?? emptyDocument,
    immediatelyRender: false,
    onUpdate({ editor: currentEditor }) {
      setContentJson(JSON.stringify(currentEditor.getJSON()));
    },
    editorProps: {
      attributes: {
        class:
          "prose prose-sm min-h-64 max-w-none px-4 py-3 outline-none prose-headings:text-primary prose-a:text-secondary",
      },
    },
  });

  async function uploadCover(file: File | undefined) {
    setUploadError("");
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
      setUploadError("Choose a JPEG, PNG, WebP, or AVIF image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError("Image must be 10 MB or smaller.");
      return;
    }

    setUploading(true);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image compression is unavailable in this browser.");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();

      const compressed = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("Could not compress the image."))),
          "image/webp",
          0.82,
        );
      });
      if (compressed.size > 4 * 1024 * 1024) {
        throw new Error("Compressed image must be 4 MB or smaller.");
      }

      const supabase = createBrowserSupabaseClient();
      const path = `posts/${crypto.randomUUID()}.webp`;
      const { error } = await supabase.storage
        .from("school-media")
        .upload(path, compressed, { contentType: "image/webp", cacheControl: "3600" });
      if (error) throw new Error(error.message);
      setCoverUrl(supabase.storage.from("school-media").getPublicUrl(path).data.publicUrl);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The image could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || uploading) return;

    const formData = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (
      (submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement) &&
      submitter.name
    ) {
      formData.set(submitter.name, submitter.value);
    }

    startTransition(() => {
      formAction(formData);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {postId && <input type="hidden" name="id" value={postId} />}
      <input type="hidden" name="content_json" value={contentJson} />
      <input type="hidden" name="cover_url" value={coverUrl} />
      <input type="hidden" name="media_uploading" value={uploading ? "true" : "false"} />

      <div className="grid gap-5 lg:grid-cols-2">
        <TranslationTabs
          fields={[
            { key: "title", label: "Title", required: true, minLength: 3, maxLength: 180 },
            { key: "excerpt", label: "Excerpt", multiline: true, maxLength: 500 },
          ]}
          englishValues={{ title: post?.title ?? "", excerpt: post?.excerpt ?? "" }}
          translations={post?.translations}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <label htmlFor="post-slug" className="text-sm font-semibold">
            URL slug
          </label>
          <input
            id="post-slug"
            name="slug"
            required
            minLength={3}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            maxLength={180}
            defaultValue={post?.slug ?? ""}
            placeholder="school-achievement"
            className="mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3"
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <label htmlFor="post-category" className="text-sm font-semibold">
            Category
          </label>
          <select
            id="post-category"
            name="category_id"
            defaultValue={post?.category_id ?? ""}
            className="mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3"
          >
            <option value="">Uncategorized</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="cover-image" className="text-sm font-semibold">
          Cover image
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <input
            id="cover-image"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void uploadCover(file);
            }}
            className="max-w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2"
          />
          {uploading && (
            <span className="text-sm text-muted-foreground">Compressing and uploading...</span>
          )}
        </div>
        {coverUrl && (
          <div className="mt-3 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt="Post cover preview"
              className="h-20 w-32 rounded-lg object-cover"
            />
            <Button type="button" variant="outline" size="sm" onClick={() => setCoverUrl("")}>
              Remove image
            </Button>
          </div>
        )}
        {uploadError && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {uploadError}
          </p>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold">Post content</p>
          <Button type="button" size="sm" variant="outline" onClick={() => setPreview(!preview)}>
            {preview ? "Continue editing" : "Preview"}
          </Button>
        </div>
        <div className="overflow-hidden rounded-xl border border-input bg-background">
          {preview ? (
            <article className="space-y-5 p-5">
              {coverUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={coverUrl} alt="" className="max-h-80 w-full rounded-xl object-cover" />
              )}
              <PostContent content={JSON.parse(contentJson)} />
            </article>
          ) : (
            <>
              {editor && (
                <div className="flex flex-wrap gap-1 border-b border-border p-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => editor.chain().focus().toggleBold().run()}
                  >
                    Bold
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                  >
                    Italic
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                  >
                    Heading
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => editor.chain().focus().toggleBulletList().run()}
                  >
                    Bullet list
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => editor.chain().focus().toggleOrderedList().run()}
                  >
                    Numbered list
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => editor.chain().focus().toggleBlockquote().run()}
                  >
                    Quote
                  </Button>
                </div>
              )}
              <EditorContent editor={editor} />
            </>
          )}
        </div>
      </div>

      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-sm text-green-700">
          {state.success}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          name="intent"
          value="draft"
          variant="outline"
          disabled={isPending || uploading}
        >
          Save draft
        </Button>
        <Button
          type="submit"
          name="intent"
          value="submit"
          variant="secondary"
          disabled={isPending || uploading}
        >
          Submit for review
        </Button>
        {canPublish && (
          <Button type="submit" name="intent" value="publish" disabled={isPending || uploading}>
            Publish
          </Button>
        )}
        {isPending && (
          <span role="status" className="self-center text-sm text-muted-foreground">
            Saving...
          </span>
        )}
      </div>
    </form>
  );
}
