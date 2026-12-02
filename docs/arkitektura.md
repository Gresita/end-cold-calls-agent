# Arkitektura dhe ndarja nga Leads

## Agjenti i Leads (lexuar më 02.12.2026, pa u ndryshuar)

| Pjesa | Leads |
|---|---|
| Platforma e zërit | ElevenLabs Agents, `END Call Agent` (`agent_8201m7htqaqsfxht7r924r64vfjk`), LLM Claude Sonnet 5.5 brenda ElevenLabs |
| Zëri | Genta's vo 2 (`svt5wAKrg3xRZesB7JZ1`), anglisht Dion me override |
| Nisja e thirrjes | n8n `END Call Agent - Lead intake`, çdo 2 min → `POST /v1/convai/sip-trunk/outbound-call`, credential `Call Agent · ElevenLabs` |
| Linja | ElevenLabs phone number `phnum_0801m8rb7tx7fy5awaxyt4acw7kg` (SIP trunk, pa agjent të caktuar) → Asterisk 20.6 në VPS `2.24.145.176` (TCP 5060, user `elevenlabs`) → Vala `dpbx.ims.telekomi.net`, +383 38 600 139, LTK2 = 2 kanale |
| Rezultatet | Post-call webhook i ElevenLabs (HMAC) → n8n `END Call Agent - Post-call result`, që filtron sipas `agent_id` dhe injoron agjentët e tjerë |
| Të dhënat | n8n Data Table `call_agent_leads`; transkriptet në ElevenLabs |
| Firebase | Nuk përdoret |

## END Cold Calls

| Pjesa | Cold Calls | E përbashkët me Leads? |
|---|---|---|
| Agjenti ElevenLabs | **I ri:** `END Cold Calls` | Jo |
| LLM | Claude Sonnet 5.5 brenda ElevenLabs (pa çelës Anthropic) | Vetëm i njëjti lloj modeli |
| Zëri | Genta's vo 2 | Po (vetëm përdoret, nuk ndryshohet) |
| Çelësi API ElevenLabs | **I ri:** `COLDCALL_ELEVENLABS_API_KEY` → credential n8n `COLDCALL · ElevenLabs` | Jo |
| Numri / linja | I njëjti `phnum_...` dhe i njëjti server Asterisk | Po (vetëm përdoret: thirrja dalëse e zgjedh agjentin për çdo kërkesë) |
| Workflow-et n8n | **Të reja:** `END Cold Calls - Upload / Dialer / Results / Export` | Jo |
| Tabelat | **Të reja:** `coldcall_contacts`, `coldcall_dnc`, `coldcall_history` | Jo |
| Rezultatet | Lexohen nga API e ElevenLabs (`GET /v1/convai/conversations/{id}`), jo nga webhook-u | Jo |
| `call_agent_leads` | **Vetëm lexim** nga Dialer-i, që Leads të ketë përparësi në linjë | Lexim, asnjë shkrim |

### Pse rezultatet merren me "polling" dhe jo me webhook

Post-call webhook-u i ElevenLabs është i vendosur për workspace-in dhe çon te workflow-i i Leads.
Ai workflow injoron çdo bisedë që nuk është e agjentit të Leads (kontrolli `data.agent_id !== AGENT_ID`
ndodh para çdo hapi tjetër), prandaj bisedat e Cold Calls nuk e prekin.
Cold Calls i merr rezultatet vetë nga API çdo 1 minutë. Kështu nuk ndryshojmë asgjë te webhook-u i Leads.
Nëse më vonë ElevenLabs lejon webhook për agjent, mund të kalojmë në webhook pa prekur Leads.

### Linja e përbashkët (2 kanale)

- Cold Calls: maks 1 thirrje.
- Para çdo thirrjeje, Dialer-i lexon `call_agent_leads`: nëse Leads ka thirrje aktive (`calling` në 5 min e fundit)
  ose ka lead-e që i vjen radha brenda 4 minutave, Cold Calls pret.
- Nëse megjithatë linja del e zënë, thirrja nuk numërohet dhe provohet pas 10 min.
- Rrezik i mbetur: Leads nis 2 thirrje në të njëjtin minut kur Cold Calls ka 1 aktive. Zgjidhja përfundimtare:
  pakoja LTK5 ose numër i dytë nga Vala. Kodi i Leads nuk ndryshohet.

### Serveri Asterisk

Nuk ndryshohet asgjë. Cold Calls thërret vetëm numra +383, që lejohen tashmë.
