// n8n Code node "Pas nisjes" (Mode: Run Once for Each Item)
// Workflow: END Cold Calls - Dialer
// Para tij: "Nis thirrjen" (HTTP POST outbound-call, Settings → On Error: Continue).
// Nëse ElevenLabs e pranoi thirrjen: ruan conversation_id (statusi mbetet "calling").
// Nëse jo (linja e zënë, gabim i API-së): thirrja nuk numërohet, provohet sërish pas 10 minutash.
// Pas tij: Data table coldcall_contacts → Update (id = {{$json.id}}), me fushat e këtij objekti.

const RETRY_MINUTES = 10;
const res = $json || {};
const contact = $('Përgatit thirrjen').item.json;
const row = $('Shëno thirrjen').item.json;

if (res.conversation_id) {
  return { json: { id: contact.contact_id, conversation_id: res.conversation_id, status: 'calling' } };
}

return {
  json: {
    id: contact.contact_id,
    status: 'retry',
    attempts: Math.max(0, (Number(row.attempts) || 1) - 1), // nuk ishte thirrje e vërtetë
    busy_count: (Number(row.busy_count) || 0) + 1,
    next_call_at: new Date(Date.now() + RETRY_MINUTES * 60000).toISOString(),
    note: `Thirrja nuk u nis: ${String(res.message || (res.error && res.error.message) || 'gabim i panjohur').slice(0, 120)}`,
    conversation_id: null,
  },
};
