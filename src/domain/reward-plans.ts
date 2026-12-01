import {rewardFinance} from './reward-finance.ts';
import {rewardEarningConnection,connectCreatedRewards} from './reward-earning.ts';
import {eventRules} from './event-rules.ts';
import {rewardValueFromInput,rewardMoneyFromInput} from './reward-values.ts';
import {can} from './access.ts';
import {localInputToUtc,validateRewardAvailability} from './reward-availability.ts';
import type {State} from './model.ts';
import type {RewardPlan} from './reward-plan-types.ts';
import type {RewardCreationInput} from './rewards-domain.ts';
import {rewardCreationChoices,createManagedReward,previewManagedReward,rewardCatalogue} from './rewards-domain.ts';
import {finiteNumber,nullableNumber,inventory,versionForCampaign} from './domain.ts';
import {rewardTypes,rewardType,kindOf} from './reward-types.ts';

function choiceFor(s:State,p:RewardPlan,partial=false){
  if(p.deletedAt)throw Error('This reward draft has been deleted.');
  if(p.workspaceId!==s.activeClient||p.actorId!==s.access.sessionUserId)throw Error('This reward draft is outside your access.');
  const choices=rewardCreationChoices(s);
  if(partial&&!p.campaignId&&!p.brandId&&choices.length)return undefined;
  const choice=choices.find(x=>x.campaign.id===p.campaignId&&(partial&&!p.brandId||x.brands.some(b=>b.id===p.brandId)));
  if(!choice)throw Error('This draft’s campaign or brand is no longer available to you.');
  return choice;
}
export function rewardDraftsFor(s:State){
  return Object.values(s.rewardCreationDrafts??{}).filter(p=>{try{choiceFor(s,p,true);return true;}catch{return false;}}).reverse().map(p=>structuredClone(p));
}
export function deletedRewardDraftsFor(s:State){return Object.values(s.rewardCreationDrafts??{}).filter(p=>{if(!p.deletedAt)return false;try{choiceFor(s,{...p,deletedAt:undefined},true);return true;}catch{return false;}}).reverse().map(p=>structuredClone(p));}
export function getRewardDraft(s:State,token:string){
  const p=s.rewardCreationDrafts?.[token];
  if(!p)throw Error('This reward draft is no longer available.');
  choiceFor(s,p,true);return structuredClone(p);
}
export function startRewardDraft(s:State,target:{campaignId?:string;brandId?:string;returnTo?:string;fresh?:boolean;chooseScope?:boolean}={}){
  const choices=rewardCreationChoices(s),choice=target.campaignId?choices.find(x=>x.campaign.id===target.campaignId):choices[0];
  if(!choice)throw Error('Choose an editable campaign with rewards enabled.');
  if(target.brandId&&!choice.brands.some(b=>b.id===target.brandId))throw Error('This brand is outside your reward access.');
  const existing=!target.fresh&&rewardDraftsFor(s).find(p=>(!target.campaignId||p.campaignId===target.campaignId)&&(!target.brandId||p.brandId===target.brandId));
  if(existing)return existing;
  const kind=rewardTypes.find(t=>t.flows.some(f=>choice.modes.includes(f)))!.id;
  const p:RewardPlan={workspaceId:s.activeClient,actorId:s.access.sessionUserId,token:'reward-creation-'+s.nextId++,step:0,
    returnTo:target.returnTo==='/campaigns/'+choice.campaign.id+'/rewards'?target.returnTo:'/rewards',
    campaignId:choice.campaign.id,brandId:target.brandId??choice.brands[0].id,kind,customType:'',name:'',faceValue:'',
    currency:choice.campaign.marketId==='id'?'IDR':'MYR',unitCost:'',fulfillment:rewardType({kind}).flows.find(f=>choice.modes.includes(f))!,
    quantity:'100',csv:'',eligibility:'all',tierId:'new',tierName:'',scoreMin:'',scoreMax:'',pointsValue:'100',instructions:'',deliveryUrl:''};
  if(target.chooseScope){p.flowVersion=2;p.furthestStep=0;p.quantity='';p.pointsValue='';if(!target.campaignId){p.campaignId='';p.brandId='';}else if(!target.brandId&&choice.brands.length>1)p.brandId='';}
  if(target.chooseScope&&p.campaignId)suggestRewardEarning(s,p);
  saveRewardDraft(s,p);return p;
}
export function suggestRewardEarning(s:State,p:RewardPlan){const r=eventRules(s,p.campaignId);if(['score_tier','both'].includes(r.rewardMode)){p.eligibility='score';p.tierId='';p.tierName='';p.scoreMin='';p.scoreMax='';}else if(r.rewardMode==='mission'&&r.missions.length){p.eligibility='mission';p.missionId='';}return p;}
export function saveRewardDraft(s:State,p:RewardPlan){
  choiceFor(s,p,true);
  const old=s.rewardCreationDrafts?.[p.token];
  if(old?.deletedAt)throw Error('This reward draft has been deleted.');
  if(old&&(old.actorId!==p.actorId||old.workspaceId!==p.workspaceId))throw Error('This reward draft is outside your access.');
  if(!Number.isInteger(p.step)||p.step<0||p.step>3)throw Error('Choose a valid reward creation step.');
  (s.rewardCreationDrafts??={})[p.token]=structuredClone(p);
}
export function discardRewardDraft(s:State,token:string){getRewardDraft(s,token);const p=s.rewardCreationDrafts![token];p.deletedAt=new Date().toISOString();return p.deletedAt;}
export function restoreRewardDraft(s:State,token:string,deletedAt:string){const p=s.rewardCreationDrafts?.[token];if(!p||p.workspaceId!==s.activeClient||p.actorId!==s.access.sessionUserId||p.deletedAt!==deletedAt)throw Error('This deleted draft is outside your access or has changed.');const copy={...p};delete copy.deletedAt;choiceFor(s,copy,true);delete p.deletedAt;return p;}
export function rewardDraftInput(s:State,p:RewardPlan):RewardCreationInput {
  const choice=choiceFor(s,p)!;
  if(p.eligibility!=='all'&&p.eligibility!=='score'&&p.eligibility!=='mission')throw Error('Choose who can earn this reward.');
  if(p.eligibility==='score'&&!p.tierId)throw Error('Choose a campaign score tier or create one.');
  if(p.eligibility==='mission'){const mission=eventRules(s,p.campaignId).missions.find(m=>m.id===p.missionId);if(!mission||mission.brandId&&mission.brandId!==p.brandId)throw Error('Choose a mission available to this brand.');}
  if(p.flowVersion===2&&p.eligibility==='score'&&p.tierId==='new'&&(!can(s,'campaign.edit',{campaignId:p.campaignId})||!can(s,'rewards.manage',{campaignId:p.campaignId})))throw Error('A campaign owner must create new campaign tiers. Choose an existing tier or save this draft for setup.');
  if(p.eligibility==='score'&&choice.scoring==='none')throw Error('This game does not report scores. Use all qualifying wins.');
  const scoreMin=p.eligibility==='score'?nullableNumber(p.scoreMin,'Minimum score'):null;
  const scoreMax=p.eligibility==='score'?nullableNumber(p.scoreMax,'Maximum score'):null;
  if(p.eligibility==='score'&&(!p.tierId||p.tierId==='new')&&(!p.tierName.trim()||p.tierName.trim().length>50))throw Error('Give the score tier a name of 1–50 characters.');
  if(p.eligibility==='score'&&scoreMin===null&&scoreMax===null)throw Error('Set at least one score boundary for this tier.');
  if(p.flowVersion===2&&p.eligibility==='score'){const cap=versionForCampaign(s,s.campaigns.find(c=>c.id===p.campaignId)!)!.capabilities;if(cap.maxScore!==null&&scoreMin!==null&&scoreMin>cap.maxScore)throw Error('The tier minimum is higher than this game version’s maximum score.');}
  if(scoreMin!==null&&scoreMax!==null&&scoreMax<scoreMin)throw Error('Maximum score must be at least minimum score.');
  const campaign=s.campaigns.find(c=>c.id===p.campaignId&&c.clientId===s.activeClient)!,availability={startsAt:localInputToUtc(p.startsAt??'',campaign.timezone),expiresAt:localInputToUtc(p.expiresAt??'',campaign.timezone)};validateRewardAvailability(availability);
  return {...availability,token:p.token,campaignId:p.campaignId,brandId:p.brandId,name:p.name.trim(),kind:p.kind,
    faceValue:rewardValueFromInput(p.kind,p.faceValue),currency:p.currency,unitCost:can(s,'budgets.manage',{campaignId:p.campaignId,brandId:p.brandId})?rewardMoneyFromInput(p.unitCost,'Cost per award'):null,
    fulfillment:p.fulfillment,quantity:finiteNumber(p.quantity,'Quantity',0,true),csv:p.fulfillment==='codes'?p.csv:'',scoreMin,scoreMax,...(p.eligibility==='score'?{tierId:p.tierId||'new',tierName:p.tierName}:{}),
    ...(p.kind==='custom'?{customType:p.customType}:{}),...(p.kind==='points'?{pointsValue:finiteNumber(p.pointsValue,'Points per award',1,true)}:{}),
    instructions:p.instructions,...(p.kind==='digital'?{deliveryUrl:p.deliveryUrl}:{})};
}
export function previewRewardDraft(s:State,p:RewardPlan,at?:string){return previewManagedReward(s,rewardDraftInput(s,p),at??(p.flowVersion===2?new Date().toISOString():undefined));}
export function previewRewardBatch(s:State,p:RewardPlan,at=new Date().toISOString()){
 const connection=rewardEarningConnection(s,p),next=structuredClone(s),inputs=[rewardDraftInput(s,p)],created=[] as ReturnType<typeof createManagedReward>[];
 const seen=new Set([p.brandId]);for(const copy of p.copies??[]){if(seen.has(copy.brandId))throw Error('Choose each participating brand once.');seen.add(copy.brandId);const row={...p,...copy,copies:[],token:p.token+':'+copy.brandId,csv:''};inputs.push(rewardDraftInput(s,row));}
 for(let i=0;i<inputs.length;i++){const input={...inputs[i]};if(i&&p.eligibility==='score'){input.tierId=created[0].tierId;input.tierName=created[0].tierName;}created.push(createManagedReward(next,input,at));}
 const snapshots=created.map(r=>previewStock(next,r,at));
 const finance=[...[...seen].map(brandId=>({brandId,label:(s.brands.find(b=>b.clientId===s.activeClient&&b.id===brandId)?.name??'Brand')+' budget'})),...(can(s,'budgets.view',{campaignId:p.campaignId})?[{brandId:'',label:'Campaign budget'}]:[])].filter(x=>can(s,'budgets.view',{campaignId:p.campaignId,...(x.brandId?{brandId:x.brandId}:{})})).map(x=>({...x,groups:rewardFinance(next,p.campaignId,x.brandId).groups}));
 return {next,rewards:created,stocks:snapshots,connection,finance,checkedAt:at};
}
function previewStock(s:State,r:ReturnType<typeof createManagedReward>,at:string){const stock=inventory(s,r.campaignId,at,r.brandId).find(x=>x.reward.id===r.id)!;return {...stock,availableAtStart:r.startsAt&&Date.parse(r.startsAt)>Date.parse(at)?inventory(s,r.campaignId,r.startsAt,r.brandId).find(x=>x.reward.id===r.id)!.remaining:null};}
export function commitRewardDraft(s:State,p:RewardPlan,at=new Date().toISOString()){
 getRewardDraft(s,p.token);
 if(p.flowVersion!==2){const r=createManagedReward(s,rewardDraftInput(s,p));delete s.rewardCreationDrafts![p.token];return r;}
 const connection=rewardEarningConnection(s,p);if(p.ruleToken!==connection.token)throw Error('Campaign earning rules changed. Revisit Earning rules before creating this reward.');
 if(!connection.ready&&!p.connectRules&&!p.allowUnconnected)throw Error('Connect the earning rule, or explicitly save this reward awaiting connection.');
 if(p.connectRules&&!connection.canApply)throw Error('Only a campaign owner with campaign-wide reward access can apply this earning-rule change.');
 const before=eventRules(s,p.campaignId),batch=previewRewardBatch(s,p,at);
 connectCreatedRewards(batch.next,before,p,batch.rewards);delete batch.next.rewardCreationDrafts![p.token];Object.assign(s,batch.next);return s.rewards.find(r=>r.id===batch.rewards[0].id)!;
}
export function rewardTierContext(s:State,p:RewardPlan){
  choiceFor(s,p);
  return rewardCatalogue(s,{campaign:p.campaignId,brand:p.brandId}).rows.filter(x=>kindOf(x.reward)===p.kind&&(x.reward.scoreMin!==null||x.reward.scoreMax!==null)).map(x=>({id:x.reward.id,name:x.reward.name,scoreMin:x.reward.scoreMin,scoreMax:x.reward.scoreMax,faceValue:x.reward.faceValue,currency:x.reward.currency,kind:x.reward.kind,remaining:x.remaining}));
}
export function scoreRangesOverlap(a:{scoreMin:number|null;scoreMax:number|null},b:{scoreMin:number|null;scoreMax:number|null}){
  return Math.max(a.scoreMin??0,b.scoreMin??0)<=Math.min(a.scoreMax??Infinity,b.scoreMax??Infinity);
}
