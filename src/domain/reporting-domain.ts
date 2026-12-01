import type {State,Window} from './model.ts';
import type {ApprovedReport,Scope} from './access.ts';
import {can,canInCampaign,participatingBrandIds,requirePermission} from './access.ts';
import {campaignOrThrow,currentReportSummary,approvePartnerReport} from './domain.ts';

// The historical permission id remains stable for saved memberships and custom roles.
export function canReadReport(s:State,campaignId:string,brandId=''){
 const scope:Scope={campaignId,...(brandId&&brandId!=='unattributed'?{brandId}:{})};
 return can(s,'reports.view',scope)||can(s,'partner.view',scope);
}
export function canOpenReports(s:State,campaignId:string){return canInCampaign(s,'reports.view',campaignId)||canInCampaign(s,'partner.view',campaignId);}
export function reportBrands(s:State,campaignId:string){
 const c=campaignOrThrow(s,campaignId),ids=new Set(participatingBrandIds(s,c.id));
 if(canReadReport(s,c.id))for(const p of s.activity.filter(p=>p.clientId===s.activeClient&&p.campaignId===c.id))if(p.brandId)ids.add(p.brandId);
 return s.brands.filter(b=>b.clientId===s.activeClient&&ids.has(b.id)&&canReadReport(s,c.id,b.id)).sort((a,b)=>a.name.localeCompare(b.name));
}
export function resolveReportBrand(s:State,campaignId:string,requested?:string){
 campaignOrThrow(s,campaignId);
 if(requested!==undefined){if(!canReadReport(s,campaignId,requested))throw Error('Access denied. This brand or campaign report is outside your access.');if(requested&&requested!=='unattributed'&&!s.brands.some(b=>b.id===requested&&b.clientId===s.activeClient))throw Error('Brand not found / out of scope.');return requested;}
 if(canReadReport(s,campaignId))return '';
 const first=reportBrands(s,campaignId)[0];if(!first)throw Error('Access denied. No reports are shared with you in this campaign.');return first.id;
}
export function reportSnapshotId(r:ApprovedReport){return JSON.stringify([r.workspaceId,r.campaignId,r.brandId??'',r.revision]);}
export function reportSnapshots(s:State,campaignId:string,brandId?:string){
 campaignOrThrow(s,campaignId);const unique=new Map<string,ApprovedReport>();
 for(const r of [...(s.access.reportSnapshots??[]),...Object.values(s.access.approvedReports)]){
  if(r.workspaceId!==s.activeClient||r.campaignId!==campaignId||brandId!==undefined&&(r.brandId??'')!==brandId||!canReadReport(s,campaignId,r.brandId??''))continue;
  unique.set(reportSnapshotId(r),r);
 }
 return [...unique.values()].sort((a,b)=>b.revision-a.revision).map(r=>structuredClone(r));
}
export function readReportSnapshot(s:State,campaignId:string,id:string,brandId:string){
 const found=reportSnapshots(s,campaignId,brandId).find(r=>reportSnapshotId(r)===id);if(!found)throw Error('This approved snapshot is unavailable in the selected report scope.');return found;
}
export function reportSnapshotToken(s:State,campaignId:string,w:Window,brandId=''){
 requirePermission(s,'campaign.approve',{campaignId});requirePermission(s,'reports.view',{campaignId,...(brandId&&brandId!=='unattributed'?{brandId}:{})});
 return JSON.stringify({workspace:s.activeClient,campaignId,brandId,actor:s.access.sessionUserId,window:w,payload:currentReportSummary(s,campaignId,w,brandId)});
}
export function approveReportSnapshot(s:State,campaignId:string,w:Window,brandId:string,token:string){
 if(reportSnapshotToken(s,campaignId,w,brandId)!==token)throw Error('Report results or scope changed. Close this review and check the latest figures before approving.');
 return approvePartnerReport(s,campaignId,w,brandId);
}
