import {csvCell} from './domain.ts';
import type {State,Window} from './model.ts';
import {bounds} from './model.ts';
import {scopedRewardAwards} from './reward-awards.ts';
import {requirePermission} from './access.ts';
import {can} from './access.ts';
import {kindOf,typeLabel,flowLabel} from './reward-types.ts';
export function rewardReport(s:State,campaignId:string,w:Window,brandId=''){
 requirePermission(s,'reports.view',{campaignId,...(brandId&&brandId!=='unattributed'?{brandId}:{})});const awards=scopedRewardAwards(s,campaignId,brandId,w),ids=new Set(awards.map(a=>a.playId));
 const rewards=s.rewards.filter(r=>r.clientId===s.activeClient&&r.campaignId===campaignId&&(!brandId||r.brandId===brandId)&&can(s,'rewards.view',{campaignId,brandId:r.brandId}));
 const rows=rewards.map(r=>{
  const earned=awards.filter(a=>a.reward?.id===r.id),claims=(s.rewardFulfillments??[]).filter(f=>f.clientId===s.activeClient&&f.campaignId===campaignId&&f.rewardId===r.id&&f.brandId===r.brandId&&ids.has(f.playId)&&(!f.awardId||earned.some(a=>a.id===f.awardId)));
  const costShared=can(s,'budgets.view',{campaignId,brandId:r.brandId}),unknown=earned.some(a=>a.reward!.unitCost==null),cost=unknown?null:earned.reduce((sum,a)=>sum+(a.reward!.unitCost??0),0),knownCost=earned.reduce((sum,a)=>sum+(a.reward!.unitCost??0),0);
  return {id:r.id,name:r.name,brand:s.brands.find(b=>b.id===r.brandId)?.name??'Brand',type:typeLabel(r),kind:kindOf(r),flow:flowLabel(r.fulfillment),currency:r.currency,awarded:earned.length,value:earned.reduce((sum,a)=>sum+(a.reward!.kind==='points'?0:a.reward!.faceValue),0),valueUnset:earned.filter(a=>!['voucher','points'].includes(a.reward!.kind)&&a.reward!.faceValue===0).length,costShared,cost:!costShared||r.unitCost==null&&!earned.length?null:cost,knownCost:costShared?knownCost:0,missingCostAwards:costShared?earned.filter(a=>a.reward!.unitCost==null).length:0,unsharedCostAwards:costShared?0:earned.length,points:earned.reduce((sum,a)=>sum+(a.reward!.kind==='points'?a.reward!.pointsValue??0:0),0),queued:claims.filter(f=>f.status==='queued').length,processing:claims.filter(f=>f.status==='processing').length,fulfilled:claims.filter(f=>f.status==='fulfilled').length,failed:claims.filter(f=>f.status==='failed').length,untracked:Math.max(0,earned.length-claims.length),grab:r.fulfillment==='grab'};
 });
 const costs=(['MYR','IDR'] as const).map(currency=>{const group=rows.filter(r=>r.currency===currency&&r.awarded);return {currency,knownSubtotal:group.reduce((sum,r)=>sum+r.knownCost,0),missingCostAwards:group.reduce((sum,r)=>sum+r.missingCostAwards,0),unsharedCostAwards:group.reduce((sum,r)=>sum+r.unsharedCostAwards,0),awards:group.reduce((sum,r)=>sum+r.awarded,0),declaredValue:group.reduce((sum,r)=>sum+r.value,0),missingValueAwards:group.reduce((sum,r)=>sum+r.valueUnset,0)};}).filter(g=>g.awards);
 const totals=rows.reduce((a,r)=>({queued:a.queued+r.queued,processing:a.processing+r.processing,fulfilled:a.fulfilled+r.fulfilled,failed:a.failed+r.failed,untracked:a.untracked+(!r.grab?r.untracked:0),points:a.points+r.points}),{queued:0,processing:0,fulfilled:0,failed:0,untracked:0,points:0});
 return {rows,costs,totals,mayReadCosts:rows.some(r=>r.costShared),awardCount:awards.length,unsharedAwards:awards.length-rows.reduce((sum,r)=>sum+r.awarded,0),mayReadStock:rewards.length>0||can(s,'rewards.view',{campaignId,...(brandId&&brandId!=='unattributed'?{brandId}:{})})};
}

export function rewardReportCsv(s:State,campaignId:string,w:Window,brandId=''){
 requirePermission(s,'reports.export',{campaignId,...(brandId&&brandId!=='unattributed'?{brandId}:{})});
 const period=bounds(w),r=rewardReport(s,campaignId,w,brandId),campaign=s.campaigns.find(c=>c.id===campaignId&&c.clientId===s.activeClient)!;
 return [['Campaign','Reward brand','Reward','Type','Awards','Points awarded','Declared value','Currency','Known award cost','Awards with unknown cost','Cost access','Awaiting','In progress','Fulfilled','Failed','Period start','Period through','Timezone','Date basis','Mode','Start inclusive UTC','End exclusive UTC'],...r.rows.map(x=>[campaign.title,x.brand,x.name,x.type,x.awarded,x.points,x.value,x.currency,x.costShared?x.knownCost:'Not shared',x.costShared?x.missingCostAwards:'Not shared',x.costShared?'Shared':'Restricted',x.queued,x.processing,x.fulfilled,x.failed,w.start,w.end,w.zone,'Award date',w.mode,new Date(period.start).toISOString(),new Date(period.end).toISOString()])].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
