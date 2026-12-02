// n8n Code node "Përgatit thirrjen" (Mode: Run Once for Each Item)
// Workflow: END Cold Calls - Dialer
// Para tij: "Shëno thirrjen" (Data table coldcall_contacts → Update: status=calling, attempts, last_call_at).
// Ndërton trupin për ElevenLabs: POST /v1/convai/sip-trunk/outbound-call
//
// I njëjti numër Vala si Leads (thirrja dalëse e zgjedh agjentin për çdo kërkesë),
// por AGJENT TJETËR: END Cold Calls.

const AGENT_ID = 'VENDOSE_AGENT_ID_COLDCALL';                    // ElevenLabs → END Cold Calls → Agent ID
const PHONE_NUMBER_ID = 'phnum_0801m8rb7tx7fy5awaxyt4acw7kg';    // Vala +383 38 600 139 (i përbashkët me Leads, vetëm lexim)
const TZ = 'Europe/Belgrade';
const CALL_HOURS = 'Monday to Saturday, 10:00-19:00';

const c = $json;
const name = String(c.name || '').trim();
const firstName = name.split(/\s+/)[0] || '';

// Fjalia e parë: prezantimi, njoftimi për regjistrimin dhe pyetja e parë (Q1).
// {{emri}} është opsional: pa emër, përshëndet pa emër.
const REST = 'ju kontaktojmë nga I-EN-DI Properties, kompani që merret me shitjen e pronave në Dubai. '
  + 'Ju njoftojmë se biseda regjistrohet. A do të ishit të interesuar për blerjen e një prone në Dubai?';
const FIRST = firstName ? `Mirëdita ${firstName}, ${REST}` : `Mirëdita, ${REST}`;

const fmt = (o) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour12: false, ...o }).format(new Date());
const localTime = `${fmt({ weekday: 'long' })} ${fmt({ year: 'numeric', month: '2-digit', day: '2-digit' })} ${fmt({ hour: '2-digit', minute: '2-digit' })}`;

return {
  json: {
    callBody: {
      agent_id: AGENT_ID,
      agent_phone_number_id: PHONE_NUMBER_ID,
      to_number: c.phone,
      conversation_initiation_client_data: {
        dynamic_variables: {
          emri: firstName,
          contact_id: String(c.id),
          campaign: c.campaign || '',
          local_time: localTime,
          call_hours: CALL_HOURS,
        },
        conversation_config_override: {
          agent: { first_message: FIRST },
        },
      },
    },
    contact_id: c.id,
  },
};
