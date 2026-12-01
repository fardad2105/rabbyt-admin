import {rewardUnitCostAt} from './reward-costs.ts';
import type {State} from './model.ts';
import type {PlaySession} from './domain-types.ts';
import type {PlayAward,RewardSnapshot} from './play-platform-types.ts';
import {kindOf} from './reward-types.ts';
export function playAwards(s:State,p:PlaySession):PlayAward[]{
 const recorded=s.playPlatform?.awards.filter(a=>a.clientId===p.clientId&&a.campaignId===p.campaignId&&a.playId===p.id);
 if(p.platformSessionId)return recorded??[];
 if(p.award!=='awarded'||!p.rewardId)return [];
 const r=s.rewards.find(r=>r.clientId===p.clientId&&r.campaignId===p.campaignId&&r.id===p.rewardId);
 if(!r)return [];
 const reward:RewardSnapshot={id:r.id,name:r.name,brandId:r.brandId,brand:s.brands.find(b=>b.id===r.brandId&&b.clientId===r.clientId)?.name??'Brand',kind:kindOf(r),customType:r.customType,pointsValue:r.pointsValue,faceValue:r.faceValue,currency:r.currency,unitCost:Object.hasOwn(p,'rewardUnitCost')?p.rewardUnitCost??null:rewardUnitCostAt(r,p.finishedAt??p.startedAt),fulfillment:r.fulfillment,grabRewardId:r.mockGrabId};
 return [{id:'legacy:'+p.id,clientId:p.clientId,campaignId:p.campaignId,playId:p.id,playerId:p.playerKey,at:p.finishedAt??p.startedAt,source:'unknown',status:r.fulfillment==='grab'?'pending':'awarded',qualified:true,reason:null,tierId:p.rewardTierId??null,tierName:p.rewardTierName??null,missionId:null,reward,voucherId:null}];
}
export const issuedAwards=(s:State,p:PlaySession)=>playAwards(s,p).filter(a=>a.status!=='no_reward'&&a.reward);
export function awardedUnits(s:State,rewardId:string){return s.activity.filter(p=>p.clientId===s.activeClient).reduce((sum,p)=>sum+issuedAwards(s,p).filter(a=>a.reward?.id===rewardId).length,0);}
export function sessionForPlay(s:State,p:PlaySession){return p.platformSessionId?s.playPlatform?.sessions.find(x=>x.id===p.platformSessionId&&x.clientId===p.clientId&&x.campaignId===p.campaignId):undefined;}
export function grabEventsForPlays(s:State,rows:PlaySession[]){const ids=new Set(rows.map(p=>p.id));return (s.playPlatform?.grabEvents??[]).filter(g=>ids.has(g.playId)&&rows.some(p=>p.id===g.playId&&p.clientId===g.clientId&&p.campaignId===g.campaignId));}
export function playResultStatus(s:State,p:PlaySession){
 if(!p.platformSessionId)return p.resultDelivery??p.delivery;
 const events=grabEventsForPlays(s,[p]);
 return !events.length?'not_applicable':events.every(e=>e.status==='delivered')?'sent':events.some(e=>e.status==='failed'||e.status==='uncertain')?'failed':'pending';
}
export const endReasonLabel=(reason:string|null|undefined)=>({mission_done:'Mission completed',time_up:'Time ran out',lives_out:'Out of lives',goal:'Goal reached',timeout:'Time ran out',lives:'Out of lives',other:'Other recorded reason'}[reason??'']??'Not recorded');
export function normalizedEndReason(reason:string|null|undefined){return ({mission_done:'goal',time_up:'timeout',lives_out:'lives'}[reason??'']??reason);}
export function maskIdentifier(value:string|null|undefined){if(!value)return 'Not recorded';return value.length<=8?'••••':value.slice(0,4)+'…'+value.slice(-4);}
