import { connection } from "next/server";
import Link from "next/link";
import { requireAdminRole } from "@/lib/admin/auth";
import { PostEditor } from "@/app/admin/posts/post-editor";

export const instant = false;

export default async function NewPostPage() {
  await connection();
  const { supabase, profile } = await requireAdminRole(["admin", "teacher"]);
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name")
    .eq("is_active", true)
    .order("display_order");
  if (error) {
    console.error("Could not load post categories.", error);
    throw new Error("Could not load post categories.");
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/posts" className="text-sm font-semibold text-secondary hover:underline">
        ← Blog posts
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-primary">Create a post</h1>
      <p className="mt-2 mb-7 text-muted-foreground">
        {profile.role === "teacher"
          ? "Save a draft or submit it to the principal for review."
          : "Create and publish a school story."}
      </p>
      <PostEditor categories={categories ?? []} canPublish={profile.role === "admin"} />
    </div>
  );
}
