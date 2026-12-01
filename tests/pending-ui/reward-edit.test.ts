import test from 'node:test';
import assert from 'node:assert/strict';
import {seedState,duplicateCampaign,loadState} from '../src/domain/model.ts';
import {createManagedReward} from '../src/domain/rewards-domain.ts';
import type {RewardCreationInput} from '../src/domain/rewards-domain.ts';
import {startRewardEdit,saveRewardEdit,discardRewardEdit,previewRewardEdit,commitRewardEdit,rewardEditIsStale,canEditReward} from '../src/domain/reward-edit-domain.ts';
import {eventRules,saveEventRules} from '../src/domain/event-rules.ts';
import {campaignRewardTiers} from '../src/domain/reward-tiers.ts';
import {startPlatformPlay,finishPlatformPlay} from '../src/domain/play-platform.ts';
import {recordDemoPlay,inventory,previewVoucherImport,applyVoucherImport,gameForCampaign} from '../src/domain/domain.ts';
import {setRewardBudget,rewardFinance} from '../src/domain/reward-finance.ts';
import {saveMember,setMemberStatus,switchPreviewUser,saveRole} from '../src/domain/access.ts';
import {shareableDemoSnapshot} from '../src/domain/preview-export.ts';
import {initializeCampaignReviews,captureCampaignReviews,getCampaignReview} from '../src/domain/campaign-review-domain.ts';

const at='2026-11-26T09:00:00.000Z',later='2026-11-26T09:01:00.000Z';
function setup(change:Partial<RewardCreationInput>={}){
 const s=seedState(),c=duplicateCampaign(s,'mega-kombo-jimat'),r=createManagedReward(s,{token:'edit-pool',campaignId:c.id,brandId:c.brandId,name:'Silver reward',kind:'voucher',faceValue:5,currency:'MYR',unitCost:2,fulfillment:'manual',quantity:20,csv:'',scoreMin:null,scoreMax:null,...change},at);
 return {s,c,r,p:startRewardEdit(s,r.id)};
}
function review(s:ReturnType<typeof seedState>,p:ReturnType<typeof startRewardEdit>){const result=previewRewardEdit(s,p,at);p.reviewToken=result.token;return result;}
function pureFail(s:ReturnType<typeof seedState>,run:()=>unknown,re:RegExp){const before=JSON.stringify(s);assert.throws(run,re);assert.equal(JSON.stringify(s),before);}
function member(s:ReturnType<typeof seedState>,campaignId:string,brandId:string,roleId:string){const m=saveMember(s,{name:'Reward teammate',email:'reward-'+s.nextId+'@example.test',grants:[{roleId,scope:'brand',campaignIds:[campaignId],brandIds:[brandId]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);}
function award(s:ReturnType<typeof seedState>,r:ReturnType<typeof setup>['r']){return recordDemoPlay(s,{campaignId:r.campaignId,brandId:r.brandId,playerKey:'DEMO-EDIT-'+s.nextId,at,score:150,durationSeconds:20,outcome:'won',rewardId:r.id,city:null,os:'Unknown',device:'Unknown',delivery:'not_applicable',cta:false}).play;}
function start(s:ReturnType<typeof seedState>,c:ReturnType<typeof setup>['c'],name:string,time=at){return startPlatformPlay(s,{campaignId:c.id,brandId:c.brandId,playerKey:'DEMO-'+name,clientRunId:'DEMO-'+name,externalId:null},{at:time});}

test('reward editing prefills every section, resumes privately and discards without changing the saved reward',()=>{
 const {s,r,p}=setup({startsAt:'2026-11-25T01:00:42.123Z',expiresAt:'2026-12-10T02:00:18.456Z'});assert.equal(p.name,r.name);assert.equal(p.quantity,'20');assert.equal(p.unitCost,'2');assert.equal(p.startsAt,'2026-11-25T09:00');const original=JSON.stringify(r);p.quantity='30';p.pane='stock';saveRewardEdit(s,p);const loaded=loadState({getItem:()=>JSON.stringify(s)}),resumed=startRewardEdit(loaded,r.id);assert.equal(resumed.quantity,'30');assert.equal(resumed.pane,'stock');assert.equal(JSON.stringify(loaded.rewards.find(x=>x.id===r.id)),original);discardRewardEdit(loaded,resumed);assert.equal(startRewardEdit(loaded,r.id).quantity,'20');assert.deepEqual(shareableDemoSnapshot(s).rewardEditDrafts,{});
});
test('an unchanged edit preserves precise timestamps and creates no revision or audit entry',()=>{
 const {s,r,p}=setup({startsAt:'2026-11-25T01:00:42.123Z',expiresAt:'2026-12-10T02:00:18.456Z'}),before=JSON.stringify(r),audits=s.access.audit.length;assert.equal(review(s,p).changes.length,0);commitRewardEdit(s,p,later);assert.equal(JSON.stringify(s.rewards.find(x=>x.id===r.id)),before);assert.equal(s.access.audit.length,audits);
});
test('legacy reward offers can open and close unchanged without inventing targets or migrating their terms',()=>{
 const s=seedState();for(const r of s.rewards.filter(r=>r.clientId===s.activeClient)){const before=JSON.stringify(r),p=startRewardEdit(s,r.id);assert.equal(review(s,p).changes.length,0);commitRewardEdit(s,p,later);assert.equal(JSON.stringify(s.rewards.find(x=>x.id===r.id)),before);}
});
test('allocation, earning dates and optional future cost save atomically with a stable review across timestamps',()=>{
 const {s,c,r,p}=setup();p.quantity='30';p.startsAt='2026-11-27T08:00';p.expiresAt='2026-12-01T08:00';p.unitCost='3';setRewardBudget(s,c.id,c.brandId,'MYR','100');assert.equal(rewardEditIsStale(s,p),true);const q=startRewardEdit(s,r.id,'/rewards',true);Object.assign(q,{quantity:p.quantity,startsAt:p.startsAt,expiresAt:p.expiresAt,unitCost:p.unitCost});const result=review(s,q);assert.equal(result.stock.remaining,0);assert.equal(result.atStart,30);assert.equal(result.finance.find(f=>f.brandId===c.brandId)!.after[0].plannedMinor,9000);const saved=commitRewardEdit(s,q,later);assert.equal(saved.quantity,30);assert.equal(saved.startsAt,'2026-11-27T00:00:00.000Z');assert.equal(saved.costChanges?.at(-1)?.effectiveAt,later);assert.equal(saved.unitCost,3);
});
test('invalid inputs and a changed unreviewed plan cannot partially save stock, dates or costs',()=>{
 const {s,p}=setup();p.quantity='40';p.unitCost='3';p.expiresAt='bad';pureFail(s,()=>previewRewardEdit(s,p,at),/date|time/i);p.expiresAt='';review(s,p);p.quantity='41';pureFail(s,()=>commitRewardEdit(s,p,later),/Review/);
});
test('historical award costs stay fixed when allocation and future price change',()=>{
 const {s,c,r}=setup();const play=award(s,r),p=startRewardEdit(s,r.id,'/rewards',true);p.quantity='30';p.unitCost='4';review(s,p);commitRewardEdit(s,p,later);assert.equal(s.activity.find(x=>x.id===play.id)!.rewardUnitCost,2);const g=rewardFinance(s,c.id,c.brandId).groups[0];assert.equal(g.awardedMinor,200);assert.equal(g.plannedMinor,11800);assert.equal(s.rewardFulfillments?.filter(f=>f.rewardId===r.id).length,1);
});
test('code targets never remove imported codes and a batch joins the same reward only after review',()=>{
 const {s,r,p}=setup({fulfillment:'codes',quantity:4,csv:'code\nDEMO-EDIT-ONE\nDEMO-EDIT-TWO'});p.quantity='1';pureFail(s,()=>review(s,p),/lower than the codes/);p.quantity='5';p.csv='code\nDEMO-EDIT-THREE';const result=review(s,p);assert.equal(s.vouchers.filter(v=>v.rewardId===r.id).length,2);assert.equal(result.stock.initial,3);p.csv='code\nDEMO-EDIT-FOUR';pureFail(s,()=>commitRewardEdit(s,p,later),/Review/);review(s,p);commitRewardEdit(s,p,later);assert.equal(s.vouchers.filter(v=>v.rewardId===r.id).length,3);assert.ok(s.vouchers.some(v=>v.rewardId===r.id&&v.code==='DEMO-EDIT-FOUR'));assert.equal(s.rewards.find(x=>x.id===r.id)!.plannedQuantity,5);
});
test('code batch errors and excess imports fail without partial price, stock or import writes',()=>{
 const {s,p}=setup({fulfillment:'codes',quantity:2,csv:'code\nDEMO-EDIT-ONE'});p.unitCost='3';p.csv='code\nDEMO-EDIT-TWO\nDEMO-EDIT-THREE';pureFail(s,()=>review(s,p),/exceeds/);p.quantity='4';p.csv='code\nREAL-CODE';pureFail(s,()=>review(s,p),/DEMO/);
});
test('reward earning dates do not change imported code validity or old assignments',()=>{
 const {s,r,p}=setup({fulfillment:'codes',quantity:4,csv:'code,expires_at\nDEMO-EDIT-ONE,2026-12-01T00:00:00Z'}),old=structuredClone(s.vouchers);p.startsAt='2026-12-02T08:00';const result=review(s,p);assert.equal(result.atStart,0);commitRewardEdit(s,p,later);assert.deepEqual(s.vouchers,old);assert.equal(inventory(s,r.campaignId,'2026-12-02T01:00:00Z',r.brandId).find(x=>x.reward.id===r.id)!.remaining,0);
});
test('a used offer protects its face value, delivery, instructions and recorded name while stock remains editable',()=>{
 const {s,r}=setup();award(s,r);for(const field of ['faceValue','fulfillment','instructions','name'] as const){const p=startRewardEdit(s,r.id,'/rewards',true);(p as unknown as Record<string,string>)[field]=({faceValue:'9',fulfillment:'codes',instructions:'Changed instructions',name:'New name'})[field];pureFail(s,()=>review(s,p),/Copy/);}const p=startRewardEdit(s,r.id,'/rewards',true);p.quantity='0';pureFail(s,()=>review(s,p),/reserved or awarded/);p.quantity='25';review(s,p);assert.equal(commitRewardEdit(s,p,later).quantity,25);
});
test('unused offers can be revised within supported type and fulfilment capabilities',()=>{
 const {s,r,p}=setup();p.kind='product';p.faceValue='49';p.name='Discovery kit';p.instructions='Collect at the counter';review(s,p);const saved=commitRewardEdit(s,p,later);assert.equal(saved.id,r.id);assert.equal(saved.kind,'product');assert.equal(saved.faceValue,49);assert.equal(saved.instructions,'Collect at the counter');
});
test('stale reward, code, rule and budget changes reject the whole save',()=>{
 for(const change of ['reward','code','rules','budget']){const {s,c,r,p}=setup({fulfillment:'codes',quantity:10});p.quantity='30';review(s,p);if(change==='reward')s.rewards.find(x=>x.id===r.id)!.plannedQuantity=15;if(change==='code')applyVoucherImport(s,previewVoucherImport(s,r.id,'code\nDEMO-NEW-OUTSIDE'));if(change==='rules'){const rules=eventRules(s,c.id);rules.winScore=25;saveEventRules(s,rules);}if(change==='budget')setRewardBudget(s,c.id,c.brandId,'MYR','50');assert.ok(rewardEditIsStale(s,p));pureFail(s,()=>commitRewardEdit(s,p,later),/changed/);}
});
test('brand editors stay in their own campaign and brand and cannot alter a shared tier',()=>{
 const {s,c,r}=setup({scoreMin:100,scoreMax:300,tierId:'new',tierName:'Silver'});const other=createManagedReward(s,{token:'other',campaignId:c.id,brandId:c.brandIds![1],name:'Other brand',kind:'voucher',faceValue:3,currency:'MYR',unitCost:1,fulfillment:'manual',quantity:5,csv:'',scoreMin:100,scoreMax:300,tierId:r.tierId});member(s,c.id,r.brandId,'brand-manager');const p=startRewardEdit(s,r.id);p.quantity='25';review(s,p);assert.equal(commitRewardEdit(s,p,later).quantity,25);assert.throws(()=>startRewardEdit(s,other.id),/Access|access/);const q=startRewardEdit(s,r.id);q.editSharedTier=true;q.scoreMax='350';pureFail(s,()=>review(s,q),/campaign-wide/);q.editSharedTier=false;q.brandId=other.brandId;pureFail(s,()=>review(s,q),/outside/);
});
test('shared tier editing previews every linked brand, updates future selection and leaves awards unchanged',()=>{
 const {s,c,r}=setup({scoreMin:100,scoreMax:300,tierId:'new',tierName:'Silver'});const other=createManagedReward(s,{token:'other',campaignId:c.id,brandId:c.brandIds![1],name:'Other silver',kind:'voucher',faceValue:3,currency:'MYR',unitCost:1,fulfillment:'manual',quantity:5,csv:'',scoreMin:100,scoreMax:300,tierId:r.tierId});const old=start(s,c,'OLD');finishPlatformPlay(s,old.id,{score:150,durationMs:20000},{at:'2026-11-26T09:00:20Z'});const snapshots=JSON.stringify(s.playPlatform!.awards),p=startRewardEdit(s,r.id,'/rewards',true);p.editSharedTier=true;p.tierName='Silver plus';p.scoreMax='350';const result=review(s,p);assert.equal(result.affected.length,2);assert.ok(result.changes.some(x=>x.shared));commitRewardEdit(s,p,later);assert.equal(s.rewards.find(x=>x.id===other.id)!.scoreMax,350);assert.equal(s.rewards.find(x=>x.id===r.id)!.tierName,'Silver plus');assert.equal(JSON.stringify(s.playPlatform!.awards),snapshots);assert.equal(old.rules.tiers[0].scoreMax,300);const play=start(s,c,'NEW','2026-11-26T09:02:00Z');finishPlatformPlay(s,play.id,{score:325,durationMs:20000},{at:'2026-11-26T09:02:20Z'});assert.ok(s.playPlatform!.awards.some(a=>a.playId===play.id&&a.reward?.id===r.id));
});
test('active plays block earning changes but allow allocation edits without rewriting session rules',()=>{
 const {s,c,r}=setup({scoreMin:100,scoreMax:300,tierId:'new',tierName:'Silver'}),play=start(s,c,'ACTIVE'),p=startRewardEdit(s,r.id,'/rewards',true);p.editSharedTier=true;p.scoreMax='350';pureFail(s,()=>review(s,p),/active plays/);p.scoreMax='300';p.quantity='40';review(s,p);commitRewardEdit(s,p,'2026-11-26T09:00:10Z');assert.equal(play.rules.tiers[0].scoreMax,300);
});
test('distinct named tiers with matching ranges keep independent reward assignments during a shared edit',()=>{
 const {s,c,r}=setup({scoreMin:100,scoreMax:300,tierId:'new',tierName:'Silver'}),other=createManagedReward(s,{token:'other-tier',campaignId:c.id,brandId:c.brandIds![1],name:'Other pool',kind:'voucher',faceValue:3,currency:'MYR',unitCost:1,fulfillment:'manual',quantity:5,csv:'',scoreMin:100,scoreMax:300,tierId:'new',tierName:'Bonus'});const p=startRewardEdit(s,other.id,'/rewards',true);assert.equal(p.tierId,other.tierId);p.editSharedTier=true;p.scoreMax='350';const result=review(s,p);assert.deepEqual(result.affected.map(r=>r.id),[other.id]);commitRewardEdit(s,p,later);assert.equal(s.rewards.find(x=>x.id===r.id)!.scoreMax,300);assert.equal(s.rewards.find(x=>x.id===r.id)!.tierName,'Silver');
});
test('brand managers may move their reward between existing automatic tier pools without editing shared definitions',()=>{
 const {s,c,r}=setup({scoreMin:100,scoreMax:300,tierId:'new',tierName:'Silver'}),other=createManagedReward(s,{token:'gold-tier',campaignId:c.id,brandId:c.brandIds![1],name:'Gold',kind:'voucher',faceValue:8,currency:'MYR',unitCost:1,fulfillment:'manual',quantity:5,csv:'',scoreMin:301,scoreMax:500,tierId:'new',tierName:'Gold'});member(s,c.id,r.brandId,'brand-manager');const p=startRewardEdit(s,r.id);Object.assign(p,{tierId:other.tierId,tierName:other.tierName,scoreMin:'301',scoreMax:'500'});const result=review(s,p);assert.equal(result.affected.length,0);assert.equal(result.connected,true);commitRewardEdit(s,p,later);assert.equal(s.rewards.find(x=>x.id===r.id)!.tierId,other.tierId);assert.equal(s.rewards.find(x=>x.id===other.id)!.scoreMin,301);
});
test('custom type changes are reviewed and require reward configuration permission',()=>{
 const {s,c,r}=setup({kind:'custom',customType:'Collectible',faceValue:0});const p=startRewardEdit(s,r.id);p.customType='Membership';assert.ok(review(s,p).changes.some(c=>c.key==='customType'));const role=saveRole(s,{name:'Only costs',description:'Financial only',permissions:['rewards.view','budgets.manage']});member(s,c.id,r.brandId,role.id);const q=startRewardEdit(s,r.id);q.customType='Membership';pureFail(s,()=>review(s,q),/Access denied/);
});
test('stock remains editable while campaign rewards are disabled, and revoked membership blocks saving',()=>{
 const {s,c,r}=setup();s.campaigns.find(x=>x.id===c.id)!.setup.reward=false;const p=startRewardEdit(s,r.id,'/rewards',true);p.quantity='25';assert.equal(review(s,p).connected,false);commitRewardEdit(s,p,later);assert.equal(s.rewards.find(x=>x.id===r.id)!.quantity,25);const m=saveMember(s,{name:'Limited editor',email:'limited@example.test',grants:[{roleId:'brand-manager',scope:'brand',campaignIds:[c.id],brandIds:[r.brandId]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);const q=startRewardEdit(s,r.id);q.quantity='30';review(s,q);s.access.memberships.find(x=>x.id===m.id)!.status='suspended';pureFail(s,()=>commitRewardEdit(s,q,later),/Access|access|membership|out of scope/);
});
test('moving a reward to a mission requires explicit campaign consent and preserves other mission rewards',()=>{
 const {s,c,r}=setup();gameForCampaign(s,c)!.versions.find(v=>v.version===c.version)!.capabilities.missions=true;const rules=eventRules(s,c.id);rules.missions=[{id:'collect',name:'Collect two',brandId:r.brandId,stat:'items',target:2,rewardIds:[]}];saveEventRules(s,rules);const p=startRewardEdit(s,r.id,'/rewards',true);p.eligibility='mission';p.missionId='collect';pureFail(s,()=>review(s,p),/Connect/);p.connectRules=true;review(s,p);commitRewardEdit(s,p,later);assert.deepEqual(eventRules(s,c.id).missions[0].rewardIds,[r.id]);assert.equal(eventRules(s,c.id).missions[0].target,2);assert.equal(eventRules(s,c.id).rewardMode,'mission');
});
test('changing an existing mission assignment detaches it only with explicit campaign permission',()=>{
 const {s,c,r}=setup();gameForCampaign(s,c)!.versions.find(v=>v.version===c.version)!.capabilities.missions=true;const rules=eventRules(s,c.id);rules.rewardMode='mission';rules.missions=[{id:'first',name:'First',brandId:r.brandId,stat:'items',target:2,rewardIds:[r.id]},{id:'second',name:'Second',brandId:r.brandId,stat:'items',target:3,rewardIds:[]}];saveEventRules(s,rules);const p=startRewardEdit(s,r.id,'/rewards',true);p.missionId='second';p.allowUnconnected=true;pureFail(s,()=>review(s,p),/confirm/);p.connectRules=true;review(s,p);commitRewardEdit(s,p,later);assert.deepEqual(eventRules(s,c.id).missions.map(m=>m.rewardIds),[[],[r.id]]);
});
test('a financial-only editor can update future prices but cannot change quantities or offer terms',()=>{
 const {s,c,r}=setup(),role=saveRole(s,{name:'Reward finance',description:'Manage costs only',permissions:['rewards.view','budgets.manage']});member(s,c.id,r.brandId,role.id);assert.equal(canEditReward(s,r),true);const p=startRewardEdit(s,r.id);p.quantity='30';pureFail(s,()=>review(s,p),/Access denied/);p.quantity='20';p.unitCost='3';review(s,p);assert.equal(commitRewardEdit(s,p,later).unitCost,3);
});
test('nonfinancial reward editors receive no financial edit data, and read-only roles have no editor',()=>{
 const {s,c,r}=setup(),role=saveRole(s,{name:'Reward operations',description:'No financials',permissions:['rewards.manage']});member(s,c.id,r.brandId,role.id);const p=startRewardEdit(s,r.id);assert.equal(p.unitCost,'');assert.ok(!p.edit.baseline.includes('unitCost'));p.quantity='25';assert.deepEqual(review(s,p).finance,[]);commitRewardEdit(s,p,later);assert.equal(s.rewards.find(x=>x.id===r.id)!.unitCost,2);switchPreviewUser(s,'local-admin');member(s,c.id,r.brandId,'brand-viewer');assert.equal(canEditReward(s,r),false);assert.throws(()=>startRewardEdit(s,r.id),/access/);
});
test('reward and shared tier changes appear together in campaign approval history',()=>{
 const {s,c,r,p}=setup({scoreMin:100,scoreMax:300,tierId:'new',tierName:'Silver'});initializeCampaignReviews(s);p.quantity='40';p.editSharedTier=true;p.scoreMax='350';review(s,p);commitRewardEdit(s,p,later);captureCampaignReviews(s);const revision=getCampaignReview(s,c.id).revisions.at(-1)!;assert.ok(revision.changes.some(x=>x.key==='reward:'+r.id+':allocation'));assert.ok(revision.changes.some(x=>x.key.startsWith('reward:'+r.id+':')&&/score|tier/i.test(x.label)));
});
