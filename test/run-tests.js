// Teste lokale për kodin e nyjeve n8n (pa n8n). Ekzekuto: node test/run-tests.js
// Çdo skedar i n8n/code ekzekutohet me $(), $input dhe $json të simuluar.
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const CODE = path.join(__dirname, '..', 'n8n', 'code');
function runNode(file, { nodes = {}, input = [], json = null, now = null } = {}) {
  const src = fs.readFileSync(path.join(CODE, file), 'utf8');
  const RealDate = Date;
  if (now) {
    const fixed = new RealDate(now).getTime();
    global.Date = class extends RealDate {
      constructor(...a) { super(...(a.length ? a : [fixed])); }
      static now() { return fixed; }
    };
  }
  try {
    const $ = (name) => {
      if (!(name in nodes)) throw new Error(`Node "${name}" missing`);
      const items = nodes[name].map((j) => ({ json: j }));
      return {
        all: () => items,
        first: () => items[0] || { json: {} },
        item: items[0] || { json: {} },
        itemMatching: (i) => items[i] || { json: {} },
      };
    };
    const $input = { all: () => input.map((j) => ({ json: j })), first: () => ({ json: input[0] }) };
    const fn = new Function('$', '$input', '$json', 'Buffer', src);
    return fn($, $input, json, Buffer);
  } finally {
    global.Date = RealDate;
  }
}

let passed = 0;
const test = (name, f) => {
  try { f(); passed++; console.log('  ✓', name); }
  catch (e) { console.error('  ✗', name, '\n   ', e.message); process.exitCode = 1; }
};

// ------------------------------------------------------------------ upload-clean
console.log('upload-clean.js');
const NOW = '2026-12-02T10:00:00Z';
const base = {
  'Ngarko listën': [{ Fushata: 'Marigona Dhjetor' }],
  'Lexo DNC': [{ phone: '+38349111222' }],
  'Lexo historikun': [
    { phone: '+38344555666', called_at: '2026-11-20T10:00:00Z' }, // 12 ditë më parë → hiqet
    { phone: '+38344777888', called_at: '2026-10-01T10:00:00Z' }, // 62 ditë → lejohet
  ],
  'Lexo kontaktet': [{ phone: '+38345999000', status: 'pending' }, { phone: '+38345111000', status: 'done' }],
};

test('gjen kolonën "Tel" dhe normalizon formatet', () => {
  const rows = [
    { 'Nr.': 1, Emri: 'Arben', Mbiemri: 'Krasniqi', Tel: '044 123 456', Shënime: 'Pronar i banesës A3' },
    { 'Nr.': 2, Emri: 'Blerta', Tel: '+383 49 123 456' },
    { 'Nr.': 3, Emri: 'Dardan', Tel: '00383 45 123 456' },
    { 'Nr.': 4, Emri: 'Era', Tel: 38343123456 },                 // Excel si numër
    { 'Nr.': 5, Emri: 'Fisnik', Tel: '+377 44 222 333' },        // kod i vjetër Vala
    { 'Nr.': 6, Emri: 'Gent', Tel: '+386 49 222 333' },          // kod i vjetër IPKO
    { 'Nr.': 7, Emri: 'Hana', Tel: '44 333 444' },               // pa zero
    { 'Nr.': 8, Emri: 'Ilir', Tel: '+383 (0)44 444 555' },
    { 'Nr.': 9, Emri: 'Jeta', Tel: '3.8344666777E10' },          // Excel shkencor
  ];
  const out = runNode('upload-clean.js', { nodes: { ...base, 'Lexo CSV': rows }, now: NOW });
  const phones = out.map((o) => o.json.phone);
  assert.deepStrictEqual(phones, ['+38344123456', '+38349123456', '+38345123456', '+38343123456',
    '+38344222333', '+38349222333', '+38344333444', '+38344444555', '+38344666777']);
  assert.strictEqual(out[0].json.name, 'Arben Krasniqi');
  assert.strictEqual(out[0].json.notes, 'Pronar i banesës A3');
  assert.strictEqual(out[0].json.campaign, 'Marigona Dhjetor');
  assert.strictEqual(out[0].json.status, 'pending');
  assert.ok(out[0].json.stats_text.includes('Kolona e telefonit: Tel'));
});

test('kolona me emër tjetër ("Numri i telefonit", "Phone") dhe pa emër', () => {
  const out1 = runNode('upload-clean.js', { nodes: { ...base, 'Lexo Excel': [{ 'Numri i telefonit': '045 321 321' }] }, now: NOW });
  assert.strictEqual(out1[0].json.phone, '+38345321321');
  assert.strictEqual(out1[0].json.name, null);
  const out2 = runNode('upload-clean.js', { nodes: { ...base, 'Lexo Excel': [{ Name: 'X', Phone: '+38348 100 200' }] }, now: NOW });
  assert.strictEqual(out2[0].json.phone, '+38348100200');
  assert.strictEqual(out2[0].json.name, 'X');
});

test('heq të pavlefshmit, dublikatat, DNC, 30 ditët dhe ata në pritje', () => {
  const rows = [
    { Tel: '044 100 100' },
    { Tel: '+38344100100' },      // dublikat
    { Tel: '+49 151 1234567' },   // jo Kosovë
    { Tel: 'abc' },               // i pavlefshëm
    { Tel: '' },                  // bosh
    { Tel: '049 111 222' },       // DNC
    { Tel: '044 555 666' },       // thirrur 12 ditë më parë
    { Tel: '044 777 888' },       // thirrur 62 ditë më parë → lejohet
    { Tel: '045 999 000' },       // në pritje në fushatë tjetër
    { Tel: '045 111 000' },       // 'done' në fushatë tjetër, por s'është në historik → lejohet
  ];
  const out = runNode('upload-clean.js', { nodes: { ...base, 'Lexo CSV': rows }, now: NOW });
  assert.deepStrictEqual(out.map((o) => o.json.phone), ['+38344100100', '+38344777888', '+38345111000']);
  const t = out[0].json.stats_text;
  assert.ok(t.includes('U shtuan për thirrje: 3'), t);
  assert.ok(t.includes('Numra të pavlefshëm / jo të Kosovës: 3'), t);
  assert.ok(t.includes('Dublikata në skedar: 1'), t);
  assert.ok(t.includes('"Mos thirr": 1'), t);
  assert.ok(t.includes('30 ditët e fundit: 1'), t);
  assert.ok(t.includes('fushatë tjetër: 1'), t);
});

test('skedar pa asnjë numër → item "empty" me raport', () => {
  const out = runNode('upload-clean.js', { nodes: { ...base, 'Lexo Excel': [{ A: 'x' }] }, now: NOW });
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].json.empty, true);
  assert.ok(out[0].json.stats_text.includes('NUK U GJET'));
});

// ------------------------------------------------------------------ dialer-pick
console.log('dialer-pick.js');
const TUE_11 = '2026-12-01T10:00:00Z'; // e martë 11:00 në Beograd
const contacts = [
  { id: 1, phone: '+38344000001', status: 'pending', next_call_at: '2026-12-01T08:00:00Z', attempts: 0 },
  { id: 2, phone: '+38344000002', status: 'pending', next_call_at: '2026-12-01T07:00:00Z', attempts: 0 },
  { id: 3, phone: '+38344000003', status: 'retry', next_call_at: '2026-12-01T12:00:00Z', attempts: 1 }, // jo ende
];
const dial = (over = {}, now = TUE_11) => runNode('dialer-pick.js', {
  nodes: { 'Lexo kontaktet': contacts, 'Lexo DNC': [], 'Lexo historikun': [], 'Lexo Leads': [], ...over }, now,
});

test('zgjedh 1 kontakt, më të vjetrin në radhë, dhe e shënon "calling"', () => {
  const out = dial();
  const calls = out.filter((o) => o.json.action === 'call');
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].json.id, 2);
  assert.strictEqual(calls[0].json.status, 'calling');
  assert.strictEqual(calls[0].json.attempts, 1);
});

test('jashtë orarit: e diel, para 10:00, pas 19:00 → asgjë', () => {
  assert.deepStrictEqual(dial({}, '2026-12-06T10:00:00Z'), []); // e diel
  assert.deepStrictEqual(dial({}, '2026-12-01T08:30:00Z'), []); // 09:30
  assert.deepStrictEqual(dial({}, '2026-12-01T18:00:00Z'), []); // 19:00
  assert.strictEqual(dial({}, '2026-12-05T17:50:00Z').length, 1); // e shtunë 18:50
});

test('maks 1 thirrje njëkohësisht', () => {
  const busy = [...contacts, { id: 9, phone: '+38344000009', status: 'calling', last_call_at: '2026-12-01T09:58:00Z' }];
  assert.deepStrictEqual(dial({ 'Lexo kontaktet': busy }), []);
  const stale = [...contacts, { id: 9, phone: '+38344000009', status: 'calling', last_call_at: '2026-12-01T09:00:00Z' }];
  assert.strictEqual(dial({ 'Lexo kontaktet': stale }).filter((o) => o.json.action === 'call').length, 1);
});

test('Leads ka përparësi: thirrje aktive ose lead që i vjen radha → pritet', () => {
  assert.deepStrictEqual(dial({ 'Lexo Leads': [{ status: 'calling', last_call_at: '2026-12-01T09:58:30Z' }] }), []);
  assert.deepStrictEqual(dial({ 'Lexo Leads': [{ status: 'pending', next_call_at: '2026-12-01T10:02:00Z' }] }), []);
  // rresht i vjetër i Leads i ngecur (më shumë se 1 orë) nuk e bllokon
  assert.strictEqual(dial({ 'Lexo Leads': [{ status: 'pending', next_call_at: '2026-11-20T10:00:00Z' }] }).length, 1);
});

test('DNC dhe historiku nga një kontakt tjetër → skip; historiku i vetë kontaktit → thirret', () => {
  const out = dial({
    'Lexo DNC': [{ phone: '+38344000002' }],
    'Lexo historikun': [{ phone: '+38344000001', contact_id: '77', called_at: '2026-11-25T10:00:00Z' }],
  });
  assert.deepStrictEqual(out.map((o) => [o.json.action, o.json.id]), [['skip', 2], ['skip', 1]]);
  const own = dial({ 'Lexo historikun': [{ phone: '+38344000002', contact_id: '2', called_at: '2026-11-30T10:00:00Z' }] });
  assert.strictEqual(own.find((o) => o.json.action === 'call').json.id, 2);
});

// ------------------------------------------------------------------ prepare-call
console.log('dialer-prepare-call.js');
test('emri opsional në fjalinë e parë dhe variablat', () => {
  const a = runNode('dialer-prepare-call.js', { json: { id: 5, phone: '+38344000005', name: 'Arben Krasniqi', campaign: 'X' } });
  assert.ok(a.json.callBody.conversation_initiation_client_data.conversation_config_override.agent.first_message.startsWith('Mirëdita Arben,'));
  assert.strictEqual(a.json.callBody.conversation_initiation_client_data.dynamic_variables.emri, 'Arben');
  assert.strictEqual(a.json.callBody.conversation_initiation_client_data.dynamic_variables.contact_id, '5');
  const b = runNode('dialer-prepare-call.js', { json: { id: 6, phone: '+38344000006', name: null } });
  assert.ok(b.json.callBody.conversation_initiation_client_data.conversation_config_override.agent.first_message.startsWith('Mirëdita, ju'));
  assert.strictEqual(b.json.callBody.conversation_initiation_client_data.dynamic_variables.emri, '');
  assert.strictEqual(b.json.callBody.agent_phone_number_id, 'phnum_0801m8rb7tx7fy5awaxyt4acw7kg');
});

// ------------------------------------------------------------------ results-compute
console.log('results-compute.js');
const contact = (over = {}) => ({ id: 11, phone: '+38344000011', campaign: 'X', status: 'calling', attempts: 1,
  callbacks: 0, busy_count: 0, last_call_at: '2026-12-01T10:00:00Z', conversation_id: 'conv_1', ...over });
const conv = (label, extra = {}) => ({
  conversation_id: 'conv_1', status: 'done', metadata: { call_duration_secs: 40 },
  analysis: { transcript_summary: 'Pronari tha se është i interesuar për shitje.',
    data_collection_results: label === null ? {} : {
      label: { data_collection_id: 'label', value: label },
      note: { data_collection_id: 'note', value: 'Pronari do ta shesë banesën vitin tjetër, kërkon çmim të mirë dhe pyet për komisionin.' },
      channel: { data_collection_id: 'channel', value: 'whatsapp' },
      ...(extra.fields || {}),
    } },
  ...(extra.conv || {}),
});
const compute = (c, k, now = '2026-12-01T10:02:00Z') =>
  runNode('results-compute.js', { nodes: { 'Thirrjet aktive': [k] }, input: [c], now });

test('"I interesuar" → done, shënim maks 15 fjalë, kanal WhatsApp, historik', () => {
  const [o] = compute(conv('I interesuar'), contact());
  assert.strictEqual(o.json.update.status, 'done');
  assert.strictEqual(o.json.update.label, 'I interesuar');
  assert.strictEqual(o.json.update.channel, 'WhatsApp');
  assert.ok(o.json.update.note.split(' ').length <= 15);
  assert.strictEqual(o.json.history.label, 'I interesuar');
  assert.strictEqual(o.json.dnc, null);
});

test('etiketa me shkronja të ndryshme ("mos thirr") → "Mos thirr" + DNC', () => {
  const [o] = compute(conv('mos thirr'), contact());
  assert.strictEqual(o.json.update.label, 'Mos thirr');
  assert.strictEqual(o.json.update.status, 'done');
  assert.strictEqual(o.json.dnc.phone, '+38344000011');
});

test('"Nuk u përgjigj": riprova 1 pas 3 orësh, riprova 2 ditën tjetër në orë tjetër, pastaj fund', () => {
  const failed = { conversation_id: 'conv_1', status: 'failed', metadata: { termination_reason: 'no-answer' } };
  const [a] = compute(failed, contact({ attempts: 1 }));
  assert.strictEqual(a.json.update.status, 'retry');
  assert.strictEqual(a.json.update.label, 'Nuk u përgjigj');
  assert.strictEqual(a.json.update.next_call_at, '2026-12-01T13:02:00.000Z'); // +3 orë
  const [b] = compute(failed, contact({ attempts: 2, last_call_at: '2026-12-01T13:02:00Z' }), '2026-12-01T13:04:00Z');
  assert.strictEqual(b.json.update.status, 'retry');
  assert.strictEqual(b.json.update.next_call_at, '2026-12-02T10:00:00.000Z'); // nesër 11:00 Beograd (thirrja e fundit 14:02)
  const [c] = compute(failed, contact({ attempts: 3 }), '2026-12-02T10:03:00Z');
  assert.strictEqual(c.json.update.status, 'done');
  assert.strictEqual(c.json.update.label, 'Nuk u përgjigj');
});

test('riprova pas 3 orësh që del jashtë orarit → dita tjetër', () => {
  const failed = { status: 'failed', metadata: { termination_reason: 'no-answer' } };
  const [a] = compute(failed, contact({ last_call_at: '2026-12-01T16:30:00Z' }), '2026-12-01T16:31:00Z'); // 17:31 → 20:31
  assert.strictEqual(a.json.update.next_call_at, '2026-12-02T10:00:00.000Z'); // nesër 11:00
  // e shtunë pasdite → e hëna (e diela s'lejohet)
  const [b] = compute(failed, contact({ last_call_at: '2026-12-05T16:30:00Z' }), '2026-12-05T16:31:00Z');
  assert.strictEqual(b.json.update.next_call_at, '2026-12-07T10:00:00.000Z');
});

test('Sekretari zanore nga termination_reason → riprovë', () => {
  const vm = { status: 'done', metadata: { termination_reason: 'Voicemail detected', call_duration_secs: 6 }, analysis: {} };
  const [o] = compute(vm, contact());
  assert.strictEqual(o.json.update.label, 'Sekretari zanore');
  assert.strictEqual(o.json.update.status, 'retry');
});

test('linja e zënë → nuk numërohet, pas 10 min, pa historik; herën e 3-të → "Nuk u përgjigj"', () => {
  const busy = { status: 'failed', metadata: { termination_reason: 'busy' } };
  const [a] = compute(busy, contact({ attempts: 1, busy_count: 0 }));
  assert.strictEqual(a.json.update.status, 'retry');
  assert.strictEqual(a.json.update.attempts, 0);
  assert.strictEqual(a.json.update.busy_count, 1);
  assert.strictEqual(a.json.history, null);
  const [b] = compute(busy, contact({ attempts: 1, busy_count: 2 }));
  assert.strictEqual(b.json.update.label, 'Nuk u përgjigj');
  assert.ok(b.json.history);
});

test('"Thirre nesër" me orë → callback 1 herë; herën e dytë → done', () => {
  const k = conv('Thirre nesër', { fields: { callback_time: { data_collection_id: 'callback_time', value: '2026-12-02T15:00:00' } } });
  const [a] = compute(k, contact());
  assert.strictEqual(a.json.update.status, 'retry');
  assert.strictEqual(a.json.update.next_call_at, '2026-12-02T14:00:00.000Z'); // 15:00 Beograd
  assert.strictEqual(a.json.update.callbacks, 1);
  const [b] = compute(k, contact({ callbacks: 1 }));
  assert.strictEqual(b.json.update.status, 'done');
});

test('pa etiketë dhe e lidhur shkurt → "Thirrje e ndërprerë" (riprovë)', () => {
  const [o] = compute({ status: 'done', metadata: { call_duration_secs: 3 }, analysis: {} }, contact());
  assert.strictEqual(o.json.update.label, 'Thirrje e ndërprerë');
  assert.strictEqual(o.json.update.status, 'retry');
});

test('bisedë ende në zhvillim → asgjë; e ngecur > 20 min → "Thirrje e ndërprerë"', () => {
  assert.deepStrictEqual(compute({ status: 'in-progress' }, contact()), []);
  const [o] = compute({ status: 'processing' }, contact(), '2026-12-01T10:25:00Z');
  assert.strictEqual(o.json.update.label, 'Thirrje e ndërprerë');
});

// ------------------------------------------------------------------ export-csv
console.log('export-csv.js');
test('CSV me BOM, ";" dhe vetëm fushata e kërkuar', () => {
  const out = runNode('export-csv.js', { nodes: {
    'Shkarko rezultatet': [{ query: { fushata: 'Marigona' } }],
    'Lexo kontaktet': [
      { id: 1, campaign: 'Marigona', phone: '+38344000001', name: 'Arben', label: 'I interesuar', note: 'Do ta shesë; pyet "çmimin"', channel: 'WhatsApp', called_at: '2026-12-01T10:00:00Z', attempts: 1, status: 'done' },
      { id: 2, campaign: 'Tjetër', phone: '+38344000002', status: 'pending' },
    ],
  } });
  const csv = Buffer.from(out[0].binary.data.data, 'base64').toString('utf8');
  assert.ok(csv.startsWith('﻿'));
  const lines = csv.trim().split('\r\n');
  assert.strictEqual(lines.length, 2);
  assert.ok(lines[1].includes('+38344000001;Arben;;I interesuar;"Do ta shesë; pyet ""çmimin""";WhatsApp;2026-12-01 11:00;1;Përfunduar'), lines[1]);
  assert.strictEqual(out[0].json.rows, 1);
});

console.log(`\n${passed} teste kaluan${process.exitCode ? ', disa dështuan' : ''}.`);
