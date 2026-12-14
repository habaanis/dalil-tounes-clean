export type ClassificationPair=readonly [string,string];
export type ClassificationLabels=Record<number,{fr:string;ar:string}>;
export const ESSENTIAL_CLASSIFICATION_PAIRS:readonly ClassificationPair[];
export const CLASSIFICATION_PAGE_KEYS:readonly string[];
export const CLASSIFICATION_CATEGORY_KEYS:readonly string[];
export function classificationReferenceLabels(pages:unknown,categories:unknown):ClassificationLabels;
export function classificationOptionLabel(pair:ClassificationPair,index:number,labels:ClassificationLabels,ar:boolean):string;
