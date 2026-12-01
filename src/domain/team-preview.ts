import demo from './team-demo.json' with {type:'json'};
import {loadState} from './model.ts';
import type {State} from './model.ts';

export const teamPreviewStorageKey='rabbyt-super-admin-team-preview:v1';
const seedJson=JSON.stringify(demo);
export function freshTeamPreview():State{return loadState({getItem:()=>seedJson});}
export function loadTeamPreview(storage:Pick<Storage,'getItem'>):State{
 try{
  const raw=storage.getItem(teamPreviewStorageKey);
  if(raw){const saved=JSON.parse(raw);if(saved&&Array.isArray(saved.clients)&&Array.isArray(saved.campaigns)&&Array.isArray(saved.brands)&&Array.isArray(saved.partners)&&saved.drafts&&saved.caseEdits&&Number.isInteger(saved.nextId))return loadState({getItem:()=>raw});}
 }catch{/* A missing or damaged local save restores the published demo. */}
 return freshTeamPreview();
}
export function resetTeamPreview(storage:Pick<Storage,'removeItem'>):State{storage.removeItem(teamPreviewStorageKey);return freshTeamPreview();}
