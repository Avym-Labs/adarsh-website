"use server";

import { revalidatePath } from "next/cache";
import { actionError, actionSuccess, type AdminActionState } from "@/lib/admin/action-state";
import { requireAdminRole } from "@/lib/admin/auth";

export async function removeDemoContentAction(
  _previousState: AdminActionState,
  _formData: FormData,
): Promise<AdminActionState> {
  void _previousState;
  void _formData;
  const { supabase } = await requireAdminRole(["admin"]);
  const { error } = await supabase.rpc("remove_demo_content");
  if (error) {
    console.error("Could not remove demo content.", error);
    return actionError("Could not safely remove demo content. No demo records were removed.");
  }

  revalidatePath("/admin/demo-content");
  revalidatePath("/admin");
  for (const locale of ["en", "gu", "hi"]) {
    for (const page of ["", "/about", "/teachers", "/classes", "/blog", "/gallery", "/notices"]) {
      revalidatePath(`/${locale}${page}`);
    }
    revalidatePath(`/${locale}/blog/[slug]`, "page");
  }

  return actionSuccess(
    "Demo content was removed. Records with real content and their dependent class branches were preserved.",
  );
}
