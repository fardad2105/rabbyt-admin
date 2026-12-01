import type {GameCapabilities,RewardKind} from './domain-types.ts';
import {availableFlows} from './reward-types.ts';
import type {State} from './model.ts';
import {versionForCampaign} from './domain-types.ts';
import {resultProviders,resultProviderById} from './result-providers.ts';
import {workspaceConnectionById,connectionIsReady,snapshotConnection} from './workspace-connections.ts';
import type {WorkspaceResultConnection} from './workspace-connections.ts';
export {resultProviders,resultProviderById};
export interface ResultConnectionConfiguration {
 provider:typeof resultProviders[number]|null;connection:WorkspaceResultConnection|null;
 source:'none'|'disabled'|'selected'|'unsupported'|'unavailable'|'draft'|'paused'|'archived'|'legacy';
 noRewardReference:string;compatible:boolean;
}
export function resultConnectionConfiguration(s:State,campaignId:string):ResultConnectionConfiguration{
 const empty:ResultConnectionConfiguration={provider:null,connection:null,source:'none',noRewardReference:'',compatible:false};
 const c=s.campaigns.find(c=>c.id===campaignId&&c.clientId===s.activeClient);if(!c)return empty;
 const candidate=s.resultConnections?.[s.activeClient+'::'+campaignId],saved=candidate?.clientId===c.clientId&&candidate.campaignId===campaignId?candidate:null;if(!saved)return empty;
 if(saved.connectionId===null||!saved.providerId&&!saved.connectionId)return {...empty,source:'disabled'};
 if(saved.connectionId===undefined)return {...empty,provider:saved.providerId?resultProviderById(saved.providerId):null,source:resultProviderById(saved.providerId??'')?'legacy':'unsupported'};
 const connection=workspaceConnectionById(s,saved.connectionId);if(!connection)return {...empty,source:'unavailable'};
 const provider=resultProviderById(connection.providerId),cap=versionForCampaign(s,c)?.capabilities;
 return {provider,connection,source:!provider?'unsupported':connection.status==='ready'?'selected':connection.status,noRewardReference:connection.noRewardReference,
  compatible:!!provider&&connectionIsReady(connection)&&!!(cap?.resultReporting??cap?.rewardModes.includes('grab'))};
}
export const configuredResultProvider=(s:State,campaignId:string)=>{const c=resultConnectionConfiguration(s,campaignId);return c.compatible?c.provider:null;};
export function resultConnectionRuleFields(s:State,campaignId:string){const c=resultConnectionConfiguration(s,campaignId),provider=c.compatible?c.provider:null;return {resultProviderId:provider?.id??null,resultConnectionId:provider?c.connection!.id:null,resultConnectionSnapshot:provider?snapshotConnection(c.connection!):null,grabEnabled:provider?.id==='grab',tryAgainReward:provider?.id==='grab'?c.noRewardReference:'TRY_AGAIN'};}
export function campaignRewardFlows(s:State,campaignId:string,cap:GameCapabilities,kind:RewardKind){return availableFlows(cap,kind).filter(flow=>flow!=='grab'||configuredResultProvider(s,campaignId)?.id==='grab');}
