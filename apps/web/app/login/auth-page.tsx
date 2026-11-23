import Link from "next/link";
import type { ReactNode } from "react";
import { getUser } from "@/lib/auth";
import { signOut } from "./actions";
import { GoogleButton } from "./google-button";

/** The frame shared by the sign-in, new-account and password pages: a title, a line under it, then the form. */
export function AuthPage({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {sub && <p className="mt-2 text-neutral-700">{sub}</p>}
      {children}
    </main>
  );
}

/** Says which account this browser is signed in to, with the way on and the way out. Nothing when signed out. */
export async function SignedInNotice({ next }: { next: string }) {
  const user = await getUser();
  if (!user) return null;
  return (
    <div className="mt-6 rounded border border-neutral-200 bg-neutral-50 p-3 text-sm">
      <p>
        You are signed in as <span className="font-medium">{user.email ?? "this account"}</span>.
      </p>
      <div className="mt-2 flex items-center gap-4">
        <Link href={next} className="underline">
          Continue
        </Link>
        <form action={signOut}>
          <button type="submit" className="underline">
            Sign out
          </button>
        </form>
      </div>
      <p className="mt-2 text-neutral-700">To use a different account, sign in with it below.</p>
    </div>
  );
}

/** "Continue with Google", then "or". Shown only when Google sign-in is switched on for this site (D239). */
export function GoogleChoice({ next }: { next: string }) {
  if (process.env.NEXT_PUBLIC_GOOGLE_SIGNIN !== "true") return null;
  return (
    <>
      <GoogleButton next={next} />
      <p className="text-center text-xs text-neutral-500">or</p>
    </>
  );
}
