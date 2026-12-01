import type {State,Window} from './model.ts';
import {requirePermission} from './access.ts';
import {campaignOrThrow,reportMetrics} from './domain.ts';
import {versionForPlay} from './domain-types.ts';
import {grabEventsForPlays,playResultStatus} from './event-ledgers.ts';
import {resultConnectionConfiguration,resultProviderById} from './result-integrations.ts';

// Availability follows the viewer's brand scope across all periods. Selecting an
// empty date range must not make a configured connection's report disappear.
export function resultDeliveryAvailable(s:State,campaignId:string,brandId=''){
 requirePermission(s,'reports.view',{campaignId,...(brandId&&brandId!=='unattributed'?{brandId}:{})});
 campaignOrThrow(s,campaignId);
 if(resultConnectionConfiguration(s,campaignId).provider)return true;
 const plays=s.activity.filter(p=>{if(p.clientId!==s.activeClient||p.campaignId!==campaignId)return false;const recorded=versionForPlay(s,p)?.capabilities.brands?p.brandId:null;return !brandId||(brandId==='unattributed'?recorded===null:recorded===brandId);});
 return grabEventsForPlays(s,plays).length>0||plays.some(p=>!p.platformSessionId&&playResultStatus(s,p)!=='not_applicable');
}
export function resultDeliveryReport(s:State,campaignId:string,w:Window,brandId=''){
 const metrics=reportMetrics(s,campaignId,w,brandId),configuration=resultConnectionConfiguration(s,campaignId),events=grabEventsForPlays(s,metrics.rows),legacy=metrics.rows.filter(p=>!p.platformSessionId&&playResultStatus(s,p)!=='not_applicable');
 return {configuration,sent:metrics.delivery.sent,pending:metrics.delivery.pending,failed:metrics.delivery.failed,recorded:metrics.deliveryRecorded,attempts:metrics.deliveryAttempts,uncertain:metrics.deliveryUncertain,legacyCount:legacy.length,ledgerCount:events.length,recordedProvider:events.length?[...new Set(events.map(g=>g.connection?.name??resultProviderById('grab')?.name??'Unknown provider'))].join(', '):null};
}
