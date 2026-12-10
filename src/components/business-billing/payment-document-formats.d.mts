export function checkedSummary(brand:'fr'|'tn',contactId:string,row:unknown):unknown;
export function renderSummaryXml(brand:'fr'|'tn',contactId:string,row:unknown):Uint8Array;
export function renderSummaryPdf(brand:'fr'|'tn',contactId:string,row:unknown,locale?:'fr'|'en'|'ar'):Uint8Array;
export function renderHostedSummaryPdf(brand:'fr'|'tn',scopeId:string,contactId:string,invoiceId:string,summary:unknown,locale?:'fr'|'en'|'ar'):Uint8Array;
