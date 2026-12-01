import {standardResultMessage,grabResultMessage} from './result-message-format.ts';
import {resultProviderById} from './result-providers.ts';
export const resultExampleScenarios=[{id:'win',label:'Win + reward'},{id:'loss',label:'Loss'},{id:'expired',label:'Expired session'}] as const;
export type ResultExampleScenario=typeof resultExampleScenarios[number]['id'];
export interface ResultPreviewRow {label:string;value:string;detail:string}

// Fictional, deterministic examples. They never read players, campaigns, stock or connection settings.
export function resultMessageExample(providerId:string,scenario:ResultExampleScenario='win'){
 const provider=resultProviderById(providerId);if(!provider)throw Error('Choose a supported result format to preview.');
 if(!resultExampleScenarios.some(s=>s.id===scenario))throw Error('Choose a supported example result.');
 const won=scenario==='win',expired=scenario==='expired',score=expired?null:won?120:15,durationMs=expired?null:won?30000:20000;
 const message=provider.id==='standard'?standardResultMessage({eventId:'sample-event-001',occurredAt:'2026-01-01T12:00:30.000Z',campaignId:'sample-campaign',playId:'sample-play-001',gameId:'sample-game',gameVersion:'1.0',brandId:'sample-brand',playerReference:'sample-player-001',outcome:expired?'dropped':won?'won':'lost',expired,score,durationMs,rewards:won?[{id:'sample-reward-001',brandId:'sample-brand',kind:'voucher',reference:null}]:[]}):grabResultMessage({clickId:'sample-click-001',won,rewardReference:won?'SAMPLE-REWARD-001':null,noRewardReference:provider.noRewardReference});
 const rows:ResultPreviewRow[]='schema_version' in message?[
  {label:'Player reference',value:message.player_reference,detail:'An identifier for the player; no name or email is included.'},
  {label:'Game outcome',value:message.outcome==='won'?'Won':message.outcome==='lost'?'Lost':'Dropped off',detail:'The outcome stays separate from whether a reward was earned.'},
  {label:'Game score',value:message.score===null?'Not recorded':message.score+' points',detail:message.score===null?'The message includes null; it does not invent a zero score.':'The actual numeric game score is included.'},
  {label:'Playtime',value:message.duration_ms===null?'Not recorded':message.duration_ms/1000+' seconds',detail:message.duration_ms===null?'No final playtime was recorded in this example.':'Prepared as '+message.duration_ms.toLocaleString('en-GB')+' milliseconds.'},
  {label:'Earned rewards',value:message.rewards.length?'1 sample voucher':'None earned',detail:message.rewards.length?'Includes the reward ID, sponsor brand, type and an optional external reference. No voucher code is included.':'An empty rewards list is included.'},
 ]:[
  {label:'Click reference',value:message.click_id,detail:'Links this result to the original external click. It is required by this format.'},
  {label:'Reward reference',value:message.reward,detail:won?'A reference recognised by the receiving system; no voucher code is included.':'TRY_AGAIN is the sample reference for a result without a reward. Actual messages use the connection’s configured reference.'},
  {label:'Outcome flag',value:String(message.score)+(message.score===1?' · win':' · otherwise'),detail:'The field is named score, but it is a 1/0 flag. It is not the player’s game points.'},
 ];
 const extraRows:ResultPreviewRow[]='schema_version' in message?[
  {label:'Message version',value:message.schema_version,detail:'schema_version'},
  {label:'Event type',value:message.event,detail:'event'},
  {label:'Event ID',value:message.event_id,detail:'event_id'},
  {label:'Result time',value:message.occurred_at,detail:'occurred_at · UTC'},
  {label:'Campaign ID',value:message.campaign_id,detail:'campaign_id'},
  {label:'Play ID',value:message.play_id,detail:'play_id'},
  {label:'Game ID',value:message.game_id,detail:'game_id'},
  {label:'Game version',value:message.game_version,detail:'game_version'},
  {label:'Playing brand',value:message.playing_brand_id??'Not recorded',detail:'playing_brand_id'},
 ]:[];
 return {provider,scenario,message,rows,extraRows,gameScore:score,
  explanation:provider.id==='standard'?'Campaign, game, player, outcome, measurements and earned rewards.':'A compact message with a click reference, reward reference and outcome flag.',
  notice:provider.id==='grab'?expired?'An expired session uses score: 0 here. This compact body does not distinguish it from a loss.':'In this format, score means 1 for a win and 0 otherwise. Game points and playtime are not included.':expired?'An expired session can have no final score or playtime. Those values stay null.':'Game results and rewards are separate fields. These sample values do not define your earning rules.'};
}
