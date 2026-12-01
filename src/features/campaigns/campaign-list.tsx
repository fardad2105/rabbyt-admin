import Link from "next/link";
import type { Route } from "next";
import type { CampaignCardVM } from "@/services/schemas";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";

/** The prototype's table layout (`layout=list`). */
export function CampaignList({ cards }: { cards: CampaignCardVM[] }) {
  return (
    <section className="overflow-x-auto rounded-card bg-surface shadow-card">
      <table className="w-full min-w-[640px] text-left text-sm">
        <caption className="sr-only">Campaign list</caption>
        <thead className="bg-surface-2 text-xs font-bold text-muted">
          <tr>
            {["Campaign", "Game / version", "Status", "Next step"].map((h) => (
              <th key={h} scope="col" className="border-b border-line px-5 py-3 font-semibold first:pl-6">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cards.map((c) => (
            <tr key={c.id} className="border-b border-line last:border-0">
              <td className="px-5 py-4 pl-6">
                <Link href={`/campaigns/${c.id}` as Route} className="font-display text-base font-bold text-ink hover:text-primary">
                  {c.title}
                </Link>
                <small className="block text-xs text-muted">{c.market}</small>
              </td>
              <td className="px-5 py-4 text-ink-2">
                {c.gameName}
                <small className="block text-xs text-muted">v{c.version}</small>
              </td>
              <td className="px-5 py-4">
                <Badge tone={c.badge.tone}>{c.badge.label}</Badge>
              </td>
              <td className="px-5 py-4">
                <Link href={`/campaigns/${c.id}` as Route} className={buttonStyles({ variant: "quiet", size: "sm" })}>
                  {c.openLabel}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
