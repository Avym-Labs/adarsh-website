"use client";

import { useEffect, useState } from "react";

const toastMessages: Record<string, string> = {
  created: "Staff profile added.",
  updated: "Staff profile updated.",
  deleted: "Staff profile deleted.",
  "photo-cleanup": "Profile saved, but the replaced photo could not be removed.",
  "delete-cleanup": "Profile deleted, but its photo could not be removed.",
};

export function TeamToast({ kind }: { kind?: string }) {
  const message = kind ? toastMessages[kind] : undefined;
  const [prevKind, setPrevKind] = useState(kind);
  const [prevMessage, setPrevMessage] = useState(message);
  const [visible, setVisible] = useState(Boolean(message));

  if (kind !== prevKind || message !== prevMessage) {
    setPrevKind(kind);
    setPrevMessage(message);
    setVisible(Boolean(message));
  }

  useEffect(() => {
    if (!message || !visible) return;
    const timer = window.setTimeout(() => setVisible(false), 4000);
    return () => window.clearTimeout(timer);
  }, [kind, message, visible]);

  if (!message || !visible) return null;

  return (
    <p
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-border bg-card px-5 py-3 text-sm font-medium text-card-foreground shadow-soft-lg"
    >
      {message}
    </p>
  );
}
