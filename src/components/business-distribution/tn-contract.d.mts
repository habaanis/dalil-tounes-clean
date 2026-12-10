import type {Identity} from './distributionAccess';
export function isTunisiaIdentity(v:unknown):v is Identity & {market:'TN'};
export function parseDecimalMinor(raw:unknown,scale?:100|1000):number;
