import type {State} from './model.ts';
import {can,requirePermission,audit} from './access.ts';
import {campaignOrThrow,versionForCampaign} from './domain.ts';
import {resultConnectionConfiguration} from './result-integrations.ts';
import {workspaceConnectionById,connectionIsReady} from './workspace-connections.ts';
export interface CampaignResultConnection {clientId:string;campaignId:string;connectionId?:string|null;providerId:string|null;noRewardReference:string;revision:number;updatedAt:string;updatedBy:string}
export interface CampaignConnectionInput {connectionId?:string|null;providerId?:string|null;noRewardReference?:string}
export const resultConnectionKey=(clientId:string,campaignId:string)=>clientId+'::'+campaignId;
export function savedResultConnection(s:State,campaignId:string){const r=s.resultConnections?.[resultConnectionKey(s.activeClient,campaignId)];return r?.clientId===s.activeClient&&r.campaignId===campaignId?r:null;}
export function resultConnectionToken(s:State,campaignId:string){requirePermission(s,'campaign.edit',{campaignId});const c=campaignOrThrow(s,campaignId);return JSON.stringify({actor:s.access.sessionUserId,client:s.activeClient,campaignId,game:c.gameId,version:c.version,cap:versionForCampaign(s,c)!.capabilities,saved:savedResultConnection(s,campaignId),connections:(s.workspaceConnections??[]).filter(c=>c.workspaceId===s.activeClient).map(c=>({id:c.id,revision:c.revision,status:c.status,checked:c.checkedConfigRevision})).sort((a,b)=>a.id.localeCompare(b.id))});}
export function previewResultConnection(s:State,campaignId:string,input:CampaignConnectionInput,token:string){
 requirePermission(s,'campaign.edit',{campaignId});const c=campaignOrThrow(s,campaignId);if(token!==resultConnectionToken(s,campaignId))throw Error('This campaign or connection changed. Reload the latest settings before saving.');
 if(input.connectionId===undefined&&input.providerId)throw Error('Choose a saved workspace connection instead of a provider.');
 const connection=input.connectionId?workspaceConnectionById(s,input.connectionId):null;
 if(input.connectionId&&!connection)throw Error('Choose a connection belonging to this workspace.');
 if(connection&&!connectionIsReady(connection))throw Error('Choose a ready connection. An administrator can check or resume it in Workspace settings.');
 const cap=versionForCampaign(s,c)!.capabilities;if(connection&&!(cap.resultReporting??cap.rewardModes.includes('grab')))throw Error('This game version does not support external result reporting. Choose None or use a compatible game version.');
 const previous=savedResultConnection(s,campaignId),before=resultConnectionConfiguration(s,campaignId),changed=(previous?.connectionId??null)!==(connection?.id??null)||!!previous?.providerId&&!previous.connectionId;
 const providerPools=can(s,'rewards.view',{campaignId})?s.rewards.filter(r=>r.clientId===s.activeClient&&r.campaignId===campaignId&&r.fulfillment==='grab').length:null;
 return {connectionId:connection?.id??null,providerId:connection?.providerId??null,noRewardReference:connection?.noRewardReference??'',before:before.connection?.name??(before.provider?before.provider.name+' · needs setup':'None'),after:connection?.name??'None',changed,providerPools,reviewToken:JSON.stringify({token,connectionId:connection?.id??null,revision:connection?.revision??null})};
}
export function saveResultConnection(s:State,campaignId:string,input:CampaignConnectionInput,token:string,reviewToken:string,at=new Date().toISOString()){
 const p=previewResultConnection(s,campaignId,input,token);if(p.reviewToken!==reviewToken)throw Error('Review this connection change before saving.');if(!Number.isFinite(Date.parse(at)))throw Error('Use a valid connection change time.');if(!p.changed)return savedResultConnection(s,campaignId);
 const old=savedResultConnection(s,campaignId),r:CampaignResultConnection={clientId:s.activeClient,campaignId,connectionId:p.connectionId,providerId:p.providerId,noRewardReference:p.noRewardReference,revision:(old?.revision??0)+1,updatedAt:at,updatedBy:s.access.sessionUserId};
 (s.resultConnections??={})[resultConnectionKey(s.activeClient,campaignId)]=r;audit(s,'Send game results updated',campaignOrThrow(s,campaignId).title,p.before+' → '+p.after+' · future plays only.',campaignId);return r;
}
