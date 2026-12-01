import Link from "next/link";
import type { Route } from "next";
import { House, Layers, LayoutGrid, ChartColumn, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { api } from "@/services";
import { HubTabIdSchema } from "@/services/schemas";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { CampaignCard } from "@/features/campaigns/campaign-card";
import { CampaignList } from "@/features/campaigns/campaign-list";
import { HubSearch } from "@/features/campaigns/hub-search";
import { TrashList } from "@/features/campaigns/trash-list";
import { cn } from "@/lib/utils/cn";

export const metadata = { title: "Campaigns" };

const ParamsSchema = z.object({
  status: HubTabIdSchema.catch(""),
  q: z.string().max(100).catch(""),
  layout: z.enum(["grid", "list"]).catch("grid"),
});

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function hubHref(params: Record<string, string>) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v && v !== "grid")).toString();
  return (qs ? `/?${qs}` : "/") as Route;
}

/** Port of `campaignHub` (campaign-ui.ts). */
export default async function CampaignsPage({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const { status, q, layout } = ParamsSchema.parse({
    status: raw.status ?? "",
    q: raw.q ?? "",
    layout: raw.layout ?? "grid",
  });
  const hub = await api.campaigns.getHub({ status, q });

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-1px] text-ink">
            {hub.partner ? "Campaign reports" : "Campaigns"}
          </h1>
          <p className="mt-2 text-[15px] text-ink-2">
            {hub.partner
              ? "Current results for the campaigns and brands shared with you."
              : "Plan the experience, prepare the rewards, and keep the next step in view."}
          </p>
        </div>
        {hub.create ? (
          <ButtonLink href="/campaigns/new" className="min-h-[44px] px-5">
            <Plus aria-hidden />
            {hub.create.label}
          </ButtonLink>
        ) : null}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-2 text-[15px] text-ink-2">
        {hub.summary.map((item) => (
          <span key={item.label}>
            <strong className="mr-1.5 text-lg font-semibold text-ink tabular">{item.value}</strong>
            {item.label}
          </span>
        ))}
        <Link href="/settings/access" className="ml-auto inline-flex items-center gap-2 text-ink-2 hover:text-ink">
          <House className="size-4" aria-hidden />
          Your access
        </Link>
      </div>

      <div className="mt-8 flex items-end justify-between gap-4 border-b border-line">
        <nav aria-label="Campaign status" className="-mb-px flex gap-6 overflow-x-auto [scrollbar-width:none]">
          {hub.tabs.map((tab) => {
            const active = status === tab.id;
            return (
              <Link
                key={tab.id || "all"}
                href={hubHref({ status: tab.id, q, layout })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2 border-b-2 pb-3 text-[15px] whitespace-nowrap",
                  active ? "border-accent font-semibold text-ink" : "border-transparent text-ink-2 hover:text-ink",
                )}
              >
                {tab.id === "Deleted" ? <Trash2 className="size-4" aria-hidden /> : null}
                {tab.label}
                <span className="rounded-md border border-line bg-surface-2 px-1.5 text-xs text-muted tabular">
                  {tab.count}
                </span>
              </Link>
            );
          })}
        </nav>
        {status !== "Deleted" ? (
          <div aria-label="Campaign layout" className="mb-2 flex shrink-0 rounded-lg border border-line bg-surface p-1">
            {(
              [
                { id: "grid", label: "Card layout", Icon: LayoutGrid },
                { id: "list", label: "Table layout", Icon: ChartColumn },
              ] as const
            ).map(({ id, label, Icon }) => (
              <Link
                key={id}
                href={hubHref({ status, q, layout: id })}
                aria-label={label}
                aria-current={layout === id ? "page" : undefined}
                className={cn("rounded-md p-1.5", layout === id ? "bg-lilac text-accent" : "text-muted hover:text-ink")}
              >
                <Icon className="size-4" aria-hidden />
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-6">
        {status === "Deleted" ? (
          <TrashList rows={hub.trash ?? []} />
        ) : (
          <>
            <HubSearch q={q} status={status} layout={layout} />
            <div className="mt-6">
              {hub.cards.length === 0 ? (
                <EmptyState
                  title={
                    q
                      ? "No campaigns match your search"
                      : status === "Archived"
                        ? "No archived campaigns"
                        : hub.partner
                          ? "No campaigns assigned yet"
                          : "Your next campaign starts here"
                  }
                  description={
                    q
                      ? "Try a game name, campaign name or market."
                      : hub.partner
                        ? "A workspace administrator can grant access to selected campaigns."
                        : "Register a game, create a campaign, then prepare its setup and rewards."
                  }
                  action={hub.create && !q ? <ButtonLink href="/campaigns/new">Create campaign</ButtonLink> : undefined}
                />
              ) : layout === "grid" ? (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 2xl:grid-cols-3">
                  {hub.cards.map((card) => (
                    <CampaignCard key={card.id} card={card} />
                  ))}
                </div>
              ) : (
                <CampaignList cards={hub.cards} />
              )}
            </div>
          </>
        )}
      </div>

      <div className="mt-10 flex items-start gap-3 rounded-[14px] border border-line bg-surface-2 px-5 py-4 text-sm text-ink-2">
        <Layers className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
        <p>{hub.bottomNote}</p>
      </div>
    </>
  );
}
