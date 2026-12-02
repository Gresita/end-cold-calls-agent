# Agjenti `END Cold Calls` në ElevenLabs

**Mos e hap dhe mos e ndrysho agjentin `END Call Agent` (Leads).** Agjenti i ri krijohet më vete.

## 1. Krijimi

- **Agents → New agent → Blank agent**, emri: `END Cold Calls`.
- (Alternativë: te lista e agjentëve, menyja ••• e `END Call Agent` → **Duplicate**. Kjo krijon kopje
  dhe nuk e ndryshon origjinalin. Pas duplikimit, punohet **vetëm** te kopja.)
- Kopjo **Agent ID** e agjentit të ri → `n8n/code/dialer-prepare-call.js` → `AGENT_ID`.

## 2. Agent

| Fusha | Vlera |
|---|---|
| System prompt | `agent/system-prompt.md` |
| First message | Fjalia e parë pa emër (n8n e zëvendëson për çdo thirrje) |
| First message → Interruptible | OFF |
| Voices | Vetëm **Genta's vo 2** (Primary) |
| Language | English (default, si te Leads); gjuha e bisedës caktohet nga prompt-i |
| LLM | Claude Sonnet 5.5 (brenda ElevenLabs) |

**Dynamic variables** (i dërgon n8n): `emri` (mund të jetë bosh), `contact_id`, `campaign`, `local_time`, `call_hours`.
Për testin me butonin e ElevenLabs, vendos vlera default te Dynamic variables.

## 3. Tools (System tools)

| Tool | Statusi |
|---|---|
| End conversation | ON |
| Voicemail detection | ON |
| Detect language | OFF |
| Të tjerat | OFF |

## 4. Agent settings

| Cilësimi | Vlera |
|---|---|
| Interruption ignore terms | ON: `alo, allo, hallo, po, ok, aha, mhm` |
| ASR keyterms | `po, jo, nesër, sot, pasdite, paradite, ma vonë, WhatsApp, telefonatë, shitje, qira, banesë, shtëpi, I-EN-DI` |
| Take turn after silence | 7 |
| End conversation after silence | 15 |
| Max conversation duration | 150 sekonda |
| Max duration message | `Agjenti ynë do t'ju kontaktojë. Ju uroj një ditë të mbarë.` |

## 5. Security

| Cilësimi | Vlera |
|---|---|
| Overrides | **First message: ON**. Të tjerat OFF. |
| Enable authentication | ON (si te Leads) |

## 6. Analysis → Data collection

Shih `agent/data-collection.md`.

## 7. Phone number

**Mos e ndrysho** numrin `Vala +383 38 600 139`: lëre **"No agent"** te Assigned agent.
Agjenti zgjidhet nga n8n në çdo thirrje (`agent_id` në kërkesë).

## 8. Post-call webhook

Mos e ndrysho webhook-un e workspace-it (i përket Leads). Cold Calls i lexon rezultatet nga API.
