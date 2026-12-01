import type {State,Zone} from './model.ts';
import type {CreationPool} from './campaign-create-types.ts';
import {localInputToUtc,validateRewardAvailability} from './reward-availability.ts';
import type {RewardAvailability} from './reward-availability.ts';
import {nullableNumber} from './domain.ts';
import {campaignRewardTiers,prepareRewardTier} from './reward-tiers.ts';
export function poolAvailability(p:CreationPool,zone:Zone):RewardAvailability{
 if(p.startsAt===undefined&&p.expiresAt===undefined)return {};
 const value={startsAt:localInputToUtc(p.startsAt??'',zone),expiresAt:localInputToUtc(p.expiresAt??'',zone)};validateRewardAvailability(value);return value;
}
export function poolEligibility(s:State,campaignId:string,p:CreationPool){
 const min=nullableNumber(p.scoreMin,'Minimum score'),max=nullableNumber(p.scoreMax,'Maximum score');
 if(min===null&&max===null){if(p.tierName?.trim())throw Error('Set a score boundary for '+p.tierName+'.');return {scoreMin:null,scoreMax:null};}
 if(!p.tierName?.trim())throw Error('Name this campaign score tier.');
 const existing=campaignRewardTiers(s,campaignId).find(t=>t.name.toLowerCase()===p.tierName!.trim().toLowerCase());
 if(existing&&(existing.scoreMin!==min||existing.scoreMax!==max))throw Error('The shared tier '+existing.name+' has different score boundaries. Use its saved range or a different tier name.');
 return {...prepareRewardTier(s,{campaignId,tierId:existing?.id??'new',tierName:p.tierName,scoreMin:min,scoreMax:max}),scoreMin:min,scoreMax:max};
}
