import Link from "next/link";
import { safeNextPath } from "@/lib/routes";
import { AuthPage, GoogleChoice, SignedInNotice } from "../login/auth-page";
import { PasswordForm } from "../login/password-form";

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next);
  return (
    <AuthPage title="Create your account">
      <SignedInNotice next={next} />
      <div className="mt-8 space-y-4">
        <GoogleChoice next={next} />
        <PasswordForm mode="sign_up" next={next} />
      </div>
      <p className="mt-8 text-sm text-neutral-700">
        Already have an account?{" "}
        <Link className="underline" href={`/login?next=${encodeURIComponent(next)}`}>
          Sign in
        </Link>
      </p>
    </AuthPage>
  );
}
