import Link from "next/link";
import { connection } from "next/server";
import { updateMessageStatusAction } from "@/app/admin/messages/actions";
import { ActionForm } from "@/components/admin/action-form";
import { SubmitButton } from "@/components/admin/submit-button";
import { requireAdminRole } from "@/lib/admin/auth";

const messageStatuses = ["new", "read", "replied", "archived"] as const;
type MessageStatus = (typeof messageStatuses)[number];

function isMessageStatus(value: string | undefined): value is MessageStatus {
  return messageStatuses.some((status) => status === value);
}

export const instant = false;

export default async function AdminMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await connection();
  const [{ supabase }, query] = await Promise.all([requireAdminRole(["admin"]), searchParams]);
  const activeStatus = isMessageStatus(query.status) ? query.status : null;

  let messagesQuery = supabase
    .from("contact_messages")
    .select("id, name, phone, email, message, status, created_at")
    .order("created_at", { ascending: false });
  if (activeStatus) {
    messagesQuery = messagesQuery.eq("status", activeStatus);
  }

  const { data: messages, error } = await messagesQuery;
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

      <nav aria-label="Filter messages by status" className="mt-5 flex flex-wrap gap-2">
        <Link
          href="/admin/messages"
          className={`inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-medium ${
            activeStatus === null
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-foreground hover:bg-muted"
          }`}
        >
          All
        </Link>
        {messageStatuses.map((status) => (
          <Link
            key={status}
            href={`/admin/messages?status=${status}`}
            className={`inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-medium capitalize ${
              activeStatus === status
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-muted"
            }`}
          >
            {status}
          </Link>
        ))}
      </nav>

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
            <ActionForm action={updateMessageStatusAction} className="mt-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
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
                  {messageStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
                <SubmitButton size="sm" variant="outline" pendingLabel="Updating...">
                  Update status
                </SubmitButton>
              </div>
            </ActionForm>
          </article>
        ))}
        {!messages?.length && (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
            {activeStatus ? `No ${activeStatus} messages.` : "No contact messages yet."}
          </p>
        )}
      </div>
    </div>
  );
}
