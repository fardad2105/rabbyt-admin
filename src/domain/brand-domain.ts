import {rewardHealth} from './rewards-domain.ts';
import type { State, Window } from './model.ts';
import { bounds, effectiveSetup, saveCampaignSetup } from './model.ts';
import { can, canInCampaign, requirePermission, participatingBrandIds, visibleBrandIds, reportScopeKey, audit } from './access.ts';
import { campaignOrThrow, inventory, reportMetrics, analyticsPartnerProjection, versionForCampaign } from './domain.ts';

export function campaignBrands(s:State,campaignId:string){campaignOrThrow(s,campaignId);if(!canInCampaign(s,'brands.view',campaignId))throw Error('Access denied. No participating brands are shared with this membership.');return visibleBrandIds(s,campaignId).map(id=>s.brands.find(b=>b.id===id&&b.clientId===s.activeClient)!);}
export function brandOrThrow(s:State,campaignId:string,brandId:string){campaignOrThrow(s,campaignId);requirePermission(s,'brands.view',{campaignId,brandId});if(!participatingBrandIds(s,campaignId).includes(brandId))throw Error('Brand is not participating in this campaign.');return s.brands.find(b=>b.id===brandId&&b.clientId===s.activeClient)!;}
export function brandOperatingView(s:State,campaignId:string,brandId:string,w:Window,at:string){
 const brand=brandOrThrow(s,campaignId,brandId),c=campaignOrThrow(s,campaignId),scope={campaignId,brandId},b=bounds(w);
 const mayReadStock=can(s,'rewards.view',scope),stock=mayReadStock?inventory(s,campaignId,at,brandId):null;
 const mayReadAnalytics=can(s,'reports.view',scope),metrics=mayReadAnalytics?reportMetrics(s,campaignId,w,brandId):null;
 const supportsAttribution=!!versionForCampaign(s,c)?.capabilities.brands||!!metrics?.rows.length;
 const rewardIds=new Set(stock?.map(x=>x.reward.id)??[]);
 const awarded=mayReadStock?s.activity.filter(p=>p.clientId===s.activeClient&&p.campaignId===campaignId&&p.award==='awarded'&&!!p.rewardId&&rewardIds.has(p.rewardId)&&Date.parse(p.startedAt)>=b.start&&Date.parse(p.startedAt)<b.end):null;
 const grabRewardIds=new Set(stock?.filter(x=>x.reward.fulfillment==='grab').map(x=>x.reward.id)??[]),grabAwards=awarded?.filter(p=>p.rewardId&&grabRewardIds.has(p.rewardId))??null;
 const counts=stock?stock.reduce((a,x)=>({initial:a.initial+x.initial,available:a.available+x.remaining,codes:a.codes+(x.reward.fulfillment==='codes'?x.remaining:0),grab:a.grab+(x.reward.fulfillment==='grab'?x.remaining:0),managed:a.managed+(x.reward.fulfillment==='manual'?x.remaining:0),automatic:a.automatic+(x.reward.fulfillment==='instant'?x.remaining:0),assigned:a.assigned+x.statusCounts.Assigned,expired:a.expired+x.statusCounts.Expired,scheduled:a.scheduled+x.statusCounts.Scheduled}),{initial:0,available:0,codes:0,grab:0,managed:0,automatic:0,assigned:0,expired:0,scheduled:0}):null;
 const stockState=!stock?'restricted':!stock.length?'unconfigured':stock.every(x=>x.remaining===0)?'empty':stock.some(x=>['attention','empty'].includes(rewardHealth(x)))?'attention':'ready';
 let approved=null;if(can(s,'partner.view',scope)){const saved=s.access.approvedReports[reportScopeKey(campaignId,brandId)];if(saved&&saved.workspaceId===s.activeClient&&saved.campaignId===campaignId&&saved.brandId===brandId)approved={revision:saved.revision,window:saved.window,payload:structuredClone(saved.payload)};}
 return {brand,campaign:{id:c.id,title:c.title,timezone:c.timezone},stock,counts,stockState,metrics:supportsAttribution?metrics:null,analyticsReason:!mayReadAnalytics?'Your role does not include internal brand analytics.':!supportsAttribution?'This game does not record a play brand. Shared activity cannot be attributed to this brand.':metrics?.starts?'Only plays that record this brand are included.':'No plays recorded this brand in the selected window.',awardsInWindow:awarded?.length??null,rewardDelivery:grabAwards?{sent:grabAwards.filter(p=>p.delivery==='sent').length,pending:grabAwards.filter(p=>p.delivery==='pending').length,failed:grabAwards.filter(p=>p.delivery==='failed').length}:null,approved};
}
export function saveParticipatingBrands(s:State,campaignId:string,ids:string[]){
 requirePermission(s,'campaign.edit',{campaignId});const c=campaignOrThrow(s,campaignId),selected=[...new Set([c.brandId,...ids])];
 if(selected.some(id=>!s.brands.some(b=>b.id===id&&b.clientId===s.activeClient)))throw Error('Every participating brand must belong to this workspace.');
 saveCampaignSetup(s,campaignId,{...c,brandIds:selected,setup:structuredClone(effectiveSetup(s,c))});
 audit(s,'Participating brands updated',c.title,selected.length+' participating brands. Existing reward pools and historical activity were retained.',campaignId);
}
