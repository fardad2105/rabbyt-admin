import type {State} from '../src/domain/model.ts';
import {resultConnectionToken,previewResultConnection,saveResultConnection} from '../src/domain/result-connections.ts';
import {saveWorkspaceConnection,workspaceConnectionToken,checkWorkspaceConnection} from '../src/domain/workspace-connections.ts';
export function readyTestConnection(s:State,providerId='grab',name=providerId==='grab'?'Grab':'Client results',reference='TRY_AGAIN'){
 const existing=s.workspaceConnections?.find(c=>c.workspaceId===s.activeClient&&c.name===name&&c.providerId===providerId&&c.noRewardReference===(providerId==='grab'?reference:''));if(existing?.status==='ready')return existing;
 const c=saveWorkspaceConnection(s,'',{name,providerId,destinationUrl:'https://client.example/results',noRewardReference:reference},workspaceConnectionToken(s));
 return checkWorkspaceConnection(s,c.id,workspaceConnectionToken(s,c.id));
}
// Tests opt in deliberately; game capabilities and stock never enable a provider.
export function selectTestResultProvider(s:State,campaignId:string,providerId:string|null='grab'){
 const input={connectionId:providerId?readyTestConnection(s,providerId).id:null},token=resultConnectionToken(s,campaignId),preview=previewResultConnection(s,campaignId,input,token);
 return saveResultConnection(s,campaignId,input,token,preview.reviewToken);
}
