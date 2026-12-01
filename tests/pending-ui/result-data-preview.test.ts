import test from 'node:test';
import assert from 'node:assert/strict';
import {standardResultMessage,grabResultMessage} from '../src/domain/result-message-format.ts';
import type {StandardResultInput} from '../src/domain/result-message-format.ts';
import {resultMessageExample,resultExampleScenarios} from '../src/domain/result-message-examples.ts';
import {renderResultDataPreview,resultDataPreviewDialog,resultDataPreviewButton,requireResultDataPreviewAccess} from '../src/domain/result-data-preview-ui.ts';
import {workspaceConnectionsPage} from '../src/domain/workspace-connections-ui.ts';
import {resultConnectionPage} from '../src/domain/result-connection-ui.ts';
import {seedState,duplicateCampaign} from '../src/domain/model.ts';
import {saveMember,setMemberStatus,switchPreviewUser} from '../src/domain/access.ts';
import {selectTestResultProvider} from './result-connection-fixture.ts';
import {startPlatformPlay,finishPlatformPlay} from '../src/domain/play-platform.ts';
import type {FeatureContext} from '../src/domain/feature-ui.ts';
const standardKeys=['schema_version','event','event_id','occurred_at','campaign_id','play_id','game_id','game_version','playing_brand_id','player_reference','outcome','score','duration_ms','rewards'];
const grabKeys=['click_id','reward','score'];
const base:StandardResultInput={eventId:'event-1',occurredAt:'2026-11-28T01:00:30.000Z',campaignId:'campaign-1',playId:'play-1',gameId:'game-1',gameVersion:'1.0',brandId:'brand-1',playerReference:'player-1',outcome:'won',expired:false,score:120,durationMs:30000,rewards:[{id:'reward-1',brandId:'sponsor-1',kind:'voucher',reference:null}]};
function ctx(s:ReturnType<typeof seedState>,campaignId?:string){return {state:s,campaign:s.campaigns.find(c=>c.id===campaignId),icon:()=>'',link:(p:string)=>p,header:()=>''} as unknown as FeatureContext;}
function page<T>(pathname:string,render:()=>T){const old=Object.getOwnPropertyDescriptor(globalThis,'location');Object.defineProperty(globalThis,'location',{configurable:true,value:{pathname,search:''}});try{return render();}finally{if(old)Object.defineProperty(globalThis,'location',old);else Reflect.deleteProperty(globalThis,'location');}}

test('the standard formatter uses an explicit message allowlist and copies nested reward data',()=>{
 const input={...structuredClone(base),email:'private@example.test',voucherCode:'PRIVATE-CODE',unitCost:42},before=JSON.stringify(input),body=standardResultMessage(input);
 assert.deepEqual(Object.keys(body),standardKeys);assert.deepEqual(Object.keys(body.rewards[0]),['id','brand_id','type','reference']);assert.equal(body.score,120);assert.equal(body.duration_ms,30000);assert.equal(body.playing_brand_id,'brand-1');assert.equal(body.rewards[0].brand_id,'sponsor-1');assert.equal(body.rewards[0].reference,null);assert.equal(JSON.stringify(input),before);assert.ok(!JSON.stringify(body).includes('PRIVATE'));assert.ok(!JSON.stringify(body).includes('private@example.test'));body.rewards[0].id='changed';assert.equal(input.rewards[0].id,'reward-1');
});
test('Grab uses an outcome flag and preserves the separate win-without-reward and no-win references',()=>{
 assert.deepEqual(grabResultMessage({clickId:'click-1',won:true,rewardReference:'reward-1',noRewardReference:'NO_REWARD'}),{click_id:'click-1',reward:'reward-1',score:1});
 assert.deepEqual(grabResultMessage({clickId:'click-1',won:false,rewardReference:null,noRewardReference:'NO_REWARD'}),{click_id:'click-1',reward:'NO_REWARD',score:0});
 assert.equal(grabResultMessage({clickId:'click-1',won:true,rewardReference:null,noRewardReference:'NO_REWARD'}).reward,'');
 assert.equal(grabResultMessage({clickId:'click-1',won:false,rewardReference:'',noRewardReference:'NO_REWARD'}).reward,'');
});
test('the same winning example exposes actual points for Rabbyt standard and a 1 flag for Grab',()=>{
 const standard=resultMessageExample('standard','win'),grab=resultMessageExample('grab','win');assert.deepEqual(Object.keys(standard.message),standardKeys);assert.deepEqual(Object.keys(grab.message),grabKeys);assert.equal(standard.message.score,120);assert.equal(grab.message.score,1);assert.equal(grab.gameScore,120);assert.match(grab.notice,/Game points and playtime are not included/);assert.ok(grab.rows.some(r=>r.label==='Outcome flag'&&r.detail.includes('not the player’s game points')));
});
test('loss and expired examples preserve empty rewards and unknown measurements without making them zero',()=>{
 const loss=resultMessageExample('standard','loss').message,expired=resultMessageExample('standard','expired').message;assert.ok('schema_version' in loss&&'schema_version' in expired);assert.equal(loss.outcome,'lost');assert.equal(loss.score,15);assert.deepEqual(loss.rewards,[]);assert.equal(expired.event,'game.expired');assert.equal(expired.outcome,'dropped');assert.equal(expired.score,null);assert.equal(expired.duration_ms,null);assert.deepEqual(expired.rewards,[]);for(const scenario of ['loss','expired'] as const){const g=resultMessageExample('grab',scenario);assert.deepEqual(g.message,{click_id:'sample-click-001',reward:'TRY_AGAIN',score:0});}assert.match(resultMessageExample('grab','expired').notice,/does not distinguish it from a loss/);
});
test('every example is deterministic and independent, and unsupported formats or scenarios fail closed',()=>{
 for(const provider of ['standard','grab'])for(const scenario of resultExampleScenarios){const one=resultMessageExample(provider,scenario.id),two=resultMessageExample(provider,scenario.id);assert.deepEqual(one,two);(one.message as {score:number|null}).score=999;assert.notEqual(resultMessageExample(provider,scenario.id).message.score,999);}
 assert.throws(()=>resultMessageExample('unknown'),/supported result format/);assert.throws(()=>resultMessageExample('standard','unknown' as 'win'),/supported example result/);
});
test('example layouts match recorded test-session messages using both shared runtime builders',()=>{
 for(const provider of ['standard','grab']){const s=seedState(),c=duplicateCampaign(s,'mega-kombo-jimat');selectTestResultProvider(s,c.id,provider);const p=startPlatformPlay(s,{campaignId:c.id,playerKey:'DEMO-PREVIEW-PLAYER',clientRunId:'DEMO-PREVIEW-RUN',externalId:'DEMO-PREVIEW-CLICK',brandId:c.brandId},{at:'2026-11-28T01:00:00Z'});finishPlatformPlay(s,p.id,{score:120,durationMs:20000},{at:'2026-11-28T01:00:30Z'});const event=s.playPlatform!.grabEvents.find(g=>g.playId===p.id)!;assert.ok(event);const message=provider==='standard'?event.message!:event.payload;assert.deepEqual(Object.keys(message),Object.keys(resultMessageExample(provider).message));assert.equal(message.score,provider==='standard'?120:1);}
});
test('the ordinary preview explains the data while developer JSON starts collapsed and remains an exact sample',()=>{
 const standard=renderResultDataPreview('standard'),grab=renderResultDataPreview('grab','loss');assert.ok(standard.includes('What this message contains'));assert.ok(standard.includes('Game score'));assert.ok(standard.includes('Playtime'));assert.ok(standard.includes('Included reward details'));assert.ok(standard.includes('Campaign, game &amp; message details'));assert.ok(standard.includes('data-preview-json '));assert.ok(!standard.includes('data-preview-json open'));assert.ok(renderResultDataPreview('standard','loss',{jsonOpen:true}).includes('data-preview-json open'));assert.ok(grab.includes('Three fields, with a 1/0 result flag'));assert.ok(grab.includes('TRY_AGAIN'));assert.ok(!grab.includes('Included reward details'));assert.ok(resultDataPreviewDialog().includes('No real player data. Nothing is sent.'));assert.ok(resultDataPreviewDialog().includes('Previewing won’t change your choices'));
});
test('format preview buttons do not submit or live inside a selectable format label',()=>{
 const s=seedState(),context=ctx(s),html=page('/settings/connections/new',()=>workspaceConnectionsPage(context));
 for(const provider of ['standard','grab']){const trigger=resultDataPreviewButton(context,provider);assert.ok(trigger.startsWith('<button type="button"'));assert.ok(trigger.includes('data-format="'+provider+'"'));assert.ok(html.includes(trigger));}
 for(const match of html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g))assert.ok(!match[0].includes('data-action="preview-result-data"'));
 assert.ok(html.includes('Rabbyt standard<small>Recommended</small>'));assert.ok(html.includes('>Save draft</button>'));
});
test('campaign connection choices expose preview buttons separately from their radio labels',()=>{
 const s=seedState(),c=duplicateCampaign(s,'mega-kombo-jimat');selectTestResultProvider(s,c.id,'standard');selectTestResultProvider(s,c.id,null);const before=JSON.stringify(s),html=resultConnectionPage(ctx(s,c.id),c);assert.ok(html.includes('Preview Rabbyt standard data'));assert.match(html,/name="connectionId" value="" checked/);for(const match of html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g))assert.ok(!match[0].includes('data-action="preview-result-data"'));assert.equal(JSON.stringify(s),before);
});
test('previews do not read or modify real campaign data, stock, drafts, connection choices or audit entries',()=>{
 const s=seedState(),c=duplicateCampaign(s,'mega-kombo-jimat');selectTestResultProvider(s,c.id);const before=JSON.stringify(s);s.activity[0].playerKey='PRIVATE-REAL-PLAYER';const snapshot=JSON.stringify(s),html=renderResultDataPreview('standard')+renderResultDataPreview('grab');assert.ok(!html.includes('PRIVATE-REAL-PLAYER'));assert.ok(!html.includes(s.clients[0].name));assert.equal(JSON.stringify(s),snapshot);assert.notEqual(snapshot,before);
});
test('preview access follows workspace management or the current campaign editor scope',()=>{
 const s=seedState(),c=duplicateCampaign(s,'mega-kombo-jimat');requireResultDataPreviewAccess(ctx(s));const editor=saveMember(s,{name:'Scoped editor',email:'preview.editor@example.test',grants:[{roleId:'campaign-owner',scope:'campaign',campaignIds:[c.id]}]});setMemberStatus(s,editor.id,'active');switchPreviewUser(s,editor.userId);requireResultDataPreviewAccess(ctx(s,c.id));assert.throws(()=>requireResultDataPreviewAccess(ctx(s)),/Access denied/);assert.throws(()=>requireResultDataPreviewAccess(ctx(s,'mega-kombo-jimat')),/Access denied/);switchPreviewUser(s,'demo-taylor');assert.throws(()=>requireResultDataPreviewAccess(ctx(s,'mega-kombo-jimat')),/Access denied/);
});
