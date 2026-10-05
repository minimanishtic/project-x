import { PRODUCT_NAME } from "@app/core/config";
import { safeNextPath } from "@/lib/routes";
import { GoogleButton } from "./google-button";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl font-semibold">Sign in to {PRODUCT_NAME}</h1>
      <p className="mt-2 text-neutral-700">We email you a link. No password needed.</p>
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
