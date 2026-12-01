import type {State} from './model.ts';
import type {CaptureContext,StartPlay} from './play-platform-types.ts';
import {startPlatformPlay,finishPlatformPlay,platformSession} from './play-platform.ts';
// Boundary adapter for the audited API's payload vocabulary. A future server supplies
// identity, authorization, time and client evidence; those values never come from body headers.
export function ingestPlayV1Start(s:State,identity:Omit<StartPlay,'clientRunId'>,body:{clientRunId:string},trusted:CaptureContext){return startPlatformPlay(s,{...identity,clientRunId:body.clientRunId},trusted);}
export function ingestPlayV1Finish(s:State,sessionId:string,body:{score:number;durationMs:number;missionCompleted?:boolean;stats?:Record<string,number|boolean|string>;clientRunId?:string|null;endReason?:string|null},trusted:CaptureContext){
 const p=platformSession(s,sessionId);
 if(body.clientRunId&&body.clientRunId!==p.clientRunId)throw Error('The result belongs to another client run.');
 if(!Number.isInteger(body.score)||body.score<0||body.score>2147483647||!Number.isInteger(body.durationMs)||body.durationMs<0||body.durationMs>86400000)throw Error('Play v1 requires a non-negative integer score and active duration in milliseconds.');
 return finishPlatformPlay(s,sessionId,{score:body.score,durationMs:body.durationMs,missionCompleted:body.missionCompleted,stats:body.stats,endReason:body.endReason},trusted);
}
