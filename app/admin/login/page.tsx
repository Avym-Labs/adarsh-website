import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/app/admin/login/login-form";
import { createServerSupabaseClient, isSupabaseAuthConfigured } from "@/lib/supabase/server";

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default function AdminLoginPage({ searchParams }: LoginPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-muted/40 p-5">
          Loading sign-in...
        </main>
      }
    >
      <AdminLoginContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminLoginContent({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;
  const configured = isSupabaseAuthConfigured();
  if (!configured) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-muted/40 p-5">
        <section className="w-full max-w-lg rounded-2xl border border-border bg-card p-7 shadow-soft-md">
          <h1 className="text-2xl font-bold text-primary">Admin sign-in</h1>
          <p className="mt-3 leading-relaxed text-muted-foreground">
            Configure the public Supabase URL and anon key in the server environment before using
            admin authentication.
          </p>
        </section>
      </main>
    );
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError && userError.name !== "AuthSessionMissingError") {
    console.error("Could not verify an existing admin session.", userError);
  }
  if (user) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) {
      console.error("Could not verify the staff profile on the login page.", profileError);
      throw new Error("Could not verify your staff access.");
    }
    if (profile) redirect("/admin");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-5">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-soft-md sm:p-9">
        <Link
          href="/"
          className="text-sm font-semibold text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Adarsh School
        </Link>
        <h1 className="mt-5 text-3xl font-bold tracking-tight text-primary">Admin sign-in</h1>
        {user ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            This account does not have an active staff profile.
          </p>
        ) : error === "profile" || error === "role" ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            Your account does not have access to this area.
          </p>
        ) : null}
        <p className="mt-2 mb-7 text-muted-foreground">Sign in with your school staff account.</p>
        <LoginForm />
      </section>
    </main>
  );
}
