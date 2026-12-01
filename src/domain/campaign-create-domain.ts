import {rewardValueFromInput,rewardMoneyFromInput} from './reward-values.ts';
import {applyPlanBudgets} from './campaign-budgets.ts';
import {poolAvailability,poolEligibility} from './campaign-reward-config.ts';
import {supportsRewardFlow,rewardExtras,rewardConfigurationError} from './reward-types.ts';
import type { CampaignCreationPlan } from './campaign-create-types.ts';
import type { State, Campaign } from './model.ts';
import { markets, zones, saveCampaignSetup } from './model.ts';
import { can, requirePermission, currentUser, saveMember, brandPermissions, audit } from './access.ts';
import { gamesForClient, defaultLimits, finiteNumber, nullableNumber, createReward, previewVoucherImport, applyVoucherImport, inventory, inventoryInstant, saveLimits } from './domain.ts';

export class CreationError extends Error {
  step: number;
  constructor(step: number, message: string) { super(message); this.step=step; }
}
const fail=(step:number,message:string):never=>{throw new CreationError(step,message);};
export const selectedCreationBrands=(p:CampaignCreationPlan)=>p.brands.filter(b=>b.selected);
export const creationKey=(s:State)=>s.activeClient+'::'+s.access.sessionUserId;
function requireCreator(s:State) { requirePermission(s,'campaign.create'); requirePermission(s,'campaign.edit'); }
export function requireCampaignPlan(s:State,p:CampaignCreationPlan) {
  if(p.edit)requirePermission(s,'campaign.edit',{campaignId:p.edit.campaignId});else requireCreator(s);
  if(p.workspaceId!==s.activeClient||p.actorId!==currentUser(s)?.id)throw Error('This campaign draft belongs to another workspace or member.');
}
export function getCreationPlan(s:State,gameId='',version=''):CampaignCreationPlan {
  requireCreator(s);const key=creationKey(s),saved=s.creationDrafts?.[key];
  if(saved){requireCampaignPlan(s,saved);return saved;}
  const games=gamesForClient(s),game=games.find(g=>g.id===gameId)??games[0],v=game?.versions.find(v=>v.version===version)??game?.versions.at(-1);
  const plan:CampaignCreationPlan={token:'creation-'+s.nextId++,workspaceId:s.activeClient,actorId:s.access.sessionUserId,step:0,furthest:0,nextKey:1,title:'',gameId:game?.id??'',version:v?.version??'',partnerId:s.partners.find(p=>p.clientId===s.activeClient)?.id??'',marketId:'my',timezone:s.access.profiles[s.activeClient]?.timezone??'MYT',entry:'qr',objective:'Completed games and recorded rewards',orderRule:'Completed, paid order. Unused entitlement is withdrawn on reversal; consumed entitlement cannot be reused.',total:'',daily:'',perPlayer:'',sessionSeconds:String(defaultLimits().sessionSeconds),primaryKey:'',brandSearch:'',newBrandName:'',brands:[]};
  s.creationDrafts??={};s.creationDrafts[key]=plan;return plan;
}
export function creationRoles(s:State) {
  return s.access.roles.filter(r=>(r.workspaceId===null||r.workspaceId===s.activeClient)&&
    (!r.builtin||['brand-manager','brand-viewer','partner'].includes(r.id))&&
    !r.permissions.some(p=>['members.manage','roles.manage','workspace.edit'].includes(p))&&
    r.permissions.some(p=>brandPermissions.has(p)&&!['campaign.view'].includes(p))&&
    r.permissions.filter(p=>brandPermissions.has(p)||p==='workspace.view').every(p=>can(s,p)));
}
export function addCreationBrand(s:State,p:CampaignCreationPlan,brandId:string,name='') {
  requireCampaignPlan(s,p);const owned=s.brands.find(b=>b.id===brandId&&b.clientId===s.activeClient);
  if(brandId&&!owned)fail(1,'Choose a brand from this workspace.');
  if(!brandId){requirePermission(s,'workspace.edit');name=name.trim();if(!name||name.length>80)fail(1,'Enter a brand name of 1–80 characters.');if(s.brands.some(b=>b.clientId===s.activeClient&&b.name.toLowerCase()===name.toLowerCase()))fail(1,'This brand is already in the workspace library. Select it below.');}
  let b=brandId?p.brands.find(b=>b.brandId===brandId):p.brands.find(b=>!b.brandId&&b.name.toLowerCase()===name.toLowerCase());
  if(!b){b={key:'brand-row-'+p.nextKey++,brandId,name:owned?.name??name,selected:true,pools:[],people:[]};p.brands.push(b);}else b.selected=true;
  if(!p.primaryKey)p.primaryKey=b.key;return b;
}
export function validateCampaignBasics(s:State,p:CampaignCreationPlan) {
  requireCampaignPlan(s,p);if(!p.title.trim()||p.title.length>100)fail(0,'Give the campaign a name of 1–100 characters.');
  const game=s.games.find(g=>g.id===p.gameId&&g.clientId===s.activeClient),v=game?.versions.find(v=>v.version===p.version);
  if(!v)fail(0,'Choose a registered game and one of its saved versions.');
  if(!s.partners.some(x=>x.id===p.partnerId&&x.clientId===s.activeClient))fail(0,'Choose a partner from this workspace.');
  if(!markets.some(x=>x.id===p.marketId)||!zones[p.timezone])fail(0,'Choose a valid market and timezone.');
  try{for(const [label,n] of [['Campaign play cap',p.total],['Daily play cap',p.daily],['Per-player play cap',p.perPlayer]])nullableNumber(n,label,0,true);finiteNumber(p.sessionSeconds,'Session expiry',1,true);}catch(error){fail(0,(error as Error).message);}
  return {game:game!,version:v!};
}
export function validateCampaignBrands(s:State,p:CampaignCreationPlan) {
  const list=selectedCreationBrands(p);if(!list.length)fail(1,'Add at least one participating brand.');
  if(!list.some(b=>b.key===p.primaryKey))fail(1,'Choose the primary brand from the selected participants.');
  const ids=new Set<string>(),names=new Set<string>();
  for(const b of list){
    const owned=b.brandId?s.brands.find(x=>x.id===b.brandId&&x.clientId===s.activeClient):undefined;
    if(b.brandId&&!owned)fail(1,'A selected brand is no longer available in this workspace.');
    if(!b.brandId)requirePermission(s,'workspace.edit');
    const name=(owned?.name??b.name).trim().toLowerCase();
    if(!name||name.length>80||names.has(name)||ids.has(b.key))fail(1,'Use distinct participating brands with names of 1–80 characters.');
    if(!b.brandId&&s.brands.some(x=>x.clientId===s.activeClient&&x.name.toLowerCase()===name))fail(1,'A new brand now exists in the workspace library. Select that existing brand instead.');
    names.add(name);ids.add(b.key);
  }return list;
}
function poolChecks(s:State,p:CampaignCreationPlan) {
  const {version}=validateCampaignBasics(s,p),list=validateCampaignBrands(s,p),keys=new Set<string>();
  for(const b of list)for(const r of b.pools){
    if(!can(s,'rewards.manage'))fail(2,'Your role cannot configure reward pools. Remove these pools or ask a workspace administrator.');
    if(!supportsRewardFlow(version.capabilities,r.fulfillment))fail(2,`${b.name}: this game version does not support ${r.fulfillment==='codes'?'code vouchers':'Grab rewards'}. Choose a supported mode or remove the pool.`);
    if(!r.name.trim()||r.name.length>100||keys.has(r.key))fail(2,`${b.name}: give each reward pool a name of 1–100 characters.`);
    keys.add(r.key);try{rewardValueFromInput(r.kind??'voucher',r.faceValue);rewardMoneyFromInput(r.unitCost,'Cost per award');finiteNumber(r.quantity,r.fulfillment==='codes'?'Target code quantity':'Allocated quantity',0,true);}catch(error){fail(2,b.name+': '+(error as Error).message);}
    if(!['MYR','IDR'].includes(r.currency))fail(2,'Choose a supported reward currency.');
    if(r.fulfillment!=='codes'&&r.csv.trim())fail(2,'Only unique-code pools accept uploaded codes. Clear the CSV or choose codes.');
  }
}
function buildCandidate(s:State,p:CampaignCreationPlan,includeAccess:boolean) {
  if(p.edit)throw Error('Use the existing campaign editor to save this plan.');
  requireCampaignPlan(s,p);const {game}=validateCampaignBasics(s,p),list=validateCampaignBrands(s,p);poolChecks(s,p);
  const next=structuredClone(s),brandIds=new Map<string,string>();
  for(const b of list){let id=b.brandId;if(!id){id='brand-'+next.nextId++;next.brands.push({id,clientId:next.activeClient,name:b.name.trim()});audit(next,'Workspace brand created',b.name.trim(),'Created with a campaign draft.');}brandIds.set(b.key,id);}
  const hasRewards=list.some(b=>b.pools.length),id='draft-'+next.nextId++,c:Campaign={id,clientId:next.activeClient,creationToken:p.token,createdBy:p.actorId,partnerId:p.partnerId,brandId:brandIds.get(p.primaryKey)!,brandIds:[...brandIds.values()],title:p.title.trim(),marketId:p.marketId,timezone:p.timezone,gameId:game.id,templateId:game.legacyTemplateId??game.id,version:p.version,lifecycle:'Draft',period:'Local draft · no live activity',setup:{entry:'qr',reward:hasRewards,rewardRule:hasRewards?'Record awards from the configured brand pools. Credit and redemption remain unverified.':'',orderRule:'',objective:p.objective.trim()||'Campaign performance',integration:'Off',note:''}};
  next.campaigns.push(c);saveCampaignSetup(next,id,c);
  saveLimits(next,id,{...defaultLimits(p.timezone),total:nullableNumber(p.total,'Campaign play cap',0,true),daily:nullableNumber(p.daily,'Daily play cap',0,true),perPlayer:nullableNumber(p.perPlayer,'Per-player play cap',0,true),sessionSeconds:finiteNumber(p.sessionSeconds,'Session expiry',1,true)});
  for(const b of list)for(const pool of b.pools){
    try{
      const target=finiteNumber(pool.quantity,'Reward quantity',0,true),r=createReward(next,{...poolAvailability(pool,p.timezone),campaignId:id,brandId:brandIds.get(b.key)!,name:pool.name.trim(),...rewardExtras({...pool,pointsValue:pool.kind==='points'?Number(pool.pointsValue):undefined}),faceValue:rewardValueFromInput(pool.kind??'voucher',pool.faceValue),currency:pool.currency,unitCost:rewardMoneyFromInput(pool.unitCost,'Cost per award'),fulfillment:pool.fulfillment,quantity:pool.fulfillment!=='codes'?target:0,mockGrabId:pool.fulfillment==='grab'?'DEMO-CREATION-POOL':'',...poolEligibility(next,id,pool),...(pool.fulfillment==='codes'?{plannedQuantity:target}:{})});
      if(pool.fulfillment==='codes'&&pool.csv.trim()){
        const checked=previewVoucherImport(next,r.id,pool.csv);if(checked.errors.length)fail(2,b.name+': '+checked.errors.slice(0,3).map(e=>'Row '+e.row+' '+e.reason).join(' '));
        if(checked.accepted.length>target)fail(2,b.name+': imported codes exceed the target quantity. Increase the target or reduce this batch.');
        applyVoucherImport(next,checked);
      }
    }catch(error){if(error instanceof CreationError)throw error;fail(2,b.name+': '+(error as Error).message);}
  }
  applyPlanBudgets(next,p,id,brandIds);
  if(includeAccess){
    const groups=new Map<string,{name:string;email:string;membershipId:string;grants:Map<string,string[]>}>(),roles=new Set(creationRoles(s).map(r=>r.id));
    for(const b of list)for(const person of b.people){
      if(!can(s,'members.manage'))fail(3,'A member administrator must assign brand access. Remove these assignments to create the campaign without them.');
      if(!roles.has(person.roleId))fail(3,'Choose an available brand role. Workspace administration cannot be assigned through this flow.');
      const m=person.membershipId?s.access.memberships.find(m=>m.id===person.membershipId&&m.workspaceId===s.activeClient):undefined;
      if(person.membershipId&&!m)fail(3,'The selected member no longer belongs to this workspace.');
      const u=m?s.access.users.find(u=>u.id===m.userId):undefined,email=(u?.email??person.email).trim().toLowerCase(),name=(u?.name??person.name).trim();
      if(!name||name.length>80||!/^\S+@\S+\.\S+$/.test(email)||email.length>254)fail(3,b.name+': enter the person’s name and a valid email address.');
      const existing=s.access.memberships.find(m=>m.workspaceId===s.activeClient&&s.access.users.find(u=>u.id===m.userId)?.email.toLowerCase()===email);
      if(u?.platformAdmin||s.access.users.find(u=>u.email.toLowerCase()===email)?.platformAdmin)fail(3,'Platform administrators are managed separately. Choose a workspace member.');
      if(existing?.status==='suspended')fail(3,name+' is suspended. Restore the membership in Members before assigning access.');
      let group=groups.get(email);if(!group){group={name,email,membershipId:existing?.id??m?.id??'',grants:new Map()};groups.set(email,group);}else if(!group.membershipId&&group.name!==name)fail(3,'Use the same display name for '+email+' across all brand assignments.');
      const ids=group.grants.get(person.roleId)??[];if(!ids.includes(brandIds.get(b.key)!))ids.push(brandIds.get(b.key)!);group.grants.set(person.roleId,ids);
    }
    for(const group of groups.values()){
      const old=next.access.memberships.find(m=>m.id===group.membershipId&&m.workspaceId===next.activeClient),user=old?next.access.users.find(u=>u.id===old.userId):undefined;
      try{saveMember(next,{membershipId:old?.id,name:user?.name??group.name,email:group.email,grants:[...(old?.grants??[]),...[...group.grants].map(([roleId,ids])=>({roleId,scope:'brand' as const,campaignIds:[id],brandIds:ids}))]});}catch(error){fail(3,(error as Error).message);}
    }
  }
  const stock=list.some(b=>b.pools.length)?inventory(next,id,inventoryInstant):[],pending=next.access.memberships.filter(m=>m.workspaceId===next.activeClient&&m.status==='pending'&&m.grants.some(g=>g.campaignIds.includes(id))).length;
  return {next,campaign:c,brands:list.map(b=>({key:b.key,id:brandIds.get(b.key)!,name:next.brands.find(x=>x.id===brandIds.get(b.key))!.name,pools:stock.filter(r=>r.reward.brandId===brandIds.get(b.key)),people:b.people})),pending,stock};
}
export function validateCreationStep(s:State,p:CampaignCreationPlan,step:number) {
  if(step===0){validateCampaignBasics(s,p);return;}
  if(step===1){validateCampaignBasics(s,p);validateCampaignBrands(s,p);return;}
  buildCandidate(s,p,step>=3);
}
export function previewCampaignCreation(s:State,p:CampaignCreationPlan) {return buildCandidate(s,p,true);}
export function commitCampaignCreation(s:State,p:CampaignCreationPlan) {
  if(p.edit)throw Error('Use the existing campaign editor to save this plan.');
  requireCampaignPlan(s,p);const existing=s.campaigns.find(c=>c.clientId===s.activeClient&&c.creationToken===p.token&&c.createdBy===p.actorId);
  if(existing){requirePermission(s,'campaign.view',{campaignId:existing.id});return existing;}
  const result=previewCampaignCreation(s,p);delete result.next.creationDrafts?.[creationKey(s)];
  audit(result.next,'Campaign created',result.campaign.title,result.brands.length+' brands · '+result.stock.length+' reward pools · '+result.pending+' pending invitations. Saved for a different member’s review.',result.campaign.id);
  Object.assign(s,result.next);return s.campaigns.find(c=>c.id===result.campaign.id)!;
}
