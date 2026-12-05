// This private trial is never enabled on any public or national-app host.
export const opportunityTrialHost = 'dalil-tounes-clean-git-preview-opport-e6040c-haba-anis-projects.vercel.app';
export const opportunityTrialScope = '36f84b99-2c37-47d1-91ba-4c35cda8c1af';
export const opportunityTrialPath = '/'+opportunityTrialScope+'/compte';
export function matchesOpportunityTrial(host:string,path:string,trialFlag:unknown,pushFlag:unknown):boolean {
 return trialFlag==='true' && pushFlag==='true' && host===opportunityTrialHost && path===opportunityTrialPath;
}
export function isOpportunityTrialRoute(host:string,path:string):boolean {
 return matchesOpportunityTrial(host,path,import.meta.env.VITE_BUSINESS_OPPORTUNITIES_PUSH_TRIAL,import.meta.env.VITE_BUSINESS_OPPORTUNITIES_PUSH_PILOT);
}
