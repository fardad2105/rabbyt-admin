import type {Zone} from './model.ts';
import {zones} from './model.ts';
export interface RewardAvailability {startsAt?:string|null;expiresAt?:string|null}
export function validateRewardAvailability(r:RewardAvailability){
 for(const [label,value] of [['Start',r.startsAt],['Expiry',r.expiresAt]] as const)if(value&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)||!Number.isFinite(Date.parse(value))))throw Error(label+' must include a valid date, time and timezone.');
 for(const value of [r.startsAt,r.expiresAt])if(value){const [y,m,d]=value.slice(0,10).split('-').map(Number);if(new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10)!==value.slice(0,10))throw Error('Choose a valid reward calendar date.');}
 if(r.startsAt&&r.expiresAt&&Date.parse(r.expiresAt)<=Date.parse(r.startsAt))throw Error('Reward expiry must be after its start.');
}
export function rewardWindow(r:RewardAvailability,at:string):'active'|'scheduled'|'expired'{
 if(r.expiresAt&&Date.parse(at)>=Date.parse(r.expiresAt))return 'expired';
 if(r.startsAt&&Date.parse(at)<Date.parse(r.startsAt))return 'scheduled';return 'active';
}
export function localInputToUtc(value:string,zone:Zone){
 if(!value.trim())return null;
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('Choose a valid date and time.');
 const [year,month,day,hour,minute]=value.split(/[-T:]/).map(Number),d=new Date(Date.UTC(year,month-1,day,hour,minute));
 if(d.toISOString().slice(0,16)!==value)throw Error('Choose a valid calendar date and time.');
 return new Date(d.getTime()-zones[zone].offset*3600000).toISOString();
}
export function utcToLocalInput(value:string|null|undefined,zone:Zone){return value?new Date(Date.parse(value)+zones[zone].offset*3600000).toISOString().slice(0,16):'';}
export function availabilityLabel(r:RewardAvailability,zone:Zone){const fmt=(v:string)=>utcToLocalInput(v,zone).replace('T',' ')+' '+zone;return (r.startsAt?fmt(r.startsAt):'Immediately')+' → '+(r.expiresAt?fmt(r.expiresAt):'No expiry');}
