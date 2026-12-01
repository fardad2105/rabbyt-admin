import Link from "next/link";
import type { Route } from "next";
import { Check, Circle } from "lucide-react";
import type { CampaignOverviewVM } from "@/services/schemas";
import { ButtonLink } from "@/components/ui/button";
import { formatNumber } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

const panel = "rounded-[14px] border border-line bg-surface";
const eyebrow = "text-[11px] font-semibold tracking-[1.4px] text-muted";

function Metrics({ metrics }: { metrics: NonNullable<CampaignOverviewVM["metrics"]> }) {
  const items = [
    { value: metrics.starts, label: "Started plays" },
    { value: metrics.completed, label: "Accepted finishes" },
    { value: metrics.wins, label: "Won games" },
    { value: metrics.awarded, label: "Recorded awards" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-4">
      {items.map((m) => (
        <div key={m.label} className="bg-surface px-5 py-4">
          <dd className="text-2xl font-semibold text-ink tabular">{formatNumber(m.value)}</dd>
          <dt className="mt-0.5 text-[13px] text-muted">{m.label}</dt>
        </div>
      ))}
    </dl>
  );
}

/** Port of `campaignWorkbench` (campaign-ui.ts). */
export function Workbench({ data }: { data: CampaignOverviewVM }) {
  const { checklist, nextMove, access, metrics, configuration } = data;

  if (!checklist) {
    return (
      <section className={cn(panel, "mt-8 p-6")}>
        <p className={eyebrow}>YOUR CAMPAIGN VIEW</p>
        <h2 className="mt-2 text-xl font-semibold text-ink">Explore the performance behind this campaign.</h2>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          Your membership gives you access to the campaign sections shared with you in the sidebar. Configuration and
          operational controls stay with the assigned team.
        </p>
        {metrics ? (
          <div className="mt-5 space-y-4">
            <Metrics metrics={metrics} />
            <ButtonLink href={metrics.reportHref as Route}>Explore reports</ButtonLink>
          </div>
        ) : null}
        <Link href={access.permissionsHref as Route} className="mt-4 block text-sm font-semibold text-link hover:underline">
          See your permissions
        </Link>
      </section>
    );
  }

  const done = checklist.filter((x) => x.ready).length;

  return (
    <div className="mt-8 space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className={panel} aria-labelledby="checklist-title">
          <div className="flex items-start justify-between gap-4 p-6">
            <div>
              <p className={eyebrow}>PREPARE THE EXPERIENCE</p>
              <h2 id="checklist-title" className="mt-2 text-xl font-semibold text-ink">
                Your campaign checklist
              </h2>
              <p className="mt-1 text-sm text-ink-2">Everything has a place. Pick up where the team left off.</p>
            </div>
            <span className="text-3xl font-semibold text-ink tabular">
              {done}
              <small className="text-base font-medium text-muted"> / {checklist.length}</small>
            </span>
          </div>
          <div
            className="mx-6 h-1.5 overflow-hidden rounded-full bg-lilac"
            role="img"
            aria-label={`${done} of ${checklist.length} preparation checks complete`}
          >
            <span className="block h-full rounded-full bg-accent" style={{ width: `${(done / checklist.length) * 100}%` }} />
          </div>
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {checklist.map((row) => {
              const content = (
                <>
                  <span
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-full border",
                      row.ready ? "border-green-ink bg-green-bg text-green-ink" : "border-line-strong text-muted",
                    )}
                    aria-label={row.ready ? "Complete" : "Not complete"}
                  >
                    {row.ready ? <Check className="size-3.5" /> : <Circle className="size-2.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm font-semibold text-ink">{row.name}</strong>
                    <small className="block text-[13px] text-muted">{row.detail}</small>
                  </span>
                  {row.actionLabel ? <span className="text-sm font-semibold text-link">{row.actionLabel}</span> : null}
                </>
              );
              return (
                <li key={row.name}>
                  {row.href ? (
                    <Link href={row.href as Route} className="flex items-center gap-4 px-6 py-4 hover:bg-surface-2">
                      {content}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-4 px-6 py-4">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="border-t border-line px-6 py-4 text-[13px] text-muted">
            Preparation checks describe local configuration. They do not launch or approve a live campaign.
          </p>
        </section>

        <aside className="space-y-6">
          {nextMove ? (
            <section className="rounded-[14px] bg-plum p-6 text-[#f3ecf7]">
              <p className="text-[11px] font-semibold tracking-[1.4px] text-sidebar-muted">YOUR NEXT MOVE</p>
              <h2 className="mt-2 text-xl font-semibold text-white">{nextMove.title}</h2>
              <p className="mt-2 text-sm leading-6 text-[#d8cce0]">{nextMove.body}</p>
              <ButtonLink
                href={nextMove.action.href as Route}
                className="mt-5 border-white bg-white text-plum hover:bg-lilac"
              >
                {nextMove.action.label}
              </ButtonLink>
            </section>
          ) : null}
          <section className={cn(panel, "p-6")}>
            <p className={eyebrow}>YOUR CAMPAIGN ACCESS</p>
            <h3 className="mt-2 font-semibold text-ink">{access.label}</h3>
            <p className="mt-1 text-sm text-ink-2">
              Only actions included in your assigned role and scope are available here.
            </p>
            <div className="mt-3 flex flex-col gap-1.5">
              <Link href={access.permissionsHref as Route} className="text-sm font-semibold text-link hover:underline">
                See what you can do
              </Link>
              {access.manageMembersHref ? (
                <Link href={access.manageMembersHref as Route} className="text-sm font-semibold text-link hover:underline">
                  Manage campaign members
                </Link>
              ) : null}
            </div>
          </section>
        </aside>
      </div>

      {metrics ? (
        <section className={cn(panel, "p-6")} aria-labelledby="glance-title">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="glance-title" className="text-lg font-semibold text-ink">
                Activity at a glance
              </h2>
              <p className="mt-0.5 text-[13px] text-muted">{metrics.window}</p>
            </div>
            <Link href={metrics.reportHref as Route} className="text-sm font-semibold text-link hover:underline">
              Full report
            </Link>
          </div>
          <Metrics metrics={metrics} />
          {metrics.testFlowHref ? (
            <div className="mt-5 flex flex-wrap items-center gap-3 text-[13px] text-muted">
              <ButtonLink variant="quiet" size="sm" href={metrics.testFlowHref as Route}>
                Test game flow
              </ButtonLink>
              Follow a session through validation, rewards and result delivery.
            </div>
          ) : null}
        </section>
      ) : null}

      {configuration ? (
        <section className={cn(panel, "p-6")} aria-labelledby="config-title">
          <h2 id="config-title" className="text-lg font-semibold text-ink">
            The experience you are building
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">Configuration follows this campaign’s pinned game version.</p>
          <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              ["Game result", configuration.gameResult],
              ["Score scale", configuration.scoreScale],
              ["Outcome", configuration.outcome],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-surface-2 px-4 py-3">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-1 text-sm font-semibold text-ink first-letter:uppercase">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}
