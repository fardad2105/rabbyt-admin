import {configuredResultProvider} from './result-integrations.ts';
import {rewardValueFromInput,rewardMoneyFromInput} from './reward-values.ts';
import {setRewardUnitCost,costToken} from './reward-finance.ts';
import {applyPlanBudgets,planBudgets} from './campaign-budgets.ts';
import {poolAvailability,poolEligibility} from './campaign-reward-config.ts';
import {utcToLocalInput,availabilityLabel} from './reward-availability.ts';
import {supportsRewardFlow,rewardExtras} from './reward-types.ts';
import type { State, Campaign } from './model.ts';
import type { Grant } from './access.ts';
import type { CampaignCreationPlan, CreationBrand, CreationPool, CampaignEditSource } from './campaign-create-types.ts';
import { effectiveSetup, saveCampaignSetup } from './model.ts';
import { can, requirePermission, participatingBrandIds, roleFor, saveMember, replaceCampaignBrandGrants, audit } from './access.ts';
import { campaignOrThrow, gameForCampaign, limitsFor, inventory, inventoryInstant, finiteNumber, nullableNumber, saveLimits, createReward, previewVoucherImport, applyVoucherImport } from './domain.ts';
import { addCreationBrand, creationRoles, selectedCreationBrands, requireCampaignPlan, validateCampaignBasics, validateCampaignBrands, CreationError } from './campaign-create-domain.ts';

export const editPlanKey=(s:State,id:string)=>s.activeClient+'::'+s.access.sessionUserId+'::'+id;
const fail=(step:number,message:string):never=>{throw new CreationError(step,message);};
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export interface CampaignEditChange { section:number; brand:string; label:string; before:string; after:string; kind:'added'|'removed'|'changed' }
const display=(v:unknown)=>v===null||v===undefined?'Not supplied':String(v);
const assignedCount=(s:State,rewardId:string)=>s.vouchers.filter(v=>v.clientId===s.activeClient&&v.rewardId===rewardId&&v.assignedPlayId).length;

function accessSource(s:State,id:string):CampaignEditSource['access'] {
  return s.access.memberships.filter(m=>m.workspaceId===s.activeClient).flatMap(m=>{
    const cells=m.grants.filter(g=>g.scope==='brand'&&g.campaignIds.length===1&&g.campaignIds[0]===id).flatMap(g=>(g.brandIds??[]).map(brandId=>({roleId:g.roleId,brandId})));
    if(!cells.length)return [];const u=s.access.users.find(u=>u.id===m.userId)!;return [{membershipId:m.id,userId:m.userId,name:u.name,email:u.email,status:m.status,cells:cells.sort((a,b)=>(a.brandId+'::'+a.roleId).localeCompare(b.brandId+'::'+b.roleId))}];
  }).sort((a,b)=>a.membershipId.localeCompare(b.membershipId));
}
function fingerprint(s:State,id:string,stockBrandIds:string[],withAccess:boolean) {
  const c=campaignOrThrow(s,id),rewards=s.rewards.filter(r=>r.clientId===s.activeClient&&r.campaignId===id&&stockBrandIds.includes(r.brandId)).sort((a,b)=>a.id.localeCompare(b.id)),ids=new Set(rewards.map(r=>r.id));
  const access=withAccess?accessSource(s,id):[],roleIds=new Set(access.flatMap(m=>m.cells.map(c=>c.roleId)));
  return JSON.stringify({budgets:(s.rewardBudgets??[]).filter(b=>b.workspaceId===s.activeClient&&b.campaignId===id&&can(s,'budgets.view',{campaignId:id,...(b.brandId?{brandId:b.brandId}:{})})),campaign:c,setup:effectiveSetup(s,c),review:s.drafts[id]??null,limits:limitsFor(s,c),brands:participatingBrandIds(s,id).map(id=>s.brands.find(b=>b.id===id)),hasActivity:s.activity.some(p=>p.clientId===s.activeClient&&p.campaignId===id)||s.pageVisits.some(p=>p.clientId===s.activeClient&&p.campaignId===id),rewards,vouchers:s.vouchers.filter(v=>v.clientId===s.activeClient&&v.campaignId===id&&ids.has(v.rewardId)).sort((a,b)=>a.id.localeCompare(b.id)).map(v=>({id:v.id,rewardId:v.rewardId,startsAt:v.startsAt,expiresAt:v.expiresAt,assigned:!!v.assignedPlayId})),awards:rewards.map(r=>({rewardId:r.id,count:s.activity.filter(p=>p.clientId===s.activeClient&&p.campaignId===id&&p.rewardId===r.id&&p.award==='awarded').length})),access,roles:s.access.roles.filter(r=>roleIds.has(r.id))});
}
export function editPlanIsStale(s:State,p:CampaignCreationPlan){return !!p.edit&&fingerprint(s,p.edit.campaignId,p.edit.source.stockBrandIds,p.edit.accessLoaded)!==p.edit.baseline;}
export function requireEditablePlan(s:State,p:CampaignCreationPlan) {
  requireCampaignPlan(s,p);if(!p.edit||p.edit.source.campaign.id!==p.edit.campaignId||p.edit.source.campaign.clientId!==s.activeClient)throw Error('This edit draft does not belong to the requested campaign.');
  campaignOrThrow(s,p.edit.campaignId);
  if(p.edit.accessLoaded&&!can(s,'members.manage'))throw new CreationError(3,'Your member-management permission changed. Reload the current campaign before continuing.');
  if(p.edit.source.stockBrandIds.some(brandId=>!can(s,'rewards.view',{campaignId:p.edit!.campaignId,brandId})))throw new CreationError(2,'Your stock permissions changed. Reload the current campaign before continuing.');
}
function populateBrand(s:State,p:CampaignCreationPlan,b:CreationBrand) {
  const id=p.edit!.campaignId;
  if(!b.brandId)return;b.budgets=planBudgets(s,id,b.brandId);
  if(can(s,'rewards.view',{campaignId:id,brandId:b.brandId})){
    b.pools=inventory(s,id,inventoryInstant,b.brandId).map(x=>({key:'existing-pool-'+x.reward.id,rewardId:x.reward.id,name:x.reward.name,startsAt:x.reward.startsAt===undefined?undefined:utcToLocalInput(x.reward.startsAt,p.timezone),expiresAt:x.reward.expiresAt===undefined?undefined:utcToLocalInput(x.reward.expiresAt,p.timezone),tierName:x.reward.tierName,scoreMin:x.reward.scoreMin===null?'':String(x.reward.scoreMin),scoreMax:x.reward.scoreMax===null?'':String(x.reward.scoreMax),...rewardExtras(x.reward),pointsValue:x.reward.pointsValue===undefined?undefined:String(x.reward.pointsValue),fulfillment:x.reward.fulfillment,faceValue:String(x.reward.faceValue),currency:x.reward.currency,unitCost:!can(s,'budgets.view',{campaignId:id,brandId:b.brandId})||x.reward.unitCost===null?'':x.reward.unitCost.toFixed(2),quantity:String(x.reward.fulfillment!=='codes'?x.reward.quantity:x.reward.plannedQuantity??x.initial),csv:''}));
  }
  if(p.edit!.accessLoaded){
    b.people=accessSource(s,id).flatMap(m=>m.cells.filter(c=>c.brandId===b.brandId).map((c,i)=>({key:'existing-person-'+p.nextKey++,membershipId:m.membershipId,name:m.name,email:m.email,roleId:c.roleId,originalRoleId:c.roleId})));
  }
}
export function getCampaignEditPlan(s:State,id:string):CampaignCreationPlan {
  requirePermission(s,'campaign.edit',{campaignId:id});const c=campaignOrThrow(s,id),key=editPlanKey(s,id),saved=s.editDrafts?.[key];
  if(saved){requireEditablePlan(s,saved);return saved;}
  const game=gameForCampaign(s,c)!,setup=effectiveSetup(s,c),limits=limitsFor(s,c),ids=participatingBrandIds(s,id),stockBrandIds=ids.filter(brandId=>can(s,'rewards.view',{campaignId:id,brandId})),accessLoaded=can(s,'members.manage');
  const pools=stockBrandIds.flatMap(brandId=>inventory(s,id,inventoryInstant,brandId)).map(x=>({reward:structuredClone(x.reward),initial:x.initial,remaining:x.remaining,awarded:x.awarded,assigned:assignedCount(s,x.reward.id)}));
  const source:CampaignEditSource={campaign:structuredClone(c),setup:structuredClone(setup),limits:structuredClone(limits),hasActivity:s.activity.some(p=>p.clientId===s.activeClient&&p.campaignId===id)||s.pageVisits.some(p=>p.clientId===s.activeClient&&p.campaignId===id),stockBrandIds,pools,access:accessLoaded?accessSource(s,id):[]};
  const p:CampaignCreationPlan={budgets:planBudgets(s,id,null),token:'campaign-edit-'+s.nextId++,workspaceId:s.activeClient,actorId:s.access.sessionUserId,step:0,furthest:4,nextKey:1,title:c.title,gameId:game.id,version:c.version,partnerId:c.partnerId,marketId:c.marketId,timezone:c.timezone,entry:setup.entry,objective:setup.objective,orderRule:setup.orderRule,total:limits.total===null?'':String(limits.total),daily:limits.daily===null?'':String(limits.daily),perPlayer:limits.perPlayer===null?'':String(limits.perPlayer),sessionSeconds:String(limits.sessionSeconds),limitIdentity:limits.identity,resetTimezone:limits.timezone,primaryKey:'',brandSearch:'',newBrandName:'',brands:[],edit:{campaignId:id,baseline:fingerprint(s,id,stockBrandIds,accessLoaded),accessLoaded,source}};
  for(const brandId of ids){const b=addCreationBrand(s,p,brandId);populateBrand(s,p,b);if(brandId===c.brandId)p.primaryKey=b.key;}
  s.editDrafts??={};s.editDrafts[key]=p;return p;
}
export function reloadCampaignEditPlan(s:State,id:string) {
  requirePermission(s,'campaign.edit',{campaignId:id});delete s.editDrafts?.[editPlanKey(s,id)];return getCampaignEditPlan(s,id);
}
export function addEditingBrand(s:State,p:CampaignCreationPlan,id:string,name='') {
  requireEditablePlan(s,p);const old=p.brands.find(b=>id?b.brandId===id:!b.brandId&&b.name.toLowerCase()===name.trim().toLowerCase()),b=addCreationBrand(s,p,id,name);
  if(!old&&id){populateBrand(s,p,b);if(can(s,'rewards.view',{campaignId:p.edit!.campaignId,brandId:id})&&!p.edit!.source.stockBrandIds.includes(id)){
    const base=JSON.parse(p.edit!.baseline),extra=JSON.parse(fingerprint(s,p.edit!.campaignId,[id],false));
    for(const key of ['rewards','vouchers','awards'])base[key]=[...base[key],...extra[key]].sort((a:{id?:string;rewardId?:string},b:{id?:string;rewardId?:string})=>(a.id??a.rewardId??'').localeCompare(b.id??b.rewardId??''));
    p.edit!.baseline=JSON.stringify(base);p.edit!.source.stockBrandIds.push(id);p.edit!.source.pools.push(...inventory(s,p.edit!.campaignId,inventoryInstant,id).map(x=>({reward:structuredClone(x.reward),initial:x.initial,remaining:x.remaining,awarded:x.awarded,assigned:assignedCount(s,x.reward.id)})));
  }}return b;
}
function ensureFresh(s:State,p:CampaignCreationPlan) {
  requireEditablePlan(s,p);if(fingerprint(s,p.edit!.campaignId,p.edit!.source.stockBrandIds,p.edit!.accessLoaded)!==p.edit!.baseline)fail(4,'This campaign changed after you opened the editor. Your draft is kept. Reload the current campaign to review the latest stock and access before saving.');
}
function legacyRoleAllowed(s:State,p:CampaignCreationPlan,b:CreationBrand,person:CreationBrand['people'][number]) {
  return p.edit!.source.access.some(m=>m.membershipId===person.membershipId&&m.cells.some(c=>c.brandId===b.brandId&&c.roleId===person.roleId))&&!!roleFor(s,person.roleId)&&!roleFor(s,person.roleId)!.permissions.some(p=>['members.manage','roles.manage','workspace.edit'].includes(p));
}
function saveBrandAccess(s:State,p:CampaignCreationPlan,brandIds:Map<string,string>,changes:CampaignEditChange[]) {
  const meta=p.edit!,id=meta.campaignId,list=selectedCreationBrands(p);
  if(!meta.accessLoaded){if(list.some(b=>b.people.length))fail(3,'Reload with member-management permission to edit brand access.');return;}
  requirePermission(s,'members.manage');const affected=new Set([...(meta.source.campaign.brandIds??[meta.source.campaign.brandId]),...brandIds.values()]),roles=new Set(creationRoles(s).map(r=>r.id));
  const groups=new Map<string,{membershipId:string;name:string;email:string;cells:{roleId:string;brandId:string}[]}>();
  for(const b of list)for(const person of b.people){
    const m=person.membershipId?s.access.memberships.find(m=>m.id===person.membershipId&&m.workspaceId===s.activeClient):undefined;
    if(person.membershipId&&!m)fail(3,'Choose a member belonging to this workspace.');
    const u=m?s.access.users.find(u=>u.id===m.userId):undefined,name=(u?.name??person.name).trim(),email=(u?.email??person.email).trim().toLowerCase();
    if(!name||name.length>80||!/^\S+@\S+\.\S+$/.test(email)||email.length>254)fail(3,b.name+': enter a name and a valid email address.');
    const user=s.access.users.find(u=>u.email.toLowerCase()===email),existing=s.access.memberships.find(m=>m.workspaceId===s.activeClient&&m.userId===user?.id);
    if(user?.platformAdmin)fail(3,'Platform administrators are managed separately.');
    if(!roles.has(person.roleId)&&!legacyRoleAllowed(s,p,b,person))fail(3,'Choose an available brand role. Administrative access cannot be assigned here.');
    const retainedSuspended=existing?.status==='suspended'&&meta.source.access.some(m=>m.membershipId===existing.id&&m.cells.some(c=>c.brandId===b.brandId));
    if(existing?.status==='suspended'&&!retainedSuspended)fail(3,name+' is suspended. Restore the membership before adding a new brand assignment.');
    let group=groups.get(email);if(!group){group={membershipId:existing?.id??m?.id??'',name,email,cells:[]};groups.set(email,group);}else if(!group.membershipId&&group.name!==name)fail(3,'Use the same display name for '+email+' across brand assignments.');
    if(!group.cells.some(c=>c.roleId===person.roleId&&c.brandId===brandIds.get(b.key)))group.cells.push({roleId:person.roleId,brandId:brandIds.get(b.key)!});
  }
  for(const m of s.access.memberships.filter(m=>m.workspaceId===s.activeClient)){
    const u=s.access.users.find(u=>u.id===m.userId)!,group=groups.get(u.email.toLowerCase()),before=m.grants.filter(g=>g.scope==='brand'&&g.campaignIds.length===1&&g.campaignIds[0]===id).flatMap(g=>(g.brandIds??[]).filter(bid=>affected.has(bid)).map(brandId=>({roleId:g.roleId,brandId})));
    const desired=group?.cells??[];const sorted=(cells:typeof desired)=>cells.map(c=>c.brandId+'::'+c.roleId).sort();
    if(same(sorted(before),sorted(desired))){if(group)groups.delete(u.email.toLowerCase());continue;}
    if(!before.length&&!desired.length)continue;
    const byRole=new Map<string,string[]>();for(const cell of desired){const ids=byRole.get(cell.roleId)??[];ids.push(cell.brandId);byRole.set(cell.roleId,ids);}
    const grants:Grant[]=[...[...byRole].map(([roleId,ids])=>({roleId,scope:'brand' as const,campaignIds:[id],brandIds:ids}))];
    try{replaceCampaignBrandGrants(s,m.id,id,[...affected],grants);}catch(error){fail(3,(error as Error).message);}
    groups.delete(u.email.toLowerCase());
  }
  for(const group of groups.values()){
    const byRole=new Map<string,string[]>();for(const cell of group.cells){const ids=byRole.get(cell.roleId)??[];ids.push(cell.brandId);byRole.set(cell.roleId,ids);}
    try{saveMember(s,{name:group.name,email:group.email,grants:[...byRole].map(([roleId,ids])=>({roleId,scope:'brand',campaignIds:[id],brandIds:ids}))});}catch(error){fail(3,(error as Error).message);}
  }
  const oldCells=meta.source.access.flatMap(m=>m.cells.filter(c=>affected.has(c.brandId)).map(c=>({...c,name:m.name,email:m.email}))),newCells=accessSource(s,id).flatMap(m=>m.cells.filter(c=>affected.has(c.brandId)).map(c=>({...c,name:m.name,email:m.email})));
  const keys=new Set([...oldCells,...newCells].map(c=>c.email+'::'+c.brandId));
  for(const key of keys){const old=oldCells.filter(c=>c.email+'::'+c.brandId===key),now=newCells.filter(c=>c.email+'::'+c.brandId===key),roles=(cells:typeof old)=>cells.map(c=>c.roleId).sort();if(same(roles(old),roles(now)))continue;const cell=now[0]??old[0],label=(cells:typeof old)=>cells.map(c=>roleFor(s,c.roleId)?.name??'Brand role').sort().join(', ');changes.push({section:3,brand:s.brands.find(b=>b.id===cell.brandId)?.name??'Brand',label:cell.name,before:old.length?label(old):'No brand assignment',after:now.length?label(now):'Brand assignment removed',kind:!old.length?'added':!now.length?'removed':'changed'});}
}
function editPool(s:State,p:CampaignCreationPlan,b:CreationBrand,r:CreationPool,bid:string,changes:CampaignEditChange[]) {
  const id=p.edit!.campaignId,original=r.rewardId?s.rewards.find(x=>x.id===r.rewardId&&x.clientId===s.activeClient&&x.campaignId===id&&x.brandId===bid):undefined;
  if(r.rewardId&&!original)fail(2,'An existing reward pool does not belong to this campaign and brand.');
  const target=finiteNumber(r.quantity,r.fulfillment==='codes'?'Code target':'Reward allocation',0,true),face=rewardValueFromInput(r.kind??'voucher',r.faceValue),parsedCost=original&&!can(s,'budgets.view',{campaignId:id,brandId:bid})?original.unitCost:rewardMoneyFromInput(r.unitCost,'Cost per award'),cost=original&&parsedCost!==null&&original.unitCost!==null&&Math.round(parsedCost*100)===Math.round(original.unitCost*100)?original.unitCost:parsedCost;
  if(original&&original.unitCost!==cost)requirePermission(s,'budgets.manage',{campaignId:id,brandId:bid});
  if(!original){
    try{
      const reward=createReward(s,{...poolAvailability(r,p.timezone),campaignId:id,brandId:bid,name:r.name,...rewardExtras({...r,pointsValue:r.kind==='points'?Number(r.pointsValue):undefined}),faceValue:face,currency:r.currency,unitCost:cost,fulfillment:r.fulfillment,quantity:r.fulfillment!=='codes'?target:0,mockGrabId:r.fulfillment==='grab'?'DEMO-EDIT-POOL':'',...poolEligibility(s,id,r),...(r.fulfillment==='codes'?{plannedQuantity:target}:{})});
      if(r.csv.trim()){if(r.fulfillment!=='codes')fail(2,'Reward allocations cannot contain voucher codes.');const check=previewVoucherImport(s,reward.id,r.csv);if(check.errors.length)fail(2,check.errors.slice(0,3).map(x=>'Row '+x.row+' '+x.reason).join(' '));if(check.accepted.length>target)fail(2,'The new code batch exceeds the target quantity.');applyVoucherImport(s,check);}
      changes.push({section:2,brand:b.name,label:r.name,before:'No pool',after:(r.fulfillment!=='codes'?target+' allocated units':target+' target codes')+' · new reward pool',kind:'added'});
    }catch(error){if(error instanceof CreationError)throw error;fail(2,b.name+': '+(error as Error).message);}return;
  }
  if(original.fulfillment!==r.fulfillment||JSON.stringify(rewardExtras(original))!==JSON.stringify(rewardExtras({...r,pointsValue:r.kind==='points'?Number(r.pointsValue):undefined}))||original.faceValue!==face||original.currency!==r.currency)fail(2,'Existing type, value, currency, points and fulfilment stay fixed. Add a new reward pool for a different offer.');
  const stock=inventory(s,id,inventoryInstant,bid).find(x=>x.reward.id===original.id)!,oldTarget=original.fulfillment!=='codes'?original.quantity:original.plannedQuantity??stock.initial;
  const availability=poolAvailability({...r,startsAt:r.startsAt===undefined?utcToLocalInput(original.startsAt,p.timezone):r.startsAt,expiresAt:r.expiresAt===undefined?utcToLocalInput(original.expiresAt,p.timezone):r.expiresAt},p.timezone),datesChanged=(availability.startsAt??null)!==(original.startsAt??null)||(availability.expiresAt??null)!==(original.expiresAt??null);
  const changed=datesChanged||original.name!==r.name.trim()||original.unitCost!==cost||target!==oldTarget||!!r.csv.trim();
  if(!changed)return;
  if(datesChanged||original.name!==r.name.trim()||target!==oldTarget||r.csv.trim())requirePermission(s,'rewards.manage',{campaignId:id,brandId:bid});
  if(stock.awarded||assignedCount(s,original.id)){if(original.name!==r.name.trim())fail(2,'This pool has recorded awards or voucher assignments. Its name is kept with that history; add a new pool for a changed offer.');}
  if(!r.name.trim()||r.name.length>100)fail(2,'Give the reward pool a name of 1–100 characters.');
  if(target!==oldTarget)changes.push({section:2,brand:b.name,label:r.name+' · '+(r.fulfillment!=='codes'?'allocation':'code target'),before:String(oldTarget),after:String(target),kind:'changed'});
  if(original.name!==r.name.trim())changes.push({section:2,brand:b.name,label:'Reward name',before:original.name,after:r.name.trim(),kind:'changed'});
  if(original.unitCost!==cost)changes.push({section:2,brand:b.name,label:r.name+' · unit cost',before:display(original.unitCost),after:display(cost),kind:'changed'});
  if(datesChanged){changes.push({section:2,brand:b.name,label:r.name+' · availability',before:availabilityLabel(original,p.timezone),after:availabilityLabel(availability,p.timezone),kind:'changed'});original.startsAt=availability.startsAt??null;original.expiresAt=availability.expiresAt??null;}
  if(original.fulfillment!=='codes'){
    if(r.csv.trim())fail(2,'Reward allocations cannot contain uploaded codes.');if(target<stock.awarded)fail(2,`${b.name}: ${stock.awarded} rewards were already awarded. The allocation cannot be lower than ${stock.awarded}.`);original.quantity=target;
  }else{
    let added=0;if(r.csv.trim()){
      const check=previewVoucherImport(s,original.id,r.csv);if(check.errors.length)fail(2,b.name+': '+check.errors.slice(0,3).map(x=>'Row '+x.row+' '+x.reason).join(' '));added=check.accepted.length;
      if(target<stock.initial+added)fail(2,`${b.name}: ${stock.initial} codes already exist and ${added} are new. Set the target to at least ${stock.initial+added}; changing a target never deletes codes.`);
      applyVoucherImport(s,check);changes.push({section:2,brand:b.name,label:r.name+' · code batch',before:stock.initial+' imported',after:(stock.initial+added)+' imported · '+check.skipped.length+' identical codes skipped',kind:added?'added':'changed'});
    }
    if(target<stock.initial+added)fail(2,`${b.name}: ${stock.initial} codes already exist. The target cannot remove imported or assigned codes; use at least ${stock.initial+added}.`);
    if(target!==oldTarget||original.plannedQuantity!==undefined)original.plannedQuantity=target;
  }
  original.name=r.name.trim();if(original.unitCost!==cost)setRewardUnitCost(s,original.id,cost===null?'':String(cost),costToken(s,original));
}
export function previewCampaignEdit(s:State,p:CampaignCreationPlan,includeAccess=true) {
  ensureFresh(s,p);const meta=p.edit!,{game,version}=validateCampaignBasics(s,p),list=validateCampaignBrands(s,p),current=campaignOrThrow(s,meta.campaignId),next=structuredClone(s),changes:CampaignEditChange[]=[];
  const pinChanged=p.gameId!==gameForCampaign(s,current)!.id||p.version!==current.version;
  if(pinChanged&&meta.source.hasActivity)fail(0,'This campaign has recorded activity. Keep its game/version pinned and create a separate campaign for a different game version.');
  if(configuredResultProvider(s,current.id)&&!(version.capabilities.resultReporting??version.capabilities.rewardModes.includes('grab')))fail(0,'The selected result connection needs a compatible game version. Choose None in Result connection settings first.');const eventConfig=s.playPlatform?.rules[current.id];if(pinChanged&&eventConfig&&((['mission','both'].includes(eventConfig.rewardMode)&&!version.capabilities.missions)||(['score_tier','both'].includes(eventConfig.rewardMode)&&version.capabilities.scoring==='none')||(version.capabilities.maxScore!==null&&(eventConfig.maxScore===null||eventConfig.maxScore>version.capabilities.maxScore))))fail(0,'The new version is incompatible with saved event rules. Update those rules first or create a separate campaign.');
  if(!can(s,'games.view')&&(p.gameId!==gameForCampaign(s,current)!.id||p.version!==current.version))fail(0,'Changing the pinned game/version requires game-library permission.');
  if(pinChanged&&s.rewards.some(r=>r.clientId===s.activeClient&&r.campaignId===current.id&&list.some(b=>b.brandId===r.brandId)&&(!supportsRewardFlow(version.capabilities,r.fulfillment)||(version.capabilities.scoring==='none'&&(r.scoreMin!==null||r.scoreMax!==null)))))fail(0,'The selected game version is incompatible with an existing reward pool. Keep a compatible game version or create a separate campaign.');
  const brandIds=new Map<string,string>();for(const b of list){let bid=b.brandId;if(!bid){bid='brand-'+next.nextId++;next.brands.push({id:bid,clientId:next.activeClient,name:b.name.trim()});audit(next,'Workspace brand created',b.name.trim(),'Created while editing '+current.title+'.',current.id);}brandIds.set(b.key,bid);}
  const beforeIds=meta.source.campaign.brandIds??[meta.source.campaign.brandId],afterIds=[...brandIds.values()];
  for(const bid of beforeIds.filter(id=>!afterIds.includes(id)))changes.push({section:1,brand:s.brands.find(b=>b.id===bid)?.name??'Brand',label:'Participation',before:'Participating',after:'Removed · history and pools retained',kind:'removed'});
  for(const bid of afterIds.filter(id=>!beforeIds.includes(id)))changes.push({section:1,brand:next.brands.find(b=>b.id===bid)!.name,label:'Participation',before:'Not participating',after:'Added to campaign',kind:'added'});
  const c=next.campaigns.find(c=>c.id===current.id)!,setup={...structuredClone(effectiveSetup(s,current)),reward:effectiveSetup(s,current).reward||list.some(b=>b.pools.length)};
  if(setup.reward&&!setup.rewardRule.trim())setup.rewardRule='Record awards from the configured brand pools. Credit and redemption remain unverified.';
  const proposed={...c,title:p.title.trim(),gameId:game.id,templateId:game.legacyTemplateId??game.id,version:p.version,partnerId:p.partnerId,marketId:p.marketId,timezone:p.timezone,brandId:brandIds.get(p.primaryKey)!,brandIds:afterIds,setup};
  for(const [label,a,b] of [['Campaign name',current.title,proposed.title],['Game',gameForCampaign(s,current)!.name,game.name],['Version',current.version,p.version],['Partner',current.partnerId,p.partnerId],['Market',current.marketId,p.marketId],['Reporting timezone',current.timezone,p.timezone],['Primary brand',s.brands.find(b=>b.id===current.brandId)?.name,next.brands.find(b=>b.id===proposed.brandId)?.name]] as const)if(a!==b)changes.push({section:label==='Primary brand'?1:0,brand:'Campaign',label,before:display(a),after:display(b),kind:'changed'});
  saveCampaignSetup(next,c.id,proposed);
  const oldLimits=limitsFor(s,current),limits={...oldLimits,identity:p.limitIdentity??oldLimits.identity,timezone:p.resetTimezone??oldLimits.timezone,total:nullableNumber(p.total,'Campaign cap',0,true),daily:nullableNumber(p.daily,'Daily cap',0,true),perPlayer:nullableNumber(p.perPlayer,'Per-identifier cap',0,true),sessionSeconds:finiteNumber(p.sessionSeconds,'Session expiry',1,true)};
  for(const [key,label] of [['total','Total starts'],['daily','Daily starts'],['perPlayer','Starts per identifier'],['sessionSeconds','Session expiry'],['identity','Limit identifier'],['timezone','Daily reset timezone']] as const)if(oldLimits[key]!==limits[key])changes.push({section:0,brand:'Campaign',label,before:oldLimits[key]===null?'Unlimited':display(oldLimits[key]),after:limits[key]===null?'Unlimited':display(limits[key]),kind:'changed'});
  saveLimits(next,c.id,limits);
  const seen=new Set<string>();for(const b of list)for(const r of b.pools){
    if(seen.has(r.rewardId??r.key))fail(2,'A reward pool appears more than once.');seen.add(r.rewardId??r.key);
    if(!r.rewardId&&!supportsRewardFlow(version.capabilities,r.fulfillment))fail(2,'This game version does not support the new reward pool’s fulfillment.');
    try{editPool(next,p,b,r,brandIds.get(b.key)!,changes);}catch(error){if(error instanceof CreationError)throw error;fail(2,b.name+': '+(error as Error).message);}
  }
  changes.push(...applyPlanBudgets(next,p,current.id,brandIds));
  if(includeAccess)saveBrandAccess(next,p,brandIds,changes);
  const stock=list.flatMap(b=>can(next,'rewards.view',{campaignId:c.id,brandId:brandIds.get(b.key)!})?inventory(next,c.id,inventoryInstant,brandIds.get(b.key)!):[]),members=meta.accessLoaded?accessSource(next,c.id):[],pending=meta.accessLoaded?members.filter(m=>m.status==='pending').length:null;
  return {next,campaign:c,changes,stock,brands:list.map(b=>({key:b.key,id:brandIds.get(b.key)!,name:next.brands.find(x=>x.id===brandIds.get(b.key))!.name,pools:stock.filter(r=>r.reward.brandId===brandIds.get(b.key)),people:members.flatMap(m=>m.cells.filter(cell=>cell.brandId===brandIds.get(b.key)).map(cell=>({name:m.name,email:m.email,roleId:cell.roleId,status:m.status})))})),pending,removed:beforeIds.filter(bid=>!afterIds.includes(bid))};
}
export function validateCampaignEditStep(s:State,p:CampaignCreationPlan,step:number) {
  requireEditablePlan(s,p);if(step===0){validateCampaignBasics(s,p);return;}if(step===1){validateCampaignBasics(s,p);validateCampaignBrands(s,p);return;}previewCampaignEdit(s,p,step>=3);
}
export function commitCampaignEdit(s:State,p:CampaignCreationPlan) {
  requireEditablePlan(s,p);const done=s.appliedCampaignEdits?.[p.token];if(done){if(done.workspaceId!==s.activeClient||done.actorId!==s.access.sessionUserId||done.campaignId!==p.edit!.campaignId)throw Error('Edit token is outside this member’s scope.');return campaignOrThrow(s,done.campaignId);}
  const result=previewCampaignEdit(s,p);if(!result.changes.length){delete s.editDrafts?.[editPlanKey(s,p.edit!.campaignId)];return campaignOrThrow(s,p.edit!.campaignId);}
  result.next.appliedCampaignEdits??={};result.next.appliedCampaignEdits[p.token]={workspaceId:s.activeClient,actorId:s.access.sessionUserId,campaignId:p.edit!.campaignId};delete result.next.editDrafts?.[editPlanKey(s,p.edit!.campaignId)];
  audit(result.next,'Campaign edited',result.campaign.title,result.changes.map(c=>c.brand+' / '+c.label+': '+c.before+' → '+c.after).join(' · '),result.campaign.id);Object.assign(s,result.next);return campaignOrThrow(s,result.campaign.id);
}
