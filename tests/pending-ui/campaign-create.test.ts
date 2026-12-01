import test from 'node:test';
import assert from 'node:assert/strict';
import { seedState, loadState, duplicateCampaign } from '../src/domain/model.ts';
import { can, saveMember, setMemberStatus, switchPreviewUser, saveRole } from '../src/domain/access.ts';
import { inventory, inventoryInstant, registerGame, createReward } from '../src/domain/domain.ts';
import { baseCapabilities } from '../src/domain/domain-fixtures.ts';
import { getCreationPlan, addCreationBrand, creationKey, validateCreationStep, previewCampaignCreation, commitCampaignCreation, creationRoles } from '../src/domain/campaign-create-domain.ts';
import { campaignSidebarSections } from '../src/domain/workspace-shell.ts';
import type { CampaignCreationPlan } from '../src/domain/campaign-create-types.ts';
import type { FeatureContext } from '../src/domain/feature-ui.ts';

function plan(s=seedState()) {
 const p=getCreationPlan(s);p.title='Spring rewards · Demo';p.gameId=s.games.find(g=>g.legacyTemplateId==='puzzle'&&g.clientId===s.activeClient)!.id;p.version='1.0';
 const a=addCreationBrand(s,p,'rh-demo-food'),b=addCreationBrand(s,p,'','Demo Willow');
 a.pools=[{key:'pool-a',name:'Orchard RM3',faceValue:'3',currency:'MYR',unitCost:'2',quantity:'100',fulfillment:'grab',csv:''}];
 b.pools=[{key:'pool-b',name:'Willow RM5',faceValue:'5',currency:'MYR',unitCost:'',quantity:'5',fulfillment:'codes',csv:'code,expires_at\nDEMO-FLOW-001,2026-12-31T23:59:59Z\nDEMO-FLOW-002,2026-12-31T23:59:59Z\nDEMO-FLOW-003,2026-12-31T23:59:59Z'}];
 return {s,p,a,b};
}
function atomicFailure(s:ReturnType<typeof seedState>,p:CampaignCreationPlan,pattern:RegExp){const before=JSON.stringify(s);assert.throws(()=>commitCampaignCreation(s,p),pattern);assert.equal(JSON.stringify(s),before);}

test('an older unfinished entry choice does not block new campaign setup or claim purchase gating',()=>{
 const {s,p}=plan();p.entry='order';p.orderRule='';validateCreationStep(s,p,0);
 const c=commitCampaignCreation(s,p);assert.equal(c.setup.entry,'qr');assert.equal(c.setup.orderRule,'');
 assert.equal(c.setup.objective,p.objective);assert.equal(s.rewards.filter(r=>r.campaignId===c.id).length,2);
});

test('beginning and resuming creation saves a private plan without making an Untitled campaign',()=>{
 const s=seedState(),count=s.campaigns.length,brands=s.brands.length,stock=s.rewards.length,p=getCreationPlan(s);p.title='A saved plan';p.step=2;p.furthest=2;
 const loaded=loadState({getItem:()=>JSON.stringify(s)}),resumed=getCreationPlan(loaded);
 assert.equal(resumed.title,'A saved plan');assert.equal(resumed.step,2);assert.equal(loaded.campaigns.length,count);assert.equal(loaded.brands.length,brands);assert.equal(loaded.rewards.length,stock);
 switchPreviewUser(loaded,'demo-maya');const other=getCreationPlan(loaded);assert.notEqual(other.actorId,resumed.actorId);assert.equal(other.title,'');assert.equal(Object.keys(loaded.creationDrafts!).length,2);
});
test('creation preview is pure and derives each brand’s actual stock independently',()=>{
 const {s,p}=plan(),before=JSON.stringify(s),preview=previewCampaignCreation(s,p);
 assert.equal(JSON.stringify(s),before);assert.equal(preview.brands.length,2);assert.equal(preview.brands[0].pools[0].remaining,100);assert.equal(preview.brands[1].pools[0].remaining,3);assert.equal(preview.brands[1].pools[0].reward.plannedQuantity,5);assert.equal(preview.brands[1].pools[0].initial,3);
});
test('one commit creates the campaign, new brands, pools, codes, caps and exact pending brand assignments',()=>{
 const {s,p,a,b}=plan(),campaignCount=s.campaigns.length,activityCount=s.activity.length;
 a.people=[{key:'person-a',membershipId:'',name:'Ada Demo',email:'ada.flow@example.test',roleId:'brand-manager'}];b.people=[{key:'person-b',membershipId:'',name:'Ada Demo',email:'ada.flow@example.test',roleId:'brand-viewer'}];p.total='1000';p.daily='100';p.perPlayer='2';
 const c=commitCampaignCreation(s,p),m=s.access.memberships.find(m=>s.access.users.find(u=>u.id===m.userId)?.email==='ada.flow@example.test')!;
 assert.equal(s.campaigns.length,campaignCount+1);assert.equal(c.brandIds?.length,2);assert.equal(s.activity.length,activityCount);assert.equal(inventory(s,c.id,inventoryInstant).length,2);assert.equal(s.playLimits[c.id].daily,100);assert.equal(s.drafts[c.id].reviewed,false);assert.equal(s.drafts[c.id].submittedBy,p.actorId);assert.equal(m.status,'pending');assert.equal(m.grants.length,2);assert.equal(s.creationDrafts?.[creationKey(s)],undefined);assert.ok(s.access.audit.some(e=>e.action==='Campaign created'&&e.campaignId===c.id));
 setMemberStatus(s,m.id,'active');assert.equal(can(s,'rewards.manage',{campaignId:c.id,brandId:a.brandId},m.userId),true);assert.equal(can(s,'rewards.manage',{campaignId:c.id,brandId:c.brandIds![1]},m.userId),false);assert.equal(can(s,'reports.view',{campaignId:c.id},m.userId),false);assert.equal(can(s,'reports.view',{campaignId:'mega-kombo-jimat',brandId:a.brandId},m.userId),false);
});
test('replaying the final save returns the same campaign without duplicate codes or invitations',()=>{
 const {s,p}=plan(),c=commitCampaignCreation(s,p),before=JSON.stringify(s);assert.equal(commitCampaignCreation(s,p).id,c.id);assert.equal(JSON.stringify(s),before);
});
test('duplicating a created campaign does not copy its creation transaction token',()=>{
 const {s,p}=plan(),c=commitCampaignCreation(s,p),copy=duplicateCampaign(s,c.id);assert.equal(copy.creationToken,undefined);assert.equal(copy.createdBy,undefined);assert.equal(commitCampaignCreation(s,p).id,c.id);
});
test('invalid code rows roll back brands, campaign, rewards and membership changes together',()=>{
 const {s,p,b}=plan();b.pools[0].csv='code,expires_at\nREAL-CODE,invalid';atomicFailure(s,p,/Row|DEMO|date/);
});
test('the same voucher code cannot leak or duplicate across two newly created brand pools',()=>{
 const {s,p,a,b}=plan();a.pools[0].fulfillment='codes';a.pools[0].csv=b.pools[0].csv;atomicFailure(s,p,/duplicate|another|scope|already/i);
});
test('a code target without an import never fabricates available or initial stock',()=>{
 const {s,p,b}=plan();b.pools[0].csv='';b.pools[0].quantity='250';const c=commitCampaignCreation(s,p),stock=inventory(s,c.id,inventoryInstant).find(x=>x.reward.fulfillment==='codes')!;assert.equal(stock.remaining,0);assert.equal(stock.initial,0);assert.equal(stock.reward.plannedQuantity,250);
});
test('code imports cannot exceed the configured target, and expired codes stay unavailable',()=>{
 const {s,p,b}=plan();b.pools[0].quantity='2';atomicFailure(s,p,/exceed the target/);b.pools[0].quantity='5';b.pools[0].csv='code,expires_at\nDEMO-EXPIRED-FLOW,2026-01-01T00:00:00Z';const stock=previewCampaignCreation(s,p).stock.find(x=>x.reward.fulfillment==='codes')!;assert.equal(stock.initial,1);assert.equal(stock.remaining,0);assert.equal(stock.statusCounts.Expired,1);
});
test('negative, fractional and invalid quantities are rejected without partial writes',()=>{
 for(const value of ['-1','1.5','NaN','Infinity']){const {s,p,a}=plan();a.pools[0].quantity=value;atomicFailure(s,p,/whole number/);}
});
test('unsupported game reward modes block commit until corrected, while no-reward campaigns remain valid',()=>{
 const {s,p}=plan(),game=registerGame(s,{name:'A completion game',description:'No rewards',hostUrl:'',protocol:'play-v1',version:'1.0',capabilities:{...baseCapabilities,rewardModes:[],brands:false}});p.gameId=game.id;atomicFailure(s,p,/does not support/);for(const b of p.brands)b.pools=[];const c=commitCampaignCreation(s,p);assert.equal(c.setup.reward,false);assert.equal(inventory(s,c.id,inventoryInstant).length,0);
});
test('foreign game, partner and brand IDs fail instead of falling back to another workspace',()=>{
 for(const mutate of [(p:CampaignCreationPlan,s:ReturnType<typeof seedState>)=>p.gameId=s.games.find(g=>g.clientId==='northstar')!.id,(p:CampaignCreationPlan)=>p.partnerId='ns-partner',(p:CampaignCreationPlan)=>p.brands[0].brandId='ns-brand']){const {s,p}=plan();mutate(p,s);atomicFailure(s,p,/Choose|workspace|available/);}
});
test('campaign owners can prepare existing brands but cannot create workspace brands or assign members',()=>{
 const s=seedState();switchPreviewUser(s,'demo-maya');const p=getCreationPlan(s);p.title='Owner campaign';const b=addCreationBrand(s,p,'rh-demo-food');assert.throws(()=>addCreationBrand(s,p,'','Not authorized'),/Access denied/);b.people=[{key:'person',membershipId:'',name:'New Person',email:'new.person@example.test',roleId:'partner'}];atomicFailure(s,p,/member administrator/);b.people=[];assert.equal(commitCampaignCreation(s,p).title,'Owner campaign');
});
test('existing active member assignments and status are preserved when adding new brand scope',()=>{
 const {s,p,a}=plan(),m=s.access.memberships.find(m=>m.userId==='demo-sam'&&m.workspaceId==='rabbyt')!,old=structuredClone(m.grants),users=s.access.users.length;a.people=[{key:'existing',membershipId:m.id,name:'Sam Lee',email:'sam@example.test',roleId:'brand-viewer'}];const c=commitCampaignCreation(s,p),updated=s.access.memberships.find(x=>x.id===m.id)!;assert.equal(updated.status,'active');assert.deepEqual(updated.grants.slice(0,old.length),old);assert.equal(s.access.users.length,users);assert.equal(can(s,'reports.view',{campaignId:c.id,brandId:a.brandId},m.userId),true);assert.equal(can(s,'ops.view',{campaignId:c.id},m.userId),false);
});
test('matching email assignments across brands consolidate into one pending person and role grant',()=>{
 const {s,p,a,b}=plan();for(const brand of [a,b])brand.people=[{key:brand.key+'-person',membershipId:'',name:'One Person',email:'one.flow@example.test',roleId:'partner'}];const c=commitCampaignCreation(s,p),user=s.access.users.filter(u=>u.email==='one.flow@example.test');assert.equal(user.length,1);const m=s.access.memberships.find(m=>m.userId===user[0].id)!;assert.equal(m.status,'pending');assert.equal(m.grants.length,1);assert.deepEqual(new Set(m.grants[0].brandIds),new Set(c.brandIds));
});
test('suspended members are never reactivated by the creation flow',()=>{
 const {s,p,a}=plan(),m=s.access.memberships.find(m=>m.userId==='demo-sam')!;setMemberStatus(s,m.id,'suspended');a.people=[{key:'suspended',membershipId:m.id,name:'Sam Lee',email:'sam@example.test',roleId:'partner'}];atomicFailure(s,p,/suspended/);
});
test('administrative or unavailable roles cannot be smuggled into brand assignments',()=>{
 const {s,p,a}=plan();a.people=[{key:'invalid',membershipId:'',name:'Admin Person',email:'admin.flow@example.test',roleId:'workspace-admin'}];atomicFailure(s,p,/brand role/);assert.equal(creationRoles(s).some(r=>r.id==='workspace-admin'),false);
});
test('workspace-owned custom reporting roles can be assigned with exact brand scope',()=>{
 const {s,p,a}=plan(),r=saveRole(s,{name:'Brand results reader',description:'Scoped reporting',permissions:['reports.view']});assert.ok(creationRoles(s).some(x=>x.id===r.id));a.people=[{key:'custom',membershipId:'',name:'Reader Demo',email:'reader.flow@example.test',roleId:r.id}];const c=commitCampaignCreation(s,p),m=s.access.memberships.find(m=>s.access.users.find(u=>u.id===m.userId)?.email==='reader.flow@example.test')!;setMemberStatus(s,m.id,'active');assert.equal(can(s,'reports.view',{campaignId:c.id,brandId:a.brandId},m.userId),true);assert.equal(can(s,'rewards.view',{campaignId:c.id,brandId:a.brandId},m.userId),false);
});
test('a plan cannot be committed by a different member or in another workspace',()=>{
 const {s,p}=plan();switchPreviewUser(s,'demo-maya');atomicFailure(s,p,/another workspace or member/);switchPreviewUser(s,'local-admin');s.activeClient='northstar';atomicFailure(s,p,/another workspace or member/);
});
test('a large campaign uses dynamic brands without positional or named-brand branches',()=>{
 const {s,p}=plan();p.brands=[];p.primaryKey='';for(let i=0;i<15;i++)addCreationBrand(s,p,'','Campaign partner '+i);const c=commitCampaignCreation(s,p);assert.equal(c.brandIds?.length,15);assert.equal(s.rewards.filter(r=>r.campaignId===c.id).length,0);
});
test('reselecting a draft brand keeps its pools and people rather than resetting them',()=>{
 const {s,p,a}=plan();a.selected=false;const restored=addCreationBrand(s,p,a.brandId);assert.equal(restored.key,a.key);assert.equal(restored.pools[0].quantity,'100');assert.equal(p.brands.filter(b=>b.brandId===a.brandId).length,1);
});
test('step validation blocks missing basics, missing brands and invalid caps before advancing',()=>{
 const s=seedState(),p=getCreationPlan(s);assert.throws(()=>validateCreationStep(s,p,0),/name/);p.title='Named campaign';validateCreationStep(s,p,0);assert.throws(()=>validateCreationStep(s,p,1),/at least one/);addCreationBrand(s,p,'rh-demo-food');p.daily='-1';assert.throws(()=>validateCreationStep(s,p,0),/Daily play cap/);
});
test('campaign dropdown sections follow the same brand and campaign permissions as routes',()=>{
 const s=seedState(),m=saveMember(s,{name:'Dropdown viewer',email:'dropdown@example.test',grants:[{roleId:'brand-viewer',scope:'brand',campaignIds:['mega-kombo-jimat'],brandIds:['rh-demo-food']}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);
 const previous=Object.getOwnPropertyDescriptor(globalThis,'location');Object.defineProperty(globalThis,'location',{configurable:true,value:{pathname:'/campaigns/mega-kombo-jimat/brands'}});
 try{const ctx={state:s,link:(p:string)=>p,icon:()=>''} as unknown as FeatureContext,html=campaignSidebarSections(ctx,s.campaigns[0]);assert.ok(html.includes('Brands'));assert.ok(html.includes('Rewards'));assert.ok(html.includes('Reports'));assert.equal(html.includes('Setup'),false);assert.equal(html.includes('Live Ops'),false);assert.ok(html.includes('aria-current="page"'));assert.equal(campaignSidebarSections(ctx,s.campaigns.find(c=>c.id==='mixue')!), '');}finally{if(previous)Object.defineProperty(globalThis,'location',previous);else Reflect.deleteProperty(globalThis,'location');}
});

test('reward target validation keeps planned code units distinct from allocated Grab stock',()=>{
 const s=seedState(),input={campaignId:'mega-kombo-jimat',brandId:'rh-demo-food',name:'Planned code pool',faceValue:3,currency:'MYR' as const,unitCost:null,fulfillment:'codes' as const,quantity:0,mockGrabId:'',scoreMin:null,scoreMax:null,plannedQuantity:50};
 const before=JSON.stringify(s);assert.throws(()=>createReward(s,{...input,plannedQuantity:-1}),/Target code quantity/);assert.throws(()=>createReward(s,{...input,fulfillment:'grab'}),/Only code-backed/);assert.equal(JSON.stringify(s),before);
 const r=createReward(s,input),stock=inventory(s,input.campaignId,inventoryInstant).find(x=>x.reward.id===r.id)!;assert.equal(stock.remaining,0);assert.equal(stock.initial,0);assert.equal(stock.reward.plannedQuantity,50);
});
