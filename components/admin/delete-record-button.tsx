"use client";

import { SubmitButton } from "@/components/admin/submit-button";

export function DeleteRecordButton({ label }: { label: string }) {
  return (
    <SubmitButton
      size="sm"
      variant="destructive"
      pendingLabel="Deleting..."
      onClick={(event) => {
        if (!window.confirm(`Delete ${label}? This action cannot be undone.`)) {
          event.preventDefault();
        }
      }}
    >
      Delete
    </SubmitButton>
  );
}
