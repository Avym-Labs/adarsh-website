import { connection } from "next/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TeamSettingsForm } from "@/components/admin/team/team-settings-form";
import { Button } from "@/components/ui/button";
import { getTeamMetricsSettings } from "@/lib/admin/team-data";
import { requireAdminRole } from "@/lib/admin/auth";

export const instant = false;

export default async function TeamMetricsSettingsPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin"]);
  const metrics = await getTeamMetricsSettings(supabase);

  return (
    <div className="mx-auto max-w-2xl">
      <Button asChild variant="ghost" className="mb-4">
        <Link href="/admin/team">
          <ArrowLeft aria-hidden="true" />
          Back to Our Team
        </Link>
      </Button>
      <h1 className="text-3xl font-bold tracking-tight text-primary">Team metrics settings</h1>
      <p className="mt-2 mb-7 text-muted-foreground">
        Update how the estimated students taught value is calculated.
      </p>
      <TeamSettingsForm average={metrics.avgStudentsPerYear} />
      <p className="mt-5 rounded-xl border border-border bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground">
        Students taught is estimated as years of experience multiplied by this annual average.
        Changing this value updates all teaching staff immediately. It does not affect clerical or
        helper profiles.
      </p>
    </div>
  );
}
