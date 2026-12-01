import type {RewardDefinition,RewardKind,Fulfillment,GameCapabilities,RewardDeliveryStatus} from './domain-types.ts';

export const rewardTypes:{id:RewardKind;name:string;plural:string;icon:string;description:string;flows:Fulfillment[]}[]=[
 {id:'voucher',name:'Voucher',plural:'Vouchers',icon:'layers',description:'Money off, a free item or a partner offer.',flows:['codes','grab','manual']},
 {id:'product',name:'Product',plural:'Products',icon:'package',description:'Merchandise, gifts and physical items.',flows:['manual']},
 {id:'experience',name:'Experience',plural:'Experiences',icon:'calendar',description:'Tickets, bookings and memorable moments.',flows:['manual']},
 {id:'points',name:'Points',plural:'Points',icon:'sparkles',description:'Loyalty points in your own reward currency.',flows:['instant','manual']},
 {id:'digital',name:'Digital item',plural:'Digital items',icon:'digital',description:'Access, downloads and digital entitlements.',flows:['instant','codes','manual']},
 {id:'custom',name:'Custom reward',plural:'Custom rewards',icon:'gift',description:'Your own type, with a flow that fits.',flows:['manual','instant','codes']},
];
export const kindOf=(r:Pick<RewardDefinition,'kind'>):RewardKind=>r.kind??'voucher';
export const rewardType=(r:Pick<RewardDefinition,'kind'>)=>rewardTypes.find(t=>t.id===kindOf(r))!;
export const typeLabel=(r:Pick<RewardDefinition,'kind'|'customType'>)=>kindOf(r)==='custom'&&r.customType?r.customType:rewardType(r).name;
export const flowLabel=(flow:string)=>({codes:'Unique codes',grab:'Grab allocation',manual:'Managed fulfilment',instant:'Automatic entitlement'}[flow]??flow);
export function scoreEligibilityLabel(r:{scoreMin:number|null;scoreMax:number|null}){
 if(r.scoreMin===null&&r.scoreMax===null)return 'All qualifying wins';
 if(r.scoreMin===null)return 'Up to '+r.scoreMax!.toLocaleString('en-GB')+' score';
 if(r.scoreMax===null)return r.scoreMin.toLocaleString('en-GB')+'+ score';
 return r.scoreMin.toLocaleString('en-GB')+'–'+r.scoreMax.toLocaleString('en-GB')+' score';
}
// Game versions declare whether awards are supported. The campaign owns the newer
// managed/automatic flows; saved legacy code/Grab capabilities remain immutable.
export function supportsRewardFlow(cap:GameCapabilities,flow:Fulfillment){return (flow==='manual'||flow==='instant')&&cap.rewardFlowVersion!==2?cap.rewardModes.length>0:cap.rewardModes.includes(flow);}
export function availableFlows(cap:GameCapabilities,kind:RewardKind){return (rewardTypes.find(t=>t.id===kind)?.flows??[]).filter(f=>supportsRewardFlow(cap,f));}
export function rewardConfigurationError(r:Pick<RewardDefinition,'kind'|'customType'|'pointsValue'|'instructions'|'deliveryUrl'|'fulfillment'>){
 if(r.kind&&!rewardTypes.some(t=>t.id===r.kind))return 'Choose an available reward type.';
 if(!rewardType(r).flows.includes(r.fulfillment))return 'Choose a fulfilment flow that fits this reward type.';
 if(kindOf(r)==='custom'&&(!r.customType?.trim()||r.customType.trim().length>50))return 'Give the custom reward type a name of 1–50 characters.';
 if(kindOf(r)==='points'&&(!Number.isSafeInteger(r.pointsValue)||(r.pointsValue??0)<1))return 'Points per award must be a positive whole number.';
 if((r.instructions?.length??0)>1000)return 'Keep fulfilment instructions within 1,000 characters.';
 if(r.deliveryUrl){try{const u=new URL(r.deliveryUrl);if(u.protocol!=='https:'||u.username||u.password)return 'Use an HTTPS delivery URL without credentials.';}catch{return 'Use a valid HTTPS delivery URL.';}}
 if(r.deliveryUrl&&kindOf(r)!=='digital')return 'Only digital items use a delivery URL.';
 return '';
}
export function rewardValue(r:Pick<RewardDefinition,'kind'|'pointsValue'|'faceValue'|'currency'>){return kindOf(r)==='points'?(r.pointsValue??0).toLocaleString('en-GB')+' points':kindOf(r)!=='voucher'&&r.faceValue===0?'No cash value set':(r.currency==='MYR'?'RM ':'Rp ')+r.faceValue.toLocaleString('en-GB');}
export function flowSteps(r:Pick<RewardDefinition,'kind'|'fulfillment'>){return r.fulfillment==='manual'?kindOf(r)==='product'?['Awaiting preparation','Preparing','Fulfilled']:kindOf(r)==='experience'?['Awaiting booking','Booked','Completed']:['Awaiting action','In progress','Fulfilled']:r.fulfillment==='codes'?['Code available','Code assigned','Award recorded']:r.fulfillment==='grab'?['Allocation ready','Award recorded','Result sent to Grab']:['Stock available','Award recorded','Entitlement recorded'];}
export function fulfillmentStatus(r:Pick<RewardDefinition,'kind'|'fulfillment'>,status:RewardDeliveryStatus){const steps=flowSteps(r);return status==='failed'?'Needs attention':steps[status==='queued'?0:status==='processing'?1:2];}
export function rewardExtras(r:{kind?:RewardKind;customType?:string;pointsValue?:number;instructions?:string;deliveryUrl?:string}){return {...(r.kind?{kind:r.kind}:{}),...(r.customType?{customType:r.customType.trim()}:{}),...(r.pointsValue!==undefined?{pointsValue:r.pointsValue}:{}),...(r.instructions?{instructions:r.instructions.trim()}:{}),...(r.deliveryUrl?{deliveryUrl:r.deliveryUrl.trim()}:{} )};}
