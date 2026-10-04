import { PRODUCT_NAME } from "@app/core/config";
import { safeNextPath } from "@/lib/routes";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl font-semibold">Sign in to {PRODUCT_NAME}</h1>
      <p className="mt-2 text-neutral-700">We email you a link. No password needed.</p>
      <div className="mt-8">
        <LoginForm next={safeNextPath(next)} />
      </div>
    </main>
  );
}
