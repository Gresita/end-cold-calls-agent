// n8n Code node "Llogarit rezultatin" (Mode: Run Once for All Items)
// Workflow: END Cold Calls - Results (Schedule: çdo 1 minutë)
// Para tij:
//   "Thirrjet aktive"  (Data table coldcall_contacts → Get: status = calling, conversation_id is not empty)
//   "Merr bisedën"     (HTTP GET https://api.elevenlabs.io/v1/convai/conversations/{{$json.conversation_id}},
//                       credential COLDCALL · ElevenLabs, On Error: Continue)
//
// Nuk varet nga post-call webhook-u i workspace-it (që i përket Leads): rezultatin e marrim vetë nga API.
// Kthen një item për çdo thirrje të përfunduar:
//   update  → fushat për coldcall_contacts (id = update.id)
//   history → rreshti për coldcall_history (null nëse s'ishte thirrje e vërtetë)
//   dnc     → rreshti për coldcall_dnc (vetëm kur etiketa është "Mos thirr")
// Thirrjet që janë ende në zhvillim nuk kthehen.

const TZ = 'Europe/Belgrade';
const DAYS = [1, 2, 3, 4, 5, 6];
const START_H = 10;
const LAST_START_MIN = 19 * 60 - 3;
const MAX_ATTEMPTS = 3;       // 1 thirrje + 2 riprova
const MAX_CALLBACKS = 1;      // "Thirre më vonë / nesër": AI thërret vetë vetëm 1 herë
const MAX_BUSY = 3;           // pas 3 herë "linja e zënë", numërohet si "Nuk u përgjigj"
const STALE_MINUTES = 20;     // bisedë që s'mbaron kurrë → "Thirrje e ndërprerë"

const LABELS = [
  'I interesuar', 'Thirre më vonë', 'Thirre nesër', 'Jo i interesuar', 'Mos thirr',
  'Nuk u përgjigj', 'Sekretari zanore', 'Numër i gabuar', 'Kërkon agjent',
  'Klient ekzistues', 'Thirrje e ndërprerë',
];
const RETRYABLE = ['Nuk u përgjigj', 'Sekretari zanore', 'Thirrje e ndërprerë'];
const CALLBACK = ['Thirre më vonë', 'Thirre nesër'];

const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const LABEL_BY_FOLD = Object.fromEntries(LABELS.map((l) => [fold(l), l]));
const toLabel = (v) => {
  const f = fold(v);
  if (!f) return null;
  if (LABEL_BY_FOLD[f]) return LABEL_BY_FOLD[f];
  const hit = LABELS.find((l) => f.includes(fold(l)) || fold(l).includes(f));
  return hit || null;
};
const toChannel = (v) => {
  const f = fold(v);
  if (f.includes('whatsapp') || f === 'wa') return 'WhatsApp';
  if (f.includes('telefon') || f.includes('call') || f.includes('thirrje') || f.includes('phone')) return 'Telefon';
  return '-';
};
const shortNote = (s) => String(s || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 15).join(' ');

// ---------- Ora e Beogradit ----------
const wall = (date) => {
  const o = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false })
    .formatToParts(date).forEach((p) => (o[p.type] = p.value));
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, wd: { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[o.weekday] };
};
const fromWall = (y, m, d, h, mi) => {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const off = (t) => { const w = wall(new Date(t)); return Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi) - t; };
  let t = guess - off(guess);
  t = guess - off(t);
  return new Date(t);
};
const inWindow = (date) => {
  const w = wall(date);
  const mm = w.h * 60 + w.mi;
  return DAYS.includes(w.wd) && mm >= START_H * 60 && mm < LAST_START_MIN;
};
// Dita tjetër e lejuar (pas datës së dhënë) në orën h:mi.
const nextDayAt = (date, h, mi = 0) => {
  let w = wall(date);
  for (let i = 1; i <= 8; i++) {
    const cand = fromWall(w.y, w.m, w.d + i, h, mi);
    if (DAYS.includes(wall(cand).wd)) return cand;
  }
  return fromWall(w.y, w.m, w.d + 1, h, mi);
};
// E fut një orë brenda orarit: nëse s'është, dita tjetër e lejuar në 10:00 (ose në orën e dhënë).
const clamp = (date, fallbackHour = START_H) => {
  if (inWindow(date)) return date;
  const w = wall(date);
  const sameDayStart = fromWall(w.y, w.m, w.d, fallbackHour, 0);
  if (DAYS.includes(w.wd) && w.h < START_H && inWindow(sameDayStart)) return sameDayStart;
  return nextDayAt(date, fallbackHour);
};
// Riprova pas "Nuk u përgjigj" / "Sekretari zanore" / "Thirrje e ndërprerë", në orë të ndryshme.
const retrySlot = (attempts, lastCall, now) => {
  const lastHour = wall(lastCall).h;
  const otherHalf = lastHour < 14 ? 16 : 11;
  if (attempts <= 1) {
    const plus3 = new Date(now.getTime() + 3 * 3600000);
    return inWindow(plus3) ? plus3 : nextDayAt(now, otherHalf);
  }
  return nextDayAt(now, otherHalf);
};
// "2026-12-03T15:00:00" (ora lokale e klientit) → Date
const parseLocal = (iso) => {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  return m ? fromWall(+m[1], +m[2], +m[3], +m[4], +m[5]) : null;
};

// ---------- Leximi i bisedës ----------
const fieldsOf = (conv) => {
  const res = (conv.analysis && conv.analysis.data_collection_results) || {};
  const out = {};
  for (const [k, item] of Object.entries(res)) {
    if (!item) continue;
    const key = fold(item.data_collection_id || item.name || k).replace(/ /g, '_');
    out[key] = item.value;
  }
  return out;
};

const now = new Date();
const out = [];
const convs = $input.all();

for (let i = 0; i < convs.length; i++) {
  const conv = convs[i].json || {};
  const contact = $('Thirrjet aktive').itemMatching(i).json || {};
  const attempts = Number(contact.attempts) || 1;
  const callbacks = Number(contact.callbacks) || 0;
  const busy = Number(contact.busy_count) || 0;
  const lastCall = contact.last_call_at ? new Date(contact.last_call_at) : now;
  const status = String(conv.status || '').toLowerCase();
  const meta = conv.metadata || {};
  const duration = Number(meta.call_duration_secs) || 0;
  const reasonText = fold(JSON.stringify([meta.termination_reason, meta.error, conv.error, conv.message]));
  const stale = (now - lastCall) / 60000 > STALE_MINUTES;

  if (!['done', 'failed'].includes(status) && !stale) continue; // ende në zhvillim

  const f = fieldsOf(conv);
  let label = toLabel(f.label || f.etiketa);
  let note = shortNote(f.note || f.shenim || (conv.analysis && conv.analysis.transcript_summary));
  const channel = toChannel(f.channel || f.kanali);

  // Linja e zënë (nga Vala/ElevenLabs): nuk numërohet, provohet pas 10 min, maks 3 herë.
  const lineBusy = status === 'failed' && /\bbusy\b|486|503|congest|channel/.test(reasonText);
  if (lineBusy && busy + 1 < MAX_BUSY) {
    out.push({ json: {
      update: {
        id: contact.id, status: 'retry', attempts: Math.max(0, attempts - 1), busy_count: busy + 1,
        next_call_at: clamp(new Date(now.getTime() + 10 * 60000)).toISOString(),
        conversation_id: conv.conversation_id || contact.conversation_id || null,
      },
      history: null, dnc: null,
    } });
    continue;
  }

  if (!label) {
    if (status === 'failed' || lineBusy) label = 'Nuk u përgjigj';
    else if (/voicemail|answering machine|sekretari/.test(reasonText)) label = 'Sekretari zanore';
    else label = 'Thirrje e ndërprerë'; // e lidhur, por pa rezultat (u mbyll herët / s'mbaroi kurrë)
  }
  if (status === 'failed' && !note) note = 'Thirrja nuk u lidh.';
  if (!note) note = label;

  let update = {
    id: contact.id, label, note, channel,
    called_at: lastCall.toISOString(), conversation_id: conv.conversation_id || contact.conversation_id || null,
    busy_count: 0,
  };

  if (RETRYABLE.includes(label) && attempts < MAX_ATTEMPTS) {
    update = { ...update, status: 'retry', next_call_at: retrySlot(attempts, lastCall, now).toISOString() };
  } else if (CALLBACK.includes(label) && callbacks < MAX_CALLBACKS) {
    let when = parseLocal(f.callback_time);
    if (!when || when <= now) {
      when = label === 'Thirre nesër'
        ? nextDayAt(now, Math.min(Math.max(wall(now).h, START_H), 18))
        : new Date(now.getTime() + 3 * 3600000);
    }
    update = { ...update, status: 'retry', callbacks: callbacks + 1, next_call_at: clamp(when).toISOString() };
  } else {
    update = { ...update, status: 'done', next_call_at: null };
  }

  out.push({ json: {
    update,
    history: {
      phone: contact.phone, campaign: contact.campaign, contact_id: String(contact.id),
      called_at: lastCall.toISOString(), label, note, channel,
      conversation_id: update.conversation_id, duration_secs: duration,
    },
    dnc: label === 'Mos thirr' ? { phone: contact.phone, added_at: now.toISOString(), reason: note, campaign: contact.campaign } : null,
  } });
}

return out;
