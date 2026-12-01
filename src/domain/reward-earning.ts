import {configuredResultProvider} from './result-integrations.ts';
import type {State} from './model.ts';
import {effectiveSetup} from './model.ts';
import type {RewardPlan} from './reward-plan-types.ts';
import type {RewardDefinition} from './domain-types.ts';
import {can,audit,requirePermission} from './access.ts';
import {eventRules,platformState,saveEventRules} from './event-rules.ts';
import {campaignRewardTiers} from './reward-tiers.ts';
const labels:Record<string,string>={none:'Rewards disabled',completion:'Qualifying wins',score_tier:'Score tiers',mission:'Missions',both:'Score tiers and missions'};
export function rewardEarningConnection(s:State,p:Pick<RewardPlan,'campaignId'|'brandId'|'eligibility'|'tierId'|'scoreMin'|'scoreMax'|'missionId'|'copies'>){
 const rules=eventRules(s,p.campaignId),brands=[p.brandId,...(p.copies??[]).map(b=>b.brandId)],mission=rules.missions.find(m=>m.id===p.missionId),tier=campaignRewardTiers(s,p.campaignId).find(t=>t.id===p.tierId),tierId=tier?.id;
 const desired=p.eligibility==='mission'?(rules.rewardMode==='score_tier'||rules.rewardMode==='both'?'both':'mission'):p.eligibility==='score'?(rules.rewardMode==='mission'||rules.rewardMode==='both'?'both':'score_tier'):'completion';
 const modeReady=p.eligibility==='mission'?['mission','both'].includes(rules.rewardMode):p.eligibility==='score'?['score_tier','both'].includes(rules.rewardMode):rules.rewardMode==='completion';
 const missionAllowed=!!mission&&(!mission.brandId||brands.every(id=>id===mission.brandId));
 const bindingReady=p.eligibility==='score'?rules.automaticTierPools:p.eligibility==='mission'?false:true;
 const sharedBinding=p.eligibility==='score'&&!rules.automaticTierPools&&rules.bindings.some(b=>b.tierId===tierId&&b.brandId===null);
 const ready=modeReady&&bindingReady,canApply=can(s,'campaign.edit',{campaignId:p.campaignId})&&can(s,'rewards.manage',{campaignId:p.campaignId})&&!sharedBinding&&(p.eligibility!=='mission'||missionAllowed);
 const reason=ready?(p.eligibility==='score'?'New plays can select this reward from the matching brand and score tier.':'New qualifying wins can select this reward from this brand’s available rewards.'):sharedBinding?'This tier uses a shared reward selection. A campaign owner must review its brand assignments.':p.eligibility==='mission'&&!missionAllowed?'Choose a mission that applies to every selected brand.':!modeReady?'This campaign currently uses '+labels[rules.rewardMode].toLowerCase()+'. This reward needs '+labels[desired].toLowerCase()+'.':p.eligibility==='mission'?'Add this reward to the selected mission’s reward pool.':'Add this reward to its brand’s tier selection.';
 const effect=!modeReady?'Change earning rules for future plays: '+labels[rules.rewardMode]+' → '+labels[desired]+'.'+(rules.rewardMode==='completion'&&desired!=='completion'?' Existing rewards for qualifying wins will stop being selected by that rule.':desired==='completion'?' Existing score-tier and mission selections will stop being used.':' Existing mission or tier selections are retained.'):'Add the new rewards to the selected earning rule. Other assignments stay in place.';
 return {ready,canApply,reason,effect,desired,current:labels[rules.rewardMode],missionName:mission?.name??'',token:JSON.stringify({workspace:s.activeClient,campaignId:p.campaignId,actor:s.access.sessionUserId,rules})};
}
export function connectCreatedRewards(s:State,before:ReturnType<typeof eventRules>,p:RewardPlan,rewards:RewardDefinition[]){
 const r=structuredClone(before);r.tiers=campaignRewardTiers(s,p.campaignId).map(t=>({id:t.id,name:t.name,scoreMin:t.scoreMin,scoreMax:t.scoreMax}));
 // Keep the previously effective rule stable when adding the first campaign tier.
 // Deriving a new default after insertion would silently change the earning mode.
 if(eventRules(s,p.campaignId).rewardMode!==before.rewardMode)platformState(s).rules[p.campaignId]=structuredClone(r);
 const connection=rewardEarningConnection(s,p);
 if(p.connectRules){
  requirePermission(s,'campaign.edit',{campaignId:p.campaignId});requirePermission(s,'rewards.manage',{campaignId:p.campaignId});
  if(!connection.canApply)throw Error(connection.reason);
  r.rewardMode=connection.desired as typeof r.rewardMode;
  if(p.eligibility==='score'&&!r.automaticTierPools)for(const reward of rewards){const tierId=reward.tierId!;let binding=r.bindings.find(b=>b.tierId===tierId&&b.brandId===reward.brandId);if(!binding){binding={tierId,brandId:reward.brandId,rewardIds:[]};r.bindings.push(binding);}binding.rewardIds=[...new Set([...binding.rewardIds,reward.id])];}
  if(p.eligibility==='mission'){const mission=r.missions.find(m=>m.id===p.missionId);if(!mission)throw Error('Choose a current campaign mission.');mission.rewardIds=[...new Set([...mission.rewardIds,...rewards.map(r=>r.id)])];}
  saveEventRules(s,r);
 }else if(!connection.ready){audit(s,'Reward awaiting earning connection',rewards.map(r=>r.name).join(', '),'Created for setup. New rewards are not connected to an earning rule.',p.campaignId);}
}

export function rewardEarningStatus(s:State,reward:RewardDefinition){
 requirePermission(s,'rewards.view',{campaignId:reward.campaignId,brandId:reward.brandId});
 if(reward.clientId!==s.activeClient||!s.rewards.some(r=>r.id===reward.id&&r.clientId===s.activeClient))throw Error('Reward is outside this workspace.');
 const campaign=s.campaigns.find(c=>c.id===reward.campaignId&&c.clientId===s.activeClient)!;if(reward.fulfillment==='grab'&&configuredResultProvider(s,reward.campaignId)?.id!=='grab')return {connected:false,label:'Result connection required'};if(!effectiveSetup(s,campaign).reward)return {connected:false,label:'Campaign rewards disabled'};
 const r=eventRules(s,reward.campaignId),hasRange=reward.scoreMin!==null||reward.scoreMax!==null,tier=r.tiers.find(t=>t.id===reward.tierId||hasRange&&t.scoreMin===reward.scoreMin&&t.scoreMax===reward.scoreMax);
 const mission=['mission','both'].includes(r.rewardMode)&&r.missions.some(m=>m.rewardIds.includes(reward.id));
 const binding=tier?(r.bindings.find(b=>b.tierId===tier.id&&b.brandId===reward.brandId)??r.bindings.find(b=>b.tierId===tier.id&&b.brandId===null)):undefined;
 const score=['score_tier','both'].includes(r.rewardMode)&&!!tier&&(r.automaticTierPools||!!binding?.rewardIds.includes(reward.id));
 return {connected:mission||score||r.rewardMode==='completion'&&!hasRange,label:mission?'Campaign mission':score?'Campaign score tier':r.rewardMode==='completion'&&!hasRange?'Qualifying wins':'Awaiting earning connection'};
}
