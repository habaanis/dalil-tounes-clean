export function exportPaymentRows(brand:'fr'|'tn',contactId:string,rows:readonly unknown[],format?:'csv'|'pdf'|'xml',locale?:'fr'|'en'|'ar'):Promise<{name:string;blob:Blob}>;
