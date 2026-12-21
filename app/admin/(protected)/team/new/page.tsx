import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { StaffForm } from "@/components/admin/team/staff-form";
import { Button } from "@/components/ui/button";
import { getTeamMetricsSettings } from "@/lib/admin/team-data";
import { requireAdminRole } from "@/lib/admin/auth";

export const instant = false;

export default async function NewTeamMemberPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin", "principal"]);
  const metrics = await getTeamMetricsSettings(supabase);

  return (
    <div className="mx-auto max-w-7xl">
      <Button asChild variant="ghost" className="mb-4">
        <Link href="/admin/team">
          <ArrowLeft aria-hidden="true" />
          Back to Our Team
        </Link>
      </Button>
      <h1 className="mb-6 text-3xl font-bold tracking-tight text-primary">Add Staff</h1>
      <StaffForm currentYear={new Date().getFullYear()} {...metrics} />
    </div>
  );
}
