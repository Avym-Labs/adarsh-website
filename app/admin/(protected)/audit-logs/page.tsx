import { connection } from "next/server";
import { requireAdminRole } from "@/lib/admin/auth";

export const instant = false;

export default async function AdminAuditLogsPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin"]);
  const { data: logs, error } = await supabase
    .from("audit_logs")
    .select("id, actor_id, action, table_name, record_id, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("Could not load the audit log.", error);
    throw new Error("Could not load the audit log.");
  }

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Audit log</h1>
      <p className="mt-2 text-muted-foreground">
        Latest 100 database changes recorded by audit triggers.
      </p>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-card shadow-soft-sm">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Action</th>
              <th className="px-4 py-3 font-semibold">Table</th>
              <th className="px-4 py-3 font-semibold">Record</th>
              <th className="px-4 py-3 font-semibold">Actor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {logs?.map((log) => (
              <tr key={log.id}>
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                  {new Intl.DateTimeFormat("en", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(log.created_at))}
                </td>
                <td className="px-4 py-3 font-semibold">{log.action}</td>
                <td className="px-4 py-3">{log.table_name}</td>
                <td className="max-w-52 truncate px-4 py-3 font-mono text-xs">{log.record_id}</td>
                <td className="max-w-52 truncate px-4 py-3 font-mono text-xs">
                  {log.actor_id ?? "System"}
                </td>
              </tr>
            ))}
            {!logs?.length && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                  No changes have been recorded.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
