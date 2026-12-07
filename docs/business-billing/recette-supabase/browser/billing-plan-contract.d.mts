import type {RecipeOrder,RecipeInvoicePlan} from './share-recipe-client.mjs';
export function planId(value:unknown):value is string;
export function planRevision(value:unknown):value is number;
export function validDeposits(value:unknown):value is number[];
export function calculateAllocation(netMinor:number,depositsMinor:number[]):{netMinor:number;allocatedMinor:number;balanceMinor:number};
export function decimalDeposit(value:string,currency:'EUR'|'TND'):number;
export function validatePlan(plan:unknown,order:RecipeOrder,expected?:{expectedPlanRevision:number;operationId:string;depositsMinor:number[]}):plan is RecipeInvoicePlan;
