import "server-only";
import { gameForCampaign, versionForCampaign } from "@/domain/domain-types.ts";
import { inventory, limitsFor, reportMetrics } from "@/domain/domain.ts";
import { inventoryInstant } from "@/domain/domain-fixtures.ts";
import {
  accessLabel,
  brandOnly,
  can,
  canAny,
  canInCampaign,
  isPartnerOnly,
  reportScopeKey,
  setCampaignArchived,
  visibleBrandIds,
  visibleCampaigns,
} from "@/domain/access.ts";
import { duplicateCampaign, effectiveSetup, markets, scopedCampaign } from "@/domain/model.ts";
import type { Campaign, State, Window } from "@/domain/model.ts";
import {
  campaignDeletionBlock,
  canDeleteCampaign,
  deleteCampaign,
  deletedCampaigns,
  restoreDeletedCampaign,
} from "@/domain/campaign-trash-domain.ts";
import { initials } from "@/domain/ui.ts";
import type {
  CampaignCardVM,
  CampaignHeaderVM,
  CampaignHubQuery,
  CampaignHubVM,
  CampaignOverviewVM,
  CampaignStage,
  HubTabId,
} from "../schemas";
import type { Tone } from "@/components/ui/badge";
import { campaignSections } from "./shell";

type Permission = Parameters<typeof can>[1];

/* ------------------------------------------------- stage (campaign-ui.ts) */

export function campaignStage(s: State, c: Campaign): CampaignStage {
  if (c.archived) return "Archived";
  const d = s.drafts[c.id];
  return s.campaignReviews?.[c.id]?.status === "changes_requested"
    ? "Changes"
    : d?.reviewed
      ? "Ready"
      : d
        ? "Review"
        : c.lifecycle === "Reference"
          ? "Reference"
          : "Draft";
}

export function stageBadge(stage: CampaignStage): { label: string; tone: Tone } {
  switch (stage) {
    case "Changes":
      return { label: "Changes requested", tone: "amber" };
    case "Review":
      return { label: "Needs approval", tone: "amber" };
    case "Ready":
      return { label: "Approved locally", tone: "green" };
    case "Reference":
      return { label: "Historical reference", tone: "neutral" };
    case "Draft":
      return { label: "Draft", tone: "lilac" };
    case "Archived":
      return { label: "Archived", tone: "neutral" };
  }
}

const marketName = (c: Campaign) => markets.find((m) => m.id === c.marketId)?.name ?? c.marketId;

function sharedReports(s: State, c: Campaign) {
  const keys = [
    ...(can(s, "partner.view", { campaignId: c.id }) ? [c.id] : []),
    ...visibleBrandIds(s, c.id, "partner.view").map((id) => reportScopeKey(c.id, id)),
  ];
  return [...new Set(keys)].flatMap((key) => (s.access.approvedReports[key] ? [s.access.approvedReports[key]] : []));
}

/* --------------------------------------------- hub (campaignHub + card) */

function campaignCard(s: State, c: Campaign): CampaignCardVM {
  const g = gameForCampaign(s, c);
  const stage = campaignStage(s, c);
  const partner = isPartnerOnly(s, c);
  const shared = sharedReports(s, c);
  const snapshot = shared[0];
  const setup = effectiveSetup(s, c);
  const canEdit = can(s, "campaign.edit", { campaignId: c.id });
  const canReport = can(s, "reports.view", { campaignId: c.id });

  const nextText = brandOnly(s, c.id)
    ? "Explore the brands shared with you"
    : stage === "Changes"
      ? "Update the campaign from reviewer feedback"
      : stage === "Review"
        ? "Review saved campaign changes"
        : stage === "Ready"
          ? "Explore results and save a snapshot when needed"
          : stage === "Reference"
            ? "Explore the scoped demo and supplied reference"
            : stage === "Archived"
              ? "Restore when you are ready to continue"
              : canEdit
                ? "Complete setup and prepare rewards"
                : "Open the views your role can access";

  return {
    id: c.id,
    title: partner && snapshot ? snapshot.payload.campaign : c.title,
    initials: initials(c.title),
    market: marketName(c),
    timezone: c.timezone,
    objective: partner && snapshot ? snapshot.payload.objective : setup.objective,
    gameName: g?.name ?? "Game unavailable",
    version: c.version,
    stage,
    badge: partner
      ? { label: snapshot ? "Snapshot available" : "Current report available", tone: "green" }
      : stageBadge(stage),
    nextStep: partner
      ? {
          label: "Report availability",
          text:
            shared.length > 1
              ? `${shared.length} approved snapshots`
              : snapshot
                ? `Revision ${snapshot.revision} · ${snapshot.window.start} to ${snapshot.window.end}`
                : "Current aggregate results are available.",
        }
      : { label: stage === "Archived" ? "Retained safely" : "Next step", text: nextText },
    archived: !!c.archived,
    openLabel: partner ? "Open report" : "Open campaign",
    editHref: canEdit ? `/campaigns/${c.id}/edit` : null,
    secondaryLink:
      !partner && (canReport || canEdit)
        ? canReport
          ? { label: "View reports", href: `/campaigns/${c.id}/reporting` }
          : { label: "Edit setup", href: `/campaigns/${c.id}/setup` }
        : null,
    canDelete: canDeleteCampaign(s, c),
  };
}

export function buildHub(s: State, { status, q }: CampaignHubQuery): CampaignHubVM {
  const all = visibleCampaigns(s).filter((c) => scopedCampaign(s, c.id));
  const partner = isPartnerOnly(s);
  const trash = deletedCampaigns(s);
  const query = q.trim().toLowerCase();
  const inTab = (c: Campaign, id: HubTabId) => (id ? campaignStage(s, c) === id : !c.archived);

  const rows = all.filter(
    (c) =>
      inTab(c, status) &&
      (!query ||
        `${c.title} ${gameForCampaign(s, c)?.name} ${marketName(c)}`.toLowerCase().includes(query)),
  );

  const tabs: { id: HubTabId; label: string }[] = [
    { id: "", label: "All campaigns" },
    ...(!partner
      ? ([
          { id: "Draft", label: "Drafts" },
          { id: "Review", label: "Needs approval" },
          { id: "Changes", label: "Changes requested" },
          { id: "Ready", label: "Approved" },
          { id: "Reference", label: "References" },
        ] as const)
      : []),
    { id: "Archived", label: "Archived" },
    ...(canAny(s, "campaign.edit") || trash.length ? [{ id: "Deleted" as const, label: "Trash" }] : []),
  ];

  const draftKey = `${s.activeClient}::${s.access.sessionUserId}`;

  return {
    partner,
    create: can(s, "campaign.create")
      ? { label: s.creationDrafts?.[draftKey] ? "Resume campaign setup" : "Create campaign" }
      : null,
    summary: partner
      ? [
          { value: all.filter((c) => !c.archived).length, label: "accessible campaigns" },
          { value: all.reduce((n, c) => n + sharedReports(s, c).length, 0), label: "approved snapshots" },
        ]
      : [
          { value: all.filter((c) => !c.archived).length, label: "campaigns in view" },
          { value: all.filter((c) => campaignStage(s, c) === "Review").length, label: "awaiting approval" },
          { value: all.filter((c) => campaignStage(s, c) === "Ready").length, label: "approved locally" },
        ],
    tabs: tabs.map((t) => ({
      ...t,
      count: t.id === "Deleted" ? trash.length : all.filter((c) => inTab(c, t.id)).length,
    })),
    cards: status === "Deleted" ? [] : rows.map((c) => campaignCard(s, c)),
    trash:
      status === "Deleted"
        ? trash.map((t) => ({
            id: t.id,
            title: t.title,
            initials: initials(t.title),
            deletedAt: t.deletedAt,
            deletedBy: t.deletedBy,
          }))
        : null,
    bottomNote: partner
      ? "Report access follows your membership. No internal case details or event-level exports are included."
      : "Campaigns keep their own games, reward stock and access. Open a campaign to pick up where your team left off.",
  };
}

/* ----------------------------- overview (campaignFrameHeader + workbench) */

/** The prototype's default report window when no dates are chosen. */
export function defaultReportWindow(s: State, c: Campaign): Window {
  return { start: "2026-11-22", end: "2026-11-22", zone: c.timezone, mode: "interval" };
}

export function buildHeader(s: State, c: Campaign): CampaignHeaderVM {
  const stage = campaignStage(s, c);
  const p = (permission: Permission) => can(s, permission, { campaignId: c.id });
  const draft = s.drafts[c.id];
  const pendingReview = !!draft && !draft.reviewed;
  const editDraftKey = `${s.activeClient}::${s.access.sessionUserId}::${c.id}`;

  return {
    id: c.id,
    title: c.title,
    objective: effectiveSetup(s, c).objective,
    badge: stageBadge(stage),
    marketLine: `${marketName(c)} · ${c.timezone}`,
    gameLine: { name: gameForCampaign(s, c)?.name ?? "Game unavailable", version: c.version },
    accessLabel: accessLabel(s, c.id),
    archived: !!c.archived,
    editAction: p("campaign.edit")
      ? { label: s.editDrafts?.[editDraftKey] ? "Resume editing" : "Edit campaign", href: `/campaigns/${c.id}/edit` }
      : null,
    reviewAction: p("campaign.settings.view")
      ? {
          label: pendingReview ? "Review changes" : "Review & history",
          href: `/campaigns/${c.id}/review`,
          emphasis: pendingReview,
        }
      : null,
    more: {
      canDuplicate: can(s, "campaign.create"),
      manageAccessHref: can(s, "members.manage") ? `/settings/members?campaign=${c.id}` : null,
      archive: p("campaign.edit") ? (c.archived ? "restore" : "archive") : null,
      canDelete: p("campaign.edit") && canDeleteCampaign(s, c),
      deleteBlockedReason: p("campaign.edit") && !canDeleteCampaign(s, c) ? campaignDeletionBlock(s, c) || null : null,
      permissionsHref: `/settings/access?campaign=${c.id}`,
    },
    sections: campaignSections(s, c),
  };
}

export function buildOverview(s: State, id: string): CampaignOverviewVM | null {
  const c = scopedCampaign(s, id);
  if (!c || c.deletedAt) return null;

  const game = gameForCampaign(s, c);
  const version = versionForCampaign(s, c);
  const setup = effectiveSetup(s, c);
  const limits = limitsFor(s, c);
  const canRewards = can(s, "rewards.view", { campaignId: c.id });
  const stock = canRewards ? inventory(s, c.id, inventoryInstant) : [];
  const draft = s.drafts[c.id];
  const link = (path: string) => `/campaigns/${c.id}${path}`;

  const checks: { name: string; detail: string; ready: boolean; path: string; permission: Permission }[] = [
    {
      name: "Game and version",
      detail: `${game?.name ?? "Game unavailable"} · v${c.version}`,
      ready: !!version,
      path: "/setup",
      permission: "campaign.settings.view" as Permission,
    },
    {
      name: "Campaign setup",
      detail: draft?.reviewed
        ? "Approved by another member"
        : draft
          ? "Saved and ready for approval"
          : "Save the campaign details",
      ready: !!draft,
      path: "/setup",
      permission: "campaign.settings.view" as Permission,
    },
    {
      name: "Play limits",
      detail: limits.total === null ? "Unlimited total starts" : `${limits.total} total starts permitted`,
      ready: !!s.playLimits[c.id],
      path: "/setup",
      permission: "campaign.settings.view" as Permission,
    },
    ...(canRewards
      ? [
          {
            name: "Rewards and stock",
            detail: !setup.reward
              ? "This campaign has no rewards"
              : stock.length
                ? `${stock.filter((x) => x.remaining > 0).length} of ${stock.length} rewards have stock`
                : "Add a reward and prepare its stock",
            ready: !setup.reward || (stock.length > 0 && stock.every((x) => x.remaining > 0)),
            path: "/rewards",
            permission: "rewards.view" as Permission,
          },
          {
            name: "Reward costs",
            detail: !setup.reward
              ? "No reward costs apply"
              : stock.length && stock.every((x) => x.reward.unitCost !== null)
                ? "Every reward has a recorded unit cost"
                : "Record missing unit costs",
            ready: !setup.reward || (stock.length > 0 && stock.every((x) => x.reward.unitCost !== null)),
            path: "/rewards",
            permission: "budgets.view" as Permission,
          },
        ]
      : []),
  ].filter((x) => can(s, x.permission, { campaignId: c.id }));

  const window = defaultReportWindow(s, c);
  const m = can(s, "reports.view", { campaignId: c.id }) ? reportMetrics(s, c.id, window) : null;
  const metrics = m
    ? {
        window: `Synthetic starts · ${window.start} to ${window.end} · ${window.zone}`,
        starts: m.starts,
        completed: m.completed,
        wins: m.wins,
        awarded: m.awarded,
        reportHref: link("/reporting"),
        testFlowHref: can(s, "activity.simulate", { campaignId: c.id }) ? link("/events") : null,
      }
    : null;

  const changesRequested = s.campaignReviews?.[c.id]?.status === "changes_requested";
  const pendingReview = !!draft && !draft.reviewed;
  const needsRewards = setup.reward && !stock.length && canRewards;

  const nextMove = checks.length
    ? {
        title: changesRequested
          ? "Use the reviewer’s feedback."
          : pendingReview
            ? "Bring the right reviewer in."
            : needsRewards
              ? "Give every win a clear reward path."
              : "Make the campaign easy to understand.",
        body: changesRequested
          ? "Open Review & approval to read the feedback, then save an updated campaign."
          : pendingReview
            ? "The saved campaign is ready for another member to review. Contributors cannot approve their own changes."
            : needsRewards
              ? "Create reward definitions, then prepare stock before testing the experience."
              : "Explore the activity, check your audience and prepare a report with a clear scope.",
        action:
          pendingReview && can(s, "campaign.settings.view", { campaignId: c.id })
            ? { label: "Review saved changes", href: link("/review") }
            : needsRewards
              ? { label: "Prepare rewards", href: link("/rewards") }
              : m
                ? { label: "Explore reports", href: link("/reporting") }
                : can(s, "ops.view", { campaignId: c.id })
                  ? { label: "Open Live Ops", href: link("/ops") }
                  : { label: "Check your access", href: `/settings/access?campaign=${c.id}` },
      }
    : null;

  const canManage = (permission: Permission) =>
    can(s, "campaign.edit", { campaignId: c.id }) ||
    (permission === "rewards.view" && can(s, "rewards.manage", { campaignId: c.id }));

  return {
    header: buildHeader(s, c),
    checklist: checks.length
      ? checks.map((x) => {
          const allowed = can(s, x.permission, { campaignId: c.id });
          return {
            name: x.name,
            detail: x.detail,
            ready: x.ready,
            href: allowed ? link(x.path) : null,
            actionLabel: allowed ? (canManage(x.permission) ? "Manage" : "View") : null,
          };
        })
      : null,
    nextMove,
    access: {
      label: accessLabel(s, c.id),
      permissionsHref: `/settings/access?campaign=${c.id}`,
      manageMembersHref: can(s, "members.manage") ? `/settings/members?campaign=${c.id}` : null,
    },
    metrics,
    configuration:
      can(s, "campaign.settings.view", { campaignId: c.id }) && version
        ? {
            gameResult: version.capabilities.winCondition,
            scoreScale:
              version.capabilities.scoring === "none" ? "Not applicable" : version.capabilities.scoreUnit,
            outcome: setup.reward ? "Reward-enabled experience" : "Owned campaign outcome",
          }
        : null,
  };
}

/* ---------------------------------------------------------------- actions */

export const campaignActions = {
  duplicate(s: State, id: string) {
    const copy = duplicateCampaign(s, id);
    return {
      ok: true as const,
      message: "Setup duplicated into a new local draft. No cases or activity copied.",
      redirectTo: `/campaigns/${copy.id}/setup`,
    };
  },
  setArchived(s: State, id: string, archived: boolean) {
    setCampaignArchived(s, id, archived);
    return {
      ok: true as const,
      message: archived
        ? "Campaign archived. Its setup, access and recorded activity are retained."
        : "Campaign restored to the campaign list.",
    };
  },
  moveToTrash(s: State, id: string) {
    const c = deleteCampaign(s, id);
    return { ok: true as const, message: `${c.title} moved to Trash. You can restore it from the Trash tab.` };
  },
  restoreFromTrash(s: State, id: string) {
    restoreDeletedCampaign(s, id);
    return {
      ok: true as const,
      message: "Campaign restored with its retained stock and access.",
      redirectTo: `/campaigns/${id}`,
    };
  },
};

export { canInCampaign };
