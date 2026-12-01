import type {State} from './model.ts';
import {requirePermission,audit} from './access.ts';
import {resultProviderById} from './result-providers.ts';

export interface ConnectionSnapshot {id:string;name:string;providerId:string;destinationUrl:string;revision:number;mode:'preview'}
export interface WorkspaceResultConnection {
 id:string;workspaceId:string;name:string;providerId:string;destinationUrl:string;noRewardReference:string;
 status:'draft'|'ready'|'paused'|'archived';revision:number;configRevision:number;
 checkedAt:string|null;checkedBy:string|null;checkedConfigRevision:number|null;createdAt:string;updatedAt:string;updatedBy:string;
}
export interface WorkspaceConnectionInput {name:string;providerId:string;destinationUrl?:string;noRewardReference?:string}
export const workspaceConnectionById=(s:State,id:string,workspaceId=s.activeClient)=>(s.workspaceConnections??[]).find(c=>c.id===id&&c.workspaceId===workspaceId)??null;
export function connectionSetupNeeds(c:Pick<WorkspaceResultConnection,'providerId'|'destinationUrl'|'noRewardReference'>){return [...(!c.destinationUrl.trim()?['Destination URL']:[]),...(c.providerId==='grab'&&!c.noRewardReference.trim()?['No-reward reference']:[])];}
export const connectionIsReady=(c:WorkspaceResultConnection)=>c.status==='ready'&&c.checkedConfigRevision===c.configRevision&&!!resultProviderById(c.providerId)&&connectionSetupNeeds(c).length===0;
export const snapshotConnection=(c:WorkspaceResultConnection):ConnectionSnapshot=>({id:c.id,name:c.name,providerId:c.providerId,destinationUrl:c.destinationUrl,revision:c.revision,mode:'preview'});
export function connectionCampaigns(s:State,id:string){return s.campaigns.filter(c=>c.clientId===s.activeClient&&!c.deletedAt&&s.resultConnections?.[c.clientId+'::'+c.id]?.connectionId===id);}
export const connectionFormatEditable=(s:State,c:WorkspaceResultConnection)=>c.status==='draft'&&c.checkedAt===null&&c.checkedConfigRevision===null&&connectionCampaigns(s,c.id).length===0;
export function workspaceConnectionToken(s:State,id=''){
 requirePermission(s,'connections.manage');const c=id?workspaceConnectionById(s,id):null;if(id&&!c)throw Error('Connection not found in this workspace.');
 return JSON.stringify({workspace:s.activeClient,actor:s.access.sessionUserId,connection:c});
}
function checkedTime(at:string){if(!Number.isFinite(Date.parse(at)))throw Error('Use a valid connection change time.');return new Date(at).toISOString();}
function checkedInput(s:State,input:WorkspaceConnectionInput,id='',complete=false){
 const provider=resultProviderById(input.providerId);if(!provider)throw Error('Choose a supported message format.');
 const name=input.name.trim();if(!name||name.length>80)throw Error('Give this connection a name of 1–80 characters.');
 if((s.workspaceConnections??[]).some(c=>c.workspaceId===s.activeClient&&c.id!==id&&c.status!=='archived'&&c.name.toLowerCase()===name.toLowerCase()))throw Error('Use a different connection name in this workspace.');
 const enteredUrl=(input.destinationUrl??'').trim();let destinationUrl='';
 if(enteredUrl){let url:URL;try{url=new URL(enteredUrl);}catch{throw Error('Enter a complete HTTPS destination URL, or leave it blank to save a draft.');}
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.href.length>2000)throw Error('Use an HTTPS URL without passwords, query parameters or fragments. Keep credentials out of this preview.');destinationUrl=url.href;
 }else if(complete)throw Error('Add the destination URL before checking setup. Ask the team managing the receiving system for this address.');
 const noRewardReference=provider.id==='grab'?(input.noRewardReference??provider.noRewardReference).trim():'';
 if(provider.id==='grab'&&(noRewardReference.length>100||complete&&!noRewardReference))throw Error('Give results without a reward a reference of 1–100 characters before checking setup.');
 return {name,providerId:provider.id,destinationUrl,noRewardReference};
}
export function saveWorkspaceConnection(s:State,id:string,input:WorkspaceConnectionInput,token:string,at=new Date().toISOString()){
 if(token!==workspaceConnectionToken(s,id))throw Error('This connection changed. Reload it before saving.');
 const old=id?workspaceConnectionById(s,id):null;if(old?.status==='archived')throw Error('Restore this connection before editing it.');
 if(old&&old.providerId!==input.providerId&&!connectionFormatEditable(s,old))throw Error('The message format is fixed after checking setup or choosing it in a campaign. Create a separate connection for another format.');
 const clean=checkedInput(s,input,id),now=checkedTime(at);
 if(old&&Object.entries(clean).every(([key,v])=>old[key as keyof WorkspaceResultConnection]===v))return old;
 const changed=!old||old.providerId!==clean.providerId||old.destinationUrl!==clean.destinationUrl||old.noRewardReference!==clean.noRewardReference;
 const c:WorkspaceResultConnection={...clean,id:old?.id??'connection-'+s.nextId,workspaceId:s.activeClient,
  status:changed?'draft':old!.status,revision:(old?.revision??0)+1,configRevision:(old?.configRevision??0)+(changed?1:0),
  checkedAt:old?.checkedAt??null,checkedBy:old?.checkedBy??null,checkedConfigRevision:old?.checkedConfigRevision??null,
  createdAt:old?.createdAt??now,updatedAt:now,updatedBy:s.access.sessionUserId};
 if(!old)s.nextId++;s.workspaceConnections??=[];if(old)s.workspaceConnections[s.workspaceConnections.indexOf(old)]=c;else s.workspaceConnections.push(c);
 audit(s,old?'Connection updated':'Connection created',c.name,changed?connectionSetupNeeds(c).length?'Draft saved. Receiving details can be added later.':'Saved as draft. Check setup before choosing it in campaigns.':'Name updated. Campaign selections are retained.');return c;
}
export function checkWorkspaceConnection(s:State,id:string,token:string,at=new Date().toISOString()){
 if(token!==workspaceConnectionToken(s,id))throw Error('This connection changed. Reload it before checking setup.');const c=workspaceConnectionById(s,id)!;
 if(c.status==='archived')throw Error('Restore this connection before checking setup.');if(c.status==='paused')throw Error('Resume this connection before checking setup.');
 checkedInput(s,c,c.id,true);const now=checkedTime(at);c.checkedAt=now;c.checkedBy=s.access.sessionUserId;c.checkedConfigRevision=c.configRevision;c.status='ready';c.revision++;c.updatedAt=now;c.updatedBy=s.access.sessionUserId;
 audit(s,'Connection setup checked',c.name,'Local format and destination checks passed. No request was sent.');return c;
}
export function setWorkspaceConnectionStatus(s:State,id:string,action:'pause'|'resume'|'archive'|'restore',token:string,at=new Date().toISOString()){
 if(token!==workspaceConnectionToken(s,id))throw Error('This connection changed. Reload it before continuing.');const c=workspaceConnectionById(s,id)!,now=checkedTime(at);
 if(action==='pause'){if(!connectionIsReady(c))throw Error('Only a ready connection can be paused.');c.status='paused';}
 else if(action==='resume'){if(c.status!=='paused')throw Error('This connection is not paused.');checkedInput(s,c,c.id,true);if(c.checkedConfigRevision!==c.configRevision)throw Error('Check the latest setup before resuming.');c.status='ready';}
 else if(action==='archive'){if(c.status==='archived')throw Error('This connection is already archived.');if(connectionCampaigns(s,id).length)throw Error('Remove this connection from its campaigns before archiving it.');c.status='archived';}
 else if(action==='restore'){if(c.status!=='archived')throw Error('This connection is not archived.');if((s.workspaceConnections??[]).some(other=>other.workspaceId===s.activeClient&&other.id!==c.id&&other.status!=='archived'&&other.name.toLowerCase()===c.name.toLowerCase()))throw Error('Rename the active connection with this name before restoring.');c.status='draft';}
 else throw Error('Choose a supported connection action.');
 c.revision++;c.updatedAt=now;c.updatedBy=s.access.sessionUserId;audit(s,'Connection '+({pause:'paused',resume:'resumed',archive:'archived',restore:'restored'}[action]),c.name,'Existing plays and history keep their saved connection.');return c;
}
// Migrate only deliberately selected old providers. Fixtures and stock never create connections.
export function migrateWorkspaceConnections(s:State){
 for(const selected of Object.values(s.resultConnections??{})){
  if(selected.connectionId!==undefined||!selected.providerId||!resultProviderById(selected.providerId))continue;
  const campaign=s.campaigns.find(c=>c.id===selected.campaignId&&c.clientId===selected.clientId);if(!campaign)continue;
  const id='earlier-'+selected.clientId+'-'+selected.campaignId;
  s.workspaceConnections??=[];if(!s.workspaceConnections.some(c=>c.id===id&&c.workspaceId===selected.clientId))s.workspaceConnections.push({id,workspaceId:selected.clientId,name:resultProviderById(selected.providerId)!.name+' · '+campaign.title,providerId:selected.providerId,destinationUrl:'',noRewardReference:selected.noRewardReference,status:'draft',revision:1,configRevision:1,checkedAt:null,checkedBy:null,checkedConfigRevision:null,createdAt:selected.updatedAt,updatedAt:selected.updatedAt,updatedBy:selected.updatedBy});
  selected.connectionId=id;
 }
 return s;
}
