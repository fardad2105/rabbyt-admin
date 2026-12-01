import type {State} from './model.ts';
import type {RewardScoreTier} from './domain-types.ts';
import {can,canInCampaign} from './access.ts';
import {campaignOrThrow,finiteNumber,versionForCampaign} from './domain.ts';
import {scoreEligibilityLabel} from './reward-types.ts';
export function campaignRewardTiers(s:State,campaignId:string){
 campaignOrThrow(s,campaignId);
 if(!canInCampaign(s,'rewards.view',campaignId)&&!can(s,'campaign.settings.view',{campaignId}))throw Error('Reward tiers are outside your access.');
 const rows=(s.rewardScoreTiers??[]).filter(t=>t.clientId===s.activeClient&&t.campaignId===campaignId).map(t=>({...t,derived:false}));
 for(const r of s.rewards.filter(r=>r.clientId===s.activeClient&&r.campaignId===campaignId&&(r.scoreMin!==null||r.scoreMax!==null))){
  if(rows.some(t=>t.scoreMin===r.scoreMin&&t.scoreMax===r.scoreMax))continue;
  rows.push({id:'legacy-tier:'+r.scoreMin+':'+r.scoreMax,clientId:s.activeClient,campaignId,name:scoreEligibilityLabel(r),scoreMin:r.scoreMin,scoreMax:r.scoreMax,derived:true});
 }
 return rows.sort((a,b)=>(a.scoreMin??0)-(b.scoreMin??0));
}
// Called on the preview clone. A failed reward/code validation never saves a tier.
export function prepareRewardTier(s:State,input:{campaignId:string;tierId?:string;tierName?:string;scoreMin:number|null;scoreMax:number|null}){
 if(!input.tierId)return {};
 const c=campaignOrThrow(s,input.campaignId);
 if(versionForCampaign(s,c)!.capabilities.scoring==='none')throw Error('This game does not support score tiers.');
 let tier:RewardScoreTier|undefined;
 if(input.tierId!=='new'){
  const selected=campaignRewardTiers(s,c.id).find(t=>t.id===input.tierId);
  if(!selected)throw Error('Choose a score tier from this campaign.');
  if(selected.scoreMin!==input.scoreMin||selected.scoreMax!==input.scoreMax)throw Error('The score range must match the selected campaign tier.');
  if(!selected.derived)return {tierId:selected.id,tierName:selected.name};
  tier={...selected,id:'tier-'+s.nextId++};
 }else{
  const name=input.tierName?.trim();if(!name||name.length>50)throw Error('Give the score tier a name of 1–50 characters.');
  if(input.scoreMin===null&&input.scoreMax===null)throw Error('Set at least one score boundary for this tier.');
  if(input.scoreMin!==null)finiteNumber(input.scoreMin,'Minimum score');
  if(input.scoreMax!==null)finiteNumber(input.scoreMax,'Maximum score');
  if(input.scoreMin!==null&&input.scoreMax!==null&&input.scoreMax<input.scoreMin)throw Error('Maximum score must be at least minimum score.');
  if(campaignRewardTiers(s,c.id).some(t=>t.name.toLowerCase()===name.toLowerCase()))throw Error('A tier with this name already exists. Choose it or use another name.');
  tier={id:'tier-'+s.nextId++,clientId:s.activeClient,campaignId:c.id,name,scoreMin:input.scoreMin,scoreMax:input.scoreMax};
 }
 (s.rewardScoreTiers??=[]).push(tier);
 return {tierId:tier.id,tierName:tier.name};
}
