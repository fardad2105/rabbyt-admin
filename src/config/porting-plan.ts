/**
 * Where each prototype screen is in the rebuild. Screens not yet ported show
 * this information instead of a broken page, so the remaining scope is
 * always visible in the app itself.
 */
export interface PortingEntry {
  phase: number;
  name: string;
  /** Prototype source files the screen is ported from. */
  sources: string[];
}

export const portingPlan: Record<string, PortingEntry> = {
  "campaign:edit": { phase: 2, name: "Edit campaign", sources: ["campaign-create-ui.ts", "campaign-edit-ui.ts", "campaign-edit-domain.ts"] },
  "campaign:review": { phase: 2, name: "Review & approval", sources: ["campaign-review-ui.ts", "campaign-review-domain.ts"] },
  "campaign:setup": { phase: 2, name: "Setup", sources: ["main.ts (setup)", "play-settings-ui.ts"] },
  "campaigns:new": { phase: 2, name: "Create campaign", sources: ["campaign-create-ui.ts", "campaign-create-domain.ts"] },
  "campaign:rewards": { phase: 3, name: "Campaign rewards", sources: ["rewards-ui.ts", "reward-brand-ui.ts", "reward-finance-ui.ts", "fulfillment-ui.ts"] },
  rewards: { phase: 3, name: "Rewards", sources: ["rewards-ui.ts", "reward-create-ui.ts", "reward-edit-ui.ts", "reward-finance-ui.ts"] },
  "campaign:reporting": { phase: 4, name: "Campaign reports", sources: ["reporting-ui.ts", "report-enhancements-ui.ts", "play-events-ui.ts", "result-delivery-ui.ts"] },
  reports: { phase: 4, name: "Reports", sources: ["reporting-ui.ts (reportsLanding)"] },
  "campaign:brands": { phase: 5, name: "Campaign brands", sources: ["brand-ui.ts (brandOverview, brandDetail)"] },
  brands: { phase: 5, name: "Brands", sources: ["brand-ui.ts (workspaceBrands)"] },
  games: { phase: 5, name: "Game library", sources: ["feature-ui.ts (gameLibrary, gameDetail)", "game-registration-ui.ts"] },
  "campaign:events": { phase: 5, name: "Test game flow and event rules", sources: ["event-studio-ui.ts", "result-connection-ui.ts"] },
  "campaign:ops": { phase: 6, name: "Live Ops", sources: ["main.ts (queue, caseDetail)"] },
  settings: { phase: 6, name: "Workspace settings", sources: ["settings-ui.ts", "workspace-connections-ui.ts"] },
  guide: { phase: 6, name: "Setup guide", sources: ["setup-guide-ui.ts"] },
};
