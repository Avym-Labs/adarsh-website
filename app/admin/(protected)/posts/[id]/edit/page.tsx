import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostEditor } from "@/app/admin/posts/post-editor";
import { requireAdminRole } from "@/lib/admin/auth";

type EditPostPageProps = {
  params: Promise<{ id: string }>;
};

export const instant = false;

export default async function EditPostPage({ params }: EditPostPageProps) {
  await connection();
  const { id } = await params;
  if (!/^[\da-f-]{36}$/i.test(id)) notFound();
  const { supabase, profile, user } = await requireAdminRole(["admin", "teacher"]);
  const { data: post, error: postError } = await supabase
    .from("posts")
    .select(
      "id, title, slug, excerpt, cover_url, category_id, content_json, author_id, status, translations",
    )
    .eq("id", id)
    .maybeSingle();
  if (postError) {
    console.error("Could not load the post editor.", postError);
    throw new Error("Could not load this post.");
  }
  if (
    !post ||
    (profile.role === "teacher" &&
      (post.author_id !== user.id || (post.status !== "draft" && post.status !== "pending")))
  ) {
    notFound();
  }

  const { data: categories, error: categoryError } = await supabase
    .from("categories")
    .select("id, name")
    .eq("is_active", true)
    .order("display_order");
  if (categoryError) {
    console.error("Could not load post categories.", categoryError);
    throw new Error("Could not load post categories.");
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/posts" className="text-sm font-semibold text-secondary hover:underline">
        ← Blog posts
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-primary">Edit post</h1>
      <p className="mt-2 mb-7 text-muted-foreground">
        Update the content, then save or send it for review.
      </p>
      <PostEditor post={post} categories={categories ?? []} canPublish={profile.role === "admin"} />
    </div>
  );
}
