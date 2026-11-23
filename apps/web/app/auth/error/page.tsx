import { AuthPage } from "@/app/login/auth-page";
import { ButtonLink } from "@/components/blocks";

export default function AuthErrorPage() {
  return (
    <AuthPage title="That did not work" sub="A link from one of our emails works once and expires after an hour. Sign in, or ask for a new link to set your password.">
      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href="/login" size="lg">
          Sign in
        </ButtonLink>
        <ButtonLink href="/login/forgot" size="lg" variant="outline">
          Set a new password
        </ButtonLink>
      </div>
    </AuthPage>
  );
}
