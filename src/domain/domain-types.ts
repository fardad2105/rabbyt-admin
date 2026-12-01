import {can} from './access.ts';
import type { Campaign, State } from './model.ts';
export type Outcome = 'won' | 'lost' | 'rejected' | 'dropped' | 'in_progress';
export type Fulfillment = 'codes' | 'grab' | 'manual' | 'instant';
export type RewardKind = 'voucher' | 'product' | 'experience' | 'points' | 'digital' | 'custom';
export interface GameCapabilities {
  customStats?:boolean;clientTelemetry?:boolean;
  rewardFlowVersion?:2; missions?:boolean; endReasons?:boolean; resultReporting?:boolean;
  scoring: 'none' | 'points' | 'goals' | 'custom';
  scoreUnit: string;
  maxScore: number | null;
  winCondition: 'score' | 'mission' | 'survival' | 'completion' | 'chance';
  duration: boolean;
  pageVisits: boolean;
  brands: boolean;
  city: boolean;
  devices: boolean;
  cumulative: boolean;
  rewardModes: Fulfillment[];
}
export interface GameVersion { version: string; capabilities: GameCapabilities }
export interface RegisteredGame {
  id: string; clientId: string; name: string; description: string; hostUrl: string;
  protocol: 'play-v1' | 'legacy'; versions: GameVersion[]; legacyTemplateId?: string;
}
export interface PlayLimits {
  identity: 'demo-player' | 'click-id'; perPlayer: number | null; daily: number | null;
  total: number | null; timezone: 'WIB' | 'MYT'; sessionSeconds: number;
}
export interface RewardCostChange {id:number;effectiveAt:string;previousUnitCost:number|null;unitCost:number|null;actorId:string}
export interface RewardDefinition {
  costChanges?:RewardCostChange[];
  startsAt?:string|null;expiresAt?:string|null;
  tierId?:string; tierName?:string;
  kind?:RewardKind; customType?:string; pointsValue?:number;
  instructions?:string; deliveryUrl?:string;
  creationToken?:string; createdBy?:string;
  plannedQuantity?: number;
  id: string; clientId: string; campaignId: string; brandId: string; name: string;
  faceValue: number; currency: 'MYR' | 'IDR'; unitCost: number | null;
  fulfillment: Fulfillment; quantity: number; mockGrabId: string;
  scoreMin: number | null; scoreMax: number | null;
}
export interface RewardScoreTier {id:string;clientId:string;campaignId:string;name:string;scoreMin:number|null;scoreMax:number|null}
export type RewardDeliveryStatus = 'queued' | 'processing' | 'fulfilled' | 'failed';
export interface RewardFulfillment {
  awardId?:string;
  id:string; clientId:string; campaignId:string; brandId:string; rewardId:string; playId:string;
  status:RewardDeliveryStatus; createdAt:string; updatedAt:string;
  events:{status:RewardDeliveryStatus;at:string;actorId:string;note:string}[];
}
export interface DemoVoucher {
  id: string; clientId: string; campaignId: string; rewardId: string; code: string;
  startsAt: string | null; expiresAt: string | null; assignedPlayId: string | null;
}
export interface PlaySession {
  rewardUnitCost?:number|null;
  platformSessionId?:string;
  rewardTierId?:string;rewardTierName?:string;
  missionKey?:string|null; missionCompleted?:boolean|null; endReason?:'goal'|'lives'|'timeout'|'other'|'mission_done'|'time_up'|'lives_out'|null;
  resultDelivery?:'not_applicable'|'pending'|'sent'|'failed';
  id: string; clientId: string; campaignId: string; gameId: string; gameVersion: string;
  brandId: string | null; playerKey: string; startedAt: string; finishedAt: string | null;
  outcome: Outcome; score: number | null; durationSeconds: number | null;
  rewardId: string | null; award: 'none' | 'awarded' | 'eligible_unissued';
  delivery: 'not_applicable' | 'pending' | 'sent' | 'failed';
  city: string | null; os: 'iOS' | 'Android' | 'Other' | 'Unknown';
  device: 'Mobile' | 'Tablet' | 'Desktop' | 'Unknown'; cta: boolean; source: 'Synthetic demo';
}
export interface PageVisit { id: string; clientId: string; campaignId: string; at: string; source: 'Synthetic demo' }
export interface ImportReceipt { id: string; clientId: string; campaignId: string; rewardId: string; added: number; skipped: number }
export interface DomainState {
  rewardScoreTiers?:RewardScoreTier[];
  rewardFulfillments?:RewardFulfillment[];
  schemaVersion: 2; games: RegisteredGame[]; playLimits: Record<string, PlayLimits>;
  rewards: RewardDefinition[]; vouchers: DemoVoucher[]; activity: PlaySession[];
  pageVisits: PageVisit[]; imports: ImportReceipt[];
}
export function gameForCampaign(s: State, c: Campaign): RegisteredGame | undefined {
  return s.games.find(g => g.clientId === c.clientId && (c.gameId ? g.id === c.gameId : g.legacyTemplateId === c.templateId));
}
export function versionForCampaign(s: State, c: Campaign): GameVersion | undefined {
  return gameForCampaign(s, c)?.versions.find(v => v.version === c.version);
}
export function versionForPlay(s: State, p: PlaySession): GameVersion | undefined {
  return s.games.find(g => g.id === p.gameId && g.clientId === p.clientId)?.versions.find(v => v.version === p.gameVersion);
}
export function gamesForClient(s: State): RegisteredGame[] { return s.games.filter(g => g.clientId === s.activeClient&&can(s,'games.view'));  }
export function defaultLimits(zone: 'WIB' | 'MYT' = 'MYT'): PlayLimits {
  return {identity:'demo-player',perPlayer:null,daily:null,total:null,timezone:zone,sessionSeconds:900};
}
