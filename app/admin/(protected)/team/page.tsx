import Link from "next/link";
import { connection } from "next/server";
import { Plus, Settings2 } from "lucide-react";
import { StaffTable } from "@/components/admin/team/staff-table";
import { TeamToast } from "@/components/admin/team/team-toast";
import { Button } from "@/components/ui/button";
import { getTeamMetricsSettings } from "@/lib/admin/team-data";
import { requireAdminRole } from "@/lib/admin/auth";
import { addStaffMetrics } from "@/lib/staff";
import type { StaffProfile } from "@/types";

type TeamPageProps = {
  searchParams: Promise<{ toast?: string }>;
};

export const instant = false;

export default async function AdminTeamPage({ searchParams }: TeamPageProps) {
  await connection();
  const { supabase, profile } = await requireAdminRole(["admin", "principal"]);
  const [staffResult, metrics] = await Promise.all([
    supabase.from("staff").select("*").order("category").order("display_order").order("name"),
    getTeamMetricsSettings(supabase),
  ]);
  if (staffResult.error) {
    console.error("Could not load the team roster.", staffResult.error);
    throw new Error("Could not load the team roster.");
  }

  const now = new Date();
  const staff = (staffResult.data ?? []).map((row) =>
    addStaffMetrics(
      {
        id: row.id,
        name: row.name,
        category: row.category,
        subject: row.subject ?? undefined,
        qualification: row.qualification,
        joining_year: row.joining_year,
        previous_experience: row.previous_experience ?? 0,
        photo_url: row.photo_url,
        bio: row.bio,
        display_order: row.display_order,
        is_active: row.is_active,
      } satisfies StaffProfile,
      metrics.avgStudentsPerYear,
      now,
      metrics.teachingCategories,
    ),
  );
  const { toast } = await searchParams;

  return (
    <div className="mx-auto max-w-7xl">
      <TeamToast kind={toast} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-secondary">
            {profile.role} workspace
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-primary">Our Team</h1>
          <p className="mt-2 text-muted-foreground">
            Manage staff profiles, public visibility, and category order.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {profile.role === "admin" && (
            <Button asChild variant="outline">
              <Link href="/admin/team/settings">
                <Settings2 aria-hidden="true" />
                Metrics settings
              </Link>
            </Button>
          )}
          <Button asChild>
            <Link href="/admin/team/new">
              <Plus aria-hidden="true" />
              Add Staff
            </Link>
          </Button>
        </div>
      </div>

      <StaffTable staff={staff} />
    </div>
  );
}
