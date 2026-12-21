import { connection } from "next/server";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { reviewPostAction } from "@/app/admin/posts/actions";
import { ActionForm } from "@/components/admin/action-form";
import { SubmitButton } from "@/components/admin/submit-button";
import { Button } from "@/components/ui/button";
import { requireAdminRole } from "@/lib/admin/auth";
import type { Database } from "@/types/database";

type PostStatus = Database["public"]["Enums"]["post_status"];
type PostsPageProps = {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
};

const pageSize = 10;

export const instant = false;

export default async function AdminPostsPage({ searchParams }: PostsPageProps) {
  await connection();
  const context = await requireAdminRole(["admin", "principal", "teacher"]);
  const params = await searchParams;
  const query = params.q?.trim().slice(0, 100) ?? "";
  const allowedStatuses: PostStatus[] = ["draft", "pending", "published", "rejected"];
  const status = allowedStatuses.includes(params.status as PostStatus)
    ? (params.status as PostStatus)
    : undefined;
  const requestedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1;
  const offset = (page - 1) * pageSize;

  let postsQuery = context.supabase
    .from("posts")
    .select("id, title, slug, status, author_id, author_name, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + pageSize - 1);
  if (query) {
    const escapedQuery = query.replace(/[\\%_]/g, "\\$&");
    postsQuery = postsQuery.ilike("title", `%${escapedQuery}%`);
  }
  if (status) postsQuery = postsQuery.eq("status", status);

  const { data: posts, count, error } = await postsQuery;
  if (error) {
    console.error("Could not load admin posts.", error);
    throw new Error("Could not load posts.");
  }
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / pageSize));
  const canReview = context.profile.role === "admin" || context.profile.role === "principal";
  const canCreate = context.profile.role === "admin" || context.profile.role === "teacher";

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-secondary">Publishing</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-primary">Blog posts</h1>
          <p className="mt-2 text-muted-foreground">Draft, review, and publish school stories.</p>
        </div>
        {canCreate && (
          <Button asChild>
            <Link href="/admin/posts/new">
              <Plus aria-hidden="true" />
              New post
            </Link>
          </Button>
        )}
      </div>

      <form className="mt-7 flex flex-wrap gap-3" action="/admin/posts">
        <label className="relative min-w-56 flex-1">
          <span className="sr-only">Search post titles</span>
          <Search
            aria-hidden="true"
            className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            name="q"
            defaultValue={query}
            placeholder="Search post titles"
            className="min-h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3"
          />
        </label>
        <select
          name="status"
          defaultValue={status ?? ""}
          aria-label="Filter by status"
          className="min-h-10 rounded-lg border border-input bg-background px-3"
        >
          <option value="">All statuses</option>
          {allowedStatuses.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <div className="mt-5 overflow-x-auto rounded-2xl border border-border bg-card shadow-soft-sm">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-semibold">Title</th>
              <th className="px-4 py-3 font-semibold">Author</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Created</th>
              <th className="px-4 py-3 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {posts?.map((post) => (
              <tr key={post.id}>
                <td className="px-4 py-4">
                  <p className="font-semibold text-foreground">{post.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">/{post.slug}</p>
                </td>
                <td className="px-4 py-4 text-muted-foreground">{post.author_name ?? "—"}</td>
                <td className="px-4 py-4">
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium capitalize">
                    {post.status}
                  </span>
                </td>
                <td className="px-4 py-4 text-muted-foreground">
                  {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
                    new Date(post.created_at),
                  )}
                </td>
                <td className="px-4 py-4">
                  <div className="flex flex-wrap gap-2">
                    {(context.profile.role === "admin" ||
                      (context.profile.role === "teacher" &&
                        post.author_id === context.user.id &&
                        (post.status === "draft" || post.status === "pending"))) && (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/admin/posts/${post.id}/edit`}>Edit</Link>
                      </Button>
                    )}
                    {canReview && post.status === "pending" && (
                      <>
                        <ActionForm action={reviewPostAction} className="inline-flex flex-col gap-1">
                          <input type="hidden" name="id" value={post.id} />
                          <input type="hidden" name="status" value="published" />
                          <SubmitButton size="sm" variant="secondary" pendingLabel="Approving...">
                            Approve
                          </SubmitButton>
                        </ActionForm>
                        <ActionForm action={reviewPostAction} className="inline-flex flex-col gap-1">
                          <input type="hidden" name="id" value={post.id} />
                          <input type="hidden" name="status" value="rejected" />
                          <SubmitButton size="sm" variant="destructive" pendingLabel="Rejecting...">
                            Reject
                          </SubmitButton>
                        </ActionForm>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!posts?.length && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                  No posts match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Page {Math.min(page, totalPages)} of {totalPages} · {count ?? 0} posts
        </span>
        <div className="flex gap-2">
          {page > 1 && (
            <Button asChild size="sm" variant="outline">
              <Link
                href={`/admin/posts?q=${encodeURIComponent(query)}&status=${status ?? ""}&page=${page - 1}`}
              >
                Previous
              </Link>
            </Button>
          )}
          {page < totalPages && (
            <Button asChild size="sm" variant="outline">
              <Link
                href={`/admin/posts?q=${encodeURIComponent(query)}&status=${status ?? ""}&page=${page + 1}`}
              >
                Next
              </Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
