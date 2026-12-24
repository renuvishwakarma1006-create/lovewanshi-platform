// n8n Workflow SDK source of "LOVEWANSHI - WhatsApp Notifications" (id fhsyfIxfYovmqAxb).
// Sub-workflow: WhatsApp + in-app items are delivered by Supabase (claim once, test mode, existing WhatsApp sender).
const fromWorkflows = trigger({ type: 'n8n-nodes-base.executeWorkflowTrigger', version: 1.3, config: { name: 'From LOVEWANSHI Workflows', parameters: { inputSource: 'passthrough' } } });

const deliver = node({ type: 'n8n-nodes-base.httpRequest', version: 4.5, config: {
  name: 'Deliver via Supabase',
  executeOnce: true,
  retryOnFail: true, maxTries: 3, waitBetweenTries: 3000,
  parameters: {
    method: 'POST',
    url: 'https://hmvigwwbphxphrhbyjxn.supabase.co/functions/v1/automation/deliver',
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendBody: true, contentType: 'json', specifyBody: 'json',
    jsonBody: expr('{{ JSON.stringify({ workflow: $input.first().json.source_workflow || "WhatsApp Notifications", items: $input.all().map(i => i.json).filter(m => m.channel === "whatsapp" || m.channel === "in_app") }) }}'),
    options: { timeout: 60000 }
  },
  credentials: { httpHeaderAuth: newCredential('LOVEWANSHI Automation') }
} });

const summary = node({ type: 'n8n-nodes-base.set', version: 3.4, config: {
  name: 'Delivery Summary',
  parameters: { mode: 'manual', includeOtherFields: false, assignments: { assignments: [
    { id: 'mode', name: 'mode', value: expr('{{ $json.mode }}'), type: 'string' },
    { id: 'counts', name: 'counts', value: expr('{{ $json.counts }}'), type: 'object' }
  ] } }
} });

export default workflow('lovewanshi-whatsapp', 'LOVEWANSHI - WhatsApp Notifications', { settings: { timezone: 'Asia/Kolkata', callerPolicy: 'workflowsFromSameOwner' } })
  .add(fromWorkflows)
  .to(deliver)
  .to(summary);
