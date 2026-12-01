import type {GameCapabilities,Fulfillment} from './domain-types.ts';
import {supportsRewardFlow} from './reward-types.ts';

// Fulfilment is a platform capability. New Play v1 games share the same reward contract.
// Older adapters retain their actual declared compatibility when adding a version.
export function gameCapabilitiesFromForm(data:FormData,previous?:GameCapabilities):GameCapabilities {
 const value=(key:string)=>String(data.get(key)??''),scoring=value('scoring') as GameCapabilities['scoring'],canonical=value('protocol')==='play-v1',flows:Fulfillment[]=['codes','manual','instant','grab'];
 const cap:GameCapabilities={scoring,scoreUnit:scoring==='none'?'':value('scoreUnit').trim(),maxScore:scoring==='none'||!value('maxScore')?null:Number(value('maxScore')),winCondition:value('winCondition') as GameCapabilities['winCondition'],duration:data.has('duration'),pageVisits:data.has('pageVisits'),brands:data.has('brands'),city:data.has('city'),devices:data.has('devices'),cumulative:previous?.cumulative??false,rewardFlowVersion:2,missions:data.has('missions'),endReasons:data.has('endReasons'),customStats:data.has('customStats'),clientTelemetry:data.has('clientTelemetry'),resultReporting:canonical?true:previous?.resultReporting??previous?.rewardModes.includes('grab')??false,rewardModes:canonical?flows:previous?flows.filter(flow=>supportsRewardFlow(previous,flow)):['codes','manual','instant']};
 if(cap.winCondition==='mission'&&!cap.missions)throw Error('Mission-based results need Mission completion under Reported data. Confirm the game sends completion and progress, or choose another result type.');
 if(cap.winCondition==='survival'&&!cap.duration)throw Error('Survival results need Play duration under Reported data. Confirm the game sends playtime, or choose another result type.');
 if(canonical&&cap.winCondition==='chance')throw Error('Chance results need a trusted outcome adapter. The current Play v1 finish contract does not accept a chance win/loss outcome. Choose an existing/custom adapter in Integration settings.');
 return cap;
}
