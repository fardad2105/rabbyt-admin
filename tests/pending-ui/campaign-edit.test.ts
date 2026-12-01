import test from 'node:test';
import assert from 'node:assert/strict';
import { seedState, loadState, effectiveSetup, saveCaseEdit } from '../src/domain/model.ts';
import { can, saveMember, setMemberStatus, switchPreviewUser, saveRole, replaceCampaignBrandGrants } from '../src/domain/access.ts';
import { inventory, inventoryInstant, saveLimits, limitsFor, previewVoucherImport, applyVoucherImport, approvePartnerReport, reportMetrics, recordDemoPlay } from '../src/domain/domain.ts';
import { getCampaignEditPlan, addEditingBrand, previewCampaignEdit, commitCampaignEdit, reloadCampaignEditPlan, editPlanKey, editPlanIsStale } from '../src/domain/campaign-edit-domain.ts';
import { campaignCreationPage } from '../src/domain/campaign-create-ui.ts';
import type { FeatureContext } from '../src/domain/feature-ui.ts';
import type { CampaignCreationPlan } from '../src/domain/campaign-create-types.ts';
const cid='mega-kombo-jimat',food='rh-demo-food',drink='rh-demo-drinks',w={start:'2026-11-22',end:'2026-11-22',zone:'MYT',mode:'interval'} as const;
function member(s:ReturnType<typeof seedState>,roleId='brand-viewer',brandIds=[food]) {const m=saveMember(s,{name:'Edit team demo',email:'edit.team@example.test',grants:[{roleId,scope:'brand',campaignIds:[cid],brandIds}]});setMemberStatus(s,m.id,'active');return m;}
function setup(id=cid){const s=seedState(),p=getCampaignEditPlan(s,id),b=p.brands.find(b=>b.brandId===food)!;return {s,p,b};}
function unchangedOnFailure(s:ReturnType<typeof seedState>,p:CampaignCreationPlan,re:RegExp){const before=JSON.stringify(s);assert.throws(()=>commitCampaignEdit(s,p),re);assert.equal(JSON.stringify(s),before);}

test('editing after entry selection is retired preserves saved order metadata and recorded plays',()=>{
 const s=seedState(),c=s.campaigns.find(c=>c.id==='mixue')!,before=structuredClone(effectiveSetup(s,c)),plays=structuredClone(s.activity),p=getCampaignEditPlan(s,c.id);
 p.title='Mixue · Updated title';p.entry='qr';p.orderRule='';const preview=previewCampaignEdit(s,p);
 assert.ok(preview.changes.every(change=>!['Entry','Order eligibility'].includes(change.label)));
 const saved=commitCampaignEdit(s,p),setup=effectiveSetup(s,saved);assert.equal(setup.entry,before.entry);assert.equal(setup.orderRule,before.orderRule);assert.equal(saved.title,p.title);assert.deepEqual(s.activity,plays);
});

test('opening an edit plan loads the same campaign, pools, caps and exact brand people without writes to live records',()=>{
 const s=seedState(),m=member(s),campaigns=structuredClone(s.campaigns),rewards=structuredClone(s.rewards),grants=structuredClone(s.access.memberships),p=getCampaignEditPlan(s,cid);
 assert.equal(p.edit?.campaignId,cid);assert.equal(p.title,s.campaigns[0].title);assert.equal(p.brands.length,3);assert.equal(p.brands.find(b=>b.brandId===food)?.people[0].membershipId,m.id);assert.ok(p.brands.every(b=>b.pools.every(r=>!!r.rewardId)));assert.deepEqual(s.campaigns,campaigns);assert.deepEqual(s.rewards,rewards);assert.deepEqual(s.access.memberships,grants);
});
test('a no-change edit keeps approval, activity and stock intact and creates no duplicate campaign',()=>{
 const s=seedState();s.drafts[cid]={setup:structuredClone(s.campaigns[0].setup),reviewed:true,submittedBy:'demo-maya',reviewedBy:'demo-jules'};const p=getCampaignEditPlan(s,cid),before={campaigns:structuredClone(s.campaigns),rewards:structuredClone(s.rewards),drafts:structuredClone(s.drafts),audit:s.access.audit.length};assert.equal(previewCampaignEdit(s,p).changes.length,0);assert.equal(commitCampaignEdit(s,p).id,cid);assert.deepEqual(s.campaigns,before.campaigns);assert.deepEqual(s.rewards,before.rewards);assert.deepEqual(s.drafts,before.drafts);assert.equal(s.access.audit.length,before.audit);assert.equal(s.editDrafts?.[editPlanKey(s,cid)],undefined);
});
test('editing a Grab allocation preserves reward IDs and every recorded play and award',()=>{
 const {s,p,b}=setup(),id=b.pools[0].rewardId!,activity=structuredClone(s.activity),vouchers=structuredClone(s.vouchers),count=s.campaigns.length;b.pools[0].quantity='24';const before=JSON.stringify(s),preview=previewCampaignEdit(s,p);assert.equal(JSON.stringify(s),before);assert.equal(preview.stock.find(r=>r.reward.id===id)?.remaining,22);commitCampaignEdit(s,p);assert.equal(s.campaigns.length,count);assert.equal(s.rewards.find(r=>r.id===id)?.quantity,24);assert.deepEqual(s.activity,activity);assert.deepEqual(s.vouchers,vouchers);assert.equal(s.drafts[cid].reviewed,false);assert.equal(s.drafts[cid].submittedBy,p.actorId);
});
test('an existing Grab allocation cannot be reduced below already awarded units',()=>{const {s,p,b}=setup();b.pools[0].quantity='1';unchangedOnFailure(s,p,/already awarded|allocation cannot/);b.pools[0].quantity='2';commitCampaignEdit(s,p);assert.equal(inventory(s,cid,inventoryInstant,food)[0].remaining,0);});
test('existing code imports append stock and preserve original codes and assignments',()=>{
 const {s,p,b}=setup('mixue'),id=b.pools[0].rewardId!,old=structuredClone(s.vouchers);b.pools[0].quantity='18';b.pools[0].csv='code,expires_at\nDEMO-EDIT-NEW-001,2026-12-31T23:59:59Z\nDEMO-EDIT-NEW-002,2026-12-31T23:59:59Z';const result=previewCampaignEdit(s,p);assert.equal(result.stock.find(r=>r.reward.id===id)?.initial,18);commitCampaignEdit(s,p);for(const v of old)assert.deepEqual(s.vouchers.find(x=>x.id===v.id),v);assert.equal(s.rewards.find(r=>r.id===id)?.plannedQuantity,18);assert.equal(inventory(s,'mixue',inventoryInstant,food)[0].remaining,15);
});
test('lowering a code target never deletes imported or assigned vouchers',()=>{const {s,p,b}=setup('mixue');b.pools[0].quantity='2';unchangedOnFailure(s,p,/codes already exist|cannot remove/);});
test('duplicate or invalid code batches roll back all configuration and access changes',()=>{
 const {s,p,b}=setup('mixue');p.title='A changed name';b.pools[0].quantity='20';b.pools[0].csv='code\nDEMO-EDIT-DUP\nDEMO-EDIT-DUP';unchangedOnFailure(s,p,/Duplicate/);
});
test('an identical reimport skips existing code records without issuing duplicate stock',()=>{
 const {s,p,b}=setup('mixue'),v=s.vouchers.find(v=>v.rewardId===b.pools[0].rewardId)!,before=s.vouchers.length;b.pools[0].csv='code,starts_at,expires_at\n'+[v.code,v.startsAt??'',v.expiresAt??''].join(',');commitCampaignEdit(s,p);assert.equal(s.vouchers.length,before);assert.equal(s.imports.at(-1)?.skipped,1);
});
test('existing voucher identity and offer name cannot rewrite history',()=>{
 for(const change of [(p:CampaignCreationPlan)=>p.brands.find(b=>b.brandId===food)!.pools[0].faceValue='9',(p:CampaignCreationPlan)=>p.brands.find(b=>b.brandId===food)!.pools[0].fulfillment='codes',(p:CampaignCreationPlan)=>p.brands.find(b=>b.brandId===food)!.pools[0].name='Replacement offer']){const {s,p}=setup();change(p);unchangedOnFailure(s,p,/stay fixed|recorded awards/);}
});
test('expired assigned vouchers retain their assignments when future pricing changes',()=>{
 const s=seedState(),reward=s.rewards.find(r=>r.campaignId==='mixue'&&r.brandId===food)!;s.activity=s.activity.filter(p=>p.rewardId!==reward.id);for(const v of s.vouchers.filter(v=>v.rewardId===reward.id)){v.assignedPlayId=null;v.expiresAt='2026-11-20T00:00:00Z';}s.vouchers.find(v=>v.rewardId===reward.id)!.assignedPlayId='historical-assignment';const p=getCampaignEditPlan(s,'mixue'),pool=p.brands.find(b=>b.brandId===food)!.pools[0];assert.equal(p.edit?.source.pools.find(x=>x.reward.id===reward.id)?.assigned,1);pool.unitCost='99';const before=structuredClone(s.vouchers);commitCampaignEdit(s,p);const saved=s.rewards.find(r=>r.id===reward.id)!;assert.equal(saved.unitCost,99);assert.equal(saved.costChanges?.length,1);assert.deepEqual(s.vouchers,before);
});
test('changing an unused campaign’s game checks compatibility with all existing pools',()=>{
 const s=seedState();s.activity=s.activity.filter(p=>p.campaignId!==cid);s.pageVisits=s.pageVisits.filter(p=>p.campaignId!==cid);const game=s.games.find(g=>g.clientId==='rabbyt'&&g.legacyTemplateId==='match')!;game.versions[0].capabilities.rewardModes=['codes'];const p=getCampaignEditPlan(s,cid);p.gameId=game.id;p.version=game.versions[0].version;unchangedOnFailure(s,p,/incompatible with an existing reward pool/);
});
test('reward references cannot be moved across campaigns or brands by editing IDs',()=>{
 const {s,p,b}=setup();b.pools[0].rewardId=s.rewards.find(r=>r.campaignId==='mixue')!.id;unchangedOnFailure(s,p,/does not belong/);
});
test('adding a brand and reward pool keeps the campaign ID and previous records',()=>{
 const {s,p}=setup(),before=s.campaigns.length,b=addEditingBrand(s,p,'','New campaign partner');b.pools=[{key:'new-pool',name:'New RM4',faceValue:'4',currency:'MYR',unitCost:'',quantity:'30',csv:'',fulfillment:'grab'}];commitCampaignEdit(s,p);assert.equal(s.campaigns.length,before);assert.equal(s.campaigns[0].brandIds?.length,4);assert.equal(s.rewards.filter(r=>r.campaignId===cid).length,4);assert.ok(s.access.audit.some(e=>e.action==='Campaign edited'&&e.campaignId===cid));
});
test('removing a participant retains stock/history, disables pools and revokes only that campaign’s brand access',()=>{
 const s=seedState(),m=member(s),old=s.access.memberships.find(x=>x.id===m.id)!;old.grants.push({roleId:'brand-viewer',scope:'brand',campaignIds:['mixue'],brandIds:[food]});const p=getCampaignEditPlan(s,cid),b=p.brands.find(b=>b.brandId===food)!,stock=structuredClone(s.rewards),activity=structuredClone(s.activity);b.selected=false;commitCampaignEdit(s,p);assert.deepEqual(s.rewards,stock);assert.deepEqual(s.activity,activity);assert.equal(can(s,'reports.view',{campaignId:cid,brandId:food},m.userId),false);assert.equal(can(s,'reports.view',{campaignId:'mixue',brandId:food},m.userId),true);const retained=inventory(s,cid,inventoryInstant).find(x=>x.reward.brandId===food)!;assert.equal(retained.remaining,0);assert.equal(retained.heldRemaining,14);assert.equal(retained.participating,false);
});
test('removing one brand from a combined grant retains the member’s other selected brands',()=>{
 const s=seedState(),m=member(s,'brand-viewer',[food,drink]),p=getCampaignEditPlan(s,cid);p.brands.find(b=>b.brandId===food)!.people=[];commitCampaignEdit(s,p);assert.equal(can(s,'reports.view',{campaignId:cid,brandId:food},m.userId),false);assert.equal(can(s,'reports.view',{campaignId:cid,brandId:drink},m.userId),true);assert.equal(s.access.memberships.find(x=>x.id===m.id)!.status,'active');
});
test('revoking the last brand assignment keeps the member record and grants no workspace access',()=>{
 const s=seedState(),m=member(s),p=getCampaignEditPlan(s,cid);p.brands.find(b=>b.brandId===food)!.people=[];commitCampaignEdit(s,p);const result=s.access.memberships.find(x=>x.id===m.id)!;assert.deepEqual(result.grants,[]);assert.equal(result.status,'active');assert.equal(can(s,'workspace.view',{},m.userId),false);assert.ok(s.access.users.some(u=>u.id===m.userId));
});
test('changing a brand role leaves unrelated workspace and campaign grants untouched',()=>{
 const s=seedState(),m=member(s),other={roleId:'brand-viewer',scope:'brand' as const,campaignIds:['mixue'],brandIds:[food]};s.access.memberships.find(x=>x.id===m.id)!.grants.push(other);const p=getCampaignEditPlan(s,cid);p.brands.find(b=>b.brandId===food)!.people[0].roleId='brand-manager';commitCampaignEdit(s,p);assert.equal(can(s,'rewards.manage',{campaignId:cid,brandId:food},m.userId),true);assert.equal(can(s,'rewards.manage',{campaignId:'mixue',brandId:food},m.userId),false);assert.ok(s.access.memberships.find(x=>x.id===m.id)!.grants.some(g=>JSON.stringify(g)===JSON.stringify(other)));
});
test('new people remain pending and repeated save does not duplicate pools, codes or memberships',()=>{
 const {s,p,b}=setup();b.people=[{key:'new-person',membershipId:'',name:'New edit viewer',email:'new.edit@example.test',roleId:'brand-viewer'}];b.pools[0].quantity='30';commitCampaignEdit(s,p);const m=s.access.memberships.find(m=>s.access.users.find(u=>u.id===m.userId)?.email==='new.edit@example.test')!;assert.equal(m.status,'pending');const after=JSON.stringify(s);commitCampaignEdit(s,p);assert.equal(JSON.stringify(s),after);
});
test('concurrent stock changes block stale drafts without overwriting the newer state',()=>{
 const {s,p,b}=setup('mixue');b.pools[0].quantity='30';const r=s.rewards.find(r=>r.id===b.pools[0].rewardId)!;applyVoucherImport(s,previewVoucherImport(s,r.id,'code\nDEMO-EDIT-CONCURRENT'));assert.equal(editPlanIsStale(s,p),true);unchangedOnFailure(s,p,/changed after/);const refreshed=reloadCampaignEditPlan(s,'mixue');assert.equal(refreshed.edit?.source.pools.find(x=>x.reward.id===r.id)?.initial,17);assert.equal(editPlanIsStale(s,refreshed),false);
});
test('concurrent configuration and brand access changes block stale saves',()=>{
 const s=seedState(),m=member(s),p=getCampaignEditPlan(s,cid);p.title='Stale title';replaceCampaignBrandGrants(s,m.id,cid,[food],[{roleId:'brand-manager',scope:'brand',campaignIds:[cid],brandIds:[food]}]);unchangedOnFailure(s,p,/changed after/);
 const next=reloadCampaignEditPlan(s,cid);saveLimits(s,cid,{...limitsFor(s,s.campaigns[0]),daily:15});unchangedOnFailure(s,next,/changed after/);
});
test('unrelated campaign edits and case notes are preserved without falsely conflicting',()=>{
 const {s,p,b}=setup();b.pools[0].quantity='22';s.campaigns.find(c=>c.id==='mixue')!.title='Updated elsewhere';saveCaseEdit(s,cid,'DEMO-KJ-001',{note:'Keep this independent note',tag:'Review',assignee:''});assert.equal(editPlanIsStale(s,p),false);commitCampaignEdit(s,p);assert.equal(s.campaigns.find(c=>c.id==='mixue')!.title,'Updated elsewhere');assert.equal(s.caseEdits['DEMO-KJ-001'].note,'Keep this independent note');
});
test('approved report snapshots and raw analytics remain unchanged after quantity edits',()=>{
 const s=seedState();approvePartnerReport(s,cid,w);approvePartnerReport(s,cid,w,food);const reports=structuredClone(s.access.approvedReports),metrics=reportMetrics(s,cid,w),p=getCampaignEditPlan(s,cid);p.brands.find(b=>b.brandId===food)!.pools[0].quantity='25';commitCampaignEdit(s,p);assert.deepEqual(s.access.approvedReports,reports);assert.deepEqual(reportMetrics(s,cid,w),metrics);
});
test('historical activity keeps the campaign game/version pinned',()=>{
 const {s,p}=setup();p.gameId=s.games.find(g=>g.clientId==='rabbyt'&&g.legacyTemplateId==='match')!.id;unchangedOnFailure(s,p,/recorded activity/);
});
test('edit drafts persist per member, workspace and campaign independently of creation drafts',()=>{
 const {s,p}=setup();p.title='Resume this edit';p.step=3;const loaded=loadState({getItem:()=>JSON.stringify(s)});assert.equal(getCampaignEditPlan(loaded,cid).title,p.title);assert.equal(getCampaignEditPlan(loaded,cid).step,3);assert.equal(loaded.creationDrafts,undefined);switchPreviewUser(loaded,'demo-maya');assert.equal(getCampaignEditPlan(loaded,cid).title,loaded.campaigns[0].title);unchangedOnFailure(loaded,p,/another workspace or member/);
});
test('campaign-scoped editors can change quantities without workspace-wide creator powers',()=>{
 const s=seedState(),r=saveRole(s,{name:'Campaign stock editor',description:'Specific campaign only',permissions:['campaign.edit','rewards.manage','vouchers.import']}),m=saveMember(s,{name:'Scoped editor',email:'scoped.edit@example.test',grants:[{roleId:r.id,scope:'campaign',campaignIds:[cid]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);assert.equal(can(s,'campaign.create'),false);const p=getCampaignEditPlan(s,cid);p.brands.find(b=>b.brandId===food)!.pools[0].quantity='27';commitCampaignEdit(s,p);assert.equal(s.rewards.find(r=>r.campaignId===cid&&r.brandId===food)!.quantity,27);
});
test('campaign owners without member management keep existing brand assignments intact',()=>{
 const s=seedState();member(s);switchPreviewUser(s,'demo-maya');const p=getCampaignEditPlan(s,cid),before=structuredClone(s.access.memberships);assert.equal(p.edit?.accessLoaded,false);assert.ok(p.brands.every(b=>b.people.length===0));p.brands.find(b=>b.brandId===food)!.pools[0].quantity='28';commitCampaignEdit(s,p);assert.deepEqual(s.access.memberships,before);
});
test('campaign owners cannot inject brand access into an edit without member-management permission',()=>{
 const s=seedState();switchPreviewUser(s,'demo-maya');const p=getCampaignEditPlan(s,cid);p.brands[0].people.push({key:'injected',membershipId:'',name:'Injected demo',email:'injected@example.test',roleId:'brand-viewer'});unchangedOnFailure(s,p,/member-management permission/);
});
test('a member administrator cannot delegate brand powers they do not hold',()=>{
 const s=seedState(),r=saveRole(s,{name:'Setup membership administrator',description:'No reward or report powers',permissions:['campaign.edit','members.manage']}),m=saveMember(s,{name:'Limited administrator',email:'limited.edit@example.test',grants:[{roleId:r.id,scope:'workspace',campaignIds:[]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);const p=getCampaignEditPlan(s,cid);p.brands[0].people.push({key:'delegation',membershipId:'',name:'New delegated demo',email:'delegated@example.test',roleId:'brand-manager'});unchangedOnFailure(s,p,/available brand role|delegate/);
});
test('setup-only review never renders hidden inventory or private brand assignments as empty totals',()=>{
 const s=seedState();member(s);const r=saveRole(s,{name:'Review setup only',description:'No stock or members',permissions:['campaign.edit']}),m=saveMember(s,{name:'Review editor',email:'review.edit@example.test',grants:[{roleId:r.id,scope:'campaign',campaignIds:[cid]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);const p=getCampaignEditPlan(s,cid);p.step=4;const previous=Object.getOwnPropertyDescriptor(globalThis,'location');Object.defineProperty(globalThis,'location',{configurable:true,value:{pathname:'/campaigns/'+cid+'/edit',search:''}});
 try{const ctx={state:s,campaign:s.campaigns[0],save:()=>{},link:(p:string)=>p,icon:()=>''} as unknown as FeatureContext,html=campaignCreationPage(ctx);assert.ok(html.includes('Not shared'));assert.ok(html.includes('outside your current access'));assert.equal(html.includes('edit.team@example.test'),false);assert.equal(html.includes('Brand access after saving'),false);}finally{if(previous)Object.defineProperty(globalThis,'location',previous);else Reflect.deleteProperty(globalThis,'location');}
});
test('roles with setup edit but no stock access preserve hidden inventory and cannot inject stock changes',()=>{
 const s=seedState(),r=saveRole(s,{name:'Setup only',description:'No inventory',permissions:['campaign.edit']}),m=saveMember(s,{name:'Setup editor',email:'setup.edit@example.test',grants:[{roleId:r.id,scope:'campaign',campaignIds:[cid]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);const p=getCampaignEditPlan(s,cid),stock=structuredClone(s.rewards);assert.ok(p.brands.every(b=>b.pools.length===0));p.title='Setup-only edit';commitCampaignEdit(s,p);assert.deepEqual(s.rewards,stock);
});
test('revoked editing or stock-read permissions cannot reuse a cached private draft',()=>{
 const s=seedState();switchPreviewUser(s,'demo-maya');const p=getCampaignEditPlan(s,cid);switchPreviewUser(s,'local-admin');setMemberStatus(s,'member-demo-maya','suspended');switchPreviewUser(s,'demo-maya');unchangedOnFailure(s,p,/Access denied/);
});
test('brand-only managers and viewers cannot open the whole-campaign edit flow',()=>{
 for(const role of ['brand-manager','brand-viewer']){const s=seedState(),m=member(s,role);switchPreviewUser(s,m.userId);assert.throws(()=>getCampaignEditPlan(s,cid),/Access denied/);}
});
test('reactivating a historical participant loads its old pools instead of creating replacements',()=>{
 const s=seedState();s.campaigns[0].brandIds=s.campaigns[0].brandIds!.filter(id=>id!==food);const p=getCampaignEditPlan(s,cid),b=addEditingBrand(s,p,food),rid=b.pools[0].rewardId,count=s.rewards.length;assert.ok(rid);assert.equal(editPlanIsStale(s,p),false);commitCampaignEdit(s,p);assert.equal(s.rewards.length,count);assert.equal(inventory(s,cid,inventoryInstant,food)[0].reward.id,rid);assert.equal(inventory(s,cid,inventoryInstant,food)[0].remaining,14);
});
test('the editor scales to many participants and preserves each existing pool independently',()=>{
 const {s,p}=setup();for(let i=0;i<12;i++){const b=addEditingBrand(s,p,'','Edit brand '+i);b.pools=[{key:'pool-'+i,name:'Offer '+i,faceValue:'1',currency:'MYR',unitCost:'',quantity:String(i+1),fulfillment:'grab',csv:''}];}commitCampaignEdit(s,p);assert.equal(s.campaigns[0].brandIds?.length,15);assert.equal(s.rewards.filter(r=>r.campaignId===cid).length,15);
});
test('removing participation blocks code imports and reward requests while retaining records',()=>{
 const {s,p,b}=setup('mixue'),rid=b.pools[0].rewardId!;b.selected=false;commitCampaignEdit(s,p);assert.throws(()=>previewVoucherImport(s,rid,'code\nDEMO-INACTIVE-BRAND'),/no longer participating/);assert.throws(()=>recordDemoPlay(s,{campaignId:'mixue',playerKey:'DEMO-INACTIVE',at:'2026-11-22T10:00:00Z',outcome:'won',brandId:food,score:null,durationSeconds:10,rewardId:rid,city:null,os:'Unknown',device:'Unknown',delivery:'pending',cta:false}),/participat/);
});
