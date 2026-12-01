import type {State} from './model.ts';
import type {RewardStock} from './rewards-domain.ts';
import {rewardCatalogue,rewardHealth,updateRewardStock} from './rewards-domain.ts';
import {can,requirePermission} from './access.ts';
import {effectiveSetup} from './model.ts';
import {inventory,inventoryInstant,finiteNumber,campaignOrThrow,versionForCampaign} from './domain.ts';
import {kindOf,scoreEligibilityLabel} from './reward-types.ts';

export type RewardFilters=Parameters<typeof rewardCatalogue>[1];
export interface RewardTierGroup {key:string;name:string;eligibility:string;minimum:number|null;maximum:number|null;general:boolean;rows:RewardStock[]}
export interface RewardBrandGroup {key:string;campaignId:string;brandId:string;name:string;participating:boolean;canManage:boolean;canImport:boolean;canCreate:boolean;rows:RewardStock[];tiers:RewardTierGroup[];available:number;awarded:number;awaitingTeam:number;voucherAvailable:number;attention:number;stockToken:string}
export interface RewardCampaignGroup {id:string;title:string;enabled:boolean;brands:RewardBrandGroup[]}
export function groupRewardTiers(rows:RewardStock[]):RewardTierGroup[]{
 const groups=new Map<string,RewardTierGroup>();
 for(const x of rows){const r=x.reward,general=r.scoreMin===null&&r.scoreMax===null,key=general?'all':r.tierId??'range:'+r.scoreMin+':'+r.scoreMax;const group=groups.get(key)??{key,name:general?'All qualifying wins':r.tierName??'Score range',eligibility:scoreEligibilityLabel(r),minimum:r.scoreMin,maximum:r.scoreMax,general,rows:[]};group.rows.push(x);groups.set(key,group);}
 return [...groups.values()].sort((a,b)=>Number(a.general)-Number(b.general)||(a.minimum??0)-(b.minimum??0)||a.name.localeCompare(b.name)).map(g=>({...g,rows:g.rows.sort((a,b)=>a.reward.name.localeCompare(b.reward.name))}));
}
const quantity=(x:RewardStock)=>x.reward.fulfillment==='codes'?x.reward.plannedQuantity??x.initial:x.reward.quantity;
const tokenFor=(rows:RewardStock[])=>JSON.stringify(rows.map(x=>[x.reward.id,x.reward.fulfillment,quantity(x),x.initial,x.awarded,x.participating,x.reward.startsAt??null,x.reward.expiresAt??null]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
export function rewardBrandGroups(s:State,filters:RewardFilters,model=rewardCatalogue(s,filters)):RewardCampaignGroup[]{
 const result:RewardCampaignGroup[]=[],query=filters.query?.trim().toLocaleLowerCase()??'',showEmpty=!filters.method&&!filters.type&&!filters.status;
 for(const ref of model.campaigns.filter(c=>!filters.campaign||c.id===filters.campaign)){
  const c=campaignOrThrow(s,ref.id),ids=new Set([...(c.brandIds??[c.brandId]),...model.all.filter(x=>x.reward.campaignId===c.id).map(x=>x.reward.brandId)]),brands:RewardBrandGroup[]=[];
  for(const bid of ids){if(filters.brand&&filters.brand!==bid||!can(s,'rewards.view',{campaignId:c.id,brandId:bid}))continue;const brand=s.brands.find(b=>b.clientId===s.activeClient&&b.id===bid);if(!brand)continue;
   const all=model.all.filter(x=>x.reward.campaignId===c.id&&x.reward.brandId===bid),rows=model.rows.filter(x=>x.reward.campaignId===c.id&&x.reward.brandId===bid),participating=(c.brandIds??[c.brandId]).includes(bid),matchesEmpty=showEmpty&&!all.length&&participating&&(!query||(brand.name+' '+c.title).toLocaleLowerCase().includes(query));
   if(!rows.length&&!matchesEmpty)continue;const canManage=participating&&can(s,'rewards.manage',{campaignId:c.id,brandId:bid}),rewardIds=new Set(rows.filter(x=>x.reward.fulfillment==='manual').map(x=>x.reward.id));
   brands.push({key:JSON.stringify([c.id,bid]),campaignId:c.id,brandId:bid,name:brand.name,participating,canManage,canCreate:canManage&&effectiveSetup(s,c).reward&&!!versionForCampaign(s,c)?.capabilities.rewardModes.length,canImport:participating&&rows.some(x=>x.reward.fulfillment==='codes')&&can(s,'vouchers.import',{campaignId:c.id,brandId:bid}),rows,tiers:groupRewardTiers(rows),available:rows.reduce((sum,x)=>sum+x.remaining,0),awarded:rows.reduce((sum,x)=>sum+x.awarded,0),awaitingTeam:(s.rewardFulfillments??[]).filter(f=>f.clientId===s.activeClient&&f.campaignId===c.id&&f.brandId===bid&&rewardIds.has(f.rewardId)&&f.status!=='fulfilled').length,voucherAvailable:rows.filter(x=>kindOf(x.reward)==='voucher').reduce((sum,x)=>sum+x.remaining,0),attention:rows.filter(x=>['attention','empty'].includes(rewardHealth(x))).length,stockToken:tokenFor(all)});
  }
  if(brands.length)result.push({id:c.id,title:c.title,enabled:effectiveSetup(s,c).reward,brands:brands.sort((a,b)=>a.name.localeCompare(b.name))});
 }
 return result;
}
export function brandQuantitySnapshot(s:State,campaignId:string,brandId:string){requirePermission(s,'rewards.manage',{campaignId,brandId});campaignOrThrow(s,campaignId);return tokenFor(inventory(s,campaignId,inventoryInstant,brandId));}
export function updateBrandRewardQuantities(s:State,campaignId:string,brandId:string,changes:{rewardId:string;quantity:unknown}[],expected:string){
 requirePermission(s,'rewards.manage',{campaignId,brandId});const c=campaignOrThrow(s,campaignId);if(!(c.brandIds??[c.brandId]).includes(brandId))throw Error('This brand must participate before changing quantities.');
 const rows=inventory(s,campaignId,inventoryInstant,brandId);if(tokenFor(rows)!==expected)throw Error('Stock changed while you were editing. Cancel to load the latest quantities, then reapply your changes.');
 const ids=new Set(changes.map(x=>x.rewardId));if(!changes.length||ids.size!==changes.length||changes.some(x=>!rows.some(r=>r.reward.id===x.rewardId)))throw Error('Choose each reward once from this campaign and brand.');
 const normalized=changes.map(x=>({...x,quantity:finiteNumber(x.quantity,'Quantity',0,true)})),next=structuredClone(s);let changed=0;
 for(const value of normalized){const x=rows.find(x=>x.reward.id===value.rewardId)!;if(value.quantity!==quantity(x)){updateRewardStock(next,value.rewardId,value.quantity);changed++;}}
 if(changed)Object.assign(s,next);return changed;
}
