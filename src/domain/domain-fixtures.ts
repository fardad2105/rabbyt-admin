import type { DomainState, RegisteredGame, GameCapabilities, PlaySession, RewardDefinition } from './domain-types.ts';
import { defaultLimits } from './domain-types.ts';
import type { Client, Campaign, Brand } from './model.ts';
export const inventoryInstant = '2026-11-22T12:00:00.000Z';
export const demoEvaluationInstant = '2026-11-24T18:00:00.000Z';
const times=['2026-11-21T15:59:59.000Z','2026-11-21T16:00:00.000Z','2026-11-21T17:00:00.000Z','2026-11-22T03:15:00.000Z','2026-11-22T16:00:00.000Z','2026-11-22T16:30:00.000Z','2026-11-22T17:00:00.000Z'];
export const baseCapabilities: GameCapabilities = {scoring:'points',scoreUnit:'points',maxScore:20000,winCondition:'score',duration:true,pageVisits:true,brands:true,city:true,devices:true,cumulative:false,rewardModes:['codes','grab']};
export function seedDomain(clients:Client[], campaigns:Campaign[], brands:Brand[]):DomainState {
  const games:RegisteredGame[]=clients.flatMap(client => [
    {id:`${client.id}-game-puzzle`,clientId:client.id,name:'Puzzle',description:'A score-based starter game. Synthetic activity and editable local configuration.',hostUrl:'',protocol:'play-v1',legacyTemplateId:'puzzle',versions:[{version:'1.0',capabilities:{...structuredClone(baseCapabilities),rewardModes:client.id==='northstar'?[]:['codes','grab']}}]},
    {id:`${client.id}-game-match`,clientId:client.id,name:'Fish & Match',description:'Completion-based play. Score is not applicable; duration and outcomes are available.',hostUrl:'',protocol:'play-v1',legacyTemplateId:'match',versions:['1.0','1.1'].map(version=>({version,capabilities:{...structuredClone(baseCapabilities),scoring:'none',scoreUnit:'',maxScore:null,winCondition:'completion',rewardModes:['codes']}}))},
    {id:`${client.id}-game-threat`,clientId:client.id,name:'Find the Threat',description:'A mission game with a fixed-origin reporting capability.',hostUrl:'',protocol:'play-v1',legacyTemplateId:'threat',versions:[{version:'1.0',capabilities:{...structuredClone(baseCapabilities),winCondition:'mission',cumulative:true,rewardModes:['grab']}}]}
  ] as RegisteredGame[]);
  const rewards:RewardDefinition[]=campaigns.filter(c=>['mega-kombo-jimat','mixue'].includes(c.id)).flatMap(c=>{
    const owned=brands.filter(b=>b.clientId===c.clientId);
    return [1,3,5].map((value,i)=>({id:`${c.id}-reward-${i+1}`,clientId:c.clientId,campaignId:c.id,brandId:owned[i%owned.length].id,name:`Demo ${owned[i%owned.length].name} · RM${value}`,faceValue:value,currency:'MYR',unitCost:i===2?null:value*0.7,fulfillment:c.setup.entry==='order'?'codes':'grab',quantity:12+i*4,mockGrabId:c.setup.entry==='order'?'':`DEMO-GRAB-${i+1}`,scoreMin:null,scoreMax:null} as RewardDefinition));
  });
  const vouchers=rewards.filter(r=>r.fulfillment==='codes').flatMap(r=>Array.from({length:r.quantity},(_,i)=>({id:`${r.id}-code-${i+1}`,clientId:r.clientId,campaignId:r.campaignId,rewardId:r.id,code:`DEMO-${r.id.toUpperCase()}-${String(i+1).padStart(3,'0')}`,startsAt:null,expiresAt:i===r.quantity-1?'2026-11-21T00:00:00.000Z':null,assignedPlayId:null as string|null})));
  const activity:PlaySession[]=campaigns.filter(c=>['mega-kombo-jimat','mixue','find-the-threat','northstar-puzzle'].includes(c.id)).flatMap((c,ci)=>{
    const game=games.find(g=>g.clientId===c.clientId&&g.legacyTemplateId===c.templateId)!;
    const cap=game.versions.find(v=>v.version===c.version)!.capabilities;
    const owned=brands.filter(b=>b.clientId===c.clientId),r=rewards.filter(r=>r.campaignId===c.id);
    return times.map((startedAt,i)=>{
      const outcome=(['dropped','won','lost','rejected','won','won','in_progress'] as const)[i];
      const finished=outcome==='won'||outcome==='lost';
      const brandId=owned[i%owned.length]?.id??c.brandId;
      const reward=outcome==='won'&&i!==5?r.find(x=>x.brandId===brandId):undefined;
      const id=`DEMO-${['KJ','MX','FT','NS'][ci]}-${String(i+1).padStart(3,'0')}`;
      if(reward?.fulfillment==='codes'){const v=vouchers.find(v=>v.rewardId===reward.id&&!v.assignedPlayId&&v.expiresAt===null);if(v)v.assignedPlayId=id;}
      return {id,clientId:c.clientId,campaignId:c.id,gameId:game.id,gameVersion:c.version,brandId:i===0?null:brandId,playerKey:`DEMO-PLAYER-${i%3+1}`,startedAt,finishedAt:finished?new Date(Date.parse(startedAt)+(35+i*8)*1000).toISOString():null,outcome,score:finished&&cap.scoring!=='none'?150+i*73:null,durationSeconds:finished&&cap.duration?35+i*8:null,rewardId:reward?.id??null,award:reward?'awarded':outcome==='won'&&c.setup.reward?'eligible_unissued':'none',delivery:reward?.fulfillment==='grab'?(i===1?'sent':'pending'):'not_applicable',city:i===0?null:c.marketId==='id'?['Jakarta','Bandung'][i%2]:['Kuala Lumpur','Penang','Johor Bahru'][i%3],os:(['Unknown','iOS','Android','Android','iOS','Other','Android'] as const)[i],device:(['Unknown','Mobile','Mobile','Tablet','Mobile','Desktop','Mobile'] as const)[i],cta:ci===3&&i===2,source:'Synthetic demo'} as PlaySession;
    });
  });
  return {schemaVersion:2,games,rewards,vouchers,activity,pageVisits:activity.flatMap((p,i)=>[{id:`${p.id}-visit`,clientId:p.clientId,campaignId:p.campaignId,at:p.startedAt,source:'Synthetic demo' as const},...(i%2===0?[{id:`${p.id}-extra-visit`,clientId:p.clientId,campaignId:p.campaignId,at:p.startedAt,source:'Synthetic demo' as const}]:[])]),playLimits:Object.fromEntries(campaigns.map(c=>[c.id,defaultLimits(c.timezone)])),imports:[]};
}
