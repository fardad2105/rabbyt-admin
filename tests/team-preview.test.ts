import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTeamPreview,resetTeamPreview,freshTeamPreview,teamPreviewStorageKey} from '../src/domain/team-preview.ts';
import {storageKey,defaultWindow} from '../src/domain/model.ts';
import {managedReward} from '../src/domain/rewards-domain.ts';
import {reportMetrics} from '../src/domain/domain.ts';

test('a new visitor receives all six saved demos with connected stock, tiers and result delivery',()=>{
 const s=loadTeamPreview({getItem:()=>null});assert.equal(s.campaigns.length,6);assert.equal(s.clients.length,1);
 assert.ok(s.campaigns.some(c=>c.title==='Comet Launch · Demo'));assert.ok(s.campaigns.some(c=>c.title==='Spring Perks · Demo'));assert.ok(s.campaigns.some(c=>c.title==='Reward Journeys · Demo'));
 const silver=managedReward(s,'reward-208','2026-11-22T12:00:00Z');assert.equal(silver.stock.reward.plannedQuantity,8);assert.equal(silver.stock.remaining,2);assert.equal(silver.stock.awarded,1);assert.equal(silver.stock.reward.tierName,'Silver');
 assert.equal(managedReward(s,'reward-157').stock.remaining,23);
 const journey=s.rewards.filter(r=>r.campaignId==='draft-155');assert.equal(journey.reduce((n,r)=>n+managedReward(s,r.id,'2026-11-22T12:00:00Z').stock.remaining,0),145);
 assert.equal(reportMetrics(s,'draft-155',defaultWindow('MYT')).delivery.sent,1);assert.deepEqual(s.rewardCreationDrafts,{});assert.ok(s.campaigns.every(c=>!c.deletedAt));
});
test('visitors keep their saved edits without changing the published starting point',()=>{
 const a=freshTeamPreview(),b=freshTeamPreview();a.campaigns[0].title='A visitor’s change';
 const loaded=loadTeamPreview({getItem:key=>key===teamPreviewStorageKey?JSON.stringify(a):null});
 assert.equal(loaded.campaigns[0].title,'A visitor’s change');assert.equal(b.campaigns[0].title,'Mega Kombo Jimat');assert.equal(freshTeamPreview().campaigns[0].title,'Mega Kombo Jimat');
 assert.notEqual(teamPreviewStorageKey,storageKey);
});
test('reset restores the published six campaigns and only removes this preview’s save',()=>{
 const removed:string[]=[];const s=resetTeamPreview({removeItem:key=>removed.push(key)});
 assert.deepEqual(removed,[teamPreviewStorageKey]);assert.equal(s.campaigns.length,6);assert.equal(s.campaigns[0].title,'Mega Kombo Jimat');
});
test('corrupt browser data recovers to the published snapshot rather than older seed campaigns',()=>{
 for(const raw of ['bad json','{}','null'])assert.equal(loadTeamPreview({getItem:()=>raw}).campaigns.length,6);
});

test('unified reporting labels keep existing demo approvals and contributor history intact',async()=>{
 const {initializeCampaignReviews,captureCampaignReviews}=await import('../src/domain/campaign-review-domain.ts');const s=freshTeamPreview();initializeCampaignReviews(s);
 const before=JSON.stringify({drafts:s.drafts,reviews:Object.values(s.campaignReviews!).map(r=>({id:r.campaignId,status:r.status,revisions:r.revisions,decisions:r.decisions}))});
 captureCampaignReviews(s,'2026-11-24T01:00:00Z');
 assert.equal(JSON.stringify({drafts:s.drafts,reviews:Object.values(s.campaignReviews!).map(r=>({id:r.campaignId,status:r.status,revisions:r.revisions,decisions:r.decisions}))}),before);
 assert.equal(s.campaigns.filter(c=>s.drafts[c.id]?.reviewed).length,2);
});
