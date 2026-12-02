# Tabelat në n8n (Data Tables)

Tri tabela të reja. Krijohen në n8n → **Data tables → Create**. Nuk kanë lidhje me `call_agent_leads`.
Kolona `id`, `createdAt`, `updatedAt` i shton n8n vetë.

## `coldcall_contacts`: kontaktet e çdo fushate

| Kolona | Lloji | Çfarë mban |
|---|---|---|
| `campaign` | String | Emri i fushatës (nga formulari) |
| `phone` | String | `+383XXXXXXXX` |
| `name` | String | Emri (opsional) |
| `notes` | String | Shënimet nga lista (opsional) |
| `status` | String | `pending`, `calling`, `retry`, `done`, `skipped` |
| `attempts` | Number | Sa thirrje të vërteta janë bërë |
| `busy_count` | Number | Sa herë rresht linja ishte e zënë |
| `callbacks` | Number | Sa herë AI ka thirrur sërish me kërkesë të klientit |
| `next_call_at` | Date | Kur thirret (bosh = jo më) |
| `last_call_at` | Date | Kur u nis thirrja e fundit |
| `called_at` | Date | Data dhe ora e rezultatit (për CSV) |
| `conversation_id` | String | ID e bisedës në ElevenLabs |
| `label` | String | Njëra nga 11 etiketat |
| `note` | String | Një rresht, maks 15 fjalë |
| `channel` | String | `WhatsApp`, `Telefon` ose `-` |
| `uploaded_at` | Date | Kur u ngarkua |

## `coldcall_dnc`: lista e përhershme "Mos thirr"

| Kolona | Lloji | Çfarë mban |
|---|---|---|
| `phone` | String | `+383XXXXXXXX` |
| `added_at` | Date | Kur u shtua |
| `reason` | String | Shënimi i thirrjes |
| `campaign` | String | Nga cila fushatë |

Numrat mund të shtohen edhe me dorë direkt në tabelë (formati `+383...`).

## `coldcall_history`: çdo thirrje e bërë

| Kolona | Lloji | Çfarë mban |
|---|---|---|
| `phone` | String | `+383XXXXXXXX` |
| `campaign` | String | Fushata |
| `contact_id` | String | ID e rreshtit në `coldcall_contacts` |
| `called_at` | Date | Kur u bë thirrja |
| `label` | String | Etiketa |
| `note` | String | Shënimi |
| `channel` | String | Kanali |
| `conversation_id` | String | ID e bisedës |
| `duration_secs` | Number | Kohëzgjatja |

Rregulli i 30 ditëve lexon këtë tabelë: asnjë numër nuk thirret nga një fushatë tjetër nëse ka rresht këtu në 30 ditët e fundit.
