import Link from "next/link";
import type { Route } from "next";
import { House, Layers } from "lucide-react";
import type { CampaignHeaderVM, CampaignSectionKey } from "@/services/schemas";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { CampaignMoreMenu } from "./campaign-more-menu";
import { SectionSwitcher } from "./section-switcher";

/** Port of `campaignFrameHeader` (campaign-ui.ts), shared by every campaign section. */
export function CampaignHeader({ header, section }: { header: CampaignHeaderVM; section: CampaignSectionKey }) {
  return (
    <>
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm font-semibold text-muted">
        <Link href="/" className="text-primary hover:underline">
          Campaigns
        </Link>
        <span aria-hidden>/</span>
        <span className="text-ink-2">{header.title}</span>
      </nav>

      <div className="mt-5 flex flex-wrap items-start justify-between gap-5">
        <div className="min-w-0 max-w-3xl">
          <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-muted">
            <Badge tone={header.badge.tone}>{header.badge.label}</Badge>
            <span>{header.marketLine}</span>
          </div>
          <h1 className="mt-3 text-[34px] font-bold leading-tight text-ink sm:text-[42px]">{header.title}</h1>
          <p className="mt-2 text-[15px] font-semibold text-muted">{header.objective}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {header.editAction ? (
            <ButtonLink variant="quiet" href={header.editAction.href as Route}>
              {header.editAction.label}
            </ButtonLink>
          ) : null}
          {header.reviewAction && section !== "review" ? (
            <ButtonLink variant={header.reviewAction.emphasis ? "primary" : "quiet"} href={header.reviewAction.href as Route}>
              {header.reviewAction.label}
            </ButtonLink>
          ) : null}
          <CampaignMoreMenu header={header} />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-3 text-sm font-semibold text-ink-2">
        <span className="inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2 shadow-card">
          <Layers className="size-4 text-primary" aria-hidden />
          {header.gameLine.name} <b className="font-extrabold text-primary">v{header.gameLine.version}</b>
        </span>
        <span className="inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2 shadow-card">
          <House className="size-4 text-primary" aria-hidden />
          {header.accessLabel}
        </span>
      </div>

      {header.archived ? (
        <div className="mt-5 rounded-2xl bg-sun/80 px-5 py-3 text-sm font-semibold text-ink">
          This campaign is archived. Its setup, access and recorded activity are retained.
        </div>
      ) : null}

      <SectionSwitcher sections={header.sections} current={section} />
    </>
  );
}
