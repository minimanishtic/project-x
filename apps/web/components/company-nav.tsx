import Link from "next/link";
import { cn } from "@/lib/utils";

/** The three pages of one company, as tabs. Each is its own address, so a link from the review queue lands on the right one. */
export function CompanyNav({ id, active }: { id: string; active: "brief" | "roles" | "messages" }) {
  const tabs = [
    ["brief", "Brief", `/app/company/${id}`],
    ["roles", "Roles and CV", `/app/company/${id}/roles`],
    ["messages", "Messages", `/app/company/${id}/outreach`],
  ] as const;
  return (
    <nav aria-label="This company" className="flex gap-1 border-b border-border">
      {tabs.map(([key, label, href]) => (
        <Link
          key={key}
          href={href}
          aria-current={active === key ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
            active === key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
