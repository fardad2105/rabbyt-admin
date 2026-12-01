import {selectTestResultProvider} from './result-connection-fixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedState,duplicateCampaign,effectiveSetup} from '../src/domain/model.ts';
import {baseCapabilities} from '../src/domain/domain-fixtures.ts';
import {gameCapabilitiesFromForm} from '../src/domain/game-registration.ts';
import {configuredResultProvider,campaignRewardFlows} from '../src/domain/result-integrations.ts';
import {eventRules,saveEventRules} from '../src/domain/event-rules.ts';
import {versionForCampaign} from '../src/domain/domain.ts';
import {getCreationPlan,commitCampaignCreation,addCreationBrand,validateCreationStep} from '../src/domain/campaign-create-domain.ts';
import {getCampaignEditPlan,commitCampaignEdit} from '../src/domain/campaign-edit-domain.ts';

function gameForm(protocol='play-v1'){const d=new FormData();for(const [key,value] of Object.entries({protocol,scoring:'points',scoreUnit:'items',winCondition:'score',maxScore:'500',duration:'on'}))d.set(key,value);return d;}

test('Play v1 registration declares platform rewards without client-specific checkboxes',()=>{
 const cap=gameCapabilitiesFromForm(gameForm());assert.deepEqual(cap.rewardModes,['codes','manual','instant','grab']);assert.equal(cap.resultReporting,true);assert.equal(cap.duration,true);assert.equal(cap.missions,false);
});
test('a new legacy version preserves its actual adapter compatibility',()=>{
 const old={...baseCapabilities,rewardModes:[]},before=structuredClone(old),cap=gameCapabilitiesFromForm(gameForm('legacy'),old);
 assert.deepEqual(cap.rewardModes,[]);assert.deepEqual(old,before);assert.equal(cap.resultReporting,false);
});
test('new game registration cannot enable fixture reporting through a retired form field',()=>{
 const data=gameForm();data.set('cumulative','on');assert.equal(gameCapabilitiesFromForm(data).cumulative,false);
});
test('adding a game version preserves its reporting origin without exposing a fixture setting',()=>{
 for(const cumulative of [true,false]){
  const previous={...baseCapabilities,cumulative},before=structuredClone(previous),data=gameForm();
  assert.equal(gameCapabilitiesFromForm(data,previous).cumulative,cumulative);
  data.set('cumulative','on');assert.equal(gameCapabilitiesFromForm(data,previous).cumulative,cumulative);
  assert.deepEqual(previous,before);
 }
});
test('provider capability alone does not enable reporting or offer a client-specific reward flow',()=>{
 const s=seedState(),c=duplicateCampaign(s,'mega-kombo-jimat');c.setup.integration='Off';versionForCampaign(s,c)!.capabilities.resultReporting=true;
 assert.equal(configuredResultProvider(s,c.id),null);assert.equal(eventRules(s,c.id).grabEnabled,false);assert.ok(!campaignRewardFlows(s,c.id,versionForCampaign(s,c)!.capabilities,'voucher').includes('grab'));
 const rules=eventRules(s,c.id);rules.tryAgainReward='';assert.throws(()=>saveEventRules(s,rules),/Send game results/);assert.equal(eventRules(s,c.id).grabEnabled,false);
 selectTestResultProvider(s,c.id);assert.equal(configuredResultProvider(s,c.id)?.id,'grab');assert.ok(campaignRewardFlows(s,c.id,versionForCampaign(s,c)!.capabilities,'voucher').includes('grab'));
 const other=duplicateCampaign(s,'mega-kombo-jimat');other.setup.integration='Off';assert.equal(eventRules(s,other.id).grabEnabled,false);
});
test('existing provider stock cannot implicitly select a result connection',()=>{
 const s=seedState(),c=s.campaigns.find(c=>c.id==='mega-kombo-jimat')!;assert.equal(configuredResultProvider(s,c.id),null);selectTestResultProvider(s,c.id);assert.equal(configuredResultProvider(s,c.id)?.id,'grab');selectTestResultProvider(s,c.id,null);assert.equal(configuredResultProvider(s,c.id),null);
});

test('an older blank reporting objective cannot block campaign creation',()=>{
 const s=seedState(),p=getCreationPlan(s);p.title='Setup without an objective';p.gameId=s.games.find(g=>g.legacyTemplateId==='puzzle'&&g.clientId===s.activeClient)!.id;p.version='1.0';p.objective='';addCreationBrand(s,p,'rh-demo-food');validateCreationStep(s,p,0);const c=commitCampaignCreation(s,p);assert.equal(c.setup.objective,'Campaign performance');
});
test('editing ignores retired objective input and retains its existing description',()=>{
 const s=seedState(),c=s.campaigns.find(c=>c.id==='mixue')!,objective=effectiveSetup(s,c).objective,p=getCampaignEditPlan(s,c.id);p.objective='';p.title+=' updated';commitCampaignEdit(s,p);assert.equal(effectiveSetup(s,c).objective,objective);
});

test('registration keeps a score ceiling optional instead of assuming a universal maximum',()=>{const data=gameForm();data.delete('maxScore');const cap=gameCapabilitiesFromForm(data);assert.equal(cap.maxScore,null);data.set('maxScore','0');assert.equal(gameCapabilitiesFromForm(data).maxScore,0);});
test('games without a comparable score do not retain a stale unit or score ceiling',()=>{const data=gameForm();data.set('scoring','none');data.set('winCondition','completion');const cap=gameCapabilitiesFromForm(data);assert.equal(cap.scoring,'none');assert.equal(cap.scoreUnit,'');assert.equal(cap.maxScore,null);});
test('mission result choices require the mission data declaration before registration',()=>{const data=gameForm();data.set('winCondition','mission');assert.throws(()=>gameCapabilitiesFromForm(data),/Mission completion under Reported data/);data.set('missions','on');assert.equal(gameCapabilitiesFromForm(data).missions,true);});
test('survival result choices require play duration without inventing timing data',()=>{const data=gameForm();data.set('winCondition','survival');data.delete('duration');assert.throws(()=>gameCapabilitiesFromForm(data),/Play duration under Reported data/);data.set('duration','on');assert.equal(gameCapabilitiesFromForm(data).winCondition,'survival');});
test('chance outcomes cannot be registered as supported by the standard Play v1 finish contract',()=>{const data=gameForm();data.set('winCondition','chance');assert.throws(()=>gameCapabilitiesFromForm(data),/trusted outcome adapter/);data.set('protocol','legacy');assert.equal(gameCapabilitiesFromForm(data).winCondition,'chance');});
