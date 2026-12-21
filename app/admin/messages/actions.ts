"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  actionDbError,
  actionError,
  actionSuccess,
  type AdminActionState,
} from "@/lib/admin/action-state";
import { requireAdminRole } from "@/lib/admin/auth";

export async function updateMessageStatusAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const { supabase } = await requireAdminRole(["admin"]);

  const parsed = z
    .object({
      id: z.string().uuid(),
      status: z.enum(["new", "read", "replied", "archived"]),
    })
    .safeParse({
      id: formData.get("id"),
      status: formData.get("status"),
    });
  if (!parsed.success) {
    return actionError("Invalid contact message update.");
  }

  const { data, error } = await supabase
    .from("contact_messages")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Could not update contact message status.", error);
    return actionDbError(error, "Could not update this message.");
  }
  if (!data) {
    return actionError("This message no longer exists.");
  }

  revalidatePath("/admin/messages");
  revalidatePath("/admin");
  return actionSuccess(`Marked as ${parsed.data.status}.`);
}
