import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { StaffForm } from "@/components/admin/team/staff-form";
import { Button } from "@/components/ui/button";
import { getTeamMetricsSettings } from "@/lib/admin/team-data";
import { requireAdminRole } from "@/lib/admin/auth";
import type { StaffProfile } from "@/types";

export const instant = false;

export default async function EditTeamMemberPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!/^[\da-f-]{36}$/i.test(id)) notFound();

  const { supabase } = await requireAdminRole(["admin", "principal"]);
  const [staffResult, metrics] = await Promise.all([
    supabase.from("staff").select("*").eq("id", id).maybeSingle(),
    getTeamMetricsSettings(supabase),
  ]);
  if (staffResult.error) {
    console.error("Could not load the staff profile for editing.", staffResult.error);
    throw new Error("Could not load this staff profile.");
  }
  if (!staffResult.data) notFound();

  const staff: StaffProfile = {
    id: staffResult.data.id,
    name: staffResult.data.name,
    category: staffResult.data.category,
    subject: staffResult.data.subject ?? undefined,
    qualification: staffResult.data.qualification,
    joining_year: staffResult.data.joining_year,
    previous_experience: staffResult.data.previous_experience ?? 0,
    photo_url: staffResult.data.photo_url,
    bio: staffResult.data.bio,
    display_order: staffResult.data.display_order,
    is_active: staffResult.data.is_active,
  };

  return (
    <div className="mx-auto max-w-7xl">
      <Button asChild variant="ghost" className="mb-4">
        <Link href="/admin/team">
          <ArrowLeft aria-hidden="true" />
          Back to Our Team
        </Link>
      </Button>
      <h1 className="mb-6 text-3xl font-bold tracking-tight text-primary">Edit staff profile</h1>
      <StaffForm
        staff={staff}
        translations={staffResult.data.translations}
        currentYear={new Date().getFullYear()}
        {...metrics}
      />
    </div>
  );
}
