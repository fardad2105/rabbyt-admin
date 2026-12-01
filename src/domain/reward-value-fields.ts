import type {RewardKind} from './domain-types.ts';
import {esc as e} from './ui.ts';

interface Fields {kind:RewardKind;prefix?:string;faceValue:string;currency:string;unitCost:string;pointsValue?:string;fixed?:boolean;currencyFixed?:boolean;readOnly?:boolean;readCost:boolean;editCost:boolean;futureCost?:boolean}
export function rewardValueFields(p:Fields){
 const name=(key:string)=>(p.prefix??'')+key,locked=p.fixed||p.readOnly;
 const field=(label:string,key:string,value:string,extra='')=>`<label>${label}<input name="${e(name(key))}" value="${e(value)}" type="number" min="${key==='pointsValue'?1:0}" step="${key==='pointsValue'?1:'0.01'}" inputmode="decimal" ${extra}></label>`;
 const currency=`<label>${p.kind==='points'?'Cost currency':'Currency'}<select name="${e(name('currency'))}" ${locked||p.currencyFixed?'disabled':''}><option ${p.currency==='MYR'?'selected':''}>MYR</option><option ${p.currency==='IDR'?'selected':''}>IDR</option></select></label>`;
 const cost=p.readCost?field('Cost per award · optional','unitCost',p.unitCost,`placeholder="Unknown" ${!p.editCost?'readonly':''}`)+`<p class="reward-field-help">Your estimated cost for one award. Blank means unknown; zero means free.${p.futureCost?' New costs apply to future awards. Earlier awards keep their recorded prices.':''}</p>`:'';
 const points=p.kind==='points'?field('Points per award','pointsValue',p.pointsValue??'100',`required ${locked?'readonly':''}`):'';
 if(p.kind==='voucher')return `<div class="reward-value-fields"><div class="reward-common-value-grid">${field('Voucher value','faceValue',p.faceValue,`required placeholder="e.g. 5.00" ${locked?'readonly':''}`)}${currency}</div>${p.readCost?`<details class="reward-compose-options" ${p.unitCost!==''?'open':''}><summary>Cost per award <span>Optional</span></summary>${cost}</details>`:''}</div>`;
 if(p.kind==='points')return `<div class="reward-value-fields">${points}${p.readCost?`<details class="reward-compose-options" ${p.unitCost!==''?'open':''}><summary>Cost per award <span>Optional</span></summary>${currency}${cost}</details>`:''}</div>`;
 return `<div class="reward-value-fields"><details class="reward-compose-options" ${p.faceValue!==''&&p.faceValue!=='0'||p.unitCost!==''?'open':''}><summary>${p.readCost?'Estimated value & cost':'Estimated cash value'} <span>Optional</span></summary>${currency}${field('Estimated cash value · optional','faceValue',p.faceValue,`placeholder="Not declared" ${locked?'readonly':''}`)}<p class="reward-field-help">The estimated value to the player. Leave blank when no cash value is declared.</p>${cost}</details></div>`;
}
