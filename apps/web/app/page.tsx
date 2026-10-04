import { PRODUCT_NAME } from "@app/core/config";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="text-3xl font-semibold">{PRODUCT_NAME}</h1>
    </main>
  );
}
