import {issuedAwards} from './event-ledgers.ts';
import type {State} from './model.ts';
import type {RewardDeliveryStatus} from './domain-types.ts';
import {can,requirePermission,audit} from './access.ts';
import {rewardOrThrow,recordDemoPlay,inventory,inventoryInstant,versionForCampaign,campaignOrThrow} from './domain.ts';
import {kindOf,fulfillmentStatus} from './reward-types.ts';

export function rewardFulfillments(s:State,rewardId:string){const r=rewardOrThrow(s,rewardId),mayReadNotes=can(s,'rewards.manage',{campaignId:r.campaignId,brandId:r.brandId});return (s.rewardFulfillments??[]).filter(f=>f.clientId===s.activeClient&&f.campaignId===r.campaignId&&f.brandId===r.brandId&&f.rewardId===r.id).map(f=>({id:f.id,status:f.status,label:fulfillmentStatus(r,f.status),createdAt:f.createdAt,updatedAt:f.updatedAt,events:f.events.map(e=>({status:e.status,label:fulfillmentStatus(r,e.status),at:e.at,actor:s.access.users.find(u=>u.id===e.actorId)?.name??'Earlier member',note:mayReadNotes?e.note:''})),canManage:r.fulfillment==='manual'&&can(s,'rewards.manage',{campaignId:r.campaignId,brandId:r.brandId})})).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
export function updateFulfillment(s:State,id:string,status:RewardDeliveryStatus,note='',at=new Date().toISOString()){
 const f=s.rewardFulfillments?.find(f=>f.id===id&&f.clientId===s.activeClient);if(!f)throw Error('Fulfilment not found in this workspace.');
 const r=rewardOrThrow(s,f.rewardId);requirePermission(s,'rewards.manage',{campaignId:r.campaignId,brandId:r.brandId});
 if(f.campaignId!==r.campaignId||f.brandId!==r.brandId)throw Error('The fulfilment scope does not match its reward.');
 if(!s.activity.some(p=>p.id===f.playId&&p.clientId===s.activeClient&&p.campaignId===r.campaignId&&issuedAwards(s,p).some(a=>a.reward?.id===r.id)))throw Error('The underlying awarded unit is unavailable.');
 if(r.fulfillment!=='manual')throw Error('Automatic and Grab delivery cannot be changed through the manual workflow.');
 if(!(campaignOrThrow(s,r.campaignId).brandIds??[campaignOrThrow(s,r.campaignId).brandId]).includes(r.brandId))throw Error('This brand is no longer participating. Restore participation before fulfilment.');
 const transitions:Record<RewardDeliveryStatus,RewardDeliveryStatus[]>={queued:['processing','failed'],processing:['fulfilled','failed'],failed:['queued'],fulfilled:[]};
 if(f.status===status)return f;if(!transitions[f.status].includes(status))throw Error('This step is no longer available. Refresh the fulfilment queue.');
 if(note.trim().length>500)throw Error('Keep the note within 500 characters.');
 if(status==='failed'&&!note.trim())throw Error('Add a short reason so the team knows what needs attention.');
 if(!Number.isFinite(Date.parse(at))||Date.parse(at)<Date.parse(f.updatedAt))throw Error('Use a valid update time at or after the previous step.');
 f.status=status;f.updatedAt=new Date(at).toISOString();f.events.push({status,at:f.updatedAt,actorId:s.access.sessionUserId,note:note.trim()});
 audit(s,'Reward fulfilment updated',r.name,fulfillmentStatus(r,status)+(note.trim()?' · '+note.trim():''),r.campaignId);return f;
}
export function sampleRewardAward(s:State,rewardId:string){const r=rewardOrThrow(s,rewardId),c=campaignOrThrow(s,r.campaignId),cap=versionForCampaign(s,c)!.capabilities;
 if(!inventory(s,c.id,inventoryInstant,r.brandId).find(x=>x.reward.id===r.id)?.remaining)throw Error('No available stock remains for a sample award.');
 const score=cap.scoring==='none'?null:Math.max(0,r.scoreMin??0);if(r.scoreMax!==null&&score!==null&&score>r.scoreMax)throw Error('The configured score range cannot produce a sample award.');
 const result=recordDemoPlay(s,{campaignId:r.campaignId,playerKey:'DEMO-REWARD-PREVIEW-'+s.nextId,at:inventoryInstant,outcome:'won',missionKey:cap.missions?'Sample reward journey':null,missionCompleted:cap.missions?true:null,endReason:cap.endReasons?'goal':null,brandId:r.brandId,score,durationSeconds:cap.duration?1:null,rewardId:r.id,city:null,os:'Unknown',device:'Unknown',delivery:'pending',cta:false});
 if(result.play.award==='awarded')audit(s,'Sample reward award recorded',r.name,kindOf(r)+' · one unit awarded in the local preview.',r.campaignId);return result;
}
