// n8n Code node "Pastro listën" (Mode: Run Once for All Items)
// Workflow: END Cold Calls - Upload
// Para tij:
//   "Ngarko listën"      (n8n Form Trigger: fusha "Fushata" + fusha "Lista" për CSV/Excel)
//   "Lexo CSV" / "Lexo Excel" (Extract from File; vetëm njëra ekzekutohet; një item për rresht)
//   "Lexo DNC"           (Data table coldcall_dnc → Get, Return All, Execute Once, Always Output Data)
//   "Lexo historikun"    (Data table coldcall_history → Get, Return All, Execute Once, Always Output Data)
//   "Lexo kontaktet"     (Data table coldcall_contacts → Get, Return All, Execute Once, Always Output Data)
//
// Bën:
//   - gjen vetë kolonën e telefonit (çfarëdo emri: Tel, Phone, Numri...), dhe emrin/shënimet nëse ka
//   - normalizon numrat në +383XXXXXXXX
//   - heq numrat e pavlefshëm, dublikatat, numrat në DNC, numrat e thirrur në 30 ditët e fundit
//     dhe numrat që janë tashmë në pritje në një fushatë tjetër
// Kthen: një item për çdo kontakt që shtohet në coldcall_contacts.
// Nëse s'ka asnjë kontakt për t'u shtuar, kthen një item të vetëm { empty: true, stats_text }.
// Çdo item ka edhe stats_text (për ekranin e fundit të formularit).

const HISTORY_DAYS = 30;
const now = new Date();

// ---------- Ndihmëse ----------
const fold = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// Një numër → +383XXXXXXXX, ose null nëse nuk është numër i vlefshëm i Kosovës.
function normalizePhone(raw) {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s) return null;
  // Një qelizë me dy numra ("044 123 456 / 049 ...") → merret i pari i vlefshëm.
  const parts = s.split(/[\/,;|]| dhe | or /i).map((p) => p.trim()).filter(Boolean);
  if (parts.length > 1) {
    for (const p of parts) {
      const n = normalizePhone(p);
      if (n) return n;
    }
    return null;
  }
  // Excel: 38344123456 si numër, ose 3.8344123456E+10, ose "44123456.0"
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(s)) s = Number(s).toFixed(0);
  s = s.replace(/\.0+$/, '');
  const plus = s.startsWith('+');
  let d = s.replace(/\D/g, '');
  if (!d) return null;
  if (plus) d = '00' + d;
  if (d.startsWith('00')) d = d.slice(2);            // ndërkombëtar: 00383... / +383...
  else if (d.startsWith('0')) d = '383' + d.slice(1); // kombëtar: 044 123 456
  else if (d.length === 8) d = '383' + d;             // pa zero: 44 123 456
  d = d.replace(/^3830/, '383');                      // +383 (0)44 ...
  d = d.replace(/^377(4[3-9])/, '383$1');             // kodet e vjetra: +377 44/45 (Vala)
  d = d.replace(/^386(4[3-9])/, '383$1');             // +386 43/49 (IPKO, D3)
  return /^383[1-9]\d{7}$/.test(d) ? '+' + d : null;
}

const NAME_KEYS = ['emri', 'emer', 'name', 'full name', 'emri mbiemri', 'emri dhe mbiemri', 'klienti', 'klient', 'pronari', 'owner', 'contact name', 'kontakti'];
const SURNAME_KEYS = ['mbiemri', 'mbiemer', 'surname', 'last name', 'lastname'];
const NOTES_KEYS = ['shenime', 'shenim', 'notes', 'note', 'koment', 'komente', 'comment', 'comments', 'pershkrim', 'info', 'remarks'];
const PHONE_HINT = ['tel', 'telefon', 'telefoni', 'telephone', 'phone', 'mobile', 'mobil', 'mob', 'gsm', 'numri', 'numer', 'number', 'nr', 'celular', 'cel', 'kontakt', 'contact'];

const findKey = (keys, wanted) => {
  const f = keys.map((k) => [k, fold(k)]);
  for (const w of wanted) {
    const hit = f.find(([, fk]) => fk === w);
    if (hit) return hit[0];
  }
  for (const w of wanted) {
    const hit = f.find(([, fk]) => fk.split(' ').includes(w) || fk.startsWith(w + ' '));
    if (hit) return hit[0];
  }
  return null;
};

// ---------- Hyrjet ----------
const form = $('Ngarko listën').first().json || {};
const campaign = String(form['Fushata'] || form['Emri i fushatës'] || form.campaign || '').trim()
  || `Fushata ${now.toISOString().slice(0, 10)}`;
// Vetëm njëra nga dy nyjet ekzekutohet (sipas llojit të skedarit).
const rowsFrom = (node) => { try { return $(node).all().map((i) => i.json || {}); } catch (e) { return []; } };
const rows = [...rowsFrom('Lexo CSV'), ...rowsFrom('Lexo Excel')].filter((r) => Object.keys(r).length);

const dnc = new Set(
  $('Lexo DNC').all().map((i) => normalizePhone((i.json || {}).phone)).filter(Boolean),
);
const cutoff = now.getTime() - HISTORY_DAYS * 86400000;
const recent = new Set(
  $('Lexo historikun').all()
    .map((i) => i.json || {})
    .filter((h) => h.phone && h.called_at && new Date(h.called_at).getTime() >= cutoff)
    .map((h) => normalizePhone(h.phone))
    .filter(Boolean),
);
const queued = new Set(
  $('Lexo kontaktet').all()
    .map((i) => i.json || {})
    .filter((c) => ['pending', 'retry', 'calling'].includes(c.status))
    .map((c) => normalizePhone(c.phone))
    .filter(Boolean),
);

// ---------- Kolona e telefonit: ajo me më shumë numra të vlefshëm ----------
const allKeys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
let phoneKey = null;
let best = -1;
for (const k of allKeys) {
  const valid = rows.reduce((n, r) => n + (normalizePhone(r[k]) ? 1 : 0), 0);
  const hinted = PHONE_HINT.some((h) => fold(k).split(' ').includes(h)) ? 0.5 : 0;
  if (valid + hinted > best && valid > 0) {
    best = valid + hinted;
    phoneKey = k;
  }
}
const nameKey = findKey(allKeys.filter((k) => k !== phoneKey), NAME_KEYS);
const surnameKey = findKey(allKeys.filter((k) => k !== phoneKey && k !== nameKey), SURNAME_KEYS);
const notesKey = findKey(allKeys.filter((k) => k !== phoneKey && k !== nameKey), NOTES_KEYS);

// ---------- Pastrimi ----------
const stats = { rows: rows.length, added: 0, invalid: 0, duplicate: 0, dnc: 0, recent: 0, queued: 0 };
const seen = new Set();
const out = [];

for (const r of rows) {
  const phone = phoneKey ? normalizePhone(r[phoneKey]) : null;
  if (!phone) { stats.invalid++; continue; }
  if (seen.has(phone)) { stats.duplicate++; continue; }
  seen.add(phone);
  if (dnc.has(phone)) { stats.dnc++; continue; }
  if (recent.has(phone)) { stats.recent++; continue; }
  if (queued.has(phone)) { stats.queued++; continue; }

  const name = [nameKey ? r[nameKey] : '', surnameKey ? r[surnameKey] : '']
    .map((x) => String(x || '').trim()).filter(Boolean).join(' ');
  const notes = notesKey ? String(r[notesKey] || '').trim().slice(0, 500) : '';

  out.push({
    json: {
      campaign,
      phone,
      name: name || null,
      notes: notes || null,
      status: 'pending',
      attempts: 0,
      busy_count: 0,
      callbacks: 0,
      next_call_at: now.toISOString(),
      uploaded_at: now.toISOString(),
    },
  });
  stats.added++;
}

const stats_text = [
  `Fushata: ${campaign}`,
  `Rreshta në skedar: ${stats.rows}`,
  `Kolona e telefonit: ${phoneKey || 'NUK U GJET'}${nameKey ? ` · Emri: ${nameKey}` : ''}${notesKey ? ` · Shënime: ${notesKey}` : ''}`,
  `✅ U shtuan për thirrje: ${stats.added}`,
  `Numra të pavlefshëm / jo të Kosovës: ${stats.invalid}`,
  `Dublikata në skedar: ${stats.duplicate}`,
  `Në listën "Mos thirr": ${stats.dnc}`,
  `Të thirrur në ${HISTORY_DAYS} ditët e fundit: ${stats.recent}`,
  `Tashmë në pritje në një fushatë tjetër: ${stats.queued}`,
].join('\n');

if (!out.length) return [{ json: { empty: true, stats_text, stats } }];
for (const item of out) item.json.stats_text = stats_text;
return out;
