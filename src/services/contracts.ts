/**
 * Service contracts. UI code depends only on these interfaces; the
 * implementation (mock domain or HTTP backend) is chosen in ./index.ts.
 */
import type {
  ActionResult,
  CampaignHubQuery,
  CampaignHeaderVM,
  CampaignHubVM,
  CampaignOverviewVM,
  ShellVM,
} from "./schemas";

export interface WorkspaceService {
  getShell(): Promise<ShellVM>;
  /** Mock only: restore the published demo. The real backend returns 404. */
  resetPreview(): Promise<ActionResult>;
}

export interface CampaignService {
  getHub(query: CampaignHubQuery): Promise<CampaignHubVM>;
  /** null when the campaign is missing or outside the member's access. */
  getOverview(id: string): Promise<CampaignOverviewVM | null>;
  /** Header shared by every campaign section; null when missing or out of scope. */
  getHeader(id: string): Promise<CampaignHeaderVM | null>;
  duplicate(id: string): Promise<ActionResult>;
  setArchived(id: string, archived: boolean): Promise<ActionResult>;
  moveToTrash(id: string): Promise<ActionResult>;
  restoreFromTrash(id: string): Promise<ActionResult>;
}

export interface Services {
  workspace: WorkspaceService;
  campaigns: CampaignService;
}
