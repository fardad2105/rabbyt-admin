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
        "flex flex-col rounded-card bg-surface shadow-card transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-pop",
        card.archived && "opacity-80",
      )}
    >
      <div className="flex items-center gap-3 px-7 pt-6">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9aa1f3] to-primary text-[13px] font-bold text-white shadow-primary">
          {card.initials}
        </span>
        <span className="ml-auto">
          <Badge tone={card.badge.tone}>{card.badge.label}</Badge>
        </span>
        {card.canDelete ? <CampaignCardMenu campaignId={card.id} title={card.title} /> : null}
      </div>

      <div className="flex flex-1 flex-col px-7 pt-5">
        <p className="text-xs font-semibold text-muted">
          {card.market}
          <span className="mx-1.5" aria-hidden>
            ·
          </span>
          {card.timezone}
        </p>
        <h2 className="mt-2 font-display text-[22px] font-bold leading-snug text-ink">
          <Link href={href} className="hover:text-primary">
            {card.title}
          </Link>
        </h2>
        <p className="mt-2 text-[15px] text-ink-2">{card.objective}</p>

        <div className="mt-4 flex items-center gap-2.5 rounded-full bg-surface-2 px-4 py-2.5 text-[13px] font-semibold text-ink-2">
          <Layers className="size-4 text-primary" aria-hidden />
          <span>{card.gameName}</span>
          <span className="ml-auto rounded-full bg-lilac px-2 py-0.5 text-xs font-bold text-primary">v{card.version}</span>
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <p className="text-xs font-semibold text-muted">{card.nextStep.label}</p>
          <p className="mt-1 text-sm font-semibold text-ink">{card.nextStep.text}</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-7 pb-7">
        <ButtonLink href={href}>{card.openLabel}</ButtonLink>
        {card.editHref ? (
          <Link href={card.editHref as Route} className="text-sm font-bold text-ink-2 hover:text-primary">
            Edit campaign
          </Link>
        ) : null}
        {card.secondaryLink ? (
          <Link href={card.secondaryLink.href as Route} className="text-sm font-bold text-ink-2 hover:text-primary">
            {card.secondaryLink.label}
          </Link>
        ) : null}
      </div>
    </article>
  );
}
