import type { Campaign, Setup, Entry, Zone } from './model.ts';
import type { Fulfillment, RewardKind, PlayLimits, RewardDefinition } from './domain-types.ts';

export interface CreationPool {
  startsAt?:string;expiresAt?:string;tierName?:string;scoreMin?:string;scoreMax?:string;
  kind?:RewardKind; customType?:string; pointsValue?:string; instructions?:string; deliveryUrl?:string;
  rewardId?: string;
  key: string; name: string; fulfillment: Fulfillment;
  faceValue: string; currency: 'MYR'|'IDR'; unitCost: string;
  quantity: string; csv: string;
}
export interface CreationPerson {
  originalRoleId?: string;
  key: string; membershipId: string; name: string; email: string; roleId: string;
}
export interface CreationBrand {
  budgets?:Partial<Record<'MYR'|'IDR',string>>;
  key: string; brandId: string; name: string; selected: boolean;
  pools: CreationPool[]; people: CreationPerson[];
}
export interface CampaignCreationPlan {
  budgets?:Partial<Record<'MYR'|'IDR',string>>;
  edit?: CampaignEditMeta;
  limitIdentity?: PlayLimits['identity']; resetTimezone?: Zone;
  token: string; workspaceId: string; actorId: string;
  step: number; furthest: number; nextKey: number;
  title: string; gameId: string; version: string; partnerId: string;
  marketId: string; timezone: Zone; entry: Entry; objective: string; orderRule: string;
  total: string; daily: string; perPlayer: string; sessionSeconds: string;
  primaryKey: string; brandSearch: string; newBrandName: string;
  brands: CreationBrand[];
}
export interface CampaignEditSource {
  campaign: Campaign; setup: Setup; limits: PlayLimits; hasActivity: boolean;
  stockBrandIds: string[];
  pools: {reward:RewardDefinition;initial:number;remaining:number;awarded:number;assigned:number}[];
  access: {membershipId:string;userId:string;name:string;email:string;status:'active'|'pending'|'suspended';cells:{roleId:string;brandId:string}[]}[];
}
export interface CampaignEditMeta {
  campaignId: string; baseline: string; accessLoaded: boolean; source: CampaignEditSource;
}
