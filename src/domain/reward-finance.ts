import {scopedRewardAwards,rewardHasAwards} from './reward-awards.ts';
import {rewardUnitCostAt,appendRewardCost} from './reward-costs.ts';
import type {State,Window} from './model.ts';
import type {RewardDefinition} from './domain-types.ts';
import {bounds} from './model.ts';
import {can,requirePermission,audit} from './access.ts';
import {kindOf} from './reward-types.ts';

export type Currency=RewardDefinition['currency'];
export interface RewardBudget {workspaceId:string;campaignId:string;brandId:string|null;currency:Currency;amountMinor:number;revision:number;updatedAt:string;updatedBy:string}
export const currencies:Currency[]=['MYR','IDR'];
const scope=(campaignId:string,brandId?:string|null)=>({campaignId,...(brandId?{brandId}:{})});
function target(s:State,campaignId:string,brandId?:string|null){
 const c=s.campaigns.find(c=>c.clientId===s.activeClient&&c.id===campaignId&&!c.deletedAt);
 if(!c)throw Error('Campaign not found in this workspace.');
 if(brandId&&!s.brands.some(b=>b.id===brandId&&b.clientId===s.activeClient))throw Error('Brand not found in this workspace.');
 return c;
}
export function moneyMinor(value:unknown,label='Amount'):number|null {
 const raw=String(value??'').trim();if(!raw)return null;
 if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error(label+' must be zero or more, with at most two decimal places.');
 const [whole,decimal='']=raw.split('.'),n=Number(whole)*100+Number(decimal.padEnd(2,'0'));
 if(!Number.isSafeInteger(n))throw Error(label+' is too large.');return n;
}
const minor=(value:number)=>{const n=Math.round(value*100);if(!Number.isFinite(value)||value<0||!Number.isSafeInteger(n))throw Error('A reward amount is outside the supported range.');return n;};
const sum=(values:number[])=>{const n=values.reduce((a,b)=>a+b,0);if(!Number.isSafeInteger(n))throw Error('Reward totals are outside the supported range.');return n;};
export function moneyText(value:number,currency:Currency){return (currency==='MYR'?'RM ':'Rp ')+(value/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});}
export const moneyInput=(value:number|null)=>value===null?'':(value/100).toFixed(2);
const records=(s:State,campaignId:string,brandId?:string|null)=>(s.rewardBudgets??[]).filter(b=>b.workspaceId===s.activeClient&&b.campaignId===campaignId&&b.brandId===(brandId||null));
export function budgetToken(s:State,campaignId:string,brandId?:string|null){requirePermission(s,'budgets.view',scope(campaignId,brandId));target(s,campaignId,brandId);return JSON.stringify(records(s,campaignId,brandId).map(b=>[b.currency,b.amountMinor,b.revision]).sort());}
export function setRewardBudget(s:State,campaignId:string,brandId:string|null,currency:Currency,value:unknown,expected?:string){
 requirePermission(s,'budgets.manage',scope(campaignId,brandId));const c=target(s,campaignId,brandId);
 if(brandId&&!(c.brandIds??[c.brandId]).includes(brandId))throw Error('Restore this brand to the campaign before changing its budget.');
 if(!currencies.includes(currency))throw Error('Choose a supported currency.');
 if(expected!==undefined&&expected!==budgetToken(s,campaignId,brandId))throw Error('This budget changed while you were editing. Reopen it to review the current amount.');
 const amount=moneyMinor(value,'Reward budget'),old=records(s,campaignId,brandId).find(b=>b.currency===currency);
 if((old?.amountMinor??null)===amount)return false;
 const next=(s.rewardBudgets??[]).filter(b=>b!==old),name=brandId?s.brands.find(b=>b.id===brandId)!.name:c.title;
 if(amount!==null)next.push({workspaceId:s.activeClient,campaignId,brandId,currency,amountMinor:amount,revision:s.nextId,updatedAt:new Date().toISOString(),updatedBy:s.access.sessionUserId});
 s.rewardBudgets=next;audit(s,'Reward budget updated',name,(old?moneyText(old.amountMinor,currency):'No budget')+' → '+(amount===null?'No budget':moneyText(amount,currency)),campaignId);Object.assign(s.access.audit.at(-1)!,{financial:true,brandId:brandId??undefined});return true;
}
export function rewardHasCostHistory(s:State,r:RewardDefinition){return rewardHasAwards(s,r.id,r.campaignId)||s.vouchers.some(v=>v.clientId===r.clientId&&v.campaignId===r.campaignId&&v.rewardId===r.id&&!!v.assignedPlayId);}
export function costToken(s:State,r:RewardDefinition){requirePermission(s,'budgets.view',scope(r.campaignId,r.brandId));return JSON.stringify([r.id,r.unitCost,r.costChanges??[],rewardHasCostHistory(s,r)]);}
export function setRewardUnitCost(s:State,rewardId:string,value:unknown,expected:string,at=new Date().toISOString()){
 const r=s.rewards.find(r=>r.id===rewardId&&r.clientId===s.activeClient);if(!r)throw Error('Reward not found in this workspace.');
 requirePermission(s,'budgets.manage',scope(r.campaignId,r.brandId));target(s,r.campaignId,r.brandId);
 if(expected!==costToken(s,r))throw Error('This reward changed while you were editing. Reopen its cost.');
 const valueMinor=moneyMinor(value,'Cost per award'),cost=valueMinor===null?null:valueMinor/100;if(valueMinor===(r.unitCost==null?null:minor(r.unitCost)))return false;
 const campaign=target(s,r.campaignId,r.brandId);if(!(campaign.brandIds??[campaign.brandId]).includes(r.brandId))throw Error('Restore this brand to the campaign before changing its future cost.');
 const last=r.costChanges?.at(-1);if(!Number.isFinite(Date.parse(at))||last&&Date.parse(last.effectiveAt)>Date.parse(at))throw Error('The new cost must start after the previous price change.');
 for(const p of s.activity.filter(p=>p.clientId===s.activeClient&&p.campaignId===r.campaignId&&!p.platformSessionId&&p.award==='awarded'&&p.rewardId===r.id&&!Object.hasOwn(p,'rewardUnitCost')))p.rewardUnitCost=rewardUnitCostAt(r,p.finishedAt??p.startedAt);
 const before=r.unitCost;appendRewardCost(r,{id:s.nextId,effectiveAt:at,previousUnitCost:before??null,unitCost:cost,actorId:s.access.sessionUserId});audit(s,'Reward cost updated',r.name,(before===null?'Unknown':moneyText(minor(before),r.currency))+' → '+(valueMinor===null?'Unknown':moneyText(valueMinor,r.currency))+' · future awards from '+at,r.campaignId);Object.assign(s.access.audit.at(-1)!,{financial:true,brandId:r.brandId});return true;
}
export function rewardFinance(s:State,campaignId:string,brandId?:string|null,window?:Window){
 requirePermission(s,'budgets.view',scope(campaignId,brandId));const c=target(s,campaignId,brandId),budgets=records(s,campaignId,brandId),awards=scopedRewardAwards(s,campaignId,brandId),period=window?bounds(window):null;
 const rewards=s.rewards.filter(r=>r.clientId===s.activeClient&&r.campaignId===campaignId&&(!brandId||r.brandId===brandId));
 const pools=rewards.map(r=>{
  const imported=s.vouchers.filter(v=>v.clientId===s.activeClient&&v.campaignId===campaignId&&v.rewardId===r.id).length,earned=awards.filter(a=>a.reward!.id===r.id),quantity=r.fulfillment==='codes'?r.plannedQuantity??imported:r.quantity;
  const participating=(c.brandIds??[c.brandId]).includes(r.brandId),remainingQuantity=participating?Math.max(0,quantity-earned.length):0,knownAwardMinor=sum(earned.map(a=>a.reward!.unitCost==null?0:minor(a.reward!.unitCost))),unknownAwardUnits=earned.filter(a=>a.reward!.unitCost==null).length,unknownPlanUnits=unknownAwardUnits+(r.unitCost==null?remainingQuantity:0),knownPlanMinor=sum([knownAwardMinor,r.unitCost==null?0:minor(r.unitCost)*remainingQuantity]);
  return {id:r.id,name:r.name,currency:r.currency,kind:kindOf(r),quantity,remainingQuantity,imported,awarded:earned.length,participating,unitCostMinor:r.unitCost==null?null:minor(r.unitCost),plannedMinor:unknownPlanUnits?null:knownPlanMinor,knownPlanMinor,unknownPlanUnits,unknownAwardUnits,knownAwardMinor,voucherValueMinor:kindOf(r)==='voucher'?sum([minor(r.faceValue)*remainingQuantity,...earned.map(a=>minor(a.reward!.faceValue))]):0,hasHistory:rewardHasCostHistory(s,r)};
 });
 const allocations=brandId?[]:(s.rewardBudgets??[]).filter(b=>b.workspaceId===s.activeClient&&b.campaignId===campaignId&&b.brandId!==null&&(c.brandIds??[c.brandId]).includes(b.brandId));
 const usedCurrencies=[...new Set<Currency>([...pools.map(p=>p.currency),...awards.map(a=>a.reward!.currency),...budgets.map(b=>b.currency),...allocations.map(b=>b.currency)])];
 if(!usedCurrencies.length)usedCurrencies.push(c.marketId==='id'?'IDR':'MYR');
 const groups=usedCurrencies.sort().map(currency=>{
  const ps=pools.filter(p=>p.currency===currency),as=awards.filter(a=>a.reward!.currency===currency),inPeriod=period?as.filter(a=>Date.parse(a.at)>=period.start&&Date.parse(a.at)<period.end):[];
  const plannedMinor=sum(ps.map(p=>p.knownPlanMinor)),unknownPlanUnits=ps.reduce((n,p)=>n+p.unknownPlanUnits,0),awardedMinor=sum(as.map(a=>a.reward!.unitCost==null?0:minor(a.reward!.unitCost))),unknownAwardUnits=as.filter(a=>a.reward!.unitCost==null).length;
  const limit=budgets.find(b=>b.currency===currency)?.amountMinor??null,allocatedMinor=sum(allocations.filter(b=>b.currency===currency).map(b=>b.amountMinor));
  return {currency,limitMinor:limit,plannedMinor,unknownPlanUnits,awardCount:as.length,awardedMinor,unknownAwardUnits,periodMinor:sum(inPeriod.map(a=>a.reward!.unitCost==null?0:minor(a.reward!.unitCost))),periodAwards:inPeriod.length,unknownPeriodUnits:inPeriod.filter(a=>a.reward!.unitCost==null).length,allocatedMinor,allocationCount:allocations.filter(b=>b.currency===currency).length,voucherValueMinor:sum(ps.map(p=>p.voucherValueMinor)),remainingMinor:limit===null||unknownAwardUnits?null:limit-awardedMinor,headroomMinor:limit===null||unknownPlanUnits?null:limit-plannedMinor,planExceeds:limit!==null&&plannedMinor>limit,awardsExceed:limit!==null&&awardedMinor>limit,allocationsExceed:limit!==null&&allocatedMinor>limit};
 });
 return {campaignId,brandId:brandId||null,groups,pools,token:budgetToken(s,campaignId,brandId),canManage:can(s,'budgets.manage',scope(campaignId,brandId))&&(!brandId||(c.brandIds??[c.brandId]).includes(brandId)),enabled:(s.drafts[campaignId]?.setup??c.setup).reward};
}
