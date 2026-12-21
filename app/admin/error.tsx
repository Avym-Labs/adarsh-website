"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function AdminErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Admin route error boundary:", error);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-background px-5 py-20">
      <section className="max-w-xl text-center">
        <h1 className="text-3xl font-bold tracking-tight text-primary">Something went wrong</h1>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          We couldn’t complete this admin request. Please try again or return to the admin
          dashboard.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-6 font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            Try again
          </button>
          <Link
            href="/admin"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-border px-6 font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            Admin dashboard
          </Link>
        </div>
      </section>
    </main>
  );
}
