import {selectTestResultProvider} from './result-connection-fixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedState,duplicateCampaign} from '../src/domain/model.ts';
import {resultConnectionConfiguration,configuredResultProvider} from '../src/domain/result-integrations.ts';
import {resultDeliveryAvailable,resultDeliveryReport} from '../src/domain/result-delivery-report.ts';
import {eventRules,saveEventRules} from '../src/domain/event-rules.ts';
import {startPlatformPlay,finishPlatformPlay} from '../src/domain/play-platform.ts';
import {recordGrabAttempt} from '../src/domain/grab-delivery.ts';
import {saveMember,setMemberStatus,switchPreviewUser} from '../src/domain/access.ts';
import {campaignReports,reportNavigation} from '../src/domain/reporting-ui.ts';
import type {FeatureContext} from '../src/domain/feature-ui.ts';

const w={start:'2026-11-22',end:'2026-11-22',zone:'MYT',mode:'interval'} as const;
function setup(){const s=seedState(),c=duplicateCampaign(s,'mega-kombo-jimat');return {s,c};}
function ctx(s:ReturnType<typeof seedState>){return {state:s,windowFor:()=>w,header:()=>'',icon:()=>'',link:(path:string,extra?:Record<string,string>)=>path+'?'+new URLSearchParams(extra),reference:()=>''} as unknown as FeatureContext;}
function locationFor<T>(search:string,f:()=>T){const previous=Object.getOwnPropertyDescriptor(globalThis,'location');Object.defineProperty(globalThis,'location',{configurable:true,value:{search,pathname:'/campaigns/mega-kombo-jimat/reporting',href:'https://example.test/campaigns/mega-kombo-jimat/reporting'+search}});try{return f();}finally{if(previous)Object.defineProperty(globalThis,'location',previous);else Reflect.deleteProperty(globalThis,'location');}}
function legacy(s:ReturnType<typeof seedState>,c:ReturnType<typeof setup>['c'],brand=c.brandId){const source=s.activity.find(p=>p.campaignId==='mega-kombo-jimat')!;const p={...source,id:'DEMO-DELIVERY-'+s.activity.length,campaignId:c.id,brandId:brand,platformSessionId:undefined,startedAt:'2026-11-22T04:00:00Z',finishedAt:'2026-11-22T04:00:20Z',resultDelivery:'sent' as const,delivery:'sent' as const};s.activity.push(p);return p;}
function modern(s:ReturnType<typeof seedState>,c:ReturnType<typeof setup>['c']){selectTestResultProvider(s,c.id);const rules=eventRules(s,c.id);saveEventRules(s,rules);const p=startPlatformPlay(s,{campaignId:c.id,brandId:c.brandId,playerKey:'DEMO-DELIVERY',clientRunId:'DEMO-DELIVERY-RUN',externalId:'DEMO-DELIVERY-CLICK'},{at:'2026-11-22T04:00:00Z'});finishPlatformPlay(s,p.id,{score:150,durationMs:20000},{at:'2026-11-22T04:00:20Z'});return s.playPlatform!.grabEvents.find(g=>g.playId===p.id)!;}

test('provider selection is explicit, ignores earlier settings and respects opt-out',()=>{
 const s=seedState(),c=s.campaigns.find(c=>c.id==='mega-kombo-jimat')!;c.setup.integration='Simulated';assert.equal(resultConnectionConfiguration(s,c.id).source,'none');assert.equal(configuredResultProvider(s,c.id),null);const before=JSON.stringify(s);resultConnectionConfiguration(s,c.id);assert.equal(JSON.stringify(s),before);selectTestResultProvider(s,c.id);assert.equal(resultConnectionConfiguration(s,c.id).source,'selected');assert.equal(configuredResultProvider(s,c.id)?.name,'Grab');selectTestResultProvider(s,c.id,null);assert.equal(resultConnectionConfiguration(s,c.id).source,'disabled');assert.equal(configuredResultProvider(s,c.id),null);const fresh=duplicateCampaign(s,c.id);assert.equal(resultConnectionConfiguration(s,fresh.id).source,'none');
});

test('game capability alone never registers a provider or adds an irrelevant report tab',()=>{
 const {s,c}=setup();assert.equal(resultConnectionConfiguration(s,c.id).provider,null);assert.equal(resultConnectionConfiguration(s,c.id).source,'none');assert.equal(resultDeliveryAvailable(s,c.id),false);locationFor('',()=>{const html=reportNavigation(ctx(s),c,w,'','summary',true);assert.ok(html.includes('>Rewards</a>'));assert.ok(!html.includes('Result delivery'));});
});
test('configured providers keep a report available in empty periods without inventing results',()=>{
 const {s,c}=setup();selectTestResultProvider(s,c.id);assert.equal(resultDeliveryAvailable(s,c.id),true);const r=resultDeliveryReport(s,c.id,{...w,start:'2026-12-01',end:'2026-12-01'});assert.equal(r.recorded,0);assert.equal(r.attempts,0);assert.equal(r.configuration.provider?.name,'Grab');
});
test('earlier status records do not invent a provider identity or an acknowledgement',()=>{
 const {s,c}=setup();legacy(s,c);const r=resultDeliveryReport(s,c.id,w);assert.equal(r.sent,1);assert.equal(r.recorded,1);assert.equal(r.legacyCount,1);assert.equal(r.attempts,0);assert.equal(r.recordedProvider,null);assert.equal(resultDeliveryAvailable(s,c.id),true);locationFor('?view=delivery',()=>{const html=campaignReports(ctx(s),c);assert.ok(html.includes('provider name was not stored'));assert.ok(!html.includes('>Grab<'));assert.ok(html.includes('no attempt history'));});
});
test('modern delivery history retains its known provider after new reporting is switched off',()=>{
 const {s,c}=setup(),g=modern(s,c);assert.ok(g);recordGrabAttempt(s,g.id,{at:g.dueAt!,httpStatus:201,error:null,retryAfter:null});selectTestResultProvider(s,c.id,null);const r=resultDeliveryReport(s,c.id,w);assert.equal(r.configuration.provider,null);assert.equal(r.recordedProvider,'Grab');assert.equal(r.sent,1);assert.equal(r.attempts,1);assert.equal(r.legacyCount,0);assert.equal(resultDeliveryAvailable(s,c.id),true);
});
test('result reporting uses playing brand and play start, independently of delivery time or reward brand',()=>{
 const {s,c}=setup(),g=modern(s,c);recordGrabAttempt(s,g.id,{at:'2026-11-23T04:00:00Z',httpStatus:201,error:null,retryAfter:null});assert.equal(resultDeliveryReport(s,c.id,w,c.brandId).sent,1);assert.equal(resultDeliveryReport(s,c.id,{...w,start:'2026-11-23',end:'2026-11-23'},c.brandId).recorded,0);assert.equal(resultDeliveryReport(s,c.id,w,c.brandIds![1]).recorded,0);
});
test('history availability and figures never expose another brand or campaign to brand-only readers',()=>{
 const {s,c}=setup(),own=c.brandId,other=c.brandIds![1];legacy(s,c,other);const m=saveMember(s,{name:'Scoped reader',email:'scoped.delivery@example.test',grants:[{roleId:'brand-viewer',scope:'brand',campaignIds:[c.id],brandIds:[own]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);assert.equal(resultDeliveryAvailable(s,c.id,own),false);assert.equal(resultDeliveryReport(s,c.id,w,own).recorded,0);for(const brand of ['',other])assert.throws(()=>resultDeliveryReport(s,c.id,w,brand),/Access denied/);assert.throws(()=>resultDeliveryAvailable(s,'mega-kombo-jimat',own),/Access denied/);
});
test('restricted Report viewers cannot see result connections, history or internal delivery navigation',()=>{
 const {s,c}=setup();legacy(s,c);const m=saveMember(s,{name:'Summary reader',email:'summary.delivery@example.test',grants:[{roleId:'partner',scope:'campaign',campaignIds:[c.id]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);assert.throws(()=>resultDeliveryReport(s,c.id,w),/Access denied/);locationFor('',()=>assert.ok(!campaignReports(ctx(s),c).includes('Result delivery')));locationFor('?view=delivery',()=>assert.throws(()=>campaignReports(ctx(s),c),/additional access/));
});
test('Rewards and result delivery have separate content, filters and matching-play drill-through links',()=>{
 const {s,c}=setup();legacy(s,c);locationFor('?view=rewards',()=>{const html=campaignReports(ctx(s),c);assert.ok(!html.includes('report-result-delivery'));assert.ok(!html.includes('result-delivery-report'));assert.ok(html.includes('Reward brand'));assert.ok(html.includes('Current stock')||html.includes('Remaining rewards'));});locationFor('?view=delivery&eventQ=hidden-search&eventOs=iOS',()=>{const html=campaignReports(ctx(s),c);assert.ok(html.includes('Playing brand'));assert.ok(html.includes('All playing brands'));assert.ok(html.includes('result-delivery-report'));assert.ok(!html.includes('Save approved snapshot'));assert.ok(!html.includes('Download CSV'));const links=[...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;','&'));const sent=links.find(l=>l.includes('eventResult=sent'))!;const q=new URL('https://example.test'+sent).searchParams;assert.equal(q.get('start'),w.start);assert.equal(q.get('zone'),'MYT');assert.equal(q.get('view'),'events');assert.equal(q.has('eventQ'),false);assert.equal(q.has('eventOs'),false);});
});
test('connection settings links are shown only to campaign editors while report access remains scoped',()=>{
 const {s,c}=setup();legacy(s,c);locationFor('?view=delivery',()=>assert.ok(campaignReports(ctx(s),c).includes('Send game results')));const m=saveMember(s,{name:'Brand reader',email:'connection.reader@example.test',grants:[{roleId:'brand-viewer',scope:'brand',campaignIds:[c.id],brandIds:[c.brandId]}]});setMemberStatus(s,m.id,'active');switchPreviewUser(s,m.userId);locationFor('?view=delivery&brand='+c.brandId,()=>assert.ok(!campaignReports(ctx(s),c).includes('Send game results')));
});
