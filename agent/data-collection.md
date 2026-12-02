# Data collection (ElevenLabs → Analysis → Data collection)

Katër fusha. n8n i lexon sipas **Identifier** (emri teknik), prandaj emrat duhet të jenë saktësisht këta.

| Identifier | Type | Description (ngjite në ElevenLabs) |
|---|---|---|
| `label` | String, enum | Exactly one label for how the call ended. Allowed values exactly: I interesuar, Thirre më vonë, Thirre nesër, Jo i interesuar, Mos thirr, Nuk u përgjigj, Sekretari zanore, Numër i gabuar, Kërkon agjent, Klient ekzistues, Thirrje e ndërprerë. Use "Mos thirr" when the person asks never to be called again. Use "Sekretari zanore" for voicemail or an automatic message. Use "Thirrje e ndërprerë" when the call ended before any clear answer. |
| `note` | String | One line in Albanian, maximum 15 words, with the most useful fact for our agent (for example: "Pronar, do ta shesë banesën 2+1 në vitin 2027, kërkon thirrje pasdite."). |
| `channel` | String, enum | How the person wants to be contacted: WhatsApp, Telefon, or - if not discussed or not interested. |
| `callback_time` | String | Only for "Thirre më vonë" or "Thirre nesër" when a time was agreed: the agreed local date and time as ISO 8601 without time zone, e.g. 2026-12-03T15:00:00. Empty otherwise. |

Enum values për `label` (shtoji një nga një): 
`I interesuar`, `Thirre më vonë`, `Thirre nesër`, `Jo i interesuar`, `Mos thirr`, `Nuk u përgjigj`,
`Sekretari zanore`, `Numër i gabuar`, `Kërkon agjent`, `Klient ekzistues`, `Thirrje e ndërprerë`

Enum values për `channel`: `WhatsApp`, `Telefon`, `-`

Analysis scope: Conversation.

## Çka vendos n8n vetë (jo agjenti)

| Rasti | Etiketa |
|---|---|
| Thirrja nuk u lidh fare | Nuk u përgjigj |
| ElevenLabs e mbylli si voicemail | Sekretari zanore |
| E lidhur, por pa etiketë / mbaroi herët / s'mbaroi kurrë | Thirrje e ndërprerë |
