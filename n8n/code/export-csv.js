// n8n Code node "Krijo CSV" (Mode: Run Once for All Items)
// Workflow: END Cold Calls - Export
// Para tij:
//   "Shkarko rezultatet"  (Webhook GET /coldcall-export, Basic Auth, Respond: Using 'Respond to Webhook' node)
//                          p.sh. https://n8n.end-properties.com/webhook/coldcall-export?fushata=Marigona%20Dhjetor
//                          pa ?fushata= → të gjitha fushatat
//   "Lexo kontaktet"      (Data table coldcall_contacts → Get, Return All, Always Output Data)
// Pas tij: "Respond to Webhook" → Respond With: Binary File (fusha "data").
//
// CSV me UTF-8 BOM (që Excel t'i shfaqë saktë ë dhe ç) dhe me ";" si ndarës (Excel në Evropë).

const TZ = 'Europe/Belgrade';
const SEP = ';';

const q = ($('Shkarko rezultatet').first().json || {}).query || {};
const wanted = String(q.fushata || q.campaign || '').trim();
const rows = $('Lexo kontaktet').all().map((i) => i.json || {}).filter((r) => r.phone)
  .filter((r) => !wanted || String(r.campaign || '').trim().toLowerCase() === wanted.toLowerCase())
  .sort((a, b) => String(a.campaign).localeCompare(String(b.campaign)) || (a.id || 0) - (b.id || 0));

const STATUS = { pending: 'Në pritje', retry: 'Do të thirret sërish', calling: 'Në thirrje', done: 'Përfunduar', skipped: 'Hequr nga lista' };
const fmt = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d);
};
const cell = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[";\n\r,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const header = ['Fushata', 'Telefoni', 'Emri', 'Shënime nga lista', 'Etiketa', 'Shënim', 'Kanali', 'Data dhe ora', 'Thirrje', 'Statusi', 'Thirrja e radhës'];
const lines = [header.map(cell).join(SEP)];
for (const r of rows) {
  lines.push([
    r.campaign, r.phone, r.name, r.notes, r.label, r.note, r.channel || (r.label ? '-' : ''),
    fmt(r.called_at), r.attempts || 0, STATUS[r.status] || r.status, r.status === 'retry' ? fmt(r.next_call_at) : '',
  ].map(cell).join(SEP));
}

const csv = '﻿' + lines.join('\r\n') + '\r\n';
const safe = (wanted || 'te-gjitha').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-');
const fileName = `cold-calls-${safe}-${new Date().toISOString().slice(0, 10)}.csv`;

return [{
  json: { rows: rows.length, fileName },
  binary: { data: { data: Buffer.from(csv, 'utf8').toString('base64'), mimeType: 'text/csv', fileName } },
}];
