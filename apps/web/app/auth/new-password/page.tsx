import { redirect } from "next/navigation";
import { AuthPage } from "@/app/login/auth-page";
import { getUser } from "@/lib/auth";
import { NewPasswordForm } from "./new-password-form";

/**
 * Where the link in the "set a new password" email lands, already signed in by /auth/callback. Without a session
 * there is nothing to set a password on, so the visitor is sent to ask for a link.
 */
export default async function NewPasswordPage() {
  const user = await getUser();
  if (!user) redirect("/login/forgot");
  return (
    <AuthPage title="Choose a new password" sub={user.email ? `For ${user.email}.` : undefined}>
      <NewPasswordForm />
    </AuthPage>
  );
}
