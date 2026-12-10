import type {ConnectedRecipe,Row,Kind,ConfirmedPayment} from './connected-recipe.mjs';
export function paymentChoices(payments:readonly ConfirmedPayment[],row:Row|null,selected?:string):{options:ConfirmedPayment[];selected:string};
export function readAfterRefund(recipe:Pick<ConnectedRecipe,'read'>,row:Row,kind:Kind,always?:boolean):Promise<{row:Row;refreshNeeded:boolean}>;
