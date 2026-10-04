import Link from "next/link";

export default function AuthErrorPage() {
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-semibold">That sign-in link did not work</h1>
      <p className="mt-3 text-neutral-700">Links expire after one use or after a while. Ask for a new one.</p>
      <Link href="/login" className="mt-6 inline-block rounded bg-neutral-900 px-4 py-2 text-white">
        Get a new link
      </Link>
    </main>
  );
}
