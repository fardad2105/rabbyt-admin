import type {State} from './model.ts';
import type {GrabEvent} from './play-platform-types.ts';
import {requirePermission,audit} from './access.ts';
import {campaignOrThrow} from './domain.ts';
export function grabEvent(s:State,id:string){const g=s.playPlatform?.grabEvents.find(g=>g.id===id&&g.clientId===s.activeClient);if(!g)throw Error('Grab event not found in this workspace.');campaignOrThrow(s,g.campaignId);requirePermission(s,'reports.view',{campaignId:g.campaignId});return g;}
function sync(s:State,g:GrabEvent){const p=s.activity.find(p=>p.id===g.playId&&p.clientId===g.clientId&&p.campaignId===g.campaignId);if(p){p.resultDelivery=g.status==='delivered'?'sent':g.status==='failed'||g.status==='uncertain'?'failed':'pending';if(!g.message&&p.delivery!=='not_applicable')p.delivery=p.resultDelivery;}}
export function retryAfterMs(value:string|number|null|undefined,at:string){if(value===null||value===undefined||value==='')return null;const seconds=Number(value),wait=Number.isFinite(seconds)?seconds*1000:Date.parse(String(value))-Date.parse(at);return Number.isFinite(wait)?Math.max(0,Math.min(600000,wait)):null;}
export function recordGrabAttempt(s:State,id:string,response:{at:string;httpStatus:number|null;error?:'timeout'|'network'|null;retryAfter?:string|number|null;jitter?:number}){
 const g=grabEvent(s,id);requirePermission(s,'activity.simulate',{campaignId:g.campaignId});
 if(!['queued','retrying'].includes(g.status)||!g.dueAt)throw Error('This event needs reconciliation before another delivery attempt.');
 const now=Date.parse(response.at);if(!Number.isFinite(now)||now<Date.parse(g.dueAt))throw Error('The next delivery attempt is not due yet.');
 if(response.httpStatus!==null&&(!Number.isInteger(response.httpStatus)||response.httpStatus<100||response.httpStatus>599)||response.httpStatus===null&&!['timeout','network'].includes(response.error??''))throw Error('Record an HTTP response, timeout or network error.');
 if(response.httpStatus!==null&&response.error)throw Error('An attempt cannot have both an HTTP response and a transport error.');
 const jitter=response.jitter??0;if(!Number.isFinite(jitter)||jitter<0||jitter>.25)throw Error('Retry jitter must be between 0 and 25%.');
 const at=new Date(now).toISOString(),cycleAttempts=g.attempts.filter(a=>a.cycle===g.cycle),number=cycleAttempts.length+1,status=response.httpStatus;
 if(number>5)throw Error('This delivery cycle has exhausted its five attempts.');
 const uncertain=!!response.error||status!==null&&status>=500,retryable=!!response.error||status===429||status!==null&&status>=500,header=status===429||status===503?retryAfterMs(response.retryAfter,at):null;
 const wait=Math.max(1000*2**(number-1)*(1+jitter),header??0),next=retryable&&number<5?new Date(now+wait).toISOString():null;
 g.attempts.push({number,cycle:g.cycle,at,httpStatus:status,error:response.error??null,retryAfterMs:header,uncertain,nextAttemptAt:next});
 g.status=(status!==null&&(g.message?status>=200&&status<300:status===201))?'delivered':next?'retrying':uncertain||cycleAttempts.some(a=>a.uncertain)?'uncertain':'failed';g.dueAt=next;sync(s,g);return structuredClone(g);
}
export function reconcileGrabEvent(s:State,id:string,action:'mark_delivered'|'retry',reason:string,at:string){
 const g=grabEvent(s,id);requirePermission(s,'ops.edit',{campaignId:g.campaignId});
 if(!['mark_delivered','retry'].includes(action)||!reason.trim()||reason.trim().length>500)throw Error('Choose a reconciliation action and give a reason of 1–500 characters.');
 const last=g.reconciliations.at(-1)?.at??g.attempts.at(-1)?.at??g.createdAt;
 if(!Number.isFinite(Date.parse(at))||Date.parse(at)<Date.parse(last))throw Error('Reconciliation must be at or after the last recorded event.');
 if(g.status==='delivered')throw Error('This result is already recorded as delivered.');
 if(action==='retry'&&['queued','retrying'].includes(g.status))throw Error('A delivery attempt is already scheduled.');
 g.reconciliations.push({at:new Date(at).toISOString(),actorId:s.access.sessionUserId,action,reason:reason.trim()});
 if(action==='retry'){g.cycle++;g.status='queued';g.dueAt=new Date(at).toISOString();}else{g.status='delivered';g.dueAt=null;}
 sync(s,g);audit(s,'Grab result reconciled',g.id,(action==='retry'?'Retry queued':'Marked delivered')+' · '+reason.trim(),g.campaignId);return structuredClone(g);
}
