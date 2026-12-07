import type {Identity,Access} from './distributionAccess';
export type ToolTarget='contacts'|'agenda'|'communications';
export type ToolDestinations=Partial<Record<ToolTarget,()=>void|Promise<void>>>;
export type CurrentTools={identity:Identity;destinations:ToolDestinations};
export const distributionTargets:readonly ToolTarget[];
export function openDistributionTool(input:{identity:Identity;target:ToolTarget;verify:()=>Promise<Access>;getCurrent:()=>CurrentTools|null}):Promise<'opened'|'denied'|'unavailable'>;
