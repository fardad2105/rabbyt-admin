import {standardResultMessage,grabResultMessage} from './result-message-format.ts';
import {rewardUnitCostAt} from './reward-costs.ts';
import type {State} from './model.ts';
import {localTime,effectiveSetup} from './model.ts';
import type {PlaySession,RewardDefinition} from './domain-types.ts';
import type {CaptureContext,StartPlay,FinishPlay,PlatformSession,PlayAward,RewardSnapshot,NoRewardReason,EventRules} from './play-platform-types.ts';
import {requirePermission,can,audit} from './access.ts';
import {campaignOrThrow,versionForCampaign,gameForCampaign,limitsFor,voucherStatus} from './domain.ts';
import {platformState,eventRules} from './event-rules.ts';
import {campaignRewardTiers} from './reward-tiers.ts';
import {captureClient} from './client-evidence.ts';
import {rewardWindow} from './reward-availability.ts';
import {awardedUnits,issuedAwards} from './event-ledgers.ts';
import {kindOf,supportsRewardFlow} from './reward-types.ts';
const validAt=(at:string)=>{if(!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(at)||!Number.isFinite(Date.parse(at)))throw Error('Use a valid UTC or explicit-timezone instant.');return new Date(at).toISOString();};
const id=(s:State,prefix:string)=>prefix+'-'+s.nextId++;
const atomic=<T>(s:State,run:(next:State)=>T):T=>{const next=structuredClone(s),result=run(next);Object.assign(s,next);return structuredClone(result);};
function session(s:State,sessionId:string){const p=s.playPlatform?.sessions.find(p=>p.id===sessionId&&p.clientId===s.activeClient);if(!p)throw Error('Session not found in this workspace.');campaignOrThrow(s,p.campaignId);requirePermission(s,'activity.simulate',{campaignId:p.campaignId});return p;}
function fingerprint(input:FinishPlay){const stats=Object.fromEntries(Object.entries(input.stats??{}).sort(([a],[b])=>a.localeCompare(b)));return JSON.stringify({score:input.score,durationMs:input.durationMs,missionId:input.missionId??null,missionCompleted:input.missionCompleted??false,stats,endReason:input.endReason??null,resolvedOutcome:input.resolvedOutcome??null});}
export function startPlatformPlay(s:State,input:StartPlay,context:CaptureContext){
 requirePermission(s,'activity.simulate',{campaignId:input.campaignId});
 return atomic(s,next=>{
  const c=campaignOrThrow(next,input.campaignId),cap=versionForCampaign(next,c)!.capabilities,game=gameForCampaign(next,c)!,at=validAt(context.at),data=platformState(next),limits=limitsFor(next,c);
  if(c.archived)throw Error('Restore this campaign before testing a game.');
  for(const [label,value] of [['Player key',input.playerKey],['Client run ID',input.clientRunId]] as const)if(!value.trim()||value.length>200)throw Error(label+' must contain 1–200 characters.');
  if(input.externalId!==null&&(!input.externalId.trim()||input.externalId.length>200))throw Error('External Click ID must contain 1–200 characters.');
  if(input.brandId&&!(c.brandIds??[c.brandId]).includes(input.brandId))throw Error('Choose a participating campaign brand.');
  if(!cap.brands&&input.brandId)throw Error('This game version does not collect a play brand.');
  let player=data.players.find(p=>p.clientId===next.activeClient&&p.campaignId===c.id&&p.key===input.playerKey);
  const prior=player?data.sessions.find(p=>p.clientId===next.activeClient&&p.campaignId===c.id&&p.playerId===player!.id&&p.clientRunId===input.clientRunId):undefined;
  if(prior){if(prior.brandId!==input.brandId||player!.externalId!==input.externalId)throw Error('This client run ID already belongs to a different start request.');return prior;}
  if(player?.status==='suspended')throw Error('This player is suspended.');
  if(player&&player.externalId!==input.externalId)throw Error('This player already has a different external identity.');
  if(input.externalId&&data.players.some(p=>p.clientId===next.activeClient&&p.campaignId===c.id&&p.externalId===input.externalId&&p.key!==input.playerKey))throw Error('This external Click ID already belongs to another player.');
  if(limits.identity==='click-id'&&!input.externalId)throw Error('This campaign requires an external Click ID.');
  const starts=next.activity.filter(p=>p.clientId===next.activeClient&&p.campaignId===c.id),identity=limits.identity==='click-id'?input.externalId:input.playerKey;
  const owned=starts.filter(p=>{const old=data.sessions.find(x=>x.id===p.platformSessionId),who=old?data.players.find(x=>x.id===old.playerId):undefined;return (limits.identity==='click-id'?who?.externalId??p.playerKey:who?.key??p.playerKey)===identity;});
  const day=localTime(at,limits.timezone).slice(0,10);
  if(limits.total!==null&&starts.length>=limits.total)throw Error('The campaign play cap has been reached.');
  if(limits.perPlayer!==null&&owned.length>=limits.perPlayer)throw Error('This identifier has reached its campaign play limit.');
  if(limits.daily!==null&&owned.filter(p=>localTime(p.startedAt,limits.timezone).startsWith(day)).length>=limits.daily)throw Error('This identifier has reached its daily play limit.');
  if(!player){player={id:id(next,'player'),clientId:next.activeClient,campaignId:c.id,externalId:input.externalId,key:input.playerKey,status:'active',createdAt:at};data.players.push(player);}
  const rules=eventRules(next,c.id),p:PlatformSession={id:id(next,'DEMO-SESSION'),clientId:next.activeClient,campaignId:c.id,gameId:game.id,gameVersion:c.version,actorId:next.access.sessionUserId,playerId:player.id,clientRunId:input.clientRunId,brandId:input.brandId,startedAt:at,expiresAt:new Date(Date.parse(at)+limits.sessionSeconds*1000).toISOString(),finishedAt:null,state:'active',validation:null,rejectionReason:null,score:null,durationMs:null,missionCompleted:null,missionId:rules.missions.find(m=>m.brandId===input.brandId)?.id??rules.missions.find(m=>m.brandId===null)?.id??null,endReason:null,stats:{},finishFingerprint:null,rules,capabilities:structuredClone(cap),evidence:{start:captureClient({...context,at},rules.clientData),finish:null}};
  data.sessions.push(p);const evidence=p.evidence.start;
  next.activity.push({platformSessionId:p.id,id:p.id,clientId:p.clientId,campaignId:c.id,gameId:game.id,gameVersion:c.version,brandId:p.brandId,playerKey:player.key,startedAt:at,finishedAt:null,outcome:'in_progress',score:null,durationSeconds:null,rewardId:null,award:'none',delivery:'not_applicable',resultDelivery:'not_applicable',city:cap.city?evidence?.city??null:null,os:cap.devices?evidence?.os??'Unknown':'Unknown',device:cap.devices?evidence?.device??'Unknown':'Unknown',cta:false,source:'Synthetic demo'});
  return p;
 });
}
function available(s:State,r:RewardDefinition,at:string){if(rewardWindow(r,at)!=='active')return false;return r.fulfillment==='codes'?s.vouchers.some(v=>v.clientId===r.clientId&&v.campaignId===r.campaignId&&v.rewardId===r.id&&voucherStatus(v,at,r)==='Available'):r.quantity-awardedUnits(s,r.id)>0&&(r.fulfillment!=='grab'||!!r.mockGrabId);}
function snapshot(s:State,r:RewardDefinition,at:string):RewardSnapshot{return {id:r.id,name:r.name,brandId:r.brandId,brand:s.brands.find(b=>b.clientId===r.clientId&&b.id===r.brandId)?.name??'Brand',kind:kindOf(r),customType:r.customType,pointsValue:r.pointsValue,faceValue:r.faceValue,currency:r.currency,unitCost:rewardUnitCostAt(r,at),fulfillment:r.fulfillment,grabRewardId:r.mockGrabId,startsAt:r.startsAt??null,expiresAt:r.expiresAt??null};}
function capReached(s:State,p:PlatformSession,at:string){const all=s.activity.filter(x=>x.clientId===p.clientId&&x.campaignId===p.campaignId).flatMap(x=>issuedAwards(s,x)),player=platformState(s).players.find(x=>x.id===p.playerId)!,own=all.filter(a=>a.playerId===p.playerId||a.playerId===player.key),zone=campaignOrThrow(s,p.campaignId).timezone,day=localTime(at,zone).slice(0,10);return p.rules.awardPerPlayer!==null&&own.length>=p.rules.awardPerPlayer||p.rules.awardPerDay!==null&&own.filter(a=>localTime(a.at,zone).startsWith(day)).length>=p.rules.awardPerDay||p.rules.awardTotal!==null&&all.length>=p.rules.awardTotal;}
function decide(s:State,p:PlatformSession,at:string,source:PlayAward['source'],candidates:string[],qualified:boolean,tier:{id:string;name:string}|null,missionId:string|null,emptyReason:NoRewardReason){
 const data=platformState(s),player=data.players.find(x=>x.id===p.playerId)!,c=campaignOrThrow(s,p.campaignId),participants=c.brandIds??[c.brandId];
 const pool=candidates.map(rid=>s.rewards.find(r=>r.id===rid&&r.clientId===p.clientId&&r.campaignId===p.campaignId)).filter((r):r is RewardDefinition=>!!r&&participants.includes(r.brandId)&&supportsRewardFlow(p.capabilities,r.fulfillment));
 let reason:NoRewardReason|null=!qualified?emptyReason:!pool.length?'tier_without_reward':capReached(s,p,at)?'cap_reached':player.status==='suspended'?'reward_not_confirmed':null;
 let reward=!reason?pool.find(r=>available(s,r,at)):undefined;
 if(!reason&&!reward)reason=pool.every(r=>rewardWindow(r,at)==='expired')?'reward_expired':pool.every(r=>rewardWindow(r,at)==='scheduled')?'reward_not_started':'out_of_stock';
 if(reward?.fulfillment==='grab'){
  if(!p.rules.grabEnabled||!player.externalId)reason='reward_not_confirmed';
  else if(data.grabEvents.some(g=>g.clientId===p.clientId&&g.campaignId===p.campaignId&&g.externalId===player.externalId)||data.awards.some(a=>a.playId===p.id&&a.status!=='no_reward'&&a.reward?.fulfillment==='grab'))reason='already_reported';
 }
 if(reason)reward=undefined;
 const code=reward?.fulfillment==='codes'?s.vouchers.find(v=>v.clientId===p.clientId&&v.campaignId===p.campaignId&&v.rewardId===reward!.id&&voucherStatus(v,at,reward)==='Available'):undefined;
 const a:PlayAward={id:id(s,'award'),clientId:p.clientId,campaignId:p.campaignId,playId:p.id,playerId:p.playerId,at,source,status:reward?reward.fulfillment==='grab'?'pending':'awarded':'no_reward',qualified,reason,tierId:tier?.id??null,tierName:tier?.name??null,missionId,reward:reward?snapshot(s,reward,at):null,voucherId:code?.id??null};
 data.awards.push(a);if(code)code.assignedPlayId=p.id;
 if(reward&&reward.fulfillment!=='grab'){
  const status=reward.fulfillment==='manual'?'queued':'fulfilled';(s.rewardFulfillments??=[]).push({awardId:a.id,id:id(s,'fulfillment'),clientId:p.clientId,campaignId:p.campaignId,brandId:reward.brandId,rewardId:reward.id,playId:p.id,status,createdAt:at,updatedAt:at,events:[{status,at,actorId:s.access.sessionUserId,note:'One unit reserved by award '+a.id+'.'}]});
 }
 // Update the compatible play projection after every reservation, so a second decision sees its stock/caps.
 const play=s.activity.find(x=>x.id===p.id&&x.clientId===p.clientId)!;
 if(reward){play.award='awarded';play.rewardId??=reward.id;if(tier){play.rewardTierId??=tier.id;play.rewardTierName??=tier.name;}}
 else if(qualified&&play.award!=='awarded')play.award='eligible_unissued';
 return a;
}
function queueResult(s:State,p:PlatformSession,at:string){
 const data=platformState(s),player=data.players.find(x=>x.id===p.playerId)!;
 if(p.rules.resultProviderId==='standard'&&p.rules.resultConnectionSnapshot){
  if(player.status==='suspended'||p.validation==='rejected'||data.grabEvents.some(g=>g.clientId===p.clientId&&g.campaignId===p.campaignId&&g.playId===p.id))return;
  const play=s.activity.find(x=>x.id===p.id&&x.clientId===p.clientId)!,eventId=id(s,'result-event'),awards=data.awards.filter(a=>a.playId===p.id&&a.clientId===p.clientId&&a.status!=='no_reward'&&a.reward),externalId=player.externalId??player.id;
  data.grabEvents.push({id:eventId,clientId:p.clientId,campaignId:p.campaignId,playId:p.id,playerId:p.playerId,externalId,connection:structuredClone(p.rules.resultConnectionSnapshot),
   message:standardResultMessage({eventId,occurredAt:at,campaignId:p.campaignId,playId:p.id,gameId:p.gameId,gameVersion:p.gameVersion,brandId:p.brandId,playerReference:externalId,outcome:play.outcome==='won'?'won':play.outcome==='dropped'?'dropped':'lost',expired:p.state==='expired',score:p.score,durationMs:p.durationMs,rewards:awards.map(a=>({id:a.reward!.id,brandId:a.reward!.brandId,kind:a.reward!.kind,reference:a.reward!.grabRewardId||null}))}),
   payload:{click_id:externalId,reward:awards[0]?.reward?.id??'',score:play.outcome==='won'?1:0},createdAt:at,dueAt:at,status:'queued',cycle:1,attempts:[],reconciliations:[]});play.resultDelivery='pending';return;
 }
 if(!p.rules.grabEnabled||!player.externalId||player.status==='suspended'||p.validation==='rejected')return;
 if(data.grabEvents.some(g=>g.clientId===p.clientId&&g.campaignId===p.campaignId&&g.externalId===player.externalId))return;
 const play=s.activity.find(x=>x.id===p.id&&x.clientId===p.clientId)!,grab=data.awards.find(a=>a.playId===p.id&&a.clientId===p.clientId&&a.status==='pending'&&a.reward?.fulfillment==='grab'),won=play.outcome==='won';
 data.grabEvents.push({id:id(s,'grab-event'),clientId:p.clientId,campaignId:p.campaignId,playId:p.id,playerId:p.playerId,externalId:player.externalId,connection:p.rules.resultConnectionSnapshot?structuredClone(p.rules.resultConnectionSnapshot):undefined,createdAt:at,dueAt:at,payload:grabResultMessage({clickId:player.externalId,won,rewardReference:grab?.reward?.grabRewardId??null,noRewardReference:p.rules.tryAgainReward}),status:'queued',cycle:1,attempts:[],reconciliations:[]});
 play.resultDelivery='pending';if(grab)play.delivery='pending';
}
function expire(s:State,p:PlatformSession,at:string){p.state='expired';const play=s.activity.find(x=>x.id===p.id&&x.clientId===p.clientId)!;play.outcome='dropped';decide(s,p,at,'completion',[],false,null,null,'expired');queueResult(s,p,at);}
export function finishPlatformPlay(s:State,sessionId:string,input:FinishPlay,context:CaptureContext){
 session(s,sessionId);
 return atomic(s,next=>{
  const p=session(next,sessionId),at=validAt(context.at),body=fingerprint(input);
  if(p.finishFingerprint){if(p.finishFingerprint!==body)throw Error('A different finish was already recorded for this session.');return p;}
  if(p.state==='expired')return p;
  if(Date.parse(at)<Date.parse(p.startedAt))throw Error('Finish cannot precede the session start.');
  if(Date.parse(at)>=Date.parse(p.expiresAt)){expire(next,p,at);return p;}
  const cap=p.capabilities,r=p.rules,stats=input.stats??{};
  if(Object.keys(stats).length>32||Object.entries(stats).some(([key,v])=>!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(key)||typeof v==='number'&&(!Number.isFinite(v)||Math.abs(v)>1e12)||typeof v==='string'&&v.length>200||!['number','string','boolean'].includes(typeof v)))throw Error('Use up to 32 valid game stats: finite numbers, booleans or short text.');
  if(Object.keys(stats).length&&!cap.customStats&&!cap.missions)throw Error('This pinned game version does not declare custom stats.');
  if(input.endReason&&!['mission_done','time_up','lives_out','other','goal','timeout','lives'].includes(input.endReason))throw Error('Choose a supported end reason.');
  if(input.missionId&&input.missionId!==p.missionId)throw Error('The mission does not match this session.');
  const mission=r.missions.find(m=>m.id===p.missionId),stat=mission?stats[mission.stat]:undefined,missionDone=!!mission&&input.missionCompleted===true&&(typeof stat==='number'?stat>=mission.target:typeof stat==='boolean'?Number(stat)>=mission.target:false);
  p.score=cap.scoring!=='none'&&typeof input.score==='number'&&Number.isFinite(input.score)?input.score:null;p.durationMs=cap.duration&&typeof input.durationMs==='number'&&Number.isFinite(input.durationMs)?input.durationMs:null;p.stats=cap.customStats||cap.missions?structuredClone(stats):{};p.missionCompleted=cap.missions?missionDone:null;p.finishedAt=at;p.state='finished';p.finishFingerprint=body;
  const invalidScore=cap.scoring!=='none'&&(input.score===null||!Number.isFinite(input.score)||input.score<0),invalidDuration=cap.duration&&(input.durationMs===null||!Number.isInteger(input.durationMs)||input.durationMs<0||input.durationMs>86400000);
  p.rejectionReason=invalidScore||invalidDuration?'invalid_result':p.score!==null&&r.maxScore!==null&&p.score>r.maxScore?'score_above_limit':p.durationMs!==null&&p.durationMs>r.maxDurationMs?'duration_above_limit':p.durationMs!==null&&p.durationMs>Date.parse(at)-Date.parse(p.startedAt)+1000?'duration_exceeds_server_time':p.score!==null&&p.durationMs!==null&&r.maxScorePerSecond!==null&&(p.durationMs===0?p.score>0:p.score/(p.durationMs/1000)>r.maxScorePerSecond)?'score_rate_above_limit':null;
  p.validation=p.rejectionReason?'rejected':'valid';
  const raw=({goal:'mission_done',timeout:'time_up',lives:'lives_out'} as Record<string,string>)[input.endReason??'']??input.endReason;
  p.endReason=cap.endReasons?(raw==='mission_done'&&missionDone?'mission_done':raw&&raw!=='mission_done'?raw as PlatformSession['endReason']:missionDone?'mission_done':p.durationMs!==null&&p.durationMs>=r.roundDurationMs-5000?'time_up':r.lives!==null&&r.lives>0?'lives_out':null):null;
  p.evidence.finish=captureClient({...context,at},r.clientData);
  const play=next.activity.find(x=>x.id===p.id&&x.clientId===p.clientId)!,end=p.evidence.finish,start=p.evidence.start,os=end?.os&&end.os!=='Unknown'?end.os:start?.os??'Unknown',device=end?.device&&end.device!=='Unknown'?end.device:start?.device??'Unknown';
  Object.assign(play,{finishedAt:at,score:p.score,durationSeconds:p.durationMs===null?null:p.durationMs/1000,missionKey:p.missionId,missionCompleted:p.missionCompleted,endReason:p.endReason,city:cap.city?end?.city??start?.city??null:null,os:cap.devices?os:'Unknown',device:cap.devices?device:'Unknown'});
  if(p.rejectionReason){play.outcome='rejected';decide(next,p,at,'completion',[],false,null,null,'rejected');return p;}
  const tiers=p.rules.tiers.filter(t=>p.score!==null&&(t.scoreMin===null||p.score>=t.scoreMin)&&(t.scoreMax===null||p.score<=t.scoreMax)).sort((a,b)=>(b.scoreMin??0)-(a.scoreMin??0)||(a.scoreMax??Infinity)-(b.scoreMax??Infinity)||a.id.localeCompare(b.id)),tier=tiers[0];
  const win=r.rewardMode==='score_tier'?!!tier:r.rewardMode==='both'?!!tier||missionDone:r.rewardMode==='mission'?missionDone:cap.winCondition==='mission'?missionDone:cap.winCondition==='survival'?p.durationMs!==null&&p.durationMs>=r.roundDurationMs:cap.winCondition==='completion'?true:cap.winCondition==='chance'?input.resolvedOutcome==='won':r.winScore!==null&&p.score!==null&&p.score>=r.winScore;
  play.outcome=win?'won':'lost';
  if(effectiveSetup(next,campaignOrThrow(next,p.campaignId)).reward){
   if(r.rewardMode==='score_tier'||r.rewardMode==='both'){
    const binding=tier?(r.bindings.find(b=>b.tierId===tier.id&&b.brandId===p.brandId)??r.bindings.find(b=>b.tierId===tier.id&&b.brandId===null)):undefined;
    const own=tier&&r.automaticTierPools?next.rewards.filter(x=>x.clientId===p.clientId&&x.campaignId===p.campaignId&&x.brandId===p.brandId&&(x.tierId===tier.id||x.scoreMin===tier.scoreMin&&x.scoreMax===tier.scoreMax)).map(x=>x.id):[];
    decide(next,p,at,'score_tier',own.length?own:binding?.rewardIds??[],!!tier,tier??null,null,'no_matching_tier');
   }
   if(r.rewardMode==='mission'||r.rewardMode==='both')decide(next,p,at,'mission',mission?.rewardIds??[],missionDone,null,mission?.id??null,'mission_not_completed');
   if(r.rewardMode==='completion'){
    const rewards=next.rewards.filter(x=>x.clientId===p.clientId&&x.campaignId===p.campaignId&&x.scoreMin===null&&x.scoreMax===null&&(!cap.brands||x.brandId===p.brandId));
    decide(next,p,at,'completion',rewards.map(x=>x.id),win,null,null,'reward_not_confirmed');
   }
  }
  queueResult(next,p,at);return p;
 });
}
export function expirePlatformSessions(s:State,campaignId:string,at:string){requirePermission(s,'activity.simulate',{campaignId});const when=validAt(at);return atomic(s,next=>{const rows=(next.playPlatform?.sessions??[]).filter(p=>p.clientId===next.activeClient&&p.campaignId===campaignId&&p.state==='active'&&Date.parse(p.expiresAt)<=Date.parse(when));for(const p of rows)expire(next,p,when);return rows.map(p=>p.id);});}
export function retainClientEvidence(s:State,campaignId:string,at:string){requirePermission(s,'ops.edit',{campaignId});const when=validAt(at);let count=0;for(const p of s.playPlatform?.sessions??[])if(p.clientId===s.activeClient&&p.campaignId===campaignId)for(const e of [p.evidence.start,p.evidence.finish])if(e&&Date.parse(e.retainUntil)<=Date.parse(when)&&(e.ip||e.userAgent)){e.ip=null;e.userAgent=null;count++;}if(count)audit(s,'Client evidence retention applied',campaignOrThrow(s,campaignId).title,count+' captures retained as network-only evidence.',campaignId);return count;}
export function platformSession(s:State,sessionId:string){return structuredClone(session(s,sessionId));}
