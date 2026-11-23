import Link from "next/link";
import { Target } from "lucide-react";
import { PRODUCT_NAME } from "@app/core/config";
import { cn } from "@/lib/utils";

/** The product's mark and working name. One place to change when the brand is decided (D229). */
export function Wordmark({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex shrink-0 items-center gap-2 font-semibold tracking-tight whitespace-nowrap text-foreground", className)}>
      <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground" aria-hidden>
        <Target className="size-4" />
      </span>
      {PRODUCT_NAME}
    </Link>
  );
}
