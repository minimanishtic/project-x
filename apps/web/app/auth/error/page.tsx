import Link from "next/link";

export default function AuthErrorPage() {
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-semibold">That did not work</h1>
      <p className="mt-3 text-neutral-700">
        A link from one of our emails works once and expires after an hour. Sign in, or ask for a new link to set your password.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/login" className="inline-block rounded bg-neutral-900 px-4 py-2 text-white">
          Sign in
        </Link>
        <Link href="/login/forgot" className="inline-block rounded border border-neutral-300 px-4 py-2">
          Set a new password
        </Link>
      </div>
    </main>
  );
}
