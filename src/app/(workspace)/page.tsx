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
          <h1 className="text-[34px] font-bold leading-tight text-ink sm:text-[42px]">
            {hub.partner ? "Campaign reports" : "Campaigns"}
          </h1>
          <p className="mt-2 text-[15px] font-semibold text-muted">
            {hub.partner
              ? "Current results for the campaigns and brands shared with you."
              : "Plan the experience, prepare the rewards, and keep the next step in view."}
          </p>
        </div>
        {hub.create ? (
          <ButtonLink href="/campaigns/new" className="min-h-[50px] px-6">
            <Plus aria-hidden />
            {hub.create.label}
          </ButtonLink>
        ) : null}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3 text-sm font-semibold text-ink-2">
        {hub.summary.map((item) => (
          <span key={item.label} className="rounded-full bg-surface px-4 py-2 shadow-card">
            <strong className="mr-1.5 text-base font-extrabold text-primary tabular">{item.value}</strong>
            {item.label}
          </span>
        ))}
        <Link href="/settings/access" className="ml-auto inline-flex items-center gap-2 font-bold text-ink-2 hover:text-primary">
          <House className="size-4 text-primary" aria-hidden />
          Your access
        </Link>
      </div>

      <div className="mt-8 flex items-center justify-between gap-4">
        <nav aria-label="Campaign status" className="flex gap-1 overflow-x-auto rounded-full bg-surface p-1.5 shadow-card [scrollbar-width:none]">
          {hub.tabs.map((tab) => {
            const active = status === tab.id;
            return (
              <Link
                key={tab.id || "all"}
                href={hubHref({ status: tab.id, q, layout })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold whitespace-nowrap transition-colors",
                  active ? "bg-primary text-white shadow-primary" : "text-ink-2 hover:bg-lilac hover:text-primary",
                )}
              >
                {tab.id === "Deleted" ? <Trash2 className="size-4" aria-hidden /> : null}
                {tab.label}
                <span
                  className={cn(
                    "rounded-full px-2 text-xs tabular",
                    active ? "bg-white/25 text-white" : "bg-lilac text-primary",
                  )}
                >
                  {tab.count}
                </span>
              </Link>
            );
          })}
        </nav>
        {status !== "Deleted" ? (
          <div aria-label="Campaign layout" className="flex shrink-0 rounded-full bg-surface p-1.5 shadow-card">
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
                className={cn("rounded-full p-2", layout === id ? "bg-primary text-white" : "text-muted hover:text-primary")}
              >
                <Icon className="size-4" aria-hidden />
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-8">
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
                <div className="grid grid-cols-1 gap-7 md:grid-cols-2 min-[1760px]:grid-cols-3">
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

      <div className="mt-10 flex items-start gap-3 rounded-card bg-surface/70 px-6 py-5 text-sm font-semibold text-ink-2">
        <Layers className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <p>{hub.bottomNote}</p>
      </div>
    </>
  );
}
