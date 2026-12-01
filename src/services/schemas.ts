/**
 * View-model schemas: the exact shapes each screen renders.
 *
 * The mock services build these from the prototype domain; the HTTP services
 * receive them from the backend and validate them here. Types are inferred,
 * so a change to a schema updates the UI's types everywhere.
 */
import { z } from "zod";

export const ToneSchema = z.enum(["neutral", "lilac", "amber", "green", "red"]);

export const LinkSchema = z.object({ label: z.string(), href: z.string() });
export type LinkVM = z.infer<typeof LinkSchema>;

/* ------------------------------------------------------------------ shell */

export const CampaignSectionKeySchema = z.enum([
  "overview",
  "edit",
  "review",
  "setup",
  "events",
  "brands",
  "rewards",
  "ops",
  "reporting",
]);
export type CampaignSectionKey = z.infer<typeof CampaignSectionKeySchema>;

export const ShellSchema = z.object({
  workspace: z.object({ id: z.string(), name: z.string(), accent: z.string() }),
  workspaces: z.array(z.object({ id: z.string(), name: z.string() })),
  isPlatformAdmin: z.boolean(),
  canViewWorkspace: z.boolean(),
  user: z.object({ id: z.string(), name: z.string() }),
  previewUsers: z.array(z.object({ id: z.string(), name: z.string(), accessLabel: z.string() })),
  nav: z.array(
    z.object({
      key: z.enum(["campaigns", "brands", "games", "rewards", "reports", "settings"]),
      label: z.string(),
      href: z.string(),
    }),
  ),
  campaigns: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      initials: z.string(),
      subtitle: z.string(),
      sections: z.array(z.object({ key: CampaignSectionKeySchema, label: z.string(), href: z.string() })),
    }),
  ),
});
export type ShellVM = z.infer<typeof ShellSchema>;

/* ----------------------------------------------------------- campaign hub */

export const CampaignStageSchema = z.enum(["Draft", "Review", "Changes", "Ready", "Reference", "Archived"]);
export type CampaignStage = z.infer<typeof CampaignStageSchema>;

export const HubTabIdSchema = z.enum(["", "Draft", "Review", "Changes", "Ready", "Reference", "Archived", "Deleted"]);
export type HubTabId = z.infer<typeof HubTabIdSchema>;

export const CampaignCardSchema = z.object({
  id: z.string(),
  title: z.string(),
  initials: z.string(),
  market: z.string(),
  timezone: z.string(),
  objective: z.string(),
  gameName: z.string(),
  version: z.string(),
  stage: CampaignStageSchema,
  badge: z.object({ label: z.string(), tone: ToneSchema }),
  nextStep: z.object({ label: z.string(), text: z.string() }),
  archived: z.boolean(),
  openLabel: z.string(),
  editHref: z.string().nullable(),
  secondaryLink: LinkSchema.nullable(),
  canDelete: z.boolean(),
});
export type CampaignCardVM = z.infer<typeof CampaignCardSchema>;

export const TrashRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  initials: z.string(),
  deletedAt: z.string(),
  deletedBy: z.string(),
});
export type TrashRowVM = z.infer<typeof TrashRowSchema>;

export const CampaignHubSchema = z.object({
  partner: z.boolean(),
  create: z.object({ label: z.string() }).nullable(),
  summary: z.array(z.object({ value: z.number(), label: z.string() })),
  tabs: z.array(z.object({ id: HubTabIdSchema, label: z.string(), count: z.number() })),
  cards: z.array(CampaignCardSchema),
  trash: z.array(TrashRowSchema).nullable(),
  bottomNote: z.string(),
});
export type CampaignHubVM = z.infer<typeof CampaignHubSchema>;

export interface CampaignHubQuery {
  status: HubTabId;
  q: string;
}

/* ------------------------------------------------------ campaign overview */

export const CampaignHeaderSchema = z.object({
  id: z.string(),
  title: z.string(),
  objective: z.string(),
  badge: z.object({ label: z.string(), tone: ToneSchema }),
  marketLine: z.string(),
  gameLine: z.object({ name: z.string(), version: z.string() }),
  accessLabel: z.string(),
  archived: z.boolean(),
  editAction: LinkSchema.nullable(),
  reviewAction: LinkSchema.extend({ emphasis: z.boolean() }).nullable(),
  more: z.object({
    canDuplicate: z.boolean(),
    manageAccessHref: z.string().nullable(),
    archive: z.enum(["archive", "restore"]).nullable(),
    canDelete: z.boolean(),
    deleteBlockedReason: z.string().nullable(),
    permissionsHref: z.string(),
  }),
  sections: z.array(z.object({ key: CampaignSectionKeySchema, label: z.string(), href: z.string() })),
});
export type CampaignHeaderVM = z.infer<typeof CampaignHeaderSchema>;

export const MetricsSchema = z.object({
  window: z.string(),
  starts: z.number(),
  completed: z.number(),
  wins: z.number(),
  awarded: z.number(),
});

export const CampaignOverviewSchema = z.object({
  header: CampaignHeaderSchema,
  /** null when the member has no preparation checks (read-only roles). */
  checklist: z
    .array(
      z.object({
        name: z.string(),
        detail: z.string(),
        ready: z.boolean(),
        href: z.string().nullable(),
        actionLabel: z.string().nullable(),
      }),
    )
    .nullable(),
  nextMove: z.object({ title: z.string(), body: z.string(), action: LinkSchema }).nullable(),
  access: z.object({ label: z.string(), permissionsHref: z.string(), manageMembersHref: z.string().nullable() }),
  metrics: MetricsSchema.extend({ reportHref: z.string(), testFlowHref: z.string().nullable() }).nullable(),
  configuration: z
    .object({ gameResult: z.string(), scoreScale: z.string(), outcome: z.string() })
    .nullable(),
});
export type CampaignOverviewVM = z.infer<typeof CampaignOverviewSchema>;

/* ---------------------------------------------------------------- actions */

export type ActionResult = { ok: true; message: string; redirectTo?: string } | { ok: false; message: string };
