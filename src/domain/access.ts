import {getCampaignReview,decideCampaignReview} from './campaign-review-domain.ts';
import type { Campaign, Client, State } from './model.ts';

export const permissions = [
  { id: 'workspace.view', name: 'Open workspace', group: 'Workspace', detail: 'Enter this workspace and see campaigns granted to you.' },
  { id: 'workspace.edit', name: 'Edit workspace settings', group: 'Workspace', detail: 'Update the workspace profile and brand directory.' },
  { id: 'connections.manage', name: 'Manage workspace connections', group: 'Workspace', detail: 'Create, check, pause and archive reusable destinations for game results.' },
  { id: 'audit.view', name: 'Read workspace activity log', group: 'Workspace', detail: 'Read local access, settings and approval history.' },
  { id: 'members.manage', name: 'Manage members', group: 'Workspace', detail: 'Prepare invitations, assign access and suspend memberships.' },
  { id: 'roles.manage', name: 'Manage custom roles', group: 'Workspace', detail: 'Create and edit roles within your own permission limits.' },
  { id: 'games.view', name: 'Browse game library', group: 'Workspace', detail: 'Read all registered games in this workspace.' },
  { id: 'games.manage', name: 'Register games and versions', group: 'Workspace', detail: 'Add games and append capability versions.' },
  { id: 'campaign.create', name: 'Create campaigns', group: 'Workspace', detail: 'Create or duplicate a campaign in the workspace.' },
  { id: 'campaign.view', name: 'Open campaign', group: 'Campaigns', detail: 'See the campaign overview and permitted destinations.' },
  { id: 'campaign.settings.view', name: 'Read campaign setup', group: 'Campaigns', detail: 'Read entry rules, game version, limits and saved setup.' },
  { id: 'campaign.edit', name: 'Edit campaign setup', group: 'Campaigns', detail: 'Save setup and limits; archive or restore a campaign.' },
  { id: 'campaign.approve', name: 'Approve changes and reports', group: 'Campaigns', detail: 'Review another member’s changes and save optional approved report snapshots.' },
  { id: 'brands.view', name: 'View participating brands', group: 'Campaigns', detail: 'Open the brands granted to you within a campaign.' },
  { id: 'rewards.view', name: 'View reward inventory', group: 'Rewards', detail: 'See reward definitions, values and current stock.' },
  { id: 'rewards.manage', name: 'Configure rewards', group: 'Rewards', detail: 'Create reward definitions, eligibility tiers and allocations.' },
  { id: 'vouchers.import', name: 'Import voucher codes', group: 'Rewards', detail: 'Validate and apply fictional code stock to an existing reward.' },
  { id: 'budgets.view', name: 'View reward budgets & costs', group: 'Rewards', detail: 'Read scoped budgets, unit costs and financial estimates.' },
  { id: 'budgets.manage', name: 'Manage reward budgets & costs', group: 'Rewards', detail: 'Set optional budgets and unused-pool costs within your campaign or brand scope.' },
  { id: 'ops.view', name: 'Read operational cases', group: 'Operations', detail: 'Inspect internal cases and operational evidence.' },
  { id: 'ops.edit', name: 'Update operational cases', group: 'Operations', detail: 'Save internal notes, tags and assignments.' },
  { id: 'reports.view', name: 'Read internal reports', group: 'Reporting', detail: 'Explore filtered event rows, audience and performance.' },
  { id: 'reports.export', name: 'Export internal reports', group: 'Reporting', detail: 'Download scoped event-level CSV reports.' },
  { id: 'partner.view', name: 'Read report summaries', group: 'Reporting', detail: 'Read current aggregate results and optional approved snapshots, without event records, codes or internal diagnostics.' },
  { id: 'activity.simulate', name: 'Use activity sandbox', group: 'Operations', detail: 'Create synthetic plays. Local demonstration only.' },
] as const;
export type Permission = typeof permissions[number]['id'];
export interface LocalUser { id: string; name: string; email: string; status: 'active'|'suspended'; platformAdmin: boolean }
export interface AccessRole { id: string; workspaceId: string|null; name: string; description: string; builtin: boolean; permissions: Permission[] }
export interface Grant { roleId: string; scope: 'workspace'|'campaign'|'brand'; campaignIds: string[]; brandIds?: string[] }
export interface Membership { id: string; userId: string; workspaceId: string; status: 'pending'|'active'|'suspended'; grants: Grant[] }
export interface AuditEntry { financial?:boolean;brandId?:string; id: number; workspaceId: string; campaignId?: string; actor: string; action: string; target: string; detail: string }
export interface PartnerPayload { client: string; campaign: string; market: string; objective: string; approvedInterval: string; timezone: string; brand: string; metrics: {starts:number;finished:number;wins:number;losses:number;awarded:number;averageScore:number|null;averageDurationSeconds:number|null;simulatedCta:number}; caveats: string[] }
export interface ApprovedReport { workspaceId: string; campaignId: string; brandId?: string; window: {start:string;end:string;zone:'WIB'|'MYT';mode:'interval'|'cumulative'}; revision: number; approvedBy: string; approvedAt?: string; payload: PartnerPayload }
export interface AccessState { version: 1; sessionUserId: string; users: LocalUser[]; roles: AccessRole[]; memberships: Membership[]; audit: AuditEntry[]; profiles: Record<string,{description:string;timezone:'WIB'|'MYT'}>; approvedReports: Record<string,ApprovedReport>; reportSnapshots?: ApprovedReport[] }
export interface Scope { workspaceId?: string; campaignId?: string; brandId?: string }
const workspaceOnly = new Set<Permission>(permissions.filter(p=>p.group==='Workspace').map(p=>p.id));
const dependencies: Partial<Record<Permission,Permission[]>> = {
  'workspace.edit':['workspace.view'], 'connections.manage':['workspace.view'], 'members.manage':['workspace.view'], 'roles.manage':['workspace.view'],
  'games.view':['workspace.view'], 'games.manage':['games.view'], 'campaign.create':['games.view'],
  'campaign.view':['workspace.view'], 'campaign.settings.view':['campaign.view'], 'campaign.edit':['campaign.settings.view'],
  'campaign.approve':['campaign.settings.view','reports.view','partner.view'], 'brands.view':['campaign.view'], 'rewards.view':['brands.view'],
  'budgets.view':['rewards.view'], 'budgets.manage':['budgets.view'], 'rewards.manage':['rewards.view'], 'vouchers.import':['rewards.view'], 'ops.view':['campaign.view'], 'ops.edit':['ops.view'],
  'reports.view':['brands.view'], 'reports.export':['reports.view'], 'partner.view':['brands.view'],
  'activity.simulate':['reports.view','rewards.view'],
};
export function normalizePermissions(input: readonly string[]): Permission[] {
  if (input.some(p=>!permissions.some(x=>x.id===p))) throw Error('Choose only supported permissions.');
  const selected=new Set(input as Permission[]);
  const add=(p:Permission)=>{ selected.add(p); for(const d of dependencies[p]??[]) if(!selected.has(d)) add(d); };
  for(const p of [...selected]) add(p);
  return permissions.map(p=>p.id).filter(p=>selected.has(p));
}
const role=(id:string,name:string,description:string,list:Permission[]):AccessRole=>({id,workspaceId:null,name,description,builtin:true,permissions:normalizePermissions(list)});
export function builtinRoles(): AccessRole[] { return [
  role('workspace-admin','Workspace admin','Manage this workspace, its members, games and every campaign.',permissions.map(p=>p.id)),
  role('ops','Ops','Investigate cases, check stock and import codes. Campaign setup is read-only.',['campaign.settings.view','ops.edit','rewards.view','vouchers.import','reports.export','partner.view']),
  role('campaign-owner','Campaign owner','Prepare campaigns, rewards and budgets, then request approval.',['budgets.manage','campaign.create','campaign.edit','rewards.manage','vouchers.import','reports.export','partner.view']),
  role('approver','Designated approver','Review setup, reward budgets and costs, and approve report snapshots.',['budgets.view','campaign.approve','rewards.view','partner.view']),
  role('partner','Report viewer','Read current summaries and approved snapshots for assigned campaigns or brands. No event records, codes, edits or exports.',['partner.view']),
  role('brand-manager','Brand manager','Manage reward stock, budgets, costs and reporting within your assigned brands.',['budgets.manage','rewards.manage','vouchers.import','reports.export','partner.view']),
  role('brand-viewer','Brand viewer','Read your brands’ stock and internal analytics without making changes.',['rewards.view','reports.view','partner.view']),
  role('analyst','Report analyst','Explore internal performance and export data. No configuration changes.',['reports.export']),
]; }
export function seedAccess(clients:Client[],campaigns:Campaign[]):AccessState {
  const users:LocalUser[]=[
    {id:'local-admin',name:'Rabbyt administrator',email:'admin@example.test',status:'active',platformAdmin:true},
    {id:'demo-alex',name:'Alex Morgan',email:'alex@example.test',status:'active',platformAdmin:false},
    {id:'demo-sam',name:'Sam Lee',email:'sam@example.test',status:'active',platformAdmin:false},
    {id:'demo-maya',name:'Maya Tan',email:'maya@example.test',status:'active',platformAdmin:false},
    {id:'demo-jules',name:'Jules Lim',email:'jules@example.test',status:'active',platformAdmin:false},
    {id:'demo-taylor',name:'Taylor Park',email:'taylor@example.test',status:'active',platformAdmin:false},
  ];
  const memberships:Membership[]=clients.map(c=>({id:'member-'+c.id+'-alex',userId:'demo-alex',workspaceId:c.id,status:'active',grants:[{roleId:'workspace-admin',scope:'workspace',campaignIds:[]}]}));
  const first=clients[0];if(first){ const ids=campaigns.filter(c=>c.clientId===first.id).slice(0,2).map(c=>c.id);
    for(const [userId,roleId,scope,campaignIds] of [
      ['demo-sam','ops','campaign',ids], ['demo-maya','campaign-owner','workspace',[]],
      ['demo-jules','approver','workspace',[]], ['demo-taylor','partner','campaign',ids.slice(0,1)],
    ] as [string,string,'workspace'|'campaign',string[]][]){if(scope==='campaign'&&!campaignIds.length)continue;memberships.push({id:'member-'+userId,userId,workspaceId:first.id,status:'active',grants:[{roleId,scope,campaignIds}]});}
  }
  return {version:1,sessionUserId:'local-admin',users,roles:builtinRoles(),memberships,audit:[],profiles:Object.fromEntries(clients.map(c=>[c.id,{description:'',timezone:campaigns.find(p=>p.clientId===c.id)?.timezone??'MYT'}])),approvedReports:{}};
}
export function currentUser(s:State):LocalUser|undefined { return s.access?.users.find(u=>u.id===s.access.sessionUserId&&u.status==='active'); }
export function isPlatformAdmin(s:State) { return !!currentUser(s)?.platformAdmin; }
export function roleFor(s:State,id:string,workspaceId=s.activeClient) { return s.access.roles.find(r=>r.id===id&&(r.workspaceId===null||r.workspaceId===workspaceId)); }
export const brandPermissions = new Set<Permission>(['campaign.view','brands.view','rewards.view','rewards.manage','budgets.view','budgets.manage','vouchers.import','reports.view','reports.export','partner.view']);
export function participatingBrandIds(s:State,campaignId:string):string[]{const c=s.campaigns.find(c=>c.id===campaignId);if(!c||c.deletedAt)return [];return [...new Set(c.brandIds??[c.brandId])].filter(id=>s.brands.some(b=>b.id===id&&b.clientId===c.clientId));}
export function can(s:State,permission:Permission,scope:Scope={},userId=s.access?.sessionUserId):boolean {
  const workspaceId=scope.workspaceId??s.activeClient,user=s.access?.users.find(u=>u.id===userId&&u.status==='active');
  if(!permissions.some(p=>p.id===permission)||!user||!s.clients.some(c=>c.id===workspaceId))return false;
  if(scope.campaignId&&!s.campaigns.some(c=>c.id===scope.campaignId&&c.clientId===workspaceId&&!c.deletedAt))return false;
  if(scope.brandId&&(!scope.campaignId||!s.brands.some(b=>b.id===scope.brandId&&b.clientId===workspaceId)))return false;
  if(user.platformAdmin)return true;
  return s.access.memberships.filter(m=>m.userId===user.id&&m.workspaceId===workspaceId&&m.status==='active').some(m=>m.grants.some(g=>{
    const r=roleFor(s,g.roleId,workspaceId);if(!r?.permissions.includes(permission))return false;
    if(g.scope==='workspace')return true;
    const ids=g.campaignIds.filter(id=>s.campaigns.some(c=>c.id===id&&c.clientId===workspaceId&&(!c.deletedAt||permission==='workspace.view'&&r.permissions.includes('campaign.edit'))));
    if(g.scope==='campaign'){if(permission==='workspace.view')return ids.length>0;return !workspaceOnly.has(permission)&&!!scope.campaignId&&ids.includes(scope.campaignId);}
    if(g.scope!=='brand'||ids.length!==1)return false;
    const valid=(g.brandIds??[]).filter(id=>participatingBrandIds(s,ids[0]).includes(id));
    if(!valid.length)return false;
    if(permission==='workspace.view')return true;
    if(!scope.campaignId||scope.campaignId!==ids[0])return false;
    if(permission==='campaign.view')return true;
    return brandPermissions.has(permission)&&!!scope.brandId&&valid.includes(scope.brandId);
  }));
}
export function canInCampaign(s:State,p:Permission,campaignId:string,userId=s.access.sessionUserId){return can(s,p,{campaignId},userId)||participatingBrandIds(s,campaignId).some(brandId=>can(s,p,{campaignId,brandId},userId));}
export function canAny(s:State,p:Permission,workspaceId=s.activeClient){return can(s,p,{workspaceId})||s.campaigns.some(c=>c.clientId===workspaceId&&(can(s,p,{workspaceId,campaignId:c.id})||participatingBrandIds(s,c.id).some(brandId=>can(s,p,{workspaceId,campaignId:c.id,brandId}))));}
export function visibleBrandIds(s:State,campaignId:string,p:Permission='brands.view'){return participatingBrandIds(s,campaignId).filter(brandId=>can(s,p,{campaignId,brandId}));}
export function reportScopeKey(campaignId:string,brandId=''){return brandId?campaignId+'::brand::'+brandId:campaignId;}
export function brandOnly(s:State,campaignId:string){return !can(s,'brands.view',{campaignId})&&canInCampaign(s,'brands.view',campaignId);}
export function requirePermission(s:State,p:Permission,scope:Scope={}) { if(!can(s,p,scope))throw Error('Access denied. Your membership does not allow '+(permissions.find(x=>x.id===p)?.name.toLowerCase()??p)+' in this scope.'); }
export function visibleWorkspaces(s:State) { return s.clients.filter(c=>can(s,'workspace.view',{workspaceId:c.id})); }
export function visibleCampaigns(s:State) { return s.campaigns.filter(c=>c.clientId===s.activeClient&&can(s,'campaign.view',{campaignId:c.id})); }
export function isPartnerOnly(s:State,c?:Campaign){return (c?canInCampaign(s,'partner.view',c.id):canAny(s,'partner.view'))&&!(c?(['reports.view','campaign.settings.view','ops.view','rewards.view'] as Permission[]).some(p=>canInCampaign(s,p,c.id)):canAny(s,'reports.view')||canAny(s,'campaign.settings.view')||canAny(s,'ops.view')||canAny(s,'rewards.view'));}
export function accessLabel(s:State,campaignId?:string,userId=s.access.sessionUserId) { const u=s.access.users.find(u=>u.id===userId);if(u?.platformAdmin)return 'Rabbyt Super Admin';return [...new Set(s.access.memberships.filter(m=>m.userId===userId&&m.workspaceId===s.activeClient&&m.status==='active').flatMap(m=>m.grants.filter(g=>!campaignId||g.scope==='workspace'||g.campaignIds.includes(campaignId)).map(g=>roleFor(s,g.roleId)?.name??'Unavailable role')))].join(' + ')||'No active membership'; }
export function audit(s:State,action:string,target:string,detail:string,campaignId?:string) { s.access.audit.push({id:s.nextId++,workspaceId:s.activeClient,campaignId,actor:currentUser(s)?.name??'Unknown member',action,target,detail}); }
function assertAdminRemains(s:State,memberships:Membership[],roles=s.access.roles) { const w=s.activeClient;const admin=memberships.some(m=>m.workspaceId===w&&m.status==='active'&&s.access.users.some(u=>u.id===m.userId&&u.status==='active')&&m.grants.some(g=>g.scope==='workspace'&&roles.some(r=>r.id===g.roleId&&(r.workspaceId===null||r.workspaceId===w)&&(['workspace.edit','members.manage','roles.manage'] as Permission[]).every(p=>r.permissions.includes(p)))));if(!admin)throw Error('Keep at least one active Workspace admin. Assign a replacement before changing this access.'); }
function checkedGrants(s:State,grants:Grant[]):Grant[]{
 if(!grants.length||grants.length>20)throw Error('Add between 1 and 20 access assignments.');
 return grants.map(g=>{const r=roleFor(s,g.roleId);if(!r)throw Error('Choose a role from this workspace.');
  if(!['workspace','campaign','brand'].includes(g.scope))throw Error('Choose workspace, campaign or brand access.');
  if(g.scope!=='workspace'&&r.permissions.some(p=>['workspace.edit','members.manage','roles.manage','connections.manage'].includes(p)))throw Error('Administrative roles require workspace-wide access.');
  const effective=g.scope==='brand'?r.permissions.filter(p=>brandPermissions.has(p)||p==='workspace.view'):r.permissions;
  if(g.scope==='brand'&&!effective.some(p=>p!=='workspace.view'&&p!=='campaign.view'))throw Error('Choose a role with brand reporting or reward permissions.');
  if(effective.some(p=>!can(s,p)))throw Error('You can only grant permissions you hold across this workspace.');
  const ids=[...new Set(g.campaignIds)];if(g.scope!=='workspace'&&(!ids.length||ids.some(id=>!s.campaigns.some(c=>c.id===id&&c.clientId===s.activeClient&&!c.deletedAt))))throw Error('Select a campaign belonging to this workspace.');
  if(g.scope==='brand'){const brands=[...new Set(g.brandIds??[])];if(ids.length!==1||!brands.length||brands.some(id=>!participatingBrandIds(s,ids[0]).includes(id)))throw Error('Select one campaign and at least one of its participating brands.');return {roleId:r.id,scope:g.scope,campaignIds:ids,brandIds:brands};}
  return {roleId:r.id,scope:g.scope,campaignIds:g.scope==='workspace'?[]:ids};
 });
}
export function grantDescription(s:State,g:Grant){return g.scope==='workspace'?'Entire workspace · current and future campaigns':g.scope==='brand'?`${s.campaigns.find(c=>c.id===g.campaignIds[0])?.title??'Unavailable campaign'} / ${(g.brandIds??[]).map(id=>s.brands.find(b=>b.id===id)?.name??'Unavailable brand').join(', ')}`:g.campaignIds.map(id=>s.campaigns.find(c=>c.id===id)?.title??'Unavailable campaign').join(', ');}
export function replaceCampaignBrandGrants(s:State,membershipId:string,campaignId:string,affectedBrandIds:string[],desired:Grant[]) {
 requirePermission(s,'members.manage');const m=s.access.memberships.find(m=>m.id===membershipId&&m.workspaceId===s.activeClient);
 if(!m||!s.campaigns.some(c=>c.id===campaignId&&c.clientId===s.activeClient))throw Error('Member and campaign must belong to this workspace.');
 const affected=new Set(affectedBrandIds),participants=new Set(participatingBrandIds(s,campaignId));
 const prepared=desired.map(g=>{
  const r=roleFor(s,g.roleId),ids=[...new Set(g.brandIds??[])];
  if(g.scope!=='brand'||g.campaignIds.length!==1||g.campaignIds[0]!==campaignId||!ids.length||ids.some(id=>!affected.has(id)||!participants.has(id)))throw Error('Choose exact participating brand assignments within this campaign.');
  if(!r||r.permissions.some(p=>['workspace.edit','members.manage','roles.manage','connections.manage'].includes(p)))throw Error('Choose a non-administrative brand role.');
  const added=ids.filter(id=>!m.grants.some(old=>old.scope==='brand'&&old.roleId===g.roleId&&old.campaignIds.length===1&&old.campaignIds[0]===campaignId&&old.brandIds?.includes(id)));
  if(added.length)checkedGrants(s,[{roleId:g.roleId,scope:'brand',campaignIds:[campaignId],brandIds:added}]);
  return {roleId:g.roleId,scope:'brand' as const,campaignIds:[campaignId],brandIds:ids};
 });
 const retained=m.grants.flatMap(g=>{
  if(g.scope!=='brand'||g.campaignIds.length!==1||g.campaignIds[0]!==campaignId)return [structuredClone(g)];
  const ids=(g.brandIds??[]).filter(id=>!affected.has(id));return ids.length?[{...structuredClone(g),brandIds:ids}]:[];
 });
 const grants=[...retained,...prepared];if(grants.length>20)throw Error('Use no more than 20 role assignments. Combine brands with the same role.');
 assertAdminRemains(s,s.access.memberships.map(old=>old.id===m.id?{...old,grants}:old));m.grants=grants;
 audit(s,'Campaign brand access updated',s.access.users.find(u=>u.id===m.userId)?.name??'Member',prepared.length?'Exact brand assignments saved; other campaign and workspace grants retained.':'Selected brand assignments removed; membership and unrelated access retained.',campaignId);return m;
}
export function saveMember(s:State,input:{membershipId?:string;name:string;email:string;grants:Grant[]}) {
  requirePermission(s,'members.manage');const name=input.name.trim(),email=input.email.trim().toLowerCase();if(!name||name.length>80||!/^\S+@\S+\.\S+$/.test(email)||email.length>254)throw Error('Enter a display name and a valid email address.');
  const existing=input.membershipId?s.access.memberships.find(m=>m.id===input.membershipId&&m.workspaceId===s.activeClient):undefined;if(input.membershipId&&!existing)throw Error('Membership not found in this workspace.');
  const grants=checkedGrants(s,input.grants),user=existing?s.access.users.find(u=>u.id===existing.userId):s.access.users.find(u=>u.email.toLowerCase()===email);
  if(user?.platformAdmin)throw Error('Platform administrators are managed separately from workspace membership.');
  if(existing&&user?.email!==email)throw Error('A member’s account email cannot be changed here.');
  if(!existing&&user&&s.access.memberships.some(m=>m.userId===user.id&&m.workspaceId===s.activeClient))throw Error('This email already has a membership here. Edit or restore that membership.');
  const candidate:Membership={id:existing?.id??'member-'+s.nextId,userId:user?.id??'user-'+(s.nextId+1),workspaceId:s.activeClient,status:existing?.status??'pending',grants};
  const members=s.access.memberships.map(m=>m.id===candidate.id?candidate:m);if(!existing)members.push(candidate);assertAdminRemains(s,members);
  if(existing?.userId===s.access.sessionUserId&&(!grants.some(g=>g.scope==='workspace'&&roleFor(s,g.roleId)?.permissions.includes('members.manage'))||!grants.some(g=>g.scope==='workspace'&&roleFor(s,g.roleId)?.permissions.includes('roles.manage'))))throw Error('Ask another administrator to reduce your own administrative access.');
  if(!user){s.access.users.push({id:candidate.userId,name,email,status:'active',platformAdmin:false});s.nextId+=2;}else if(existing){/* Account names are global; workspace access editing does not rename another account. */}else s.nextId++;
  if(existing)Object.assign(existing,candidate);else s.access.memberships.push(candidate);
  audit(s,existing?'Member access updated':'Local invitation prepared',name,grants.map(g=>`${roleFor(s,g.roleId)!.name}: ${grantDescription(s,g)}`).join(' · '));return existing??candidate;
}
export function setMemberStatus(s:State,id:string,status:Membership['status']) { requirePermission(s,'members.manage');if(!['active','pending','suspended'].includes(status))throw Error('Choose a valid membership status.');const m=s.access.memberships.find(m=>m.id===id&&m.workspaceId===s.activeClient);if(!m)throw Error('Membership not found in this workspace.');if(m.userId===s.access.sessionUserId&&status!=='active')throw Error('You cannot suspend your own active membership.');checkedGrants(s,m.grants);const candidate={...m,status};assertAdminRemains(s,s.access.memberships.map(x=>x.id===id?candidate:x));m.status=status;audit(s,status==='active'?'Membership activated locally':status==='suspended'?'Membership suspended':'Invitation prepared',s.access.users.find(u=>u.id===m.userId)!.name,'Access status: '+status); }
export function saveRole(s:State,input:{id?:string;name:string;description:string;permissions:string[]}) { requirePermission(s,'roles.manage');const name=input.name.trim();if(!name||name.length>60)throw Error('Enter a role name of 1–60 characters.');const old=input.id?s.access.roles.find(r=>r.id===input.id&&r.workspaceId===s.activeClient&&!r.builtin):undefined;if(input.id&&!old)throw Error('Built-in roles are fixed. Create a custom role instead.');if(s.access.roles.some(r=>r.id!==old?.id&&(r.workspaceId===null||r.workspaceId===s.activeClient)&&r.name.toLowerCase()===name.toLowerCase()))throw Error('This role name is already in use.');const selected=normalizePermissions(input.permissions);if(!selected.length)throw Error('Select at least one permission.');if(selected.some(p=>!can(s,p)))throw Error('A custom role cannot include permissions you do not hold across this workspace.');const r:AccessRole={id:old?.id??'role-'+s.nextId,workspaceId:s.activeClient,name,description:input.description.trim().slice(0,240),builtin:false,permissions:selected};assertAdminRemains(s,s.access.memberships,s.access.roles.map(x=>x.id===r.id?r:x));if(old&&s.access.memberships.some(m=>m.userId===s.access.sessionUserId&&m.workspaceId===s.activeClient&&m.status==='active'&&m.grants.some(g=>g.roleId===old.id))&&(['members.manage','roles.manage'] as Permission[]).some(p=>old.permissions.includes(p)&&!selected.includes(p)))throw Error('Ask another administrator to reduce your own administrative role.');if(old)Object.assign(old,r);else{s.nextId++;s.access.roles.push(r);}audit(s,old?'Custom role updated':'Custom role created',name,selected.length+' permissions, with required read permissions included.');return r; }
export function createWorkspace(s:State,name:string,accent:string) { if(!isPlatformAdmin(s))throw Error('Only a Rabbyt Super Admin can create workspaces.');name=name.trim();if(!name||name.length>80)throw Error('Enter a workspace name of 1–80 characters.');if(s.clients.some(c=>c.name.toLowerCase()===name.toLowerCase()))throw Error('A workspace with this name already exists.');if(!/^#[0-9a-f]{6}$/i.test(accent))throw Error('Choose a valid workspace accent.');const id='client-'+s.nextId++;s.clients.push({id,name,accent});s.brands.push({id:id+'-brand',clientId:id,name:name+' owned brand'});s.partners.push({id:id+'-partner',clientId:id,name:name+' simulated partner'});s.access.profiles[id]={description:'',timezone:'MYT'};s.access.memberships.push({id:'member-'+s.nextId++,userId:s.access.sessionUserId,workspaceId:id,status:'active',grants:[{roleId:'workspace-admin',scope:'workspace',campaignIds:[]}]});s.activeClient=id;audit(s,'Workspace created',name,'Add members and register a game to get started.');return id; }
export function saveWorkspace(s:State,input:{name:string;accent:string;description:string;timezone:string}) {requirePermission(s,'workspace.edit');const c=s.clients.find(c=>c.id===s.activeClient)!;const name=input.name.trim();if(!name||name.length>80||s.clients.some(x=>x.id!==c.id&&x.name.toLowerCase()===name.toLowerCase()))throw Error('Use a unique workspace name of 1–80 characters.');if(!/^#[0-9a-f]{6}$/i.test(input.accent)||!['MYT','WIB'].includes(input.timezone))throw Error('Choose a valid accent and default timezone.');c.name=name;c.accent=input.accent;s.access.profiles[c.id]={description:input.description.trim().slice(0,280),timezone:input.timezone as 'MYT'|'WIB'};audit(s,'Workspace settings saved',name,'Default timezone applies to new campaigns; existing campaigns retain their timezone.');}
export function approveCampaign(s:State,id:string) {requirePermission(s,'campaign.approve',{campaignId:id});if(s.drafts[id]?.submittedBy===s.access.sessionUserId)throw Error('A different member must review your changes.');decideCampaignReview(s,id,'approved','',getCampaignReview(s,id).token);}
export function setCampaignArchived(s:State,id:string,archived:boolean) {requirePermission(s,'campaign.edit',{campaignId:id});const c=s.campaigns.find(c=>c.id===id&&c.clientId===s.activeClient&&!c.deletedAt)!;c.archived=archived;audit(s,archived?'Campaign archived':'Campaign restored',c.title,archived?'Hidden from the active campaign list. Activity and access are retained.':'Returned to the campaign list.',id);}
export function switchPreviewUser(s:State,id:string) {if(!s.access.users.some(u=>u.id===id&&u.status==='active'))throw Error('Choose an active local account.');s.access.sessionUserId=id;const workspaces=visibleWorkspaces(s);if(!workspaces.some(c=>c.id===s.activeClient))s.activeClient=workspaces[0]?.id??'';}

export function migrateBrandAccess(s:State){s.access.approvedReports??={};s.access.reportSnapshots??=[];for(const report of Object.values(s.access.approvedReports)){if(!s.access.reportSnapshots.some(x=>x.workspaceId===report.workspaceId&&x.campaignId===report.campaignId&&(x.brandId??'')===(report.brandId??'')&&x.revision===report.revision))s.access.reportSnapshots.push(structuredClone(report));}for(const r of s.access.roles.filter(r=>!r.builtin))r.permissions=normalizePermissions(r.permissions.filter(p=>permissions.some(x=>x.id===p)));const defaults=builtinRoles();for(const r of defaults){const old=s.access.roles.find(x=>x.id===r.id&&x.builtin&&x.workspaceId===null);if(old){old.permissions=structuredClone(r.permissions);old.description=r.description;old.name=r.name;}else s.access.roles.push(structuredClone(r));}return s;}
