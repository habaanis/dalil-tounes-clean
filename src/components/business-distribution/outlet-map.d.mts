export type PublicPoint={name:string;address:string;latitude:number;longitude:number};
export type MapUrls={frame:string;link:string};
export function mapProjection(value:unknown):PublicPoint|null;
export function matchesPublicPoint(before:unknown,after:unknown):boolean;
export function publicMapUrls(value:unknown):MapUrls|null;
export function freshPublicMap(options:{point:unknown;load:()=>Promise<unknown>;eligible?:()=>boolean}):Promise<MapUrls|null>;
