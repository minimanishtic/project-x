import Link from "next/link";
import { AuthPage } from "../auth-page";
import { ForgotForm } from "./forgot-form";

export default function ForgotPasswordPage() {
  return (
    <AuthPage title="Set a new password" sub="Enter the email of your account. We send a link that lets you choose a new password.">
      <ForgotForm />
      <p className="mt-8 text-sm text-neutral-700">
        Remembered it?{" "}
        <Link className="underline" href="/login">
          Sign in
        </Link>
      </p>
    </AuthPage>
  );
}
