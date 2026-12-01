export type ReviewSection='campaign'|'brands'|'rewards'|'access';
export interface ReviewField {key:string;section:ReviewSection;brandId?:string;brand:string;label:string;value:string}
export interface ReviewSnapshot {fields:ReviewField[]}
export interface ReviewChange {key:string;section:ReviewSection;brandId?:string;brand:string;label:string;before:string;after:string}
export interface ReviewActor {id:string;name:string}
export interface CampaignRevision {id:string;actor:ReviewActor;at:string;changes:ReviewChange[]}
export interface CampaignDecision {id:string;actor:ReviewActor;at:string;kind:'approved'|'changes_requested';note:string;revisionIds:string[];snapshot:ReviewSnapshot;changes:ReviewChange[]}
export interface CampaignReviewRecord {resultConnectionFormatVersion?:1|2;financialFormatVersion?:1;formatVersion?:2;capabilityFormatVersion?:1;workspaceId:string;campaignId:string;baseline:ReviewSnapshot;observed:ReviewSnapshot;baselineApproved:boolean;legacy:boolean;legacySubmitter?:ReviewActor;cycleStart:number;status:'none'|'pending'|'approved'|'changes_requested';revisions:CampaignRevision[];decisions:CampaignDecision[]}
