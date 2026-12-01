import {resultConnectionRuleFields} from './result-integrations.ts';
import type {State} from './model.ts';
import type {EventRules,PlatformState} from './play-platform-types.ts';
import {requirePermission,audit} from './access.ts';
import {campaignOrThrow,versionForCampaign,limitsFor,finiteNumber} from './domain.ts';
import {effectiveSetup} from './model.ts';
import {campaignRewardTiers} from './reward-tiers.ts';
export function platformState(s:State):PlatformState{return s.playPlatform??={rules:{},players:[],sessions:[],awards:[],grabEvents:[]};}
export function eventRules(s:State,campaignId:string):EventRules{
 const c=campaignOrThrow(s,campaignId),saved=s.playPlatform?.rules[campaignId];if(saved&&saved.clientId===s.activeClient)return {...structuredClone(saved),...resultConnectionRuleFields(s,campaignId),tiers:campaignRewardTiers(s,c.id).map(t=>({id:t.id,name:t.name,scoreMin:t.scoreMin,scoreMax:t.scoreMax}))};
 const cap=versionForCampaign(s,c)!.capabilities,tiers=campaignRewardTiers(s,c.id),rewards=s.rewards.filter(r=>r.clientId===s.activeClient&&r.campaignId===c.id),bindings=tiers.flatMap(t=>{const groups=new Map<string,string[]>();for(const r of rewards.filter(r=>r.tierId===t.id||!r.tierId&&r.scoreMin===t.scoreMin&&r.scoreMax===t.scoreMax)){groups.set(r.brandId,[...(groups.get(r.brandId)??[]),r.id]);}return [...groups].map(([brandId,rewardIds])=>({tierId:t.id,brandId,rewardIds}));});
 const round=Math.min(60,limitsFor(s,c).sessionSeconds)*1000;
 return {clientId:s.activeClient,campaignId:c.id,rewardMode:!effectiveSetup(s,c).reward?'none':tiers.length?'score_tier':'completion',roundDurationMs:round,maxDurationMs:round,maxScore:cap.maxScore,maxScorePerSecond:null,winScore:cap.scoring==='none'?null:1,lives:null,awardPerPlayer:null,awardPerDay:null,awardTotal:null,...resultConnectionRuleFields(s,c.id),clientData:cap.clientTelemetry??!!cap.devices,automaticTierPools:true,tiers:tiers.map(t=>({id:t.id,name:t.name,scoreMin:t.scoreMin,scoreMax:t.scoreMax})),bindings,missions:[]};
}
export function validateEventRules(s:State,r:EventRules,checkRewardPermissions=true){
 const c=campaignOrThrow(s,r.campaignId),cap=versionForCampaign(s,c)!.capabilities;
 if(r.clientId!==s.activeClient)throw Error('Rules are outside this workspace.');
 if(!['score_tier','mission','both','completion','none'].includes(r.rewardMode))throw Error('Choose a supported reward mode.');
 if(['score_tier','both'].includes(r.rewardMode)&&cap.scoring==='none')throw Error('This game version does not report scores.');
 if(['mission','both'].includes(r.rewardMode)&&!cap.missions)throw Error('This game version does not report missions.');
 if(r.rewardMode!=='none'&&!effectiveSetup(s,c).reward)throw Error('Enable campaign rewards before configuring award rules.');
 for(const [name,value] of Object.entries({roundDurationMs:r.roundDurationMs,maxDurationMs:r.maxDurationMs}))finiteNumber(value,name,1,true);
 if(r.maxDurationMs>limitsFor(s,c).sessionSeconds*1000)throw Error('Maximum playtime cannot exceed session expiry.');
 if(r.roundDurationMs>r.maxDurationMs)throw Error('Round length cannot exceed maximum playtime.');
 for(const [name,value] of Object.entries({maxScore:r.maxScore,maxScorePerSecond:r.maxScorePerSecond,winScore:r.winScore,lives:r.lives,awardPerPlayer:r.awardPerPlayer,awardPerDay:r.awardPerDay,awardTotal:r.awardTotal}))if(value!==null)finiteNumber(value,name,0,['lives','awardPerPlayer','awardPerDay','awardTotal'].includes(name));
 if(cap.maxScore!==null&&(r.maxScore===null||r.maxScore>cap.maxScore))throw Error('Keep the game version’s score ceiling.');
 if(r.clientData&&!cap.clientTelemetry&&!cap.devices&&!cap.city)throw Error('This game version does not declare client evidence or audience fields.');
 const selected=resultConnectionRuleFields(s,c.id);if(r.grabEnabled!==selected.grabEnabled||r.tryAgainReward!==selected.tryAgainReward||(r.resultProviderId??null)!==selected.resultProviderId||(r.resultConnectionId??null)!==selected.resultConnectionId||JSON.stringify(r.resultConnectionSnapshot??null)!==JSON.stringify(selected.resultConnectionSnapshot))throw Error('Manage the destination in this campaign’s Send game results settings.');
 if(r.resultProviderId&&!(cap.resultReporting??cap.rewardModes.includes('grab')))throw Error('This game version does not support external result reporting.');
 if(r.grabEnabled&&(!r.tryAgainReward.trim()||r.tryAgainReward.length>100))throw Error('Set a valid no-win provider reference.');
 const tiers=campaignRewardTiers(s,c.id),participants=c.brandIds??[c.brandId],seen=new Set<string>();
 for(const b of r.bindings){const key=b.tierId+'@'+b.brandId;if(seen.has(key))throw Error('Use one reward binding per tier and brand.');seen.add(key);if(!tiers.some(t=>t.id===b.tierId)||b.brandId&&!participants.includes(b.brandId))throw Error('Choose this campaign’s tiers and participating brands.');if(new Set(b.rewardIds).size!==b.rewardIds.length)throw Error('A reward appears twice in a binding.');for(const id of b.rewardIds){const reward=s.rewards.find(x=>x.clientId===s.activeClient&&x.campaignId===c.id&&x.id===id);if(!reward||!participants.includes(reward.brandId)||b.brandId&&reward.brandId!==b.brandId)throw Error('A tier reward belongs to another brand or campaign.');if(checkRewardPermissions)requirePermission(s,'rewards.manage',{campaignId:c.id,brandId:reward.brandId});}}
 if(r.missions.length>16||new Set(r.missions.map(m=>m.id)).size!==r.missions.length)throw Error('Use up to 16 uniquely named missions.');
 for(const m of r.missions){if(!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(m.id)||!m.name.trim()||m.name.length>100||!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(m.stat))throw Error('Give each mission a stable key, name and valid stat key.');finiteNumber(m.target,'Mission target');if(m.brandId&&!participants.includes(m.brandId))throw Error('Mission brand is not participating.');for(const id of m.rewardIds){const reward=s.rewards.find(x=>x.clientId===s.activeClient&&x.campaignId===c.id&&x.id===id);if(!reward||m.brandId&&reward.brandId!==m.brandId)throw Error('Mission reward scope does not match.');if(checkRewardPermissions)requirePermission(s,'rewards.manage',{campaignId:c.id,brandId:reward.brandId});}}
 return r;
}
export function saveEventRules(s:State,r:EventRules){requirePermission(s,'campaign.edit',{campaignId:r.campaignId});const before=eventRules(s,r.campaignId),rewardPolicy=(x:EventRules)=>JSON.stringify({rewardMode:x.rewardMode,automaticTierPools:x.automaticTierPools,bindings:x.bindings,missions:x.missions,awardPerPlayer:x.awardPerPlayer,awardPerDay:x.awardPerDay,awardTotal:x.awardTotal});if(rewardPolicy(before)!==rewardPolicy(r))requirePermission(s,'rewards.manage',{campaignId:r.campaignId});r={...r,tiers:campaignRewardTiers(s,r.campaignId).map(t=>({id:t.id,name:t.name,scoreMin:t.scoreMin,scoreMax:t.scoreMax}))};validateEventRules(s,r,false);const old=s.playPlatform?.rules[r.campaignId];if(JSON.stringify(old)===JSON.stringify(r))return r;platformState(s).rules[r.campaignId]=structuredClone(r);audit(s,'Game event rules updated',campaignOrThrow(s,r.campaignId).title,'Validation, tier/mission selection, award caps and result reporting. Existing sessions retain their saved rules.',r.campaignId);return r;}
