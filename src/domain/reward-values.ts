import type {RewardKind} from './domain-types.ts';

export function rewardMoneyFromInput(value:unknown,label='Amount'):number|null {
 const raw=String(value??'').trim();if(!raw)return null;
 if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error(label+' must be zero or more, with at most two decimal places.');
 const [whole,decimal='']=raw.split('.'),minor=Number(whole)*100+Number(decimal.padEnd(2,'0'));
 if(!Number.isSafeInteger(minor))throw Error(label+' is too large.');return minor/100;
}
export function rewardValueFromInput(kind:RewardKind,value:unknown):number {
 if(kind==='points')return 0;
 const amount=rewardMoneyFromInput(value,kind==='voucher'?'Voucher value':'Estimated cash value');
 if(amount===null&&kind==='voucher')throw Error('Enter the voucher value.');
 return amount??0;
}
