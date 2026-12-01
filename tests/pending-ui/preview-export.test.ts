import {selectTestResultProvider} from './result-connection-fixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedState,duplicateCampaign,defaultWindow,loadState} from '../src/domain/model.ts';
import {shareableDemoSnapshot} from '../src/domain/preview-export.ts';
import {switchPreviewUser} from '../src/domain/access.ts';
import {startRewardDraft} from '../src/domain/reward-plans.ts';
import {createManagedReward,managedReward} from '../src/domain/rewards-domain.ts';
import {eventRules,saveEventRules} from '../src/domain/event-rules.ts';
import {startPlatformPlay,finishPlatformPlay} from '../src/domain/play-platform.ts';
import {recordGrabAttempt} from '../src/domain/grab-delivery.ts';
import {gameForCampaign,versionForCampaign,reportMetrics} from '../src/domain/domain.ts';

test('team export is a separate copy containing only active campaigns in the selected workspace',()=>{
 const s=seedState(),deleted=duplicateCampaign(s,'mega-kombo-jimat');deleted.deletedAt='2026-11-22T12:00:00Z';
 const before=JSON.stringify(s),shared=shareableDemoSnapshot(s);
 assert.equal(JSON.stringify(s),before);assert.deepEqual(shared.clients.map(c=>c.id),['rabbyt']);
 assert.equal(shared.campaigns.length,3);assert.ok(shared.campaigns.every(c=>!c.deletedAt&&c.clientId==='rabbyt'));
 assert.ok(shared.rewards.every(r=>shared.campaigns.some(c=>c.id===r.campaignId)));
 assert.ok(shared.activity.every(r=>shared.campaigns.some(c=>c.id===r.campaignId)));
 shared.campaigns[0].title='Changed by a visitor';assert.notEqual(s.campaigns[0].title,shared.campaigns[0].title);
});
test('team export excludes private drafts, notes, real contact fields and external URLs',()=>{
 const s=seedState(),c=s.campaigns[0];c.setup.note='PRIVATE-NOTE-SENTINEL';s.caseEdits.case={note:'PRIVATE-CASE-SENTINEL',tag:'',assignee:''};
 const draft=startRewardDraft(s,{campaignId:c.id});s.rewardCreationDrafts![draft.token].name='PRIVATE-DRAFT-SENTINEL';
 s.games[0].hostUrl='https://private.example.test/game';s.rewards[0].deliveryUrl='https://private.example.test/reward';s.rewards[0].instructions='PRIVATE-INSTRUCTIONS-SENTINEL';
 s.access.users[0].email='private-contact@example.test';s.access.profiles.rabbyt.description='PRIVATE-PROFILE-SENTINEL';
 const shared=shareableDemoSnapshot(s),json=JSON.stringify(shared);
 for(const marker of ['PRIVATE-','private.example.test','private-contact'])assert.ok(!json.includes(marker),marker);
 assert.deepEqual(shared.rewardCreationDrafts,{});assert.deepEqual(shared.caseEdits,{});assert.deepEqual(shared.access.audit,[]);
 assert.ok(shared.access.users.every(u=>u.email.endsWith('@example.test')));
 assert.equal(s.rewardCreationDrafts![draft.token].name,'PRIVATE-DRAFT-SENTINEL');
});
test('team export preserves every stock reservation, including older reservations without a visible play',()=>{
 const s=seedState(),r=s.rewards.find(r=>r.fulfillment==='codes')!,codes=s.vouchers.filter(v=>v.rewardId===r.id);codes[0].assignedPlayId='PRIVATE-OLDER-RESERVATION';
 const {reward:_original,...before}=managedReward(s,r.id).stock,shared=shareableDemoSnapshot(s),loaded=loadState({getItem:()=>JSON.stringify(shared)});
 const {reward:_shared,...after}=managedReward(loaded,r.id).stock;assert.deepEqual(after,before);
 assert.ok(loaded.vouchers.find(v=>v.id===codes[0].id)!.assignedPlayId?.startsWith('DEMO-PREVIEW-'));
 assert.ok(!JSON.stringify(shared).includes('PRIVATE-OLDER-RESERVATION'));
});
test('team export keeps connected tiers, awards, report totals and Grab attempt outcomes while replacing identities',()=>{
 const s=seedState(),c=duplicateCampaign(s,'mega-kombo-jimat'),g=gameForCampaign(s,c)!;
 g.versions.push({version:'2.0',capabilities:{...versionForCampaign(s,c)!.capabilities,resultReporting:true,customStats:true}});c.version='2.0';
 const reward=createManagedReward(s,{token:'export-test',campaignId:c.id,brandId:c.brandId,name:'Silver demo voucher',kind:'voucher',faceValue:5,currency:'MYR',unitCost:1,fulfillment:'codes',quantity:8,csv:'code\nDEMO-EXPORT-A\nDEMO-EXPORT-B',scoreMin:100,scoreMax:199,tierId:'new',tierName:'Silver'});
 selectTestResultProvider(s,c.id);const rules=eventRules(s,c.id);saveEventRules(s,rules);
 const p=startPlatformPlay(s,{campaignId:c.id,playerKey:'PRIVATE-PLAYER-SENTINEL',externalId:'PRIVATE-CLICK-SENTINEL',clientRunId:'PRIVATE-RUN-SENTINEL',brandId:c.brandId},{at:'2026-11-22T09:00:00Z',client:{ip:'203.0.113.42',userAgent:'PRIVATE-UA-SENTINEL',os:'Android',device:'Mobile',city:'Kuala Lumpur'}});
 finishPlatformPlay(s,p.id,{score:150,durationMs:20000,stats:{items:2,label:'PRIVATE-STAT-SENTINEL'}},{at:'2026-11-22T09:00:30Z'});
 const event=s.playPlatform!.grabEvents[0];recordGrabAttempt(s,event.id,{at:event.createdAt,httpStatus:201});
 const {rows:_beforeRows,finished:_beforeFinished,...before}=reportMetrics(s,c.id,defaultWindow('MYT')),shared=loadState({getItem:()=>JSON.stringify(shareableDemoSnapshot(s))}),platform=shared.playPlatform!,player=platform.players[0],session=platform.sessions[0],grab=platform.grabEvents[0];
 const {rows:_afterRows,finished:_afterFinished,...after}=reportMetrics(shared,c.id,defaultWindow('MYT'));assert.deepEqual(after,before);
 assert.equal(managedReward(shared,reward.id).stock.remaining,managedReward(s,reward.id).stock.remaining);
 assert.equal(managedReward(shared,reward.id).stock.awarded,managedReward(s,reward.id).stock.awarded);
 assert.equal(session.playerId,player.id);assert.equal(shared.activity.find(a=>a.id===p.id)!.playerKey,player.key);
 assert.equal(grab.externalId,player.externalId);assert.equal(grab.payload.click_id,player.externalId);
 assert.equal(grab.status,'delivered');assert.equal(grab.attempts[0].httpStatus,201);assert.equal(platform.awards[0].reward?.id,reward.id);
 assert.deepEqual(session.evidence,{start:null,finish:null});assert.equal(session.stats.items,2);
 assert.ok(!JSON.stringify(shared).includes('PRIVATE-'));assert.ok(!JSON.stringify(shared).includes('203.0.113.42'));
});
test('team export refuses non-demo activity or codes instead of silently publishing them',()=>{
 const activity=seedState();activity.activity[0].source='Live' as never;assert.throws(()=>shareableDemoSnapshot(activity),/fictional demo/);
 const codes=seedState();codes.vouchers[0].code='REAL-CODE-SENTINEL';assert.throws(()=>shareableDemoSnapshot(codes),/DEMO- codes only/);
});
test('a workspace administrator cannot export a platform-wide review seed',()=>{
 const s=seedState();switchPreviewUser(s,'demo-alex');assert.throws(()=>shareableDemoSnapshot(s),/preview administrator/);
});

test('report snapshot history in the team export is confined to the selected workspace',async()=>{
 const {approvePartnerReport}=await import('../src/domain/domain.ts');const s=seedState(),w=defaultWindow('MYT');approvePartnerReport(s,'mega-kombo-jimat',w);s.activeClient='northstar';const foreign=approvePartnerReport(s,'northstar-puzzle',w);foreign.payload.objective='PRIVATE-FOREIGN-REPORT';s.access.reportSnapshots!.find(r=>r.campaignId===foreign.campaignId)!.payload.objective='PRIVATE-FOREIGN-REPORT';s.activeClient='rabbyt';const shared=shareableDemoSnapshot(s);assert.ok(shared.access.reportSnapshots!.every(r=>r.workspaceId==='rabbyt'));assert.equal(JSON.stringify(shared).includes('PRIVATE-FOREIGN-REPORT'),false);
});
