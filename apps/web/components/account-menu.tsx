import { signOut } from "@/app/login/actions";

/** Shows which account is signed in, and the way out. Sits at the end of a nav row. */
export function AccountMenu({ email }: { email: string | null }) {
  return (
    <div className="ml-auto flex min-w-0 items-center gap-3">
      {email && (
        <span className="truncate text-muted-foreground" title={email}>
          {email}
        </span>
      )}
      <form action={signOut} className="shrink-0">
        <button type="submit" className="whitespace-nowrap underline underline-offset-2">
          Sign out
        </button>
      </form>
    </div>
  );
}
