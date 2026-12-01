import Link from "next/link";
import type { Route } from "next";
import { Layers } from "lucide-react";
import type { CampaignCardVM } from "@/services/schemas";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { CampaignCardMenu } from "./campaign-card-menu";

export function CampaignCard({ card }: { card: CampaignCardVM }) {
  const href = `/campaigns/${card.id}` as Route;
  return (
    <article
      className={cn(
        "flex flex-col rounded-[14px] border border-line bg-surface shadow-card transition-shadow hover:shadow-[0_8px_24px_-12px_rgb(54_33_62/0.25)]",
        card.archived && "opacity-80",
      )}
    >
      <div className="flex items-center gap-3 px-6 pt-5">
        <span className="flex size-11 items-center justify-center rounded-[10px] border border-[#e2d6ea] bg-lilac text-[13px] font-semibold text-accent">
          {card.initials}
        </span>
        <span className="ml-auto">
          <Badge tone={card.badge.tone}>{card.badge.label}</Badge>
        </span>
        {card.canDelete ? <CampaignCardMenu campaignId={card.id} title={card.title} /> : null}
      </div>

      <div className="flex flex-1 flex-col px-6 pt-5">
        <p className="text-xs text-muted">
          {card.market}
          <span className="mx-1.5" aria-hidden>
            ·
          </span>
          {card.timezone}
        </p>
        <h2 className="mt-2 text-xl font-semibold tracking-[-0.3px] text-ink">
          <Link href={href} className="hover:text-link">
            {card.title}
          </Link>
        </h2>
        <p className="mt-2 text-[15px] text-ink-2">{card.objective}</p>

        <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-line bg-surface-2 px-3.5 py-2.5 text-[13px] text-ink-2">
          <Layers className="size-4 text-muted" aria-hidden />
          <span>{card.gameName}</span>
          <span className="ml-auto text-muted">v{card.version}</span>
        </div>

        <div className="mt-4 border-t border-line pt-4">
          <p className="text-xs text-muted">{card.nextStep.label}</p>
          <p className="mt-1 text-[13px] text-ink">{card.nextStep.text}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 pb-6">
        <ButtonLink href={href}>{card.openLabel}</ButtonLink>
        {card.editHref ? (
          <Link href={card.editHref as Route} className="text-sm font-semibold text-ink-2 hover:text-link">
            Edit campaign
          </Link>
        ) : null}
        {card.secondaryLink ? (
          <Link href={card.secondaryLink.href as Route} className="text-sm font-semibold text-ink-2 hover:text-link">
            {card.secondaryLink.label}
          </Link>
        ) : null}
      </div>
    </article>
  );
}
