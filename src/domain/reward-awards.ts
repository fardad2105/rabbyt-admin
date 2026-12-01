import type {State,Window} from './model.ts';
import {bounds} from './model.ts';
import {can,requirePermission} from './access.ts';
import {issuedAwards} from './event-ledgers.ts';

function recorded(s:State,campaignId:string){
 const modern=(s.playPlatform?.awards??[]).filter(a=>a.clientId===s.activeClient&&a.campaignId===campaignId&&a.status!=='no_reward'&&a.reward);
 const legacy=s.activity.filter(p=>p.clientId===s.activeClient&&p.campaignId===campaignId&&!p.platformSessionId).flatMap(p=>issuedAwards(s,p));
 return [...new Map([...modern,...legacy].map(a=>[a.id,a])).values()];
}
export function scopedRewardAwards(s:State,campaignId:string,brandId?:string|null,window?:Window){
 const scope={campaignId,...(brandId&&brandId!=='unattributed'?{brandId}:{})};
 if(!can(s,'budgets.view',scope))requirePermission(s,'reports.view',scope);
 if(!s.campaigns.some(c=>c.id===campaignId&&c.clientId===s.activeClient&&!c.deletedAt))throw Error('Campaign not found in this workspace.');
 if(brandId==='unattributed')return [];
 const period=window?bounds(window):null;
 return recorded(s,campaignId).filter(a=>(!brandId||a.reward!.brandId===brandId)&&(!period||Date.parse(a.at)>=period.start&&Date.parse(a.at)<period.end));
}
export function rewardHasAwards(s:State,rewardId:string,campaignId:string){return recorded(s,campaignId).some(a=>a.reward?.id===rewardId);}
