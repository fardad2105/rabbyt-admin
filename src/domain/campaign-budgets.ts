import type {State} from './model.ts';
import type {CampaignCreationPlan,CreationBrand} from './campaign-create-types.ts';
import type {Permission} from './access.ts';
import {can} from './access.ts';
import {currencies,moneyInput,moneyMinor,moneyText,rewardFinance,setRewardBudget} from './reward-finance.ts';
import {esc as e} from './ui.ts';
export function planFinanceCan(s:State,p:CampaignCreationPlan,permission:Permission,b?:CreationBrand){return can(s,permission,p.edit?{campaignId:p.edit.campaignId,...(b?.brandId?{brandId:b.brandId}:{})}:{});}
export function planBudgets(s:State,campaignId:string,brandId:string|null){
 if(!can(s,'budgets.view',{campaignId,...(brandId?{brandId}:{})}))return undefined;
 return Object.fromEntries(currencies.map(currency=>[currency,moneyInput((s.rewardBudgets??[]).find(b=>b.workspaceId===s.activeClient&&b.campaignId===campaignId&&b.brandId===brandId&&b.currency===currency)?.amountMinor??null)]));
}
export function applyPlanBudgets(s:State,p:CampaignCreationPlan,campaignId:string,brandIds:Map<string,string>){
 const changes:{section:number;brand:string;label:string;before:string;after:string;kind:'added'|'removed'|'changed'}[]=[];
 for(const item of [{brandId:null,name:'Campaign',values:p.budgets},...p.brands.filter(b=>b.selected).map(b=>({brandId:brandIds.get(b.key)!,name:b.name,values:b.budgets}))]){
  if(!item.values)continue;
  for(const currency of currencies){const value=item.values[currency];if(value===undefined)continue;const before=(s.rewardBudgets??[]).find(b=>b.workspaceId===s.activeClient&&b.campaignId===campaignId&&b.brandId===item.brandId&&b.currency===currency)?.amountMinor??null,after=moneyMinor(value,'Reward budget');if(before===after)continue;
   setRewardBudget(s,campaignId,item.brandId,currency,value);changes.push({section:2,brand:item.name,label:currency+' reward budget',before:before===null?'No budget':moneyText(before,currency),after:after===null?'No budget':moneyText(after,currency),kind:before===null?'added':after===null?'removed':'changed'});
  }
 }return changes;
}
export function creationBudgetFields(s:State,p:CampaignCreationPlan,b?:CreationBrand){
 if(!planFinanceCan(s,p,'budgets.view',b))return '';
 const values=(b??p).budgets??{},mayEdit=planFinanceCan(s,p,'budgets.manage',b),prefix=b?'budget_brand_'+b.key+'_':'budget_campaign_';
 return `<details class="creation-budget-fields" ${currencies.some(c=>values[c]!==undefined&&values[c]!=='')?'open':''}><summary>${b?'Brand reward budget':'Campaign reward budget'} <span>Optional</span></summary><p>${b?'This brand’s allocation across every reward tier and pool.':'An overall planning limit across all participating brands.'} Values are managed in Rewards after setup. Currencies stay separate.</p><div class="creation-field-grid">${currencies.map(c=>`<label>${c} budget<input name="${e(prefix+c)}" type="number" min="0" step="0.01" value="${e(values[c]??'')}" placeholder="No limit" ${mayEdit?'':'readonly'}></label>`).join('')}</div><p>Blank means no limit. Zero means a zero budget. The limit provides warnings; it does not stop awards.</p></details>`;
}
export function creationBudgetSummary(s:State,campaignId:string,brandId?:string){
 if(!can(s,'budgets.view',{campaignId,...(brandId?{brandId}:{})}))return '';
 const f=rewardFinance(s,campaignId,brandId);return `<div class="creation-budget-review">${f.groups.map(g=>`<div><strong>${g.currency} ${brandId?'brand':'campaign'} budget: ${g.limitMinor===null?'Not set':e(moneyText(g.limitMinor,g.currency))}</strong><br>${g.unknownPlanUnits?'Known plan cost':'Planned reward cost'}: ${e(moneyText(g.plannedMinor,g.currency))}${g.unknownPlanUnits?' · '+g.unknownPlanUnits+' units with unknown cost':''}${g.planExceeds?' · Plan exceeds budget':''}${g.allocationsExceed?' · Brand budgets exceed campaign limit':''}</div>`).join('')}</div>`;
}
