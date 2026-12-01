import type {GrabResultPayload,StandardGameResult} from './play-platform-types.ts';

export interface StandardResultInput {
 eventId:string;occurredAt:string;campaignId:string;playId:string;gameId:string;gameVersion:string;
 brandId:string|null;playerReference:string;outcome:'won'|'lost'|'dropped';expired:boolean;
 score:number|null;durationMs:number|null;rewards:{id:string;brandId:string;kind:string;reference:string|null}[];
}
// Preview examples and queued game results share these exact message builders.
export function standardResultMessage(input:StandardResultInput):StandardGameResult {
 return {schema_version:'1.0',event:input.expired?'game.expired':'game.completed',event_id:input.eventId,
  occurred_at:input.occurredAt,campaign_id:input.campaignId,play_id:input.playId,game_id:input.gameId,
  game_version:input.gameVersion,playing_brand_id:input.brandId,player_reference:input.playerReference,
  outcome:input.outcome,score:input.score,duration_ms:input.durationMs,
  rewards:input.rewards.map(r=>({id:r.id,brand_id:r.brandId,type:r.kind,reference:r.reference}))};
}
export function grabResultMessage(input:{clickId:string;won:boolean;rewardReference:string|null;noRewardReference:string}):GrabResultPayload {
 return {click_id:input.clickId,reward:input.rewardReference??(input.won?'':input.noRewardReference),score:input.won?1:0};
}
