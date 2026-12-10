export const maxHistory:number;
export function projectPaymentHistory(row:unknown,events:unknown):readonly {id:string;amountMinor:number;remainingMinor:number}[];
export function verifyPaymentHistory(row:unknown,history:unknown):readonly {id:string;amountMinor:number;remainingMinor:number}[];
