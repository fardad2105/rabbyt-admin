// Formats describe messages. They never contain credentials or enable a campaign.
export const resultProviders = [
 {id:'standard',name:'Rabbyt standard',description:'For new integrations when the receiving system accepts Rabbyt’s format.',noRewardReference:'',mode:'preview'},
 {id:'grab',name:'Grab',description:'Use when the receiving system requires the Grab-specific outcome and reward-reference format.',noRewardReference:'TRY_AGAIN',mode:'preview'},
] as const;
export const resultProviderById=(id:string)=>resultProviders.find(p=>p.id===id)??null;
