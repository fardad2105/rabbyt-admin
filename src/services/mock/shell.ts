import "server-only";
import { gameForCampaign } from "@/domain/domain-types.ts";
import {
  accessLabel,
  can,
  canAny,
  canInCampaign,
  currentUser,
  isPartnerOnly,
  isPlatformAdmin,
  visibleCampaigns,
  visibleWorkspaces,
} from "@/domain/access.ts";
import type { Campaign, State } from "@/domain/model.ts";
import { initials } from "@/domain/ui.ts";
import type { CampaignSectionKey, ShellVM } from "../schemas";

type Permission = Parameters<typeof can>[1];

/** Port of `campaignSidebarSections` (workspace-shell.ts). */
export function campaignSections(s: State, c: Campaign) {
  const root = `/campaigns/${c.id}`;
  const simulate = can(s, "activity.simulate", { campaignId: c.id });
  const reportsPermission: Permission = canInCampaign(s, "reports.view", c.id) ? "reports.view" : "partner.view";
  const all: { key: CampaignSectionKey; label: string; path: string; permission: Permission }[] = [
    { key: "overview", label: "Overview", path: "", permission: "campaign.view" },
    { key: "edit", label: "Edit campaign", path: "/edit", permission: "campaign.edit" },
    { key: "review", label: "Review & approval", path: "/review", permission: "campaign.settings.view" },
    { key: "setup", label: "Setup", path: "/setup", permission: "campaign.settings.view" },
    {
      key: "events",
      label: simulate ? "Test game flow" : "Event rules",
      path: simulate ? "/events" : "/events?tab=rules",
      permission: simulate ? "activity.simulate" : "campaign.edit",
    },
    { key: "brands", label: "Brands", path: "/brands", permission: "brands.view" },
    { key: "rewards", label: "Rewards", path: "/rewards", permission: "rewards.view" },
    { key: "ops", label: "Live Ops", path: "/ops", permission: "ops.view" },
    { key: "reporting", label: "Reports", path: "/reporting", permission: reportsPermission },
  ];
  return all
    .filter(
      (x) => (!isPartnerOnly(s, c) || x.key === "reporting") && canInCampaign(s, x.permission, c.id),
    )
    .map((x) => ({ key: x.key, label: x.label, href: root + x.path }));
}

/** Port of `workspaceShell` + `workspaceNav` (workspace-shell.ts). */
export function buildShell(s: State): ShellVM {
  const client = s.clients.find((x) => x.id === s.activeClient);
  const user = currentUser(s);
  const partnerOnly = isPartnerOnly(s);
  const settingsHref =
    can(s, "workspace.edit") || can(s, "members.manage") || can(s, "roles.manage")
      ? "/settings/general"
      : "/settings/access";

  const nav = (
    [
      { key: "campaigns", label: "Campaigns", href: "/", show: !partnerOnly },
      { key: "brands", label: "Brands", href: "/brands", show: canAny(s, "brands.view") && !partnerOnly },
      { key: "games", label: "Game library", href: "/games", show: can(s, "games.view") },
      { key: "rewards", label: "Rewards", href: "/rewards", show: canAny(s, "rewards.view") },
      {
        key: "reports",
        label: "Reports",
        href: "/reports",
        show: canAny(s, "reports.view") || canAny(s, "partner.view"),
      },
      { key: "settings", label: "Workspace settings", href: settingsHref, show: can(s, "workspace.view") },
    ] as const
  )
    .filter((x) => x.show)
    .map(({ key, label, href }) => ({ key, label, href }));

  const previewUsers = s.access.users.filter(
    (u) =>
      u.status === "active" &&
      (u.platformAdmin || s.access.memberships.some((m) => m.userId === u.id && m.status === "active")),
  );

  const accent = /^#[0-9a-f]{6}$/i.test(client?.accent ?? "") ? client!.accent : "#887498";

  return {
    workspace: { id: client?.id ?? "", name: client?.name ?? "Workspace", accent },
    workspaces: visibleWorkspaces(s).map((w) => ({ id: w.id, name: w.name })),
    isPlatformAdmin: isPlatformAdmin(s),
    canViewWorkspace: can(s, "workspace.view"),
    user: { id: user?.id ?? "", name: user?.name ?? "Unknown member" },
    previewUsers: previewUsers.map((u) => ({ id: u.id, name: u.name, accessLabel: accessLabel(s, undefined, u.id) })),
    nav,
    campaigns: visibleCampaigns(s)
      .filter((c) => !c.archived)
      .map((c) => ({
        id: c.id,
        title: c.title,
        initials: initials(c.title),
        subtitle: `${gameForCampaign(s, c)?.name ?? "Campaign"} · v${c.version}`,
        sections: campaignSections(s, c),
      })),
  };
}
