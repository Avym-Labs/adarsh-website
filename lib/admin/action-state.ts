export type AdminActionState = {
  error?: string;
  success?: string;
  nonce?: number;
  id?: string;
};

export type AdminDbErrorOptions = {
  duplicateMessage?: string;
  foreignKeyMessage?: string;
  checkMessage?: string;
};

let lastActionNonce = 0;

function nextActionNonce(): number {
  const now = Date.now() * 1000;
  lastActionNonce = now > lastActionNonce ? now : lastActionNonce + 1;
  return lastActionNonce;
}

export function actionError(
  message: string,
  extra?: Omit<AdminActionState, "error" | "success" | "nonce">,
): AdminActionState {
  return {
    ...extra,
    error: message,
    nonce: nextActionNonce(),
  };
}

export function actionSuccess(
  message: string,
  extra?: Omit<AdminActionState, "error" | "success" | "nonce">,
): AdminActionState {
  return {
    ...extra,
    success: message,
    nonce: nextActionNonce(),
  };
}

export function mapAdminDbError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string,
  options?: AdminDbErrorOptions,
): string {
  switch (error?.code) {
    case "23505":
      return options?.duplicateMessage ?? "A record with these details already exists.";
    case "23503":
      return (
        options?.foreignKeyMessage ??
        "This record is linked to other items or references a missing item."
      );
    case "23514":
      return options?.checkMessage ?? "One or more values do not meet the required constraints.";
    default:
      return fallback;
  }
}

export function actionDbError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string,
  options?: AdminDbErrorOptions,
): AdminActionState {
  return actionError(mapAdminDbError(error, fallback, options));
}
