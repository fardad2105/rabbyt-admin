import type {RewardKind,Fulfillment} from './domain-types.ts';

export interface RewardBrandCopy {brandId:string;name:string;faceValue:string;unitCost:string;pointsValue:string;quantity:string}
export interface RewardPlan {
  copiedFromRewardId?:string;flowVersion?:2;furthestStep?:number;ruleToken?:string;connectRules?:boolean;allowUnconnected?:boolean;missionId?:string;copies?:RewardBrandCopy[];
  startsAt?:string;expiresAt?:string;deletedAt?:string;
  workspaceId:string; actorId:string; token:string; step:number; returnTo:string;
  campaignId:string; brandId:string; kind:RewardKind; customType:string;
  name:string; faceValue:string; currency:'MYR'|'IDR'; unitCost:string;
  fulfillment:Fulfillment; quantity:string; csv:string;
  eligibility:'all'|'score'|'mission'; tierId:string; tierName:string; scoreMin:string; scoreMax:string;
  pointsValue:string; instructions:string; deliveryUrl:string;
}
