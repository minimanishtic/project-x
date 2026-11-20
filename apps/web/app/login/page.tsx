import Link from "next/link";
import { PRODUCT_NAME } from "@app/core/config";
import { getUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/routes";
import { signOut } from "./actions";
import { GoogleButton } from "./google-button";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getUser();
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl font-semibold">Sign in to {PRODUCT_NAME}</h1>
      <p className="mt-2 text-neutral-700">We email you a link. No password needed.</p>
      {user && (
        <div className="mt-6 rounded border border-neutral-200 bg-neutral-50 p-3 text-sm">
          <p>
            You are signed in as <span className="font-medium">{user.email ?? "this account"}</span>.
          </p>
          <div className="mt-2 flex items-center gap-4">
            <Link href={safeNextPath(next)} className="underline">
              Continue
            </Link>
            <form action={signOut}>
              <button type="submit" className="underline">
                Sign out
              </button>
            </form>
          </div>
          <p className="mt-2 text-neutral-700">To use a different account, ask for a link to that address below.</p>
        </div>
      )}
      <div className="mt-8 space-y-4">
        {process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === "true" && (
          <>
            <GoogleButton next={safeNextPath(next)} />
            <p className="text-center text-xs text-neutral-500">or</p>
          </>
        )}
        <LoginForm next={safeNextPath(next)} />
      </div>
    </main>
  );
}
