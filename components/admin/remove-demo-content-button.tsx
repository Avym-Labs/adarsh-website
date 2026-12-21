"use client";

import { removeDemoContentAction } from "@/app/admin/demo-content/actions";
import { ActionForm } from "@/components/admin/action-form";
import { SubmitButton } from "@/components/admin/submit-button";

export function RemoveDemoContentButton() {
  return (
    <ActionForm action={removeDemoContentAction} className="space-y-3">
      <SubmitButton
        variant="destructive"
        pendingLabel="Removing demo content..."
        onClick={(event) => {
          if (
            !window.confirm(
              "Permanently remove all remaining demo records and sample site settings? This cannot be undone.",
            )
          ) {
            event.preventDefault();
          }
        }}
      >
        Remove all demo content
      </SubmitButton>
    </ActionForm>
  );
}
