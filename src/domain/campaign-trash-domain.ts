import type {State,Campaign} from './model.ts';
import {can,requirePermission,audit} from './access.ts';
export function campaignDeletionBlock(s:State,c:Campaign):string {
 if(c.lifecycle==='Reference')return 'Reference campaigns are protected.';
 if(s.drafts[c.id]?.reviewed||s.campaignReviews?.[c.id]?.baselineApproved||s.campaignReviews?.[c.id]?.decisions.some(d=>d.kind==='approved'))return 'Campaigns with an approval history are protected.';
 return '';
}
function lifecycleScope(s:State){return {...s,campaigns:s.campaigns.map(c=>c.deletedAt?{...c,deletedAt:undefined}:c)};}
export function canManageTrash(s:State,id:string){return can(lifecycleScope(s),'campaign.edit',{campaignId:id});}
export function canDeleteCampaign(s:State,c:Campaign){return !c.deletedAt&&can(s,'campaign.edit',{campaignId:c.id})&&!campaignDeletionBlock(s,c);}
export function deleteCampaign(s:State,id:string,at=new Date().toISOString()) {
 requirePermission(lifecycleScope(s),'campaign.edit',{campaignId:id});const c=s.campaigns.find(c=>c.id===id&&c.clientId===s.activeClient);if(!c)throw Error('Campaign not found in this workspace.');const blocked=campaignDeletionBlock(s,c);if(blocked)throw Error(blocked);if(c.deletedAt)return c;
 c.deletedAt=at;c.deletedBy=s.access.sessionUserId;audit(s,'Campaign moved to Trash',c.title,'Campaign, stock, activity, access and edit drafts are retained for restoration.',id);return c;
}
export function restoreDeletedCampaign(s:State,id:string){requirePermission(lifecycleScope(s),'campaign.edit',{campaignId:id});const c=s.campaigns.find(c=>c.id===id&&c.clientId===s.activeClient);if(!c)throw Error('Campaign not found in this workspace.');if(!c.deletedAt)return c;delete c.deletedAt;delete c.deletedBy;audit(s,'Campaign restored from Trash',c.title,'Restored the same campaign and its retained stock, activity and access.',id);return c;}
export function deletedCampaigns(s:State){return s.campaigns.filter(c=>c.clientId===s.activeClient&&c.deletedAt&&canManageTrash(s,c.id)).map(c=>({id:c.id,title:c.title,deletedAt:c.deletedAt!,deletedBy:s.access.users.find(u=>u.id===c.deletedBy)?.name??'Earlier member',archived:!!c.archived})).sort((a,b)=>b.deletedAt.localeCompare(a.deletedAt));}
