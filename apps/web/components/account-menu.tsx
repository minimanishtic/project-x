import { signOut } from "@/app/login/actions";

/** Shows which account is signed in, and the way out. Sits at the end of a nav row. */
export function AccountMenu({ email }: { email: string | null }) {
  return (
    <div className="ml-auto flex items-center gap-3">
      {email && <span className="text-neutral-600">{email}</span>}
      <form action={signOut}>
        <button type="submit" className="underline">
          Sign out
        </button>
      </form>
    </div>
  );
}
