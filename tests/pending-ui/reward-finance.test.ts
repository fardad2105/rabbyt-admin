import test from 'node:test';
import assert from 'node:assert/strict';
import {seedState,duplicateCampaign,defaultWindow,loadState} from '../src/domain/model.ts';
import {createManagedReward,updateRewardStock} from '../src/domain/rewards-domain.ts';
import type {RewardCreationInput} from '../src/domain/rewards-domain.ts';
import {recordDemoPlay,inventoryInstant,versionForCampaign,parseCsv} from '../src/domain/domain.ts';
import {rewardFinance,setRewardBudget,budgetToken,moneyMinor,setRewardUnitCost,costToken} from '../src/domain/reward-finance.ts';
import {rewardReport,rewardReportCsv} from '../src/domain/reward-reporting.ts';
import {rewardBudgetPanel,rewardPoolFinance} from '../src/domain/reward-finance-ui.ts';
import type {FeatureContext} from '../src/domain/feature-ui.ts';
import {saveMember,setMemberStatus,switchPreviewUser,saveRole,can} from '../src/domain/access.ts';
import {getCreationPlan,addCreationBrand,commitCampaignCreation} from '../src/domain/campaign-create-domain.ts';
import {getCampaignEditPlan,commitCampaignEdit,previewCampaignEdit} from '../src/domain/campaign-edit-domain.ts';
import {initializeCampaignReviews,captureCampaignReviews,getCampaignReview} from '../src/domain/campaign-review-domain.ts';
import {shareableDemoSnapshot} from '../src/domain/preview-export.ts';
import {eventRules,saveEventRules} from '../src/domain/event-rules.ts';
import {startPlatformPlay,finishPlatformPlay} from '../src/domain/play-platform.ts';

function setup(){const s=seedState(),c=duplicateCampaign(s,'mega-kombo-jimat');return {s,c};}
function pool(s:ReturnType<typeof seedState>,c:ReturnType<typeof setup>['c'],change:Partial<RewardCreationInput>={}){return createManagedReward(s,{token:'budget-pool-'+s.nextId,campaignId:c.id,brandId:c.brandId,name:'RM5 voucher',kind:'voucher',faceValue:5,currency:'MYR',unitCost:2,fulfillment:'codes',quantity:100,csv:Array.from({length:20},(_,i)=>'DEMO-BUDGET-'+s.nextId+'-'+i).join('\n').replace(/^/,'code\n'),scoreMin:null,scoreMax:null,...change});}
function award(s:ReturnType<typeof seedState>,r:ReturnType<typeof pool>){recordDemoPlay(s,{campaignId:r.campaignId,playerKey:'DEMO-BUDGET-PLAYER-'+s.nextId,at:inventoryInstant,outcome:'won',brandId:r.brandId,score:10,durationSeconds:2,rewardId:r.id,city:null,os:'Unknown',device:'Unknown',delivery:'not_applicable',cta:false});}
function member(s:ReturnType<typeof seedState>,campaignId:string,brandId:string,roleId:string){const m=saveMember(s,{name:'Budget teammate',email:'budget@example.test',grants:[{roleId,scope:'brand',campaignIds:[campaignId],brandIds:[brandId]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);return m;}
function unchanged(s:ReturnType<typeof seedState>,run:()=>unknown,re:RegExp){const before=JSON.stringify(s);assert.throws(run,re);assert.equal(JSON.stringify(s),before);}
const w=defaultWindow('MYT');

test('budgets distinguish unset and zero and validate exact minor units without coercing malformed values',()=>{
 assert.equal(moneyMinor(''),null);assert.equal(moneyMinor('0'),0);assert.equal(moneyMinor('10.09'),1009);assert.equal(moneyMinor('0.10'),10);
 for(const bad of ['-1','NaN','Infinity','1.234','1e3','1,000','9007199254740992'])assert.throws(()=>moneyMinor(bad));
});
test('100 RM5 vouchers costing RM2 each have a RM200 plan and independent RM500 player value',()=>{
 const {s,c}=setup(),r=pool(s,c);setRewardBudget(s,c.id,c.brandId,'MYR','250');for(let i=0;i<20;i++)award(s,r);
 const g=rewardFinance(s,c.id,c.brandId).groups[0];assert.equal(g.plannedMinor,20000);assert.equal(g.voucherValueMinor,50000);assert.equal(g.awardedMinor,4000);assert.equal(g.remainingMinor,21000);assert.equal(g.headroomMinor,5000);assert.equal(g.awardCount,20);assert.equal(s.vouchers.filter(v=>v.rewardId===r.id&&!v.assignedPlayId).length,0);
});
test('quantity changes recompute the plan, preserve awards, and never import codes or spend a budget',()=>{
 const {s,c}=setup(),r=pool(s,c);award(s,r);setRewardBudget(s,c.id,c.brandId,'MYR','250');updateRewardStock(s,r.id,150);
 const g=rewardFinance(s,c.id,c.brandId).groups[0];assert.equal(g.plannedMinor,30000);assert.equal(g.awardedMinor,200);assert.equal(g.planExceeds,true);assert.equal(g.remainingMinor,24800);assert.equal(s.vouchers.filter(v=>v.rewardId===r.id).length,20);
});
test('campaign and brand limits are independent comparisons, with no double-counted allocation or currency conversion',()=>{
 const {s,c}=setup(),other=c.brandIds![1];pool(s,c);setRewardBudget(s,c.id,null,'MYR','300');setRewardBudget(s,c.id,c.brandId,'MYR','200');setRewardBudget(s,c.id,other,'MYR','150');setRewardBudget(s,c.id,c.brandId,'IDR','90000');
 const f=rewardFinance(s,c.id),myr=f.groups.find(g=>g.currency==='MYR')!,idr=f.groups.find(g=>g.currency==='IDR')!;assert.equal(myr.limitMinor,30000);assert.equal(myr.allocatedMinor,35000);assert.equal(myr.allocationsExceed,true);assert.equal(myr.plannedMinor,20000);assert.equal(idr.allocatedMinor,9000000);assert.equal(idr.limitMinor,null);
});
test('unknown costs stay incomplete while explicitly free awards consume zero',()=>{
 for(const unitCost of [null,0]){const {s,c}=setup(),r=pool(s,c,{unitCost});award(s,r);setRewardBudget(s,c.id,c.brandId,'MYR','50');const g=rewardFinance(s,c.id,c.brandId).groups[0];assert.equal(g.unknownAwardUnits,unitCost===null?1:0);assert.equal(g.remainingMinor,unitCost===null?null:5000);assert.equal(g.headroomMinor,unitCost===null?null:5000);}
});
test('blank removes a budget without removing its rewards, history or award costs; zero remains a real limit',()=>{
 const {s,c}=setup(),r=pool(s,c);award(s,r);setRewardBudget(s,c.id,c.brandId,'MYR','0');assert.equal(rewardFinance(s,c.id,c.brandId).groups[0].awardsExceed,true);const stock=s.vouchers.length;setRewardBudget(s,c.id,c.brandId,'MYR','');assert.equal(rewardFinance(s,c.id,c.brandId).groups[0].limitMinor,null);assert.equal(s.vouchers.length,stock);assert.equal(rewardFinance(s,c.id,c.brandId).groups[0].awardedMinor,200);assert.equal(s.access.audit.at(-1)!.financial,true);
});
test('stale budget writes and invalid amounts fail without partial state or audit entries',()=>{
 const {s,c}=setup(),token=budgetToken(s,c.id,c.brandId);setRewardBudget(s,c.id,c.brandId,'MYR','10',token);unchanged(s,()=>setRewardBudget(s,c.id,c.brandId,'MYR','20',token),/changed/);unchanged(s,()=>setRewardBudget(s,c.id,c.brandId,'MYR','-1'),/zero or more/);
});
test('brand budgets are isolated across campaigns and survive saved-state loading',()=>{
 const {s,c}=setup(),other=duplicateCampaign(s,c.id);setRewardBudget(s,c.id,c.brandId,'MYR','25');setRewardBudget(s,other.id,c.brandId,'MYR','75');const loaded=loadState({getItem:()=>JSON.stringify(s)});assert.equal(rewardFinance(loaded,c.id,c.brandId).groups[0].limitMinor,2500);assert.equal(rewardFinance(loaded,other.id,c.brandId).groups[0].limitMinor,7500);
});
test('a brand manager changes only assigned brand budgets and never the overall campaign limit',()=>{
 const {s,c}=setup(),other=c.brandIds![1];member(s,c.id,c.brandId,'brand-manager');setRewardBudget(s,c.id,c.brandId,'MYR','50');unchanged(s,()=>setRewardBudget(s,c.id,other,'MYR','10'),/Access denied/);unchanged(s,()=>setRewardBudget(s,c.id,null,'MYR','10'),/Access denied/);assert.throws(()=>rewardFinance(s,c.id),/Access denied/);
});
test('inventory viewers receive neither unit costs nor financial UI and cannot write financials',()=>{
 const {s,c}=setup(),r=pool(s,c);setRewardBudget(s,c.id,c.brandId,'MYR','50');member(s,c.id,c.brandId,'brand-viewer');const report=rewardReport(s,c.id,w,c.brandId);assert.equal(report.rows[0].cost,null);assert.equal(report.rows[0].knownCost,0);assert.equal(report.rows[0].costShared,false);assert.throws(()=>rewardFinance(s,c.id,c.brandId),/Access denied/);unchanged(s,()=>setRewardBudget(s,c.id,c.brandId,'MYR','10'),/Access denied/);const ctx={state:s,icon:()=>'',link:(p:string)=>p,go:()=>{},save:()=>{},notify:()=>{},render:()=>{},windowFor:()=>w,header:()=>''} satisfies FeatureContext;assert.equal(rewardBudgetPanel(ctx,c.id,c.brandId),'');assert.equal(rewardPoolFinance(ctx,r.id),'');
});
test('financial read access does not allow budget or unit-cost changes',()=>{
 const {s,c}=setup(),r=pool(s,c),role=saveRole(s,{name:'Finance reader',description:'Scoped financial review',permissions:['budgets.view','reports.view']});member(s,c.id,c.brandId,role.id);assert.equal(rewardFinance(s,c.id,c.brandId).groups[0].plannedMinor,20000);unchanged(s,()=>setRewardBudget(s,c.id,c.brandId,'MYR','10'),/Access denied/);unchanged(s,()=>setRewardUnitCost(s,r.id,'1',costToken(s,r)),/Access denied/);
});
test('dated cost changes preserve earlier unknown and known award prices',()=>{
 const {s,c}=setup(),r=pool(s,c,{unitCost:null});award(s,r);
 setRewardUnitCost(s,r.id,'1.25',costToken(s,r),'2026-11-22T13:00:00Z');
 let g=rewardFinance(s,c.id,c.brandId).groups[0];assert.equal(g.unknownAwardUnits,1);assert.equal(g.awardedMinor,0);assert.equal(g.unknownPlanUnits,1);assert.equal(g.plannedMinor,12375);
 const rules=eventRules(s,c.id);rules.rewardMode='completion';rules.winScore=0;saveEventRules(s,rules);
 const p=startPlatformPlay(s,{campaignId:c.id,playerKey:'DEMO-NEW-COST',externalId:null,clientRunId:'new-cost',brandId:c.brandId},{at:'2026-11-22T13:00:10Z'});finishPlatformPlay(s,p.id,{score:10,durationMs:20000},{at:'2026-11-22T13:00:30Z'});
 setRewardUnitCost(s,r.id,'3',costToken(s,r),'2026-11-22T14:00:00Z');g=rewardFinance(s,c.id,c.brandId).groups[0];assert.equal(g.unknownAwardUnits,1);assert.equal(g.awardedMinor,125);assert.equal(g.plannedMinor,29525);assert.equal(rewardReport(s,c.id,w,c.brandId).rows[0].missingCostAwards,1);assert.equal(rewardReport(s,c.id,w,c.brandId).rows[0].knownCost,1.25);
 const loaded=loadState({getItem:()=>JSON.stringify(s)});assert.equal(rewardFinance(loaded,c.id,c.brandId).groups[0].awardedMinor,125);assert.equal(loaded.rewards.find(x=>x.id===r.id)!.costChanges?.length,2);
});
test('future plan costs use earlier recorded prices plus remaining units at the new cost',()=>{
 const {s,c}=setup(),r=pool(s,c);for(let i=0;i<20;i++)award(s,r);setRewardUnitCost(s,r.id,'3',costToken(s,r),'2026-11-22T13:00:00Z');
 const g=rewardFinance(s,c.id,c.brandId).groups[0];assert.equal(g.awardedMinor,4000);assert.equal(g.plannedMinor,28000);assert.equal(g.unknownPlanUnits,0);assert.equal(g.voucherValueMinor,50000);
 const token=costToken(s,r);setRewardUnitCost(s,r.id,'4',token,'2026-11-22T14:00:00Z');setRewardUnitCost(s,r.id,'3',costToken(s,r),'2026-11-22T15:00:00Z');unchanged(s,()=>setRewardUnitCost(s,r.id,'5',token),/changed/);unchanged(s,()=>setRewardUnitCost(s,r.id,'5',costToken(s,r),'2026-11-22T12:00:00Z'),/previous price/);
});
test('award-date reporting counts each recorded award, retains its price snapshot and never resets lifetime budget usage',()=>{
 const {s,c}=setup(),r=pool(s,c,{fulfillment:'manual',csv:'',quantity:5}),rules=eventRules(s,c.id);rules.rewardMode='completion';rules.winScore=0;saveEventRules(s,rules);const p=startPlatformPlay(s,{campaignId:c.id,playerKey:'DEMO-FINANCE-PLAYER',externalId:null,clientRunId:'finance-run',brandId:c.brandId},{at:'2026-11-21T15:59:50Z'});finishPlatformPlay(s,p.id,{score:10,durationMs:20000},{at:'2026-11-21T16:00:20Z'});setRewardBudget(s,c.id,c.brandId,'MYR','50');
 const early={start:'2026-11-21',end:'2026-11-21',zone:'MYT' as const,mode:'interval' as const},late={...early,start:'2026-11-22',end:'2026-11-22'};
 const before=rewardFinance(s,c.id,c.brandId,early).groups[0],after=rewardFinance(s,c.id,c.brandId,late).groups[0];assert.equal(before.periodAwards,0);assert.equal(after.periodAwards,1);assert.equal(before.remainingMinor,4800);assert.equal(after.remainingMinor,4800);assert.equal(after.periodMinor,200);assert.equal(rewardReport(s,c.id,early,c.brandId).awardCount,0);const report=rewardReport(s,c.id,late,c.brandId);assert.equal(report.awardCount,after.periodAwards);assert.equal(report.rows[0].knownCost,after.periodMinor/100);const exported=parseCsv(rewardReportCsv(s,c.id,late,c.brandId));assert.equal(exported[1][4],'1');assert.equal(exported[1][8],'2');assert.equal(exported[1][18],'Award date');
 r.unitCost=99;assert.equal(rewardFinance(s,c.id,c.brandId).groups[0].awardedMinor,200);
});
test('financial changes enter review history and hidden costs prevent approval without financial read access',()=>{
 const {s,c}=setup();pool(s,c);initializeCampaignReviews(s);setRewardBudget(s,c.id,c.brandId,'MYR','25');captureCampaignReviews(s);switchPreviewUser(s,'demo-jules');const view=getCampaignReview(s,c.id);assert.ok(view.changes.some(f=>f.key.startsWith('budget:')));assert.equal(view.canApprove,true);s.access.roles.find(r=>r.id==='approver')!.permissions=s.access.roles.find(r=>r.id==='approver')!.permissions.filter(p=>p!=='budgets.view');const restricted=getCampaignReview(s,c.id);assert.equal(restricted.canApprove,false);assert.ok(restricted.hiddenCount>0);assert.ok(!restricted.current.some(f=>f.key.endsWith(':cost')||f.key.startsWith('budget:')));
});
test('multiple rewards from one play charge the sponsoring reward brands, including a different mission sponsor',()=>{
 const {s,c}=setup(),other=c.brandIds![1];versionForCampaign(s,c)!.capabilities.missions=true;versionForCampaign(s,c)!.capabilities.customStats=true;
 const a=pool(s,c,{fulfillment:'manual',csv:'',quantity:5,scoreMin:1,scoreMax:100,tierId:'new',tierName:'Silver'}),b=pool(s,c,{brandId:other,kind:'points',pointsValue:100,fulfillment:'instant',csv:'',faceValue:0,unitCost:.5,quantity:5}),rules=eventRules(s,c.id);rules.rewardMode='both';rules.missions=[{id:'sponsor-task',brandId:null,name:'Sponsor task',stat:'items',target:1,rewardIds:[b.id]}];saveEventRules(s,rules);
 const p=startPlatformPlay(s,{campaignId:c.id,playerKey:'DEMO-SPONSOR',externalId:null,clientRunId:'sponsor-run',brandId:c.brandId},{at:'2026-11-22T09:00:00Z'});finishPlatformPlay(s,p.id,{score:10,durationMs:20000,missionCompleted:true,stats:{items:1}},{at:'2026-11-22T09:00:30Z'});
 assert.equal(rewardFinance(s,c.id).groups[0].awardCount,2);assert.equal(rewardFinance(s,c.id,c.brandId).groups[0].awardedMinor,200);assert.equal(rewardFinance(s,c.id,other).groups[0].awardedMinor,50);assert.equal(rewardFinance(s,c.id,other).groups[0].voucherValueMinor,0);assert.equal(rewardFinance(s,c.id,c.brandId).pools[0].id,a.id);const report=rewardReport(s,c.id,w,other);assert.equal(report.awardCount,1);assert.equal(report.rows[0].id,b.id);assert.equal(report.rows[0].points,100);assert.equal(report.rows[0].knownCost,.5);const exported=parseCsv(rewardReportCsv(s,c.id,w,other));assert.equal(exported.length,2);assert.equal(exported[1][1],s.brands.find(x=>x.id===other)!.name);assert.equal(exported[1][8],'0.5');member(s,c.id,other,'brand-manager');assert.equal(rewardReport(s,c.id,w,other).rows[0].knownCost,.5);assert.throws(()=>rewardReport(s,c.id,w,c.brandId),/Access denied/);
});
test('campaign creation saves optional campaign and brand budgets atomically and retries do not duplicate them',()=>{
 const s=seedState(),p=getCreationPlan(s);p.title='Budgeted campaign';p.gameId=s.games.find(g=>g.legacyTemplateId==='puzzle')!.id;p.version='1.0';const b=addCreationBrand(s,p,'rh-demo-food');p.budgets={MYR:'200'};b.budgets={MYR:'150'};const c=commitCampaignCreation(s,p);assert.equal(rewardFinance(s,c.id).groups[0].allocatedMinor,15000);assert.equal(rewardFinance(s,c.id,b.brandId).groups[0].limitMinor,15000);assert.equal(commitCampaignCreation(s,p).id,c.id);assert.equal(s.rewardBudgets!.length,2);
});
test('campaign budget edits are reviewed alongside quantities and reject concurrent financial changes',()=>{
 const {s,c}=setup();pool(s,c);setRewardBudget(s,c.id,c.brandId,'MYR','50');const p=getCampaignEditPlan(s,c.id);p.budgets={MYR:'300'};p.brands.find(b=>b.brandId===c.brandId)!.budgets={MYR:'200'};assert.ok(previewCampaignEdit(s,p).changes.some(x=>x.label==='MYR reward budget'));commitCampaignEdit(s,p);assert.equal(rewardFinance(s,c.id).groups[0].limitMinor,30000);const next=getCampaignEditPlan(s,c.id);setRewardBudget(s,c.id,c.brandId,'MYR','250');unchanged(s,()=>commitCampaignEdit(s,next),/changed after/);
});
test('shared demo exports keep only the selected workspace and its active campaign budgets',()=>{
 const {s,c}=setup();setRewardBudget(s,c.id,c.brandId,'MYR','50');s.activeClient='northstar';setRewardBudget(s,'northstar-puzzle',null,'MYR','99');s.activeClient='rabbyt';const shared=shareableDemoSnapshot(s);assert.equal(shared.rewardBudgets!.length,1);assert.equal(shared.rewardBudgets![0].campaignId,c.id);assert.equal(can(s,'budgets.manage',{campaignId:c.id}),true);
});
