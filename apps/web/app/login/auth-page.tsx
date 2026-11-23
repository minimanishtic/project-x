import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/auth";
import { signOut } from "./actions";
import { GoogleButton } from "./google-button";

/** The frame shared by the sign-in, new-account and password pages: the mark, a title, a line under it, then the form. */
export function AuthPage({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="px-4 py-5 sm:px-6">
        <Wordmark />
      </header>
      <main className="mx-auto w-full max-w-sm flex-1 px-4 pt-8 pb-24 sm:pt-16">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-2 leading-relaxed text-muted-foreground">{sub}</p>}
        {children}
      </main>
    </div>
  );
}

/** Says which account this browser is signed in to, with the way on and the way out. Nothing when signed out. */
export async function SignedInNotice({ next }: { next: string }) {
  const user = await getUser();
  if (!user) return null;
  return (
    <div className="mt-6 rounded-xl border border-border bg-card p-4 text-sm shadow-xs">
      <p>
        You are signed in as <span className="font-medium">{user.email ?? "this account"}</span>.
      </p>
      <div className="mt-3 flex items-center gap-2">
        <Link href={next} className="link">
          Continue
        </Link>
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm">
            Sign out
          </Button>
        </form>
      </div>
      <p className="mt-3 text-muted-foreground">To use a different account, sign in with it below.</p>
    </div>
  );
}

/** "Continue with Google", then "or". Shown only when Google sign-in is switched on for this site (D239). */
export function GoogleChoice({ next }: { next: string }) {
  if (process.env.NEXT_PUBLIC_GOOGLE_SIGNIN !== "true") return null;
  return (
    <>
      <GoogleButton next={next} />
      <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
    </>
  );
}
