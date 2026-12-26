// n8n Workflow SDK source of "LOVEWANSHI - Email Notifications" (id 0FTDWRJleS3uOfwn).
// Sub-workflow: Supabase claims each email once (test mode aware); Resend (SMTP) sends the approved ones; result reported back.
const fromWorkflows = trigger({ type: 'n8n-nodes-base.executeWorkflowTrigger', version: 1.3, config: { name: 'From LOVEWANSHI Workflows', parameters: { inputSource: 'passthrough' } } });

const claim = node({ type: 'n8n-nodes-base.httpRequest', version: 4.5, config: {
  name: 'Claim Emails in Supabase',
  executeOnce: true,
  retryOnFail: true, maxTries: 3, waitBetweenTries: 3000,
  parameters: {
    method: 'POST',
    url: 'https://hmvigwwbphxphrhbyjxn.supabase.co/functions/v1/automation/deliver',
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendBody: true, contentType: 'json', specifyBody: 'json',
    jsonBody: expr('{{ JSON.stringify({ workflow: $input.first().json.source_workflow || "Email Notifications", items: $input.all().map(i => i.json).filter(m => m.channel === "email") }) }}'),
    options: { timeout: 60000 }
  },
  credentials: { httpHeaderAuth: newCredential('LOVEWANSHI Automation') }
} });

const perEmail = node({ type: 'n8n-nodes-base.splitOut', version: 1.1, config: { name: 'One Item per Email', parameters: { fieldToSplitOut: 'results' } } });

const approved = node({ type: 'n8n-nodes-base.filter', version: 2.4, config: {
  name: 'Approved to Send',
  parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 }, combinator: 'and', conditions: [
    { leftValue: expr('{{ $json.action }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'send' },
    { leftValue: expr('{{ $json.to }}'), operator: { type: 'string', operation: 'notEmpty', singleValue: true } }
  ] } }
} });

const sendEmail = node({ type: 'n8n-nodes-base.emailSend', version: 2.2, config: {
  name: 'Send Email',
  retryOnFail: true, maxTries: 2, waitBetweenTries: 3000,
  parameters: {
    resource: 'email', operation: 'send',
    fromEmail: 'LOVEWANSHI Enterprises <no-reply@lovewanshienterprises.com>',
    toEmail: expr('{{ $json.to }}'),
    subject: expr('{{ ($json.is_test ? "[TEST] " : "") + $json.subject }}'),
    emailFormat: 'html',
    html: expr('{{ $json.html }}'),
    options: { appendAttribution: false, replyTo: 'lovewanshienterprises@gmail.com' }
  },
  credentials: { smtp: newCredential('LOVEWANSHI Resend') }   // Resend SMTP: smtp.resend.com:465, user "resend"
} });

const reportSent = node({ type: 'n8n-nodes-base.httpRequest', version: 4.5, config: {
  name: 'Report Sent',
  retryOnFail: true, maxTries: 3, waitBetweenTries: 2000,
  parameters: {
    method: 'POST',
    url: 'https://hmvigwwbphxphrhbyjxn.supabase.co/functions/v1/automation/result',
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendBody: true, contentType: 'json', specifyBody: 'json',
    jsonBody: expr('{{ JSON.stringify({ delivery_id: $("Approved to Send").item.json.delivery_id, status: "sent", provider_id: $json.messageId || $json.id || null }) }}')
  },
  credentials: { httpHeaderAuth: newCredential('LOVEWANSHI Automation') }
} });

const reportFailed = node({ type: 'n8n-nodes-base.httpRequest', version: 4.5, config: {
  name: 'Report Failed',
  retryOnFail: true, maxTries: 3, waitBetweenTries: 2000,
  parameters: {
    method: 'POST',
    url: 'https://hmvigwwbphxphrhbyjxn.supabase.co/functions/v1/automation/result',
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendBody: true, contentType: 'json', specifyBody: 'json',
    jsonBody: expr('{{ JSON.stringify({ delivery_id: $("Approved to Send").item.json.delivery_id, status: "failed", error: String($json.error?.message || $json.error || "Email could not be sent").slice(0, 400) }) }}')
  },
  credentials: { httpHeaderAuth: newCredential('LOVEWANSHI Automation') }
} });

export default workflow('lovewanshi-email', 'LOVEWANSHI - Email Notifications', { settings: { timezone: 'Asia/Kolkata', callerPolicy: 'workflowsFromSameOwner' } })
  .add(fromWorkflows)
  .to(claim)
  .to(perEmail)
  .to(approved)
  .to(sendEmail.onError(reportFailed))
  .add(sendEmail)
  .to(reportSent);
