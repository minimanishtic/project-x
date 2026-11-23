import { AuthPage } from "@/app/login/auth-page";
import { ButtonLink } from "@/components/blocks";

export default function NotFound() {
  return (
    <AuthPage title="This page does not exist" sub="The address may be mistyped, or the page may have moved.">
      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href="/app" size="lg">
          Go to your dashboard
        </ButtonLink>
        <ButtonLink href="/" size="lg" variant="outline">
          Home
        </ButtonLink>
      </div>
    </AuthPage>
  );
}
