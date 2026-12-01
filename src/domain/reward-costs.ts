import type {RewardDefinition,RewardCostChange} from './domain-types.ts';

// A later price never changes the price attached to an earlier award.
export function rewardUnitCostAt(reward:RewardDefinition,at:string):number|null {
 const history=reward.costChanges??[];
 if(!history.length)return reward.unitCost??null;
 let cost=history[0].previousUnitCost;
 for(const change of history){if(Date.parse(change.effectiveAt)>Date.parse(at))break;cost=change.unitCost;}
 return cost;
}
export function appendRewardCost(reward:RewardDefinition,change:RewardCostChange){
 const previous=reward.costChanges?.at(-1);
 if(!Number.isFinite(Date.parse(change.effectiveAt))||previous&&Date.parse(previous.effectiveAt)>Date.parse(change.effectiveAt))throw Error('The new cost must start after the previous price change.');
 (reward.costChanges??=[]).push(change);reward.unitCost=change.unitCost;
}
