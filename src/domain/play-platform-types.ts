import type {ConnectionSnapshot} from './workspace-connections.ts';
import type {RewardKind,Fulfillment,GameCapabilities} from './domain-types.ts';
export type EndReason='mission_done'|'time_up'|'lives_out'|'other';
export type RejectionReason='score_above_limit'|'duration_above_limit'|'duration_exceeds_server_time'|'score_rate_above_limit'|'invalid_result';
export type NoRewardReason='out_of_stock'|'cap_reached'|'no_matching_tier'|'tier_without_reward'|'mission_not_completed'|'reward_not_confirmed'|'already_reported'|'rejected'|'expired'|'reward_not_started'|'reward_expired';
export interface EventMission {id:string;name:string;brandId:string|null;stat:string;target:number;rewardIds:string[]}
export interface RewardBinding {tierId:string;brandId:string|null;rewardIds:string[]}
export interface EventRules {
 clientId:string;campaignId:string;rewardMode:'score_tier'|'mission'|'both'|'completion'|'none';
 roundDurationMs:number;maxDurationMs:number;maxScore:number|null;maxScorePerSecond:number|null;winScore:number|null;lives:number|null;
 awardPerPlayer:number|null;awardPerDay:number|null;awardTotal:number|null;
 resultProviderId?:string|null;resultConnectionId?:string|null;resultConnectionSnapshot?:ConnectionSnapshot|null;grabEnabled:boolean;clientData:boolean;automaticTierPools:boolean;tryAgainReward:string;
 tiers:{id:string;name:string;scoreMin:number|null;scoreMax:number|null}[];bindings:RewardBinding[];missions:EventMission[];
}
export interface ClientEvidence {
 capturedAt:string;ip:string|null;network:string|null;userAgent:string|null;browser:string|null;
 os:'iOS'|'Android'|'Other'|'Unknown';device:'Mobile'|'Tablet'|'Desktop'|'Unknown';app:string|null;model:string|null;platformVersion:string|null;
 city:string|null;citySource:'reported'|'derived'|null;retainUntil:string;
}
export interface PlatformPlayer {id:string;clientId:string;campaignId:string;externalId:string|null;key:string;status:'active'|'suspended';createdAt:string}
export interface PlatformSession {
 id:string;clientId:string;campaignId:string;gameId:string;gameVersion:string;actorId:string;playerId:string;clientRunId:string;brandId:string|null;
 startedAt:string;expiresAt:string;finishedAt:string|null;state:'active'|'finished'|'expired';
 validation:'valid'|'rejected'|null;rejectionReason:RejectionReason|null;score:number|null;durationMs:number|null;
 missionCompleted:boolean|null;missionId:string|null;endReason:EndReason|null;stats:Record<string,number|boolean|string>;finishFingerprint:string|null;
 rules:EventRules;capabilities:GameCapabilities;evidence:{start:ClientEvidence|null;finish:ClientEvidence|null};
}
export interface RewardSnapshot {id:string;name:string;brandId:string;brand:string;kind:RewardKind;customType?:string;pointsValue?:number;faceValue:number;currency:'MYR'|'IDR';unitCost:number|null;fulfillment:Fulfillment;grabRewardId:string;startsAt?:string|null;expiresAt?:string|null}
export interface PlayAward {
 id:string;clientId:string;campaignId:string;playId:string;playerId:string;at:string;source:'score_tier'|'mission'|'completion'|'unknown';
 status:'awarded'|'pending'|'no_reward';qualified:boolean;reason:NoRewardReason|null;
 tierId:string|null;tierName:string|null;missionId:string|null;reward:RewardSnapshot|null;voucherId:string|null;
}
export interface GrabAttempt {number:number;cycle:number;at:string;httpStatus:number|null;error:'timeout'|'network'|null;retryAfterMs:number|null;uncertain:boolean;nextAttemptAt:string|null}
export interface StandardGameResult {
 schema_version:'1.0';event:'game.completed'|'game.expired';event_id:string;occurred_at:string;
 campaign_id:string;play_id:string;game_id:string;game_version:string;playing_brand_id:string|null;
 player_reference:string;outcome:'won'|'lost'|'dropped';score:number|null;duration_ms:number|null;
 rewards:{id:string;brand_id:string;type:string;reference:string|null}[];
}
export interface GrabResultPayload {click_id:string;reward:string;score:0|1}
export interface GrabEvent {
 id:string;clientId:string;campaignId:string;playId:string;playerId:string;externalId:string;createdAt:string;dueAt:string|null;
 // Legacy payload is a reporting projection. Standard destinations use message.
 connection?:ConnectionSnapshot;message?:StandardGameResult;payload:GrabResultPayload;status:'queued'|'retrying'|'delivered'|'failed'|'uncertain';
 cycle:number;attempts:GrabAttempt[];reconciliations:{at:string;actorId:string;action:'mark_delivered'|'retry';reason:string}[];
}
export interface PlatformState {rules:Record<string,EventRules>;players:PlatformPlayer[];sessions:PlatformSession[];awards:PlayAward[];grabEvents:GrabEvent[]}
export interface CaptureContext {at:string;client?:Partial<Omit<ClientEvidence,'capturedAt'|'network'|'retainUntil'>>}
export interface StartPlay {campaignId:string;playerKey:string;externalId:string|null;clientRunId:string;brandId:string|null}
export interface FinishPlay {score:number|null;durationMs:number|null;missionId?:string|null;missionCompleted?:boolean;stats?:Record<string,number|boolean|string>;endReason?:string|null;resolvedOutcome?:'won'|'lost'}
