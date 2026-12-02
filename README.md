# END Cold Calls

Agjent zanor AI që thërret listat e pronarëve / kontakteve (CSV ose Excel) për END Properties,
në shqip, me zërin e Gentës, përmes linjës së Valës.

Përdor **të njëjtën arkitekturë** si agjenti i Leads ([Gresita/Call_Agent](https://github.com/Gresita/Call_Agent)),
por është **plotësisht i ndarë** prej tij: agjent tjetër në ElevenLabs, workflow-e të tjera në n8n,
tabela të tjera, çelës API tjetër. Asgjë e Leads nuk ndryshohet.

## Si funksionon

```
Formular n8n (CSV/Excel) ──> END Cold Calls - Upload ──> tabela coldcall_contacts
                                                              │
Çdo 2 min, E hënë–E shtunë 10:00–19:00 ──> END Cold Calls - Dialer ──> ElevenLabs "END Cold Calls"
                                                              │            │
                                                              │   Asterisk (VPS) ──> Vala +383 38 600 139 ──> kontakti
                                                              │
Çdo 1 min ──> END Cold Calls - Results ──> GET bisedën nga ElevenLabs ──> etiketa, shënimi, kanali
                                              ├─> coldcall_contacts (rezultati / riprova)
                                              ├─> coldcall_history  (çdo thirrje, rregulli i 30 ditëve)
                                              └─> coldcall_dnc      ("Mos thirr", përgjithmonë)

Link me fjalëkalim ──> END Cold Calls - Export ──> CSV për fushatë
```

## Rregullat

| Rregulli | Vlera |
|---|---|
| Orari | E hënë–E shtunë, 10:00–19:00 (Europe/Belgrade) |
| Thirrje njëkohësisht | Maks **1** (linja Vala ka 2 kanale dhe ndahet me Leads; Leads ka përparësi) |
| Nuk u përgjigj / Sekretari zanore / Thirrje e ndërprerë | Maks **2 riprova** në orë të ndryshme (+3 orë, pastaj ditën tjetër në pjesën tjetër të ditës) |
| Thirre më vonë / Thirre nesër | AI thërret vetë **1 herë** në orën e kërkuar |
| Linja e zënë | Nuk numërohet; provohet pas 10 min (pas 3 herësh → "Nuk u përgjigj") |
| Mos thirr | Kalon automatikisht në listën e përhershme DNC; nuk thirret më nga asnjë CSV |
| Historiku | Asnjë numër nuk thirret nëse u thirr në 30 ditët e fundit |
| Numrat | Vetëm Kosovë, normalizuar në `+383XXXXXXXX` |

Etiketat (saktësisht një për thirrje): **I interesuar · Thirre më vonë · Thirre nesër · Jo i interesuar · Mos thirr ·
Nuk u përgjigj · Sekretari zanore · Numër i gabuar · Kërkon agjent · Klient ekzistues · Thirrje e ndërprerë**

## Struktura

```
agent/
  system-prompt.md        Prompt-i shqip i agjentit (për ElevenLabs)
  data-collection.md      Fushat që nxjerr agjenti: label, note, channel, callback_time
docs/
  arkitektura.md          Si lidhet me Leads dhe çka ndahet / çka jo
  data-tables.md          Tri tabelat në n8n
  n8n-workflows.md        Katër workflow-et, nyje për nyje
  elevenlabs-setup.md     Krijimi i agjentit END Cold Calls
  prova-izolimit.md       Kontrolli para/pas që Leads nuk u prek
n8n/code/                 Kodi i nyjeve "Code" (ngjitet në n8n)
test/run-tests.js         Teste lokale: node test/run-tests.js
```

## Siguria

Asnjë çelës API, fjalëkalim apo numër telefoni i klientëve nuk ruhet në këtë repo.
Sekretet ruhen në n8n Credentials, me prefiksin `COLDCALL`.
