import { connection } from "next/server";
import { RemoveDemoContentButton } from "@/components/admin/remove-demo-content-button";
import { requireAdminRole } from "@/lib/admin/auth";

const demoTables = [
  { key: "staff", label: "Staff profiles" },
  { key: "classes", label: "Classes" },
  { key: "streams", label: "Streams" },
  { key: "subjects", label: "Subjects" },
  { key: "categories", label: "Blog categories" },
  { key: "posts", label: "Blog posts" },
  { key: "notices", label: "Notices" },
  { key: "events", label: "Events and activities" },
  { key: "gallery_albums", label: "Gallery albums" },
  { key: "gallery_images", label: "Gallery images" },
  { key: "testimonials", label: "Testimonials" },
  { key: "alumni", label: "Alumni profiles" },
  { key: "site_settings", label: "Sample site settings" },
] as const;

export const instant = false;

export default async function DemoContentPage({
  searchParams,
}: {
  searchParams: Promise<{ removed?: string }>;
}) {
  await connection();
  const [{ supabase }, query] = await Promise.all([requireAdminRole(["admin"]), searchParams]);
  const results = await Promise.all([
    supabase.from("staff").select("id", { count: "exact", head: true }).eq("is_demo", true),
    supabase.from("classes").select("id", { count: "exact", head: true }).eq("is_demo", true),
    supabase.from("streams").select("id", { count: "exact", head: true }).eq("is_demo", true),
    supabase.from("subjects").select("id", { count: "exact", head: true }).eq("is_demo", true),
    supabase.from("categories").select("id", { count: "exact", head: true }).eq("is_demo", true),
    supabase.from("posts").select("id", { count: "exact", head: true }).eq("is_demo", true),
    supabase.from("notices").select("id", { count: "exact", head: true }).eq("is_demo", true),
    supabase.from("events").select("id", { count: "exact", head: true }).eq("is_demo", true),
    supabase
      .from("gallery_albums")
      .select("id", { count: "exact", head: true })
      .eq("is_demo", true),
    supabase
      .from("gallery_images")
      .select("id", { count: "exact", head: true })
      .eq("is_demo", true),
    supabase.from("testimonials").select("id", { count: "exact", head: true }).eq("is_demo", true),
    supabase.from("alumni").select("id", { count: "exact", head: true }).eq("is_demo", true),
    supabase.from("site_settings").select("id", { count: "exact", head: true }).eq("is_demo", true),
  ]);
  const failedResult = results.find((result) => result.error);
  if (failedResult?.error) {
    console.error("Could not load demo content counts.", failedResult.error);
    throw new Error("Could not load demo content counts.");
  }
  const total = results.reduce((sum, result) => sum + (result.count ?? 0), 0);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Demo content</h1>
      <p className="mt-2 text-muted-foreground">
        Review sample records before replacing them with your school’s real content.
      </p>
      {query.removed === "1" && (
        <p role="status" className="mt-5 rounded-xl border border-border bg-card p-4 text-sm">
          Demo content was removed. Records with real content and their dependent class branches
          were preserved.
        </p>
      )}
      <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft-sm sm:p-7">
        <h2 className="text-lg font-bold text-primary">Remaining demo records</h2>
        <ul className="mt-4 divide-y divide-border">
          {demoTables.map((table, index) => (
            <li key={table.key} className="flex items-center justify-between gap-4 py-3 text-sm">
              <span>{table.label}</span>
              <span className="font-semibold tabular-nums">{results[index].count ?? 0}</span>
            </li>
          ))}
          <li className="flex items-center justify-between gap-4 py-3 text-sm font-bold">
            <span>Total</span>
            <span className="tabular-nums">{total}</span>
          </li>
        </ul>
        <div className="mt-6 border-t border-border pt-5">
          <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
            Editing or reordering a sample record automatically marks it as real content so it is
            kept. Removal runs as one database transaction; user-created records and parent nodes
            needed by them are preserved.
          </p>
          <RemoveDemoContentButton />
        </div>
      </section>
    </div>
  );
}
