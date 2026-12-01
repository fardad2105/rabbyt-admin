import {rewardEarningStatus} from '../src/domain/reward-earning.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedState,duplicateCampaign,loadState} from '../src/domain/model.ts';
import {resultConnectionConfiguration,configuredResultProvider} from '../src/domain/result-integrations.ts';
import {savedResultConnection,resultConnectionKey,resultConnectionToken,previewResultConnection,saveResultConnection} from '../src/domain/result-connections.ts';
import {eventRules,saveEventRules,platformState} from '../src/domain/event-rules.ts';
import {startPlatformPlay,finishPlatformPlay} from '../src/domain/play-platform.ts';
import {recordGrabAttempt} from '../src/domain/grab-delivery.ts';
import {resultDeliveryReport} from '../src/domain/result-delivery-report.ts';
import {resultConnectionPage,resultConnectionSetupCard} from '../src/domain/result-connection-ui.ts';
import {saveMember,setMemberStatus,switchPreviewUser} from '../src/domain/access.ts';
import {versionForCampaign,recordDemoPlay} from '../src/domain/domain.ts';
import {initializeCampaignReviews,captureCampaignReviews,getCampaignReview} from '../src/domain/campaign-review-domain.ts';
import {shareableDemoSnapshot} from '../src/domain/preview-export.ts';
import {readyTestConnection,selectTestResultProvider} from './result-connection-fixture.ts';
import type {FeatureContext} from '../src/domain/feature-ui.ts';
const at='2026-11-28T01:00:00.000Z';
const window={start:'2026-11-28',end:'2026-11-28',zone:'MYT',mode:'interval'} as const;
function setup(){const s=seedState(),c=duplicateCampaign(s,'mega-kombo-jimat');return {s,c};}
function pureFail(s:ReturnType<typeof seedState>,run:()=>unknown,re:RegExp){const before=JSON.stringify(s);assert.throws(run,re);assert.equal(JSON.stringify(s),before);}
function change(s:ReturnType<typeof seedState>,id:string,providerId:string|null,reference='TRY_AGAIN'){const connection=providerId?readyTestConnection(s,providerId,providerId==='grab'?'Grab'+(reference==='TRY_AGAIN'?'':' '+reference):'Client results',reference):null,token=resultConnectionToken(s,id),input={connectionId:connection?.id??null},p=previewResultConnection(s,id,input,token);return {input,token,p};}
function start(s:ReturnType<typeof seedState>,c:ReturnType<typeof setup>['c'],name:string,time=at){return startPlatformPlay(s,{campaignId:c.id,brandId:c.brandId,playerKey:'DEMO-'+name,clientRunId:'DEMO-RUN-'+name,externalId:'DEMO-CLICK-'+name},{at:time});}
function finish(s:ReturnType<typeof seedState>,id:string,time='2026-11-28T01:00:30Z'){return finishPlatformPlay(s,id,{score:10,durationMs:20000},{at:time});}
function ctx(s:ReturnType<typeof seedState>){return {state:s,icon:()=>'',header:()=>'',link:(path:string,extra?:Record<string,string>)=>path+'?'+new URLSearchParams(extra)} as unknown as FeatureContext;}

test('all campaigns default to None despite earlier simulated settings, provider stock or saved Grab booleans',()=>{
 const s=seedState();for(const c of s.campaigns.filter(c=>c.clientId===s.activeClient)){c.setup.integration='Simulated';const old=eventRules(s,c.id);old.grabEnabled=true;old.tryAgainReward='OLD-SAMPLE';delete old.resultProviderId;platformState(s).rules[c.id]=old;const before=JSON.stringify(s);assert.equal(configuredResultProvider(s,c.id),null);assert.equal(resultConnectionConfiguration(s,c.id).source,'none');assert.equal(eventRules(s,c.id).grabEnabled,false);assert.equal(eventRules(s,c.id).resultProviderId,null);assert.equal(JSON.stringify(s),before);}
});
test('saved demo loading keeps its campaigns, history and stock without activating a result provider',()=>{
 const s=seedState();const campaignCount=s.campaigns.length;assert.ok(s.activity.length);assert.ok(s.vouchers.length);for(const c of s.campaigns.filter(c=>c.clientId===s.activeClient))assert.equal(configuredResultProvider(s,c.id),null);const loaded=loadState({getItem:()=>JSON.stringify(s)});assert.equal(loaded.campaigns.length,campaignCount);assert.equal(JSON.stringify(loaded.activity),JSON.stringify(s.activity));assert.equal(JSON.stringify(loaded.rewards),JSON.stringify(s.rewards));
});
test('a reviewed explicit selection stores its own scoped provider id and supplies rules for new sessions',()=>{
 const {s,c}=setup(),x=change(s,c.id,'grab'),before=JSON.stringify(s.rewards);assert.equal(configuredResultProvider(s,c.id),null);const saved=saveResultConnection(s,c.id,x.input,x.token,x.p.reviewToken,at)!;assert.equal(saved.providerId,'grab');assert.equal(saved.clientId,s.activeClient);assert.equal(saved.updatedBy,s.access.sessionUserId);assert.equal(saved.revision,1);assert.equal(configuredResultProvider(s,c.id)?.id,'grab');assert.equal(eventRules(s,c.id).resultProviderId,'grab');assert.equal(eventRules(s,c.id).grabEnabled,true);assert.equal(JSON.stringify(s.rewards),before);
});
test('saving unrelated event rules cannot select a provider, and retired Grab fields cannot enable it',()=>{
 const {s,c}=setup(),r=eventRules(s,c.id);r.maxScorePerSecond=20;saveEventRules(s,r);assert.equal(savedResultConnection(s,c.id),null);assert.equal(configuredResultProvider(s,c.id),null);const invalid=eventRules(s,c.id);invalid.grabEnabled=true;invalid.resultProviderId='grab';pureFail(s,()=>saveEventRules(s,invalid),/Send game results/);
});
test('copied campaigns start at None while the original keeps its explicit connection',()=>{
 const {s,c}=setup();selectTestResultProvider(s,c.id);const copy=duplicateCampaign(s,c.id);assert.equal(configuredResultProvider(s,c.id)?.id,'grab');assert.equal(configuredResultProvider(s,copy.id),null);assert.equal(eventRules(s,copy.id).grabEnabled,false);assert.equal(savedResultConnection(s,copy.id),null);
});
test('unknown providers and unsupported game versions fail without partial configuration or audit writes',()=>{
 const {s,c}=setup();const connection=readyTestConnection(s);const token=resultConnectionToken(s,c.id);pureFail(s,()=>previewResultConnection(s,c.id,{connectionId:'made-up-connection'},token),/belonging to this workspace/);versionForCampaign(s,c)!.capabilities.resultReporting=false;pureFail(s,()=>previewResultConnection(s,c.id,{connectionId:connection.id},resultConnectionToken(s,c.id)),/does not support/);const none=change(s,c.id,null);saveResultConnection(s,c.id,none.input,none.token,none.p.reviewToken);assert.equal(configuredResultProvider(s,c.id),null);
});
test('provider details belong to the workspace and campaigns choose a saved connection',()=>{
 const {s,c}=setup(),connection=readyTestConnection(s,'grab','Custom Grab','NO_PRIZE'),token=resultConnectionToken(s,c.id),input={connectionId:connection.id,noRewardReference:'IGNORED'},p=previewResultConnection(s,c.id,input,token);saveResultConnection(s,c.id,input,token,p.reviewToken,at);assert.equal(eventRules(s,c.id).tryAgainReward,'NO_PRIZE');pureFail(s,()=>previewResultConnection(s,c.id,{providerId:'grab'},resultConnectionToken(s,c.id)),/saved workspace connection/);const none=change(s,c.id,null);saveResultConnection(s,c.id,none.input,none.token,none.p.reviewToken);assert.equal(savedResultConnection(s,c.id)!.noRewardReference,'');assert.equal(eventRules(s,c.id).grabEnabled,false);
});
test('stale and unreviewed saves cannot overwrite a newer provider choice',()=>{
 const {s,c}=setup(),x=change(s,c.id,'grab');pureFail(s,()=>saveResultConnection(s,c.id,x.input,x.token,''),/Review/);pureFail(s,()=>saveResultConnection(s,c.id,{connectionId:null},x.token,x.p.reviewToken),/Review/);saveResultConnection(s,c.id,x.input,x.token,x.p.reviewToken,at);pureFail(s,()=>saveResultConnection(s,c.id,x.input,x.token,x.p.reviewToken),/changed/);
});
test('a stale game/version or revoked membership rejects the full save',()=>{
 const {s,c}=setup(),x=change(s,c.id,'grab');versionForCampaign(s,c)!.capabilities.resultReporting=false;pureFail(s,()=>saveResultConnection(s,c.id,x.input,x.token,x.p.reviewToken),/changed/);const z=setup(),m=saveMember(z.s,{name:'Campaign editor',email:'connection.editor@example.test',grants:[{roleId:'campaign-owner',scope:'campaign',campaignIds:[z.c.id]}]});setMemberStatus(z.s,m.id,'active');readyTestConnection(z.s);switchPreviewUser(z.s,m.userId);const y=change(z.s,z.c.id,'grab');z.s.access.memberships.find(x=>x.id===m.id)!.status='suspended';pureFail(z.s,()=>saveResultConnection(z.s,z.c.id,y.input,y.token,y.p.reviewToken),/Access|scope|membership/);
});
test('brand-only managers and readers cannot change a campaign-wide connection or another workspace',()=>{
 const {s,c}=setup(),m=saveMember(s,{name:'Brand manager',email:'connection.brand@example.test',grants:[{roleId:'brand-manager',scope:'brand',campaignIds:[c.id],brandIds:[c.brandId]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);pureFail(s,()=>resultConnectionToken(s,c.id),/Access denied/);assert.throws(()=>resultConnectionPage(ctx(s),c),/Access denied/);assert.ok(!resultConnectionSetupCard(ctx(s),c).includes('Choose connection'));switchPreviewUser(s,'local-admin');const x=change(s,c.id,'grab');s.activeClient='northstar';pureFail(s,()=>saveResultConnection(s,c.id,x.input,x.token,x.p.reviewToken),/Access|scope/);
});
test('switching to None affects future sessions while an already started session keeps its selected provider',()=>{
 const {s,c}=setup();selectTestResultProvider(s,c.id);const old=start(s,c,'OLD');selectTestResultProvider(s,c.id,null);assert.equal(eventRules(s,c.id).grabEnabled,false);finish(s,old.id);assert.ok(s.playPlatform!.grabEvents.some(g=>g.playId===old.id));const next=start(s,c,'NEW','2026-11-28T01:01:00Z');finish(s,next.id,'2026-11-28T01:01:30Z');assert.equal(next.rules.grabEnabled,false);assert.equal(s.playPlatform!.grabEvents.some(g=>g.playId===next.id),false);assert.equal(configuredResultProvider(s,c.id),null);
});
test('recording a demo provider response cannot change the campaign’s connection selection',()=>{
 const {s,c}=setup();selectTestResultProvider(s,c.id);const p=start(s,c,'HISTORY');finish(s,p.id);const g=s.playPlatform!.grabEvents.find(g=>g.playId===p.id)!;selectTestResultProvider(s,c.id,null);const current=JSON.stringify(s.resultConnections);recordGrabAttempt(s,g.id,{at:g.createdAt,httpStatus:201});assert.equal(JSON.stringify(s.resultConnections),current);assert.equal(configuredResultProvider(s,c.id),null);assert.equal(resultDeliveryReport(s,c.id,window).sent,1);assert.equal(resultDeliveryReport(s,c.id,window).recordedProvider,'Grab');
});
test('simulated legacy activity does not infer a provider from its sent status or award data',()=>{
 const {s,c}=setup();recordDemoPlay(s,{campaignId:c.id,brandId:c.brandId,playerKey:'DEMO-LEGACY',at,outcome:'lost',rewardId:'',score:0,durationSeconds:20,city:null,os:'Unknown',device:'Unknown',delivery:'sent',cta:false});assert.equal(configuredResultProvider(s,c.id),null);assert.equal(savedResultConnection(s,c.id),null);assert.equal(eventRules(s,c.id).grabEnabled,false);
});
test('explicit selections survive additive reload, remain workspace scoped, and export without activating other campaigns',()=>{
 const {s,c}=setup();selectTestResultProvider(s,c.id);const loaded=loadState({getItem:()=>JSON.stringify(s)});assert.equal(configuredResultProvider(loaded,c.id)?.id,'grab');assert.equal(configuredResultProvider(loaded,'mega-kombo-jimat'),null);const shared=shareableDemoSnapshot(s);assert.equal(shared.resultConnections![resultConnectionKey(s.activeClient,c.id)].providerId,'grab');shared.activeClient='northstar';assert.equal(configuredResultProvider(shared,c.id),null);
});
test('connection changes enter campaign review as a provider selection, independently of event validation rules',()=>{
 const {s,c}=setup();initializeCampaignReviews(s);selectTestResultProvider(s,c.id);captureCampaignReviews(s);const revision=getCampaignReview(s,c.id).revisions.at(-1)!;assert.ok(revision.changes.some(x=>x.key==='connection:provider'&&x.before==='None'&&x.after==='Grab'));assert.ok(!revision.changes.some(x=>x.key==='events:grabEnabled'));
});
test('review migration adds the new default without inventing changes or rewriting historical revisions',()=>{
 const {s,c}=setup();initializeCampaignReviews(s);const record=s.campaignReviews![c.id];delete record.resultConnectionFormatVersion;record.baseline.fields=record.baseline.fields.filter(f=>!f.key.startsWith('connection:'));record.observed.fields=record.observed.fields.filter(f=>!f.key.startsWith('connection:'));for(const snapshot of [record.baseline,record.observed])snapshot.fields.push({key:'events:grabEnabled',section:'campaign',label:'Grab result reporting',brand:'Campaign',value:'true'});record.revisions.push({id:'old-revision',actor:{id:'old',name:'Earlier editor'},at,changes:[{key:'events:grabEnabled',section:'campaign',label:'Grab result reporting',brand:'Campaign',before:'false',after:'true'}]});record.cycleStart=1;const history=JSON.stringify(record.revisions);initializeCampaignReviews(s);assert.equal(getCampaignReview(s,c.id).stale,false);captureCampaignReviews(s);assert.equal(JSON.stringify(record.revisions),history);assert.equal(record.resultConnectionFormatVersion,2);
});
test('an unregistered provider id in saved state fails closed rather than selecting Grab by position',()=>{
 const {s,c}=setup();s.resultConnections={[resultConnectionKey(s.activeClient,c.id)]:{clientId:s.activeClient,campaignId:c.id,providerId:'unregistered',noRewardReference:'NONE',revision:1,updatedAt:at,updatedBy:s.access.sessionUserId}};assert.equal(configuredResultProvider(s,c.id),null);assert.equal(eventRules(s,c.id).grabEnabled,false);assert.equal(resultConnectionConfiguration(s,c.id).source,'unsupported');const x=change(s,c.id,null);saveResultConnection(s,c.id,x.input,x.token,x.p.reviewToken);assert.equal(savedResultConnection(s,c.id)!.providerId,null);
});
test('the editor defaults to None and keeps response simulation controls out of the connection form',()=>{
 const {s,c}=setup(),html=resultConnectionPage(ctx(s),c);assert.match(html,/name="connectionId" value="" checked/);assert.ok(!/name="connectionId" value="connection-1" checked/.test(html));assert.ok(!html.includes('name="response"'));assert.ok(html.includes('Testing stays separate'));assert.ok(html.includes('Review change'));assert.ok(resultConnectionSetupCard(ctx(s),c).includes('<strong>None</strong>'));selectTestResultProvider(s,c.id);assert.ok(resultConnectionPage(ctx(s),c).includes('name="connectionId" value="'+savedResultConnection(s,c.id)!.connectionId+'" checked'));
});

test('provider-backed rewards show their missing connection without inferring it from stock',()=>{const s=seedState(),reward=s.rewards.find(r=>r.clientId===s.activeClient&&r.fulfillment==='grab')!,before=JSON.stringify(reward);assert.equal(rewardEarningStatus(s,reward).label,'Result connection required');assert.equal(rewardEarningStatus(s,reward).connected,false);selectTestResultProvider(s,reward.campaignId);assert.equal(rewardEarningStatus(s,reward).connected,true);assert.equal(JSON.stringify(s.rewards.find(r=>r.id===reward.id)),before);});
