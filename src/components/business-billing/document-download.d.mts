export function buildDownload(scope:unknown,records:unknown[],ids:string[],read:(id:string)=>Promise<Uint8Array>):Promise<{name:string;blob:Blob}>;
