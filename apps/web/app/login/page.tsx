import Link from "next/link";
import { PRODUCT_NAME } from "@app/core/config";
import { safeNextPath } from "@/lib/routes";
import { AuthPage, GoogleChoice, SignedInNotice } from "./auth-page";
import { PasswordForm } from "./password-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next);
  return (
    <AuthPage title={`Sign in to ${PRODUCT_NAME}`}>
      <SignedInNotice next={next} />
      <div className="mt-8 space-y-4">
        <GoogleChoice next={next} />
        <PasswordForm mode="sign_in" next={next} />
      </div>
      <p className="mt-8 text-sm text-muted-foreground">
        New here?{" "}
        <Link className="link" href={`/signup?next=${encodeURIComponent(next)}`}>
          Create an account
        </Link>
      </p>
    </AuthPage>
  );
}
