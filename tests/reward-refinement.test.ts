import test from 'node:test';
import assert from 'node:assert/strict';
import {seedState,defaultWindow} from '../src/domain/model.ts';
import {rewardMoneyFromInput,rewardValueFromInput} from '../src/domain/reward-values.ts';
import {rewardValueFields} from '../src/domain/reward-value-fields.ts';
import {rewardReport} from '../src/domain/reward-reporting.ts';
import {getCampaignEditPlan,commitCampaignEdit} from '../src/domain/campaign-edit-domain.ts';
import {initializeCampaignReviews,captureCampaignReviews,getCampaignReview} from '../src/domain/campaign-review-domain.ts';
import {rewardUnitCostAt} from '../src/domain/reward-costs.ts';
import {inventoryInstant} from '../src/domain/domain.ts';

test('shared values require a voucher denomination, allow undeclared product value and keep points separate',()=>{
 assert.throws(()=>rewardValueFromInput('voucher',''),/voucher value/);
 assert.equal(rewardValueFromInput('voucher','5.10'),5.1);
 for(const kind of ['product','experience','digital','custom'] as const)assert.equal(rewardValueFromInput(kind,''),0);
 assert.equal(rewardValueFromInput('points','999'),0);
 assert.equal(rewardMoneyFromInput(''),null);assert.equal(rewardMoneyFromInput('0'),0);
 for(const invalid of ['-1','Infinity','1.234','1e2','9007199254740992'])assert.throws(()=>rewardValueFromInput('voucher',invalid));
});
test('shared money fields make non-voucher cash value optional and obey financial access in both editors',()=>{
 const p={kind:'voucher' as const,faceValue:'',currency:'MYR',unitCost:'',readCost:true,editCost:true};
 for(const prefix of ['', 'pool-new-']){
  const voucher=rewardValueFields({...p,prefix});assert.match(voucher,new RegExp('name="'+prefix+'faceValue"[^>]*required'));assert.match(voucher,/Cost per award/);
  const product=rewardValueFields({...p,prefix,kind:'product'});assert.match(product,/Estimated cash value · optional/);assert.doesNotMatch(product,new RegExp('name="'+prefix+'faceValue"[^>]*required'));
  const points=rewardValueFields({...p,prefix,kind:'points',pointsValue:'100'});assert.doesNotMatch(points,/name="[^"]*faceValue"/);assert.match(points,/Points per award/);
  const restricted=rewardValueFields({...p,prefix,readCost:false,editCost:false});assert.doesNotMatch(restricted,/unitCost|Cost per award/);
  assert.match(rewardValueFields({...p,prefix,editCost:false}),/name="[^"]*unitCost"[^>]*readonly/);
 }
});
test('campaign editing prices future awards and records effective time without repricing earlier awards',()=>{
 const s=seedState(),cid='mega-kombo-jimat',bid='rh-demo-food',w=defaultWindow('MYT');initializeCampaignReviews(s);const before=rewardReport(s,cid,w,bid),p=getCampaignEditPlan(s,cid),pool=p.brands.find(b=>b.brandId===bid)!.pools[0],r=s.rewards.find(r=>r.id===pool.rewardId)!;
 assert.ok(before.awardCount>0);pool.unitCost='9';commitCampaignEdit(s,p);captureCampaignReviews(s);
 const after=rewardReport(s,cid,w,bid),saved=s.rewards.find(x=>x.id===r.id)!;assert.equal(saved.unitCost,9);assert.equal(saved.costChanges?.length,1);assert.equal(rewardUnitCostAt(saved,inventoryInstant),r.unitCost);assert.equal(after.rows[0].knownCost,before.rows[0].knownCost);assert.equal(after.rows[0].missingCostAwards,before.rows[0].missingCostAwards);
 assert.ok(getCampaignReview(s,cid).changes.some(f=>f.key==='reward:'+r.id+':costEffectiveAt'));
});
