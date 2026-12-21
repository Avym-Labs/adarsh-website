"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { useActionFormContext } from "@/components/admin/action-form";
import { Button } from "@/components/ui/button";

export type SubmitButtonProps = Omit<ComponentProps<typeof Button>, "type"> & {
  pendingLabel?: string;
  uploadingLabel?: string;
};

export function SubmitButton({
  pendingLabel = "Saving...",
  uploadingLabel = "Uploading...",
  disabled,
  children,
  ...props
}: SubmitButtonProps) {
  const formContext = useActionFormContext();
  const { pending: formStatusPending } = useFormStatus();
  const isPending = formContext ? formContext.isPending : formStatusPending;
  const isUploading = formContext ? formContext.uploading : false;
  const isBusy = isPending || isUploading;

  return (
    <Button
      type="submit"
      disabled={Boolean(disabled) || isBusy}
      aria-busy={isBusy || undefined}
      {...props}
    >
      {isUploading ? uploadingLabel : isPending ? pendingLabel : children}
    </Button>
  );
}
