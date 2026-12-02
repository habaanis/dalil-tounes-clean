import { parseContactCsv, guessContactColumns, prepareContactImport, makeContactVCard } from '../src/lib/businessConnectTransfer.mjs';
function runTransferTests() {
  let count=0;
  const check=(condition,label)=>{if(!condition)throw Error('Test failed: '+label);count++;};
  let d=parseContactCsv('\uFEFF"Nom et prénom";"Entreprise";"Téléphone";"E-mail";"Notes privées"\r\n"Élodie, A.";"Atelier ""Démo""";"\'+33 6 00 00 00 01";"a@example.test";"note\r\nsuite"\r\n');
  check(d.delimiter===';'&&d.rows[0][1]==='Atelier "Démo"'&&d.rows[0][4]==='note\r\nsuite','French quoted CSV, BOM, multiline');
  let m=guessContactColumns(d.headers);
  let rows=prepareContactImport(d,m,[]);
  check(rows[0].status==='valid'&&rows[0].draft.phone==='+33 6 00 00 00 01'&&rows[0].draft.name==='Élodie, A.','mapping and safe phone');
  d=parseContactCsv('First Name,Last Name,Organization Name,Phone 1 - Value,E-mail 1 - Value\nAlice,Demo,Firm,+216 20 000 001,alice@example.test\nBob,Demo,Firm,+21620000001,bob@example.test\nCharlie,Demo,Firm,,ALICE@example.test\n');
  rows=prepareContactImport(d,guessContactColumns(d.headers),[]);
  check(rows[0].draft.name==='Alice Demo'&&rows[0].draft.company==='Firm'&&rows[0].status==='valid','English column names');
  check(rows[1].status==='duplicate'&&rows[2].status==='duplicate','duplicate within file');
  check(prepareContactImport(d,guessContactColumns(d.headers),[{phone:'00216 20 000 001',email:''}])[0].status==='duplicate','duplicate existing contact');
  d=parseContactCsv('الاسم واللقب\tالهاتف\tالبريد الإلكتروني\nعميل تجريبي\t20000000\tar@example.test');
  check(prepareContactImport(d,guessContactColumns(d.headers),[])[0].status==='valid','Arabic tab-separated mapping');
  d=parseContactCsv('Nom;Email;Téléphone;Prochaine relance\nTest;wrong;123456;\nTest2;;abc;\nTest3;x@example.test;;2026-02-31\nTest4;y@example.test\n;z@example.test;;\nTest5;;;\n');
  rows=prepareContactImport(d,guessContactColumns(d.headers),[]);
  check(rows.every(x=>x.status==='invalid'),'invalid email, phone, dates, width and required values');
  check(rows.map(x=>x.reason).join(',')==='email,phone,date,columns,required,required','specific invalid reasons');
  let rejected=false;try{parseContactCsv('Name,Email\n"broken,a@example.test');}catch{rejected=true;}
  check(rejected,'malformed quoted CSV rejected');
  rejected=false;try{parseContactCsv('Name,Email\n');}catch{rejected=true;}
  check(rejected,'header only rejected');
  rejected=false;try{parseContactCsv('Name,Email\n'+Array(5001).fill('X,a@example.test').join('\n'));}catch{rejected=true;}
  check(rejected,'row count cap');
  d=parseContactCsv('X,Y\nDemo,x@example.test');
  m=guessContactColumns(d.headers);m.name=0;m.email=1;
  check(prepareContactImport(d,m,[],'prospect')[0].draft.kind==='prospect','manual mapping and default category');
  d=parseContactCsv('Nom;E-mail;Type de contact;Notes privées;Prochaine relance\nDemo;x@example.test;Partenaire;Test;2026-12-03');
  rows=prepareContactImport(d,guessContactColumns(d.headers),[]);
  check(rows[0].draft.kind==='partner'&&rows[0].draft.note==='Test'&&rows[0].draft.followUp==='2026-12-03','Business Connect CSV round trip');
  const v=makeContactVCard([{name:'Test, A;\nBEGIN:VCARD',company:'Atelier\\Démo',phone:'+21620000000',email:'x@example.test',note:'SECRET',followUp:'2026-12-03'}]);
  check(v.includes('VERSION:3.0\r\n')&&v.includes('FN:Test\\, A\\;\\nBEGIN:VCARD\r\n'),'vCard escaping');
  check(!v.includes('SECRET')&&!v.includes('2026-12-03')&&v.split('\r\n').filter(l=>l==='BEGIN:VCARD').length===1,'vCard privacy and injection');
  check(makeContactVCard([{name:'é'.repeat(100)}]).split('\r\n').filter(Boolean).every(l=>Array.from(l).reduce((n,c)=>n+(c.codePointAt(0)<=127?1:c.codePointAt(0)<=2047?2:c.codePointAt(0)<=65535?3:4),0)<=75),'UTF-8 vCard folding');
  return count;
}
console.log('Business Connect transfer: '+runTransferTests()+' checks passed');
