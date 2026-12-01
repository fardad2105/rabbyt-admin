import Link from "next/link";
import type { Route } from "next";
import { Check, Circle } from "lucide-react";
import type { CampaignOverviewVM } from "@/services/schemas";
import { ButtonLink } from "@/components/ui/button";
import { formatNumber } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

const panel = "rounded-card bg-surface shadow-card";
const eyebrow = "text-[11px] font-bold tracking-[1.4px] text-primary";

function Metrics({ metrics }: { metrics: NonNullable<CampaignOverviewVM["metrics"]> }) {
  const items = [
    { value: metrics.starts, label: "Started plays" },
    { value: metrics.completed, label: "Accepted finishes" },
    { value: metrics.wins, label: "Won games" },
    { value: metrics.awarded, label: "Recorded awards" },
  ];
  return (
    // Periwinkle stat block with a rotated label, like the reference "STATISTICS" panel.
    <div className="flex gap-4 rounded-[24px] bg-primary px-5 py-6 text-white shadow-primary sm:px-7">
      <span className="label-vertical self-center text-white/60" aria-hidden>
        Activity
      </span>
      <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
        {items.map((m) => (
          <div key={m.label} className="flex flex-col-reverse">
            <dd className="text-[30px] font-extrabold leading-tight tabular">{formatNumber(m.value)}</dd>
            <dt className="text-xs font-bold text-white/75">{m.label}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Port of `campaignWorkbench` (campaign-ui.ts). */
export function Workbench({ data }: { data: CampaignOverviewVM }) {
  const { checklist, nextMove, access, metrics, configuration } = data;

  if (!checklist) {
    return (
      <section className={cn(panel, "mt-8 p-7")}>
        <p className={eyebrow}>YOUR CAMPAIGN VIEW</p>
        <h2 className="mt-2 font-display text-2xl font-bold text-ink">Explore the performance behind this campaign.</h2>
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
          <div className="flex items-start justify-between gap-4 p-7">
            <div>
              <p className={eyebrow}>PREPARE THE EXPERIENCE</p>
              <h2 id="checklist-title" className="mt-2 font-display text-2xl font-bold text-ink">
                Your campaign checklist
              </h2>
              <p className="mt-1 text-sm font-semibold text-muted">Everything has a place. Pick up where the team left off.</p>
            </div>
            <span className="text-4xl font-extrabold text-ink tabular">
              {done}
              <small className="text-base font-medium text-muted"> / {checklist.length}</small>
            </span>
          </div>
          <div
            className="mx-7 h-2.5 overflow-hidden rounded-full bg-lilac"
            role="img"
            aria-label={`${done} of ${checklist.length} preparation checks complete`}
          >
            <span className="block h-full rounded-full bg-sun" style={{ width: `${(done / checklist.length) * 100}%` }} />
          </div>
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {checklist.map((row) => {
              const content = (
                <>
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full",
                      row.ready ? "bg-teal text-white" : "border-2 border-line-strong text-muted",
                    )}
                    aria-label={row.ready ? "Complete" : "Not complete"}
                  >
                    {row.ready ? <Check className="size-3.5" /> : <Circle className="size-2.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm font-bold text-ink">{row.name}</strong>
                    <small className="block text-[13px] font-semibold text-muted">{row.detail}</small>
                  </span>
                  {row.actionLabel ? <span className="rounded-full bg-lilac px-3 py-1 text-xs font-bold text-primary">{row.actionLabel}</span> : null}
                </>
              );
              return (
                <li key={row.name}>
                  {row.href ? (
                    <Link href={row.href as Route} className="flex items-center gap-4 px-7 py-4 hover:bg-surface-2">
                      {content}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-4 px-7 py-4">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="border-t border-line px-7 py-5 text-[13px] font-semibold text-muted">
            Preparation checks describe local configuration. They do not launch or approve a live campaign.
          </p>
        </section>

        <aside className="space-y-6">
          {nextMove ? (
            <section className="relative overflow-hidden rounded-card bg-primary p-7 text-white shadow-primary">
              <span aria-hidden className="absolute -right-10 -top-10 size-40 rounded-full bg-white/10" />
              <p className="relative text-[11px] font-bold tracking-[1.4px] text-white/70">YOUR NEXT MOVE</p>
              <h2 className="relative mt-2 font-display text-2xl font-bold">{nextMove.title}</h2>
              <p className="relative mt-2 text-sm font-semibold leading-6 text-white/85">{nextMove.body}</p>
              <ButtonLink
                href={nextMove.action.href as Route}
                className="relative mt-6 bg-sun text-ink shadow-none hover:bg-[#ead616]"
              >
                {nextMove.action.label}
              </ButtonLink>
            </section>
          ) : null}
          <section className={cn(panel, "p-7")}>
            <p className={eyebrow}>YOUR CAMPAIGN ACCESS</p>
            <h3 className="mt-2 font-display text-lg font-bold text-ink">{access.label}</h3>
            <p className="mt-1 text-sm font-semibold text-muted">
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
        <section className={cn(panel, "p-7")} aria-labelledby="glance-title">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="glance-title" className="text-lg font-bold text-ink">
                Activity at a glance
              </h2>
              <p className="mt-0.5 text-[13px] font-semibold text-muted">{metrics.window}</p>
            </div>
            <Link href={metrics.reportHref as Route} className="rounded-full bg-sun px-4 py-1.5 text-sm font-bold text-ink hover:brightness-95">
              Full report
            </Link>
          </div>
          <Metrics metrics={metrics} />
          {metrics.testFlowHref ? (
            <div className="mt-5 flex flex-wrap items-center gap-3 text-[13px] font-semibold text-muted">
              <ButtonLink variant="quiet" size="sm" href={metrics.testFlowHref as Route}>
                Test game flow
              </ButtonLink>
              Follow a session through validation, rewards and result delivery.
            </div>
          ) : null}
        </section>
      ) : null}

      {configuration ? (
        <section className={cn(panel, "p-7")} aria-labelledby="config-title">
          <h2 id="config-title" className="text-lg font-bold text-ink">
            The experience you are building
          </h2>
          <p className="mt-0.5 text-[13px] font-semibold text-muted">Configuration follows this campaign’s pinned game version.</p>
          <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              ["Game result", configuration.gameResult],
              ["Score scale", configuration.scoreScale],
              ["Outcome", configuration.outcome],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-surface-2 px-5 py-4">
                <dt className="text-xs font-bold text-muted">{label}</dt>
                <dd className="mt-1 text-[15px] font-extrabold text-ink first-letter:uppercase">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}
