// Shared Business Connect transfer helpers. Pure functions; no storage or network access.
function headerKey(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '');
}

function headerField(value) {
  const h = headerKey(value);
  const aliases = {
    name: ['name','fullname','nomprenom','nometprenom','nomcomplet','displayname','formattedname','الاسم الكامل','الاسم واللقب'].map(headerKey),
    first: ['firstname','givenname','prenom','first','الاسم'].map(headerKey),
    last: ['lastname','familyname','surname','nom','nomdefamille','last','اللقب'].map(headerKey),
    company: ['company','companyname','entreprise','societe','organization','organisation','organizationname','organization1name','organisation1name','الشركة','المؤسسة'].map(headerKey),
    phone: ['phone','telephone','tel','numerodetelephone','mobile','mobilephone','telephoneportable','telephonemobile','portable','businessphone','homephone','phonenumber','الهاتف','رقم الهاتف'].map(headerKey),
    email: ['email','emailaddress','adresseelectronique','adressemail','adresseemail','courriel','mail','البريد الإلكتروني'].map(headerKey),
    kind: ['kind','type','contacttype','typedecontact','categorie','نوع جهة الاتصال'].map(headerKey),
    note: ['note','notes','notesprivees','privatenotes','ملاحظات خاصة'].map(headerKey),
    followUp: ['followup','nextfollowup','prochainerelance','relance','المتابعة القادمة'].map(headerKey)
  };
  if (/^(phone|telephone|tel)\d+value$/.test(h) || /^phone\d+$/.test(h)) return 'phone';
  if (/^(email|courriel)\d+(value|address)?$/.test(h)) return 'email';
  return Object.keys(aliases).find(k => aliases[k].includes(h)) || null;
}

function readCsvRows(text, delimiter) {
  const rows = [];
  let row = [], field = '', quoted = false, closed = false;
  const pushField = () => {
    row.push(field);
    if (row.length > 100) throw Error('limit');
    field = ''; closed = false;
  };
  const pushRow = () => {
    pushField();
    if (row.some(cell => cell.trim() !== '')) rows.push(row);
    if (rows.length > 5001) throw Error('limit');
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else field += ch;
      continue;
    }
    if (ch === delimiter) { pushField(); continue; }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      pushRow(); continue;
    }
    if (closed) {
      if (ch === ' ') continue;
      throw Error('format');
    }
    if (ch === '"') {
      if (field.trim() !== '') throw Error('format');
      field = ''; quoted = true;
    } else field += ch;
  }
  if (quoted) throw Error('format');
  if (field || row.length || closed) pushRow();
  return rows;
}

export function parseContactCsv(input) {
  const text = String(input).replace(/^\uFEFF/, '');
  if (!text.trim()) throw Error('empty');
  if (text.length > 2_000_000) throw Error('limit');
  if (/[\u0000\uFFFD]/.test(text)) throw Error('encoding');
  const candidates = [];
  let tooLarge = false;
  for (const delimiter of [',',';','\t']) {
    try {
      const [header, ...rows] = readCsvRows(text, delimiter);
      if (!header || header.length < 2) continue;
      const headers = header.map(v => v.trim());
      const matches = headers.filter(h => headerField(h)).length;
      const consistent = rows.length ? rows.filter(r => r.length === headers.length).length / rows.length : 1;
      candidates.push({ headers, rows, delimiter, score: matches * 1000 + consistent * 100 + Math.min(headers.length, 100) });
    } catch (error) {
      if (error.message === 'limit') tooLarge = true;
    }
  }
  if (!candidates.length) throw Error(tooLarge ? 'limit' : 'format');
  candidates.sort((a,b) => b.score-a.score);
  const {headers, rows, delimiter} = candidates[0];
  if (!rows.length) throw Error('empty');
  return { headers, rows, delimiter };
}

export function guessContactColumns(headers) {
  const map = {name:-1,first:-1,last:-1,company:-1,phone:-1,email:-1,kind:-1,note:-1,followUp:-1};
  headers.forEach((h,i) => {const key=headerField(h); if(key && map[key] === -1) map[key]=i;});
  return map;
}

function transferPhoneKey(value) {
  return String(value || '').trim().replace(/^'(?=[+-]\d)/,'').replace(/[^\d+]/g,'').replace(/^00/,'+');
}

function transferEmailKey(value) {
  return String(value || '').trim().toLowerCase();
}

function transferKind(value, fallback) {
  const groups = {client:['client','customer','حريف'],prospect:['prospect','lead','حريف محتمل'],partner:['partenaire','partner','شريك'],supplier:['fournisseur','supplier','مزود']};
  return Object.keys(groups).find(k => groups[k].some(v=>headerKey(v)===headerKey(value))) || fallback;
}

export function prepareContactImport(data, columns, existing, defaultKind='client') {
  const phones = new Set(existing.map(c=>transferPhoneKey(c.phone)).filter(Boolean));
  const emails = new Set(existing.map(c=>transferEmailKey(c.email)).filter(Boolean));
  return data.rows.map((row,index)=>{
    const get = key => columns[key] >= 0 ? (row[columns[key]] || '').trim() : '';
    const draft = {name:get('name') || [get('first'),get('last')].filter(Boolean).join(' '),company:get('company'),phone:get('phone').replace(/^'(?=[+-]\d)/,''),email:get('email'),kind:transferKind(get('kind'),defaultKind),note:get('note'),followUp:get('followUp')};
    const phone = transferPhoneKey(draft.phone), email = transferEmailKey(draft.email);
    let status='valid', reason='';
    if(row.length!==data.headers.length) {status='invalid';reason='columns';}
    else if((!draft.name&&!draft.company)||(!draft.phone&&!draft.email)) {status='invalid';reason='required';}
    else if(draft.email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)||draft.email.length>254)) {status='invalid';reason='email';}
    else if(draft.phone && (!/^\+?[\d ()\-.]+$/.test(draft.phone)||!/^\+?\d{5,18}$/.test(phone))) {status='invalid';reason='phone';}
    else if(draft.name.length>150||draft.company.length>150||draft.phone.length>150||draft.note.length>2000) {status='invalid';reason='length';}
    else if(draft.followUp && (!/^\d{4}-\d{2}-\d{2}$/.test(draft.followUp)||!Number.isFinite(Date.parse(draft.followUp))||new Date(draft.followUp).toISOString().slice(0,10)!==draft.followUp)) {status='invalid';reason='date';}
    else if((phone && phones.has(phone))||(email && emails.has(email))) {status='duplicate';reason='duplicate';}
    if(status==='valid'){if(phone)phones.add(phone);if(email)emails.add(email);}
    return {rowNumber:index+2,draft,status,reason};
  });
}

function escapeVCard(value) {
  return String(value || '').replace(/\r\n|\r/g,'\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
}

function foldVCard(line) {
  let out='', bytes=0;
  for (const ch of line) {
    const cp=ch.codePointAt(0);
    const count=cp<=0x7f?1:cp<=0x7ff?2:cp<=0xffff?3:4;
    if(bytes+count>75){out+='\r\n ';bytes=1;}
    out+=ch;bytes+=count;
  }
  return out;
}

export function makeContactVCard(contacts) {
  return contacts.flatMap(c=>{
    const label=escapeVCard(c.name||c.company);
    const lines=['BEGIN:VCARD','VERSION:3.0','FN:'+label,'N:;'+label+';;;'];
    if(c.company)lines.push('ORG:'+escapeVCard(c.company));
    if(c.phone)lines.push('TEL;TYPE=VOICE:'+escapeVCard(c.phone));
    if(c.email)lines.push('EMAIL;TYPE=INTERNET:'+escapeVCard(c.email));
    lines.push('END:VCARD');return lines;
  }).map(foldVCard).join('\r\n')+'\r\n';
}
