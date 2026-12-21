import { connection } from "next/server";
import { updateMessageStatusAction } from "@/app/admin/messages/actions";
import { Button } from "@/components/ui/button";
import { requireAdminRole } from "@/lib/admin/auth";

export const instant = false;

export default async function AdminMessagesPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin"]);
  const { data: messages, error } = await supabase
    .from("contact_messages")
    .select("id, name, phone, email, message, status, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Could not load contact messages.", error);
    throw new Error("Could not load contact messages.");
  }

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Contact messages</h1>
      <p className="mt-2 text-muted-foreground">
        Review enquiries submitted through the school website.
      </p>
      <div className="mt-6 space-y-4">
        {messages?.map((message) => (
          <article
            key={message.id}
            className="rounded-2xl border border-border bg-card p-5 shadow-soft-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-bold text-primary">{message.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  <a className="hover:underline" href={`mailto:${message.email}`}>
                    {message.email}
                  </a>
                  {" · "}
                  <a className="hover:underline" href={`tel:${message.phone}`}>
                    {message.phone}
                  </a>
                </p>
              </div>
              <time className="text-sm text-muted-foreground">
                {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(
                  new Date(message.created_at),
                )}
              </time>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{message.message}</p>
            <form
              action={updateMessageStatusAction}
              className="mt-4 flex flex-wrap items-center gap-2"
            >
              <input type="hidden" name="id" value={message.id} />
              <label htmlFor={`message-status-${message.id}`} className="sr-only">
                Message status
              </label>
              <select
                id={`message-status-${message.id}`}
                name="status"
                defaultValue={message.status}
                className="min-h-9 rounded-lg border border-input bg-background px-3 text-sm"
              >
                {["new", "read", "replied", "archived"].map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              <Button type="submit" size="sm" variant="outline">
                Update status
              </Button>
            </form>
          </article>
        ))}
        {!messages?.length && (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
            No contact messages yet.
          </p>
        )}
      </div>
    </div>
  );
}
