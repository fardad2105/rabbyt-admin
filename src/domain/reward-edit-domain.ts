import {configuredResultProvider} from './result-integrations.ts';
import type {State} from './model.ts';
import type {RewardPlan} from './reward-plan-types.ts';
import type {RewardDefinition} from './domain-types.ts';
import {effectiveSetup} from './model.ts';
import {can,requirePermission,audit} from './access.ts';
import {rewardOrThrow,campaignOrThrow,inventory,finiteNumber,versionForCampaign,previewVoucherImport,applyVoucherImport} from './domain.ts';
import {rewardHasAwards} from './reward-awards.ts';
import {rewardMoneyFromInput,rewardValueFromInput} from './reward-values.ts';
import {rewardConfigurationError,rewardTypes,kindOf,availableFlows,scoreEligibilityLabel,rewardValue} from './reward-types.ts';
import {campaignRewardFlows} from './result-integrations.ts';
import {campaignRewardTiers,prepareRewardTier} from './reward-tiers.ts';
import {localInputToUtc,utcToLocalInput,validateRewardAvailability} from './reward-availability.ts';
import {eventRules,platformState,saveEventRules} from './event-rules.ts';
import {rewardEarningConnection,rewardEarningStatus} from './reward-earning.ts';
import {costToken,setRewardUnitCost,rewardFinance,moneyText} from './reward-finance.ts';
export type RewardEditPane='details'|'earning'|'stock'|'review';
export interface RewardEditPlan extends RewardPlan {
 pane:RewardEditPane;editSharedTier:boolean;reviewToken?:string;
 edit:{rewardId:string;baseline:string;original:Record<string,string>;startsAt?:string|null;expiresAt?:string|null};
}
export interface RewardEditChange {key:string;label:string;before:string;after:string;shared?:boolean;financial?:boolean}
const key=(s:State,id:string)=>[s.activeClient,s.access.sessionUserId,id].join('::');
const full=(s:State,id:string)=>can(s,'campaign.edit',{campaignId:id})&&can(s,'rewards.manage',{campaignId:id});
const scope=(r:RewardDefinition)=>({campaignId:r.campaignId,brandId:r.brandId});
export function canEditReward(s:State,r:RewardDefinition){return can(s,'rewards.view',scope(r))&&(can(s,'rewards.manage',scope(r))||can(s,'budgets.manage',scope(r)));}
const price=(r:RewardDefinition)=>r.unitCost==null?'Unknown':moneyText(Math.round(r.unitCost*100),r.currency);
function references(s:State,r:RewardDefinition){const rules=eventRules(s,r.campaignId);return {rules,missions:rules.missions.filter(m=>m.rewardIds.includes(r.id)),bindings:rules.bindings.filter(b=>b.rewardIds.includes(r.id))};}
export function rewardEditLocks(s:State,r:RewardDefinition,at=new Date().toISOString()){
 const codes=s.vouchers.filter(v=>v.clientId===r.clientId&&v.campaignId===r.campaignId&&v.rewardId===r.id),claims=(s.rewardFulfillments??[]).filter(f=>f.clientId===r.clientId&&f.campaignId===r.campaignId&&f.rewardId===r.id),awarded=rewardHasAwards(s,r.id,r.campaignId),active=(s.playPlatform?.sessions??[]).filter(p=>p.clientId===r.clientId&&p.campaignId===r.campaignId&&p.state==='active'&&Date.parse(p.expiresAt)>Date.parse(at));
 return {offer:awarded||codes.length>0||claims.length>0||active.length>0||!!r.costChanges?.length,name:awarded||codes.some(c=>!!c.assignedPlayId)||claims.length>0||active.length>0,activePlays:active.length,codes:codes.length,claims:claims.length,awarded};
}
function values(s:State,r:RewardDefinition){const c=campaignOrThrow(s,r.campaignId),refs=references(s,r),tiers=campaignRewardTiers(s,r.campaignId),tier=tiers.find(t=>t.id===r.tierId)??tiers.find(t=>t.scoreMin===r.scoreMin&&t.scoreMax===r.scoreMax),hasRange=r.scoreMin!==null||r.scoreMax!==null;return {campaignId:r.campaignId,brandId:r.brandId,name:r.name,kind:kindOf(r),customType:r.customType??'',faceValue:String(r.faceValue),currency:r.currency,unitCost:can(s,'budgets.view',scope(r))&&r.unitCost!=null?String(r.unitCost):'',fulfillment:r.fulfillment,quantity:String(r.fulfillment==='codes'?r.plannedQuantity??s.vouchers.filter(v=>v.clientId===r.clientId&&v.rewardId===r.id).length:r.quantity),eligibility:hasRange?'score':refs.missions.length?'mission':'all',tierId:tier?.id??'new',tierName:tier?.name??r.tierName??'',scoreMin:r.scoreMin===null?'':String(r.scoreMin),scoreMax:r.scoreMax===null?'':String(r.scoreMax),missionId:refs.missions[0]?.id??'',pointsValue:r.pointsValue===undefined?'':String(r.pointsValue),instructions:r.instructions??'',deliveryUrl:r.deliveryUrl??'',startsAt:utcToLocalInput(r.startsAt,c.timezone),expiresAt:utcToLocalInput(r.expiresAt,c.timezone)} as const;}
function fingerprint(s:State,r:RewardDefinition){const cost=can(s,'budgets.view',scope(r)),{unitCost,costChanges,...offer}=r;return JSON.stringify({finance:[r.brandId,''].filter(brandId=>can(s,'budgets.view',{campaignId:r.campaignId,...(brandId?{brandId}:{})})).map(brandId=>rewardFinance(s,r.campaignId,brandId).groups),actor:s.access.sessionUserId,workspace:s.activeClient,reward:offer,...(cost?{unitCost,costChanges}:{}),tiers:campaignRewardTiers(s,r.campaignId),rules:eventRules(s,r.campaignId),codes:s.vouchers.filter(v=>v.clientId===r.clientId&&v.rewardId===r.id).map(v=>[v.id,v.startsAt,v.expiresAt,!!v.assignedPlayId]),awards:s.activity.filter(p=>p.clientId===r.clientId&&p.campaignId===r.campaignId&&p.rewardId===r.id).map(p=>[p.id,p.award]),modern:s.playPlatform?.awards.filter(a=>a.clientId===r.clientId&&a.campaignId===r.campaignId&&a.reward?.id===r.id).map(a=>[a.id,a.status]),claims:s.rewardFulfillments?.filter(f=>f.clientId===r.clientId&&f.rewardId===r.id).map(f=>[f.id,f.status]),enabled:effectiveSetup(s,campaignOrThrow(s,r.campaignId)).reward});}
function requireEditor(s:State,p:RewardEditPlan){const r=rewardOrThrow(s,p.edit.rewardId);if(p.workspaceId!==s.activeClient||p.actorId!==s.access.sessionUserId||p.campaignId!==r.campaignId||p.brandId!==r.brandId)throw Error('This edit is outside your workspace, campaign or brand access.');if(!canEditReward(s,r))throw Error('Your access does not allow reward edits.');if(!(campaignOrThrow(s,r.campaignId).brandIds??[campaignOrThrow(s,r.campaignId).brandId]).includes(r.brandId))throw Error('Restore this brand’s campaign participation before editing its reward.');return r;}
export function startRewardEdit(s:State,id:string,returnTo='/rewards',reload=false):RewardEditPlan {
 const r=rewardOrThrow(s,id);if(!canEditReward(s,r))throw Error('Your access does not allow reward edits.');const existing=s.rewardEditDrafts?.[key(s,id)];if(existing&&!reload){requireEditor(s,existing);return structuredClone(existing);}
 const original=values(s,r);returnTo=returnTo==='/campaigns/'+r.campaignId+'/rewards/'+r.id?returnTo:'/rewards/'+r.id;const p:RewardEditPlan={...original,flowVersion:2,workspaceId:s.activeClient,actorId:s.access.sessionUserId,token:'edit:'+key(s,id),step:0,returnTo,pane:'details',editSharedTier:false,csv:'',copies:[],edit:{rewardId:id,baseline:fingerprint(s,r),original:{...original},startsAt:r.startsAt,expiresAt:r.expiresAt}};
 requireEditor(s,p);saveRewardEdit(s,p);return structuredClone(p);
}
export function saveRewardEdit(s:State,p:RewardEditPlan){requireEditor(s,p);if(!['details','earning','stock','review'].includes(p.pane))throw Error('Choose a reward editing section.');(s.rewardEditDrafts??={})[key(s,p.edit.rewardId)]=structuredClone(p);}
export function discardRewardEdit(s:State,p:RewardEditPlan){requireEditor(s,p);delete s.rewardEditDrafts?.[key(s,p.edit.rewardId)];}
export function rewardEditIsStale(s:State,p:RewardEditPlan){try{return fingerprint(s,requireEditor(s,p))!==p.edit.baseline;}catch{return true;}}
function assignment(p:RewardPlan){return JSON.stringify([p.eligibility,p.eligibility==='score'?p.tierId:'',p.eligibility==='score'?p.tierName:'',p.eligibility==='score'?p.scoreMin===''?null:Number(p.scoreMin):null,p.eligibility==='score'?p.scoreMax===''?null:Number(p.scoreMax):null,p.eligibility==='mission'?p.missionId:'']);}
export function rewardEditConnection(s:State,p:RewardEditPlan){
 const r=requireEditor(s,p),base=rewardEarningConnection(s,p),old=p.edit.original as unknown as RewardPlan,assignmentChanged=assignment(p)!==assignment(old),refs=references(s,r),range=r.scoreMin!==null||r.scoreMax!==null,tier=refs.rules.tiers.find(t=>t.id===r.tierId)??refs.rules.tiers.find(t=>range&&t.scoreMin===r.scoreMin&&t.scoreMax===r.scoreMax),binding=tier?(refs.rules.bindings.find(b=>b.tierId===tier.id&&b.brandId===r.brandId)??refs.rules.bindings.find(b=>b.tierId===tier.id&&b.brandId===null)):undefined,wasConnected=p.eligibility==='mission'?['mission','both'].includes(refs.rules.rewardMode)&&refs.missions.some(m=>m.id===p.missionId):p.eligibility==='score'?['score_tier','both'].includes(refs.rules.rewardMode)&&!!tier&&(refs.rules.automaticTierPools||!!binding?.rewardIds.includes(r.id)):refs.rules.rewardMode==='completion'&&!range;
 const targetChanged=p.eligibility!==old.eligibility||p.eligibility==='score'&&p.tierId!==old.tierId||p.eligibility==='mission'&&p.missionId!==old.missionId,needsDetach=targetChanged&&(refs.missions.length>0||!refs.rules.automaticTierPools&&refs.bindings.length>0),sameMission=!targetChanged&&p.eligibility==='mission'&&wasConnected;
 const ready=!needsDetach&&(sameMission||(!targetChanged&&wasConnected)||base.ready);
 const enabled=effectiveSetup(s,campaignOrThrow(s,r.campaignId)).reward;
 if(r.fulfillment==='grab'&&configuredResultProvider(s,r.campaignId)?.id!=='grab')return {...base,ready:false,canApply:false,assignmentChanged,targetChanged,needsDetach,effect:base.effect,reason:'This provider-backed reward needs Grab selected under Campaign Setup → Send game results. Stock and dates can still be edited.'};
 const effect=needsDetach?'Replace this reward’s existing mission/tier connections with the selected connection. Other rewards keep their assignments.':base.effect.replace('new rewards','reward');
 return {...base,ready:enabled&&ready,canApply:enabled&&full(s,r.campaignId)&&base.canApply,assignmentChanged,targetChanged,needsDetach,effect,reason:!enabled?'Campaign rewards are disabled. You can update the stock and dates; a campaign owner must enable rewards before connecting them.':ready?'This reward remains connected to the selected earning rule.':needsDetach?'Updating this assignment also changes its campaign earning connections.':base.reason};
}
function editTier(s:State,p:RewardEditPlan,r:RewardDefinition,changes:RewardEditChange[]){
 if(p.eligibility!=='score'){r.scoreMin=null;r.scoreMax=null;delete r.tierId;delete r.tierName;return;}
 const min=p.scoreMin.trim()?finiteNumber(p.scoreMin,'Minimum score'):null,max=p.scoreMax.trim()?finiteNumber(p.scoreMax,'Maximum score'):null,cap=versionForCampaign(s,campaignOrThrow(s,r.campaignId))!.capabilities;
 if(cap.scoring==='none')throw Error('This game does not report scores.');if(min===null&&max===null)throw Error('Set at least one score boundary.');if(min!==null&&max!==null&&max<min)throw Error('Maximum score must be at least minimum score.');if(cap.maxScore!==null&&min!==null&&min>cap.maxScore)throw Error('The tier minimum exceeds this game version’s maximum score.');
 const tier=campaignRewardTiers(s,r.campaignId).find(t=>t.id===p.tierId);
 if(p.editSharedTier){
  if(!tier)throw Error('Choose an existing shared tier.');if(!full(s,r.campaignId))throw Error('Changing a shared tier requires campaign-wide editing access.');
  const name=p.tierName.trim();if(!name||name.length>50)throw Error('Give the shared tier a name of 1–50 characters.');if(campaignRewardTiers(s,r.campaignId).some(t=>t.id!==tier.id&&t.name.toLowerCase()===name.toLowerCase()))throw Error('Another tier already uses that name.');
  const linked=s.rewards.filter(x=>x.clientId===s.activeClient&&x.campaignId===r.campaignId&&(x.tierId===tier.id||!x.tierId&&x.scoreMin===tier.scoreMin&&x.scoreMax===tier.scoreMax));
  const target=tier.derived?prepareRewardTier(s,{campaignId:r.campaignId,tierId:tier.id,scoreMin:tier.scoreMin,scoreMax:tier.scoreMax}):{tierId:tier.id};const saved=s.rewardScoreTiers!.find(t=>t.id===target.tierId)!;Object.assign(saved,{name,scoreMin:min,scoreMax:max});
  for(const x of linked){Object.assign(x,{tierId:saved.id,tierName:name,scoreMin:min,scoreMax:max});}Object.assign(r,{tierId:saved.id,tierName:name,scoreMin:min,scoreMax:max});
  const rules=s.playPlatform?.rules[r.campaignId];if(rules&&tier.id!==saved.id)for(const b of rules.bindings)if(b.tierId===tier.id)b.tierId=saved.id;
  changes.push({key:'sharedTier',label:'Shared campaign tier',before:tier.name+' · '+scoreEligibilityLabel(tier),after:name+' · '+scoreEligibilityLabel(saved),shared:true});
  return;
 }
 if(p.tierId==='new'&&!full(s,r.campaignId))throw Error('A campaign owner must create new campaign tiers.');
 const selected=prepareRewardTier(s,{campaignId:r.campaignId,tierId:p.tierId,tierName:p.tierName,scoreMin:min,scoreMax:max});const current=campaignRewardTiers(s,r.campaignId).find(t=>t.id===selected.tierId);if(!current)throw Error('Choose a campaign tier.');Object.assign(r,{...selected,scoreMin:current.scoreMin,scoreMax:current.scoreMax});
}
export function previewRewardEdit(s:State,p:RewardEditPlan,at=new Date().toISOString()){
 const source=requireEditor(s,p);if(rewardEditIsStale(s,p))throw Error('This reward or its earning rules changed. Reload the latest version before reviewing.');
 const next=structuredClone(s),r=rewardOrThrow(next,source.id),locks=rewardEditLocks(s,source,at),before=eventRules(s,r.campaignId),connection=rewardEditConnection(s,p),changes:RewardEditChange[]=[];
 const add=(key:string,label:string,a:unknown,b:unknown,financial=false)=>{if(String(a??'')!==String(b??''))changes.push({key,label,before:String(a??''),after:String(b??''),financial});};
 const name=p.name.trim();if(!name||name.length>100)throw Error('Give the reward a name of 1–100 characters.');
 const face=rewardValueFromInput(p.kind,p.faceValue),quantity=finiteNumber(p.quantity,'Quantity',0,true);if(!p.quantity.trim())throw Error('Set the total allocation or code target.');
 if(!rewardTypes.some(t=>t.id===p.kind)||!['MYR','IDR'].includes(p.currency))throw Error('Choose a valid reward type and currency.');
 const points=p.kind==='points'?finiteNumber(p.pointsValue,'Points per award',1,true):undefined,config={...r,kind:p.kind,customType:p.customType.trim()||undefined,pointsValue:points,instructions:p.instructions.trim()||undefined,deliveryUrl:p.kind==='digital'?p.deliveryUrl.trim()||undefined:undefined,fulfillment:p.fulfillment,faceValue:face,currency:p.currency};
 const configError=rewardConfigurationError(config);if(configError)throw Error(configError);
 const offerChanged=kindOf(r)!==p.kind||r.faceValue!==face||r.currency!==p.currency||r.fulfillment!==p.fulfillment||(r.customType??'')!==(config.customType??'')||(r.pointsValue??undefined)!==points||(r.instructions??'')!==(config.instructions??'')||(r.deliveryUrl??'')!==(config.deliveryUrl??'');
 if(locks.offer&&offerChanged)throw Error('This offer has codes, awards, fulfilment or price history. Copy it as a new reward to change its terms.');if(locks.name&&name!==r.name)throw Error('The recorded reward name is protected. Copy it as a new reward for a renamed offer.');
 if(offerChanged&&!campaignRewardFlows(next,r.campaignId,versionForCampaign(next,campaignOrThrow(next,r.campaignId))!.capabilities,p.kind).includes(p.fulfillment))throw Error('Choose a delivery flow supported by this reward and campaign.');
 const zone=campaignOrThrow(s,r.campaignId).timezone,starts=p.startsAt===p.edit.original.startsAt?p.edit.startsAt:localInputToUtc(p.startsAt??'',zone),ends=p.expiresAt===p.edit.original.expiresAt?p.edit.expiresAt:localInputToUtc(p.expiresAt??'',zone);validateRewardAvailability({startsAt:starts,expiresAt:ends});
 add('name','Reward name',r.name,name);add('kind','Reward type',kindOf(r),p.kind);add('customType','Custom reward type',r.customType,config.customType);add('currency','Currency',r.currency,p.currency);add('value','Value per reward',rewardValue(r),rewardValue(config));add('delivery','Delivery',r.fulfillment,p.fulfillment);add('instructions','Fulfilment instructions',r.instructions,p.instructions.trim());add('url','Delivery URL',r.deliveryUrl,config.deliveryUrl);add('startsAt','Earning starts',r.startsAt??'Immediately',starts??'Immediately');add('expiresAt','Earning ends',r.expiresAt??'No fixed end',ends??'No fixed end');
 const oldTarget=r.fulfillment==='codes'?r.plannedQuantity??locks.codes:r.quantity;add('quantity',p.fulfillment==='codes'?'Code target':'Total allocation',oldTarget,quantity);
 const oldStock=inventory(s,r.campaignId,at,r.brandId).find(x=>x.reward.id===r.id)!;
 if(quantity<(p.fulfillment==='codes'?locks.codes:Math.max(oldStock.awarded,locks.claims)))throw Error(p.fulfillment==='codes'?'The target cannot be lower than the codes already imported.':'The allocation cannot be lower than already reserved or awarded units.');
 const selected=campaignRewardTiers(s,r.campaignId).find(t=>t.id===p.tierId),sharedChanged=!!(p.editSharedTier&&selected&&(selected.name!==p.tierName.trim()||selected.scoreMin!==(p.scoreMin.trim()?Number(p.scoreMin):null)||selected.scoreMax!==(p.scoreMax.trim()?Number(p.scoreMax):null)));
 const nonFinancial=offerChanged||changes.length>0||connection.assignmentChanged||sharedChanged||p.connectRules;
 if(nonFinancial)requirePermission(s,'rewards.manage',scope(r));
 if(offerChanged){if(r.currency!==p.currency)requirePermission(s,'budgets.manage',scope(r));for(const k of ['kind','customType','pointsValue','instructions','deliveryUrl','faceValue','currency','fulfillment'] as const){const value=config[k];if(value===undefined)delete (r as unknown as Record<string,unknown>)[k];else (r as unknown as Record<string,unknown>)[k]=value;}}
 r.name=name;if(starts!==source.startsAt)r.startsAt=starts;if(ends!==source.expiresAt)r.expiresAt=ends;
 if(p.fulfillment==='codes'){if(offerChanged||quantity!==oldTarget)r.plannedQuantity=quantity;if(offerChanged)r.quantity=0;}else{r.quantity=quantity;if(offerChanged)delete r.plannedQuantity;}if(offerChanged)r.mockGrabId=r.fulfillment==='grab'?(r.mockGrabId||'DEMO-EDIT-'+r.id.toUpperCase()):'';
 if(connection.assignmentChanged||sharedChanged){if(locks.activePlays)throw Error('Let active plays finish before changing this reward’s earning assignment.');editTier(next,{...p,editSharedTier:sharedChanged},r,changes);if(connection.targetChanged)add('earning','Earning assignment',p.edit.original.eligibility==='score'?(p.edit.original.tierName+' · '+p.edit.original.scoreMin+'–'+p.edit.original.scoreMax):p.edit.original.eligibility==='all'?'Qualifying wins':before.missions.find(m=>m.id===p.edit.original.missionId)?.name??'Campaign mission',p.eligibility==='score'?(r.tierName+' · '+scoreEligibilityLabel(r)):p.eligibility==='mission'?before.missions.find(m=>m.id===p.missionId)?.name??'Choose a mission':'Qualifying wins');}
 if(p.eligibility==='mission'&&!before.missions.some(m=>m.id===p.missionId&&(!m.brandId||m.brandId===r.brandId)))throw Error('Choose a mission available to this brand.');
 const rules=structuredClone(before);let rulesChanged=false;
 if(connection.needsDetach){if(!p.connectRules)throw Error('Review and confirm the campaign earning-connection change.');}
 if(p.connectRules){
  if(!connection.canApply)throw Error('This earning-connection change needs campaign-wide editing access.');
  if(connection.needsDetach){for(const m of rules.missions){m.rewardIds=m.rewardIds.filter(id=>id!==r.id);}for(const b of rules.bindings){b.rewardIds=b.rewardIds.filter(id=>id!==r.id);}}
  rules.rewardMode=connection.desired as typeof rules.rewardMode;
  if(p.eligibility==='score'&&!rules.automaticTierPools){if(rules.bindings.some(b=>b.tierId===r.tierId&&b.brandId===null))throw Error('Review this shared reward selection in campaign earning rules.');let b=rules.bindings.find(b=>b.tierId===r.tierId&&b.brandId===r.brandId);if(!b){b={tierId:r.tierId!,brandId:r.brandId,rewardIds:[]};rules.bindings.push(b);}b.rewardIds=[...new Set([...b.rewardIds,r.id])];}
  if(p.eligibility==='mission')rules.missions.find(m=>m.id===p.missionId)!.rewardIds=[...new Set([...rules.missions.find(m=>m.id===p.missionId)!.rewardIds,r.id])];
  rules.tiers=campaignRewardTiers(next,r.campaignId).map(t=>({id:t.id,name:t.name,scoreMin:t.scoreMin,scoreMax:t.scoreMax}));saveEventRules(next,rules);rulesChanged=JSON.stringify(before)!==JSON.stringify(eventRules(next,r.campaignId));if(rulesChanged)add('connection','Campaign earning connection',connection.current,connection.effect);
 }else if(connection.assignmentChanged&&!connection.ready&&!p.allowUnconnected)throw Error('Connect this assignment or explicitly keep the reward awaiting connection.');
 // Adding or moving the first tier must not silently change a previously derived mode.
 if(!p.connectRules&&eventRules(next,r.campaignId).rewardMode!==before.rewardMode)platformState(next).rules[r.campaignId]=structuredClone(before);
 if(can(s,'budgets.view',scope(source))){const cost=p.unitCost===p.edit.original.unitCost?(source.unitCost??null):rewardMoneyFromInput(p.unitCost,'Cost per award');if(cost!==(source.unitCost??null)){requirePermission(s,'budgets.manage',scope(source));setRewardUnitCost(next,r.id,p.unitCost,costToken(next,r),at);add('cost','Cost per future award',price(source),price(r),true);}}
 else if(p.unitCost!==p.edit.original.unitCost)throw Error('Cost fields are outside your financial access.');
 if(p.csv.trim()){requirePermission(s,'vouchers.import',scope(r));if(r.fulfillment!=='codes')throw Error('Only unique-code rewards accept code imports.');const batch=previewVoucherImport(next,r.id,p.csv);if(batch.errors.length)throw Error(batch.errors.slice(0,3).map(x=>'Row '+x.row+': '+x.reason).join(' '));if(locks.codes+batch.accepted.length>quantity)throw Error('The new batch exceeds the code target. Increase the target first.');const receipt=applyVoucherImport(next,batch);if(receipt.added)add('codes','Imported codes',locks.codes,locks.codes+receipt.added);}
 const stock=inventory(next,r.campaignId,at,r.brandId).find(x=>x.reward.id===r.id)!,atStart=r.startsAt&&Date.parse(r.startsAt)>Date.parse(at)?inventory(next,r.campaignId,r.startsAt,r.brandId).find(x=>x.reward.id===r.id)!.remaining:null;
 const finance=[{brandId:r.brandId,label:'Brand budget'},...(can(s,'budgets.view',{campaignId:r.campaignId})?[{brandId:'',label:'Campaign budget'}]:[])].filter(x=>can(s,'budgets.view',{campaignId:r.campaignId,...(x.brandId?{brandId:x.brandId}:{})})).map(x=>({...x,before:rewardFinance(s,r.campaignId,x.brandId).groups,after:rewardFinance(next,r.campaignId,x.brandId).groups}));
 const affected=sharedChanged?next.rewards.filter(x=>x.clientId===s.activeClient&&x.campaignId===r.campaignId&&x.tierId===r.tierId).map(x=>({id:x.id,name:x.name,brand:s.brands.find(b=>b.id===x.brandId&&b.clientId===s.activeClient)?.name??'Brand'})):[];
 const {costChanges:transientPrices,...stableReward}=r;if(!can(s,'budgets.view',scope(r)))delete (stableReward as Partial<RewardDefinition>).unitCost;
 const token=JSON.stringify({codeBatch:p.csv.trim(),baseline:p.edit.baseline,changes,offer:stableReward,shared:sharedChanged,affected,rules:rulesChanged?eventRules(next,r.campaignId):null});
 return {next,reward:r,changes,oldStock,stock,atStart,finance,affected,connection,locks,checkedAt:at,token,connected:rewardEarningStatus(next,r).connected};
}
export function commitRewardEdit(s:State,p:RewardEditPlan,at=new Date().toISOString()){
 const result=previewRewardEdit(s,p,at);if(!p.reviewToken||p.reviewToken!==result.token)throw Error('Review the latest changes before saving this reward.');
 if(result.changes.length){audit(result.next,'Reward updated',result.reward.name,result.changes.map(c=>c.label).join(', '),result.reward.campaignId);}
 delete result.next.rewardEditDrafts?.[key(s,p.edit.rewardId)];Object.assign(s,result.next);return s.rewards.find(r=>r.id===p.edit.rewardId)!;
}
