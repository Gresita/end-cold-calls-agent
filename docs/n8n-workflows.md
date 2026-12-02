# Workflow-et në n8n

Të gjitha janë **workflow të reja**, me emër që fillon me `END Cold Calls`.
Asnjë workflow ekzistues nuk hapet për editim. Kodi i nyjeve Code është te `n8n/code/`.

## Credentials të reja (prefiksi COLDCALL)

| Emri në n8n | Lloji | Vlera |
|---|---|---|
| `COLDCALL · ElevenLabs` | Header Auth | Name `xi-api-key`, Value = çelës i ri API i ElevenLabs (`COLDCALL_ELEVENLABS_API_KEY`) |
| `COLDCALL · Forms` | Basic Auth | përdorues + fjalëkalim për formularin e ngarkimit dhe për shkarkimin e CSV |

Çelësi i ri i ElevenLabs krijohet te ElevenLabs → **Developers → API keys → Create**, me emrin `COLDCALL_ELEVENLABS_API_KEY`,
me leje vetëm për **Agents / Conversational AI** (shkrim) dhe **Conversations** (lexim). Çelësi i Leads nuk përdoret.

---

## 1. `END Cold Calls - Upload`

| # | Nyja | Lloji | Konfigurimi |
|---|---|---|---|
| 1 | Ngarko listën | n8n Form Trigger | Authentication: Basic Auth `COLDCALL · Forms`. Fusha: **Fushata** (Text, e detyrueshme), **Lista** (File, e detyrueshme, `.csv,.xlsx,.xls`). Respond When: Workflow Finishes |
| 2 | Lloji i skedarit | IF | `{{ $binary.Lista.fileName.toLowerCase().endsWith('.csv') }}` is true → 3a; false → 3b |
| 3a | Lexo CSV | Extract From File | Operation: **Extract From CSV**, Input Binary Field: `Lista`, Header Row: ON |
| 3b | Lexo Excel | Extract From File | Operation: **Extract From XLSX**, Input Binary Field: `Lista`, Header Row: ON |
| 4 | Lexo DNC | Data table `coldcall_dnc` | Get, Return All, **Execute Once**, Always Output Data. Lidhet pas **të dyjave**, 3a dhe 3b (vetëm njëra ekzekutohet) |
| 5 | Lexo historikun | Data table `coldcall_history` | Get, Return All, Execute Once, Always Output Data |
| 6 | Lexo kontaktet | Data table `coldcall_contacts` | Get, Return All, Execute Once, Always Output Data |
| 7 | Pastro listën | Code (All Items) | `n8n/code/upload-clean.js` |
| 8 | Ka kontakte? | IF | `{{ $json.empty }}` is not true |
| 9 | Shto kontaktet | Data table `coldcall_contacts` | Insert; Map Each Column Manually: campaign, phone, name, notes, status, attempts, busy_count, callbacks, next_call_at, uploaded_at (pa `stats_text`) |
| 10 | Raporti | n8n Form (Form Ending) | Execute Once; Completion Title: `Lista u ngarkua`; Message: `{{ $('Pastro listën').first().json.stats_text }}` |

Shënim: në disa versione n8n, skedari i ngarkuar në formular vjen në fushën binare `Lista_0` në vend të `Lista`.
Shiko te output-i i nyjës 1 (tab "Binary") dhe përdor emrin që shfaqet aty, te nyjet 2, 3a dhe 3b.

## 2. `END Cold Calls - Dialer`

| # | Nyja | Lloji | Konfigurimi |
|---|---|---|---|
| 1 | Çdo 2 minuta | Schedule Trigger | Every 2 minutes |
| 2 | Lexo kontaktet | Data table `coldcall_contacts` | Get, Return All, Execute Once, Always Output Data |
| 3 | Lexo DNC | Data table `coldcall_dnc` | Get, Return All, Execute Once, Always Output Data |
| 4 | Lexo historikun | Data table `coldcall_history` | Get, Return All, Execute Once, Always Output Data |
| 5 | Lexo Leads | Data table `call_agent_leads` | **Get (vetëm lexim)**, Return All, Execute Once, Always Output Data |
| 6 | Zgjidh kontaktin | Code (All Items) | `n8n/code/dialer-pick.js` |
| 7 | Veprimi | Switch | `{{ $json.action }}` = `call` → 8; = `skip` → 12 |
| 8 | Shëno thirrjen | Data table `coldcall_contacts` | Update where `id` = `{{ $json.id }}`: status, attempts, last_call_at, conversation_id |
| 9 | Përgatit thirrjen | Code (Each Item) | `n8n/code/dialer-prepare-call.js` |
| 10 | Nis thirrjen | HTTP Request | POST `https://api.elevenlabs.io/v1/convai/sip-trunk/outbound-call`, Auth: `COLDCALL · ElevenLabs`, Send Body: JSON `{{ $json.callBody }}`, Settings → On Error: **Continue** |
| 11 | Pas nisjes → Ruaj | Code (Each Item) `n8n/code/dialer-after-start.js`, pastaj Data table Update where `id` = `{{ $json.id }}` (Map automatically) |
| 12 | Hiq nga radha | Data table `coldcall_contacts` | Update where `id` = `{{ $json.id }}`: status, label, note |

Workflow Settings → Timezone: `Europe/Belgrade`.

## 3. `END Cold Calls - Results`

| # | Nyja | Lloji | Konfigurimi |
|---|---|---|---|
| 1 | Çdo minutë | Schedule Trigger | Every 1 minute |
| 2 | Thirrjet aktive | Data table `coldcall_contacts` | Get: `status` = `calling` AND `conversation_id` is not empty |
| 3 | Merr bisedën | HTTP Request | GET `https://api.elevenlabs.io/v1/convai/conversations/{{ $json.conversation_id }}`, Auth: `COLDCALL · ElevenLabs`, On Error: Continue |
| 4 | Llogarit rezultatin | Code (All Items) | `n8n/code/results-compute.js` |
| 5 | Përditëso kontaktin | Data table `coldcall_contacts` | Update where `id` = `{{ $json.update.id }}`; fushat nga `{{ $json.update.* }}` |
| 6 | Ka historik? | IF | `{{ $json.history }}` is not empty → 7 |
| 7 | Shto në historik | Data table `coldcall_history` | Insert nga `{{ $json.history.* }}` |
| 8 | Mos thirr? | IF | `{{ $json.dnc }}` is not empty → 9 |
| 9 | Shto në DNC | Data table `coldcall_dnc` | Insert nga `{{ $json.dnc.* }}` |

Nyjet 5, 6 dhe 8 lidhen të treja direkt pas nyjës 4.

## 4. `END Cold Calls - Export`

| # | Nyja | Lloji | Konfigurimi |
|---|---|---|---|
| 1 | Shkarko rezultatet | Webhook | GET, Path `coldcall-export`, Authentication: Basic Auth `COLDCALL · Forms`, Respond: Using 'Respond to Webhook' Node |
| 2 | Lexo kontaktet | Data table `coldcall_contacts` | Get, Return All, Always Output Data |
| 3 | Krijo CSV | Code (All Items) | `n8n/code/export-csv.js` |
| 4 | Dërgo skedarin | Respond to Webhook | Respond With: Binary File, Field: `data` |

Përdorimi: hap në shfletues
`https://n8n.end-properties.com/webhook/coldcall-export?fushata=EMRI I FUSHATËS`
(pa `?fushata=` → të gjitha fushatat). Shfletuesi kërkon përdoruesin dhe fjalëkalimin, pastaj shkarkon CSV-në.

---

## Radha e aktivizimit

1. Upload → ngarko një listë testi me numrin tënd.
2. Results (aktiv) → pastaj Dialer (aktiv) vetëm kur prompt-i dhe agjenti janë gati.
3. Export → kontrollo CSV-në.
4. Para dhe pas: `docs/prova-izolimit.md`.
