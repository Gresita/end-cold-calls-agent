# Prova që Leads nuk u prek

Bëhet **para** dhe **pas** çdo hapi ndërtimi / aktivizimi. Rezultati "pas" duhet të jetë identik me "para".

## 1. Serveri Asterisk (e kontrollon Claude me SSH, vetëm lexim)

```
cd /etc/asterisk && sha256sum pjsip.conf pjsip_vala.conf extensions.conf modules.conf rtp.conf
```

Gjurma fillestare, 02.12.2026 (16 shenjat e para të SHA-256):

| Skedari | Hash |
|---|---|
| pjsip.conf | `85a227f13347a4f1` |
| pjsip_vala.conf | `8029c399d039ff3a` |
| extensions.conf | `bd16199c33eb3f61` |
| modules.conf | `f06e2b2e7733790d` |
| rtp.conf | `6cbc18a7be76925b` |

Cold Calls nuk kërkon asnjë ndryshim në server.

## 2. ElevenLabs (e kontrollon përdoruesi)

| Çka | Ku | Para | Pas |
|---|---|---|---|
| Versioni i agjentit `END Call Agent` | Agjenti → lart, pranë "Main" (p.sh. `v29`) | | |
| Data e ndryshimit të fundit | Agents → lista → "Updated at" | | |
| Numri `Vala +383 38 600 139` | Channels → Telephony: Assigned agent = No agent, Outbound address `2.24.145.176`, TCP | | |
| Post-call webhook i workspace-it | Settings → Webhooks: URL e njëjtë | | |

## 3. n8n (e kontrollon përdoruesi)

| Workflow / tabela | Ku | Para | Pas |
|---|---|---|---|
| `END Call Agent - Lead intake` | Workflows → kolona "Last updated" | | |
| `END Call Agent - Post-call result` | Workflows → "Last updated" | | |
| `END WhatsApp lead automation (live) v18` | Workflows → "Last updated" | | |
| `END automation - error alert` | Workflows → "Last updated" | | |
| Tabela `call_agent_leads` | Data tables: numri i kolonave (pa ndryshim) | | |
| Credential `Call Agent · ElevenLabs` | Credentials → "Last updated" | | |

## 4. GitHub

Repo i Leads (`Gresita/Call_Agent`) nuk preket nga ky projekt: asnjë commit i ri aty nga puna për Cold Calls.
