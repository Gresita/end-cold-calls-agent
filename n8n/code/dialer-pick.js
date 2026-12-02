// n8n Code node "Zgjidh kontaktin" (Mode: Run Once for All Items)
// Workflow: END Cold Calls - Dialer (Schedule: çdo 2 minuta)
// Para tij (të gjitha Data table → Get, Return All, Execute Once, Always Output Data):
//   "Lexo kontaktet"   (coldcall_contacts)
//   "Lexo DNC"         (coldcall_dnc)
//   "Lexo historikun"  (coldcall_history)
//   "Lexo Leads"       (call_agent_leads, VETËM LEXIM: nuk shtohet asnjë nyje që shkruan aty)
//
// Rregullat:
//   - vetëm e hënë–e shtunë, 10:00–19:00 Europe/Belgrade
//   - maks 1 thirrje Cold Calls njëkohësisht
//   - linja Vala ka 2 kanale dhe ndahet me Leads: nuk nisim thirrje kur Leads ka thirrje aktive
//     ose ka lead-e që i vjen radha në minutat e ardhshme (Leads ka përparësi)
//   - asnjë numër në DNC; asnjë numër i thirrur në 30 ditët e fundit nga një kontakt tjetër
//
// Kthen 0 ose disa items me `action`:
//   action = 'call' → një kontakt që thirret tani (maks 1)
//   action = 'skip' → kontakte që hiqen nga radha (DNC / të thirrur së fundmi), me status 'skipped'
// Pas tij: Switch sipas {{$json.action}}.

const TZ = 'Europe/Belgrade';
const DAYS = [1, 2, 3, 4, 5, 6];      // e hënë–e shtunë
const START = 10 * 60;                // 10:00
const END = 19 * 60 - 3;              // nuk nisim thirrje pas 18:57
const MAX_ACTIVE = 1;
const ACTIVE_MINUTES = 15;            // "calling" më i vjetër se kaq nuk numërohet si aktiv
const HISTORY_DAYS = 30;
const LEADS_GUARD = true;             // false = mos e shiko fare tabelën e Leads
const LEADS_ACTIVE_MINUTES = 5;
const LEADS_SOON_MINUTES = 4;

const now = new Date();
const rowsOf = (name) => {
  try { return $(name).all().map((i) => i.json || {}).filter((r) => Object.keys(r).length); }
  catch (e) { return []; }
};
const minutesAgo = (d) => (now.getTime() - new Date(d).getTime()) / 60000;

// ---------- Orari ----------
const parts = {};
new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
  .formatToParts(now).forEach((p) => (parts[p.type] = p.value));
const wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[parts.weekday];
const mins = (Number(parts.hour) % 24) * 60 + Number(parts.minute);
if (!DAYS.includes(wd) || mins < START || mins >= END) return [];

const contacts = rowsOf('Lexo kontaktet');

// ---------- Maks 1 thirrje Cold Calls ----------
const active = contacts.filter(
  (c) => c.status === 'calling' && c.last_call_at && minutesAgo(c.last_call_at) < ACTIVE_MINUTES,
);
if (active.length >= MAX_ACTIVE) return [];

// ---------- Leads ka përparësi në linjë ----------
if (LEADS_GUARD) {
  const leads = rowsOf('Lexo Leads');
  const leadsActive = leads.some(
    (l) => l.status === 'calling' && l.last_call_at && minutesAgo(l.last_call_at) < LEADS_ACTIVE_MINUTES,
  );
  const leadsSoon = leads.some(
    (l) => ['pending', 'no_answer', 'not_now'].includes(l.status) && !l.do_not_call && l.next_call_at
      && new Date(l.next_call_at).getTime() <= now.getTime() + LEADS_SOON_MINUTES * 60000
      && minutesAgo(l.next_call_at) < 60, // vetëm ato që i vjen radha tani, jo rreshta të vjetër të ngecur
  );
  if (leadsActive || leadsSoon) return [];
}

// ---------- Radha ----------
const dnc = new Set(rowsOf('Lexo DNC').map((d) => d.phone).filter(Boolean));
const cutoff = now.getTime() - HISTORY_DAYS * 86400000;
const history = rowsOf('Lexo historikun').filter((h) => h.called_at && new Date(h.called_at).getTime() >= cutoff);

const due = contacts
  .filter((c) => ['pending', 'retry'].includes(c.status) && c.phone)
  .filter((c) => !c.next_call_at || new Date(c.next_call_at).getTime() <= now.getTime())
  .sort((a, b) => new Date(a.next_call_at || 0) - new Date(b.next_call_at || 0) || (a.id || 0) - (b.id || 0));

const out = [];
for (const c of due) {
  if (dnc.has(c.phone)) {
    out.push({ json: { action: 'skip', id: c.id, status: 'skipped', label: 'Mos thirr', note: 'Numri është në listën Mos thirr.' } });
    continue;
  }
  const calledByOther = history.some((h) => h.phone === c.phone && String(h.contact_id) !== String(c.id));
  if (calledByOther) {
    out.push({ json: { action: 'skip', id: c.id, status: 'skipped', label: null, note: `I thirrur në ${HISTORY_DAYS} ditët e fundit.` } });
    continue;
  }
  if (!out.some((o) => o.json.action === 'call')) {
    out.push({
      json: {
        action: 'call',
        ...c,
        status: 'calling',
        attempts: (Number(c.attempts) || 0) + 1,
        last_call_at: now.toISOString(),
        conversation_id: null,
      },
    });
  }
  if (out.length >= 50) break; // mjafton për një xhiro
}
return out;
