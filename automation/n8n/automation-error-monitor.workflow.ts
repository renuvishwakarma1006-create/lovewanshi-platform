// n8n Workflow SDK source of "LOVEWANSHI - Automation Error Monitor" (id TM9XUbTkc9JwVzjM).
// Error workflow: logs the failure in Supabase and alerts the owner (email + in-app; owner contact resolved by Supabase).
const workflowFailed = trigger({ type: 'n8n-nodes-base.errorTrigger', version: 1, config: { name: 'Workflow Failed', parameters: {} } });

const logFailure = node({ type: 'n8n-nodes-base.httpRequest', version: 4.5, config: {
  name: 'Log Failure in Supabase',
  onError: 'continueRegularOutput',
  retryOnFail: true, maxTries: 3, waitBetweenTries: 3000,
  parameters: {
    method: 'POST',
    url: 'https://hmvigwwbphxphrhbyjxn.supabase.co/functions/v1/automation/run',
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendBody: true, contentType: 'json', specifyBody: 'json',
    jsonBody: expr('{{ JSON.stringify({ workflow: String($json.workflow?.name || "unknown").replace(/^LOVEWANSHI - /, ""), execution_id: String($json.execution?.id ?? $now.toMillis()), status: "error", error: String(($json.execution?.lastNodeExecuted ? "[" + $json.execution.lastNodeExecuted + "] " : "") + ($json.execution?.error?.message || "Unknown error")).slice(0, 900) }) }}')
  },
  credentials: { httpHeaderAuth: newCredential('LOVEWANSHI Automation') }
} });

const buildAlert = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Build Owner Alert', parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: "const e = $('Workflow Failed').first().json;\nconst wf = String(e.workflow?.name || 'A LOVEWANSHI workflow');\nconst msg = String(e.execution?.error?.message || 'Unknown error').slice(0, 300);\nconst where = e.execution?.lastNodeExecuted || '-';\nconst id = String(e.execution?.id ?? Date.now());\nconst when = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });\nconst esc = (s) => String(s).replace(/[&<>\"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[c]));\nconst html = '<div style=\"font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden\">'\n  + '<div style=\"background:#073B32;color:#fff;padding:14px 18px;font-weight:bold\">LOVEWANSHI \u2014 automation problem</div>'\n  + '<div style=\"padding:18px;color:#1f2937;font-size:14px;line-height:1.5\">'\n  + '<p><b>' + esc(wf) + '</b> stopped with an error.</p>'\n  + '<p>Step: ' + esc(where) + '<br>Error: ' + esc(msg) + '<br>Time: ' + esc(when) + '</p>'\n  + '<p>Open <b>Owner \u2192 Automation</b> on the website, or the execution in n8n, to see the details. Messages that failed stay recorded and are not lost.</p>'\n  + (e.execution?.url ? '<p><a href=\"' + esc(e.execution.url) + '\">Open this execution in n8n</a></p>' : '')\n  + '</div></div>';\nreturn [\n  { json: { source_workflow: 'Automation Error Monitor', channel: 'email', recipient_role: 'owner', dedupe_key: 'error:' + id + ':email:owner', subject: 'Automation problem: ' + wf, html, text: wf + ' failed at ' + where + ': ' + msg } },\n  { json: { source_workflow: 'Automation Error Monitor', channel: 'in_app', recipient_role: 'owner', dedupe_key: 'error:' + id + ':in_app:owner', title: 'Automation problem', body: wf + ' failed at \"' + where + '\": ' + msg, link: '/app/owner/automation', kind: 'alert' } },\n];" } } });

const sendEmail = node({ type: 'n8n-nodes-base.executeWorkflow', version: 1.4, config: { name: 'Send Alert Email', onError: 'continueRegularOutput',
  parameters: { source: 'database', workflowId: { __rl: true, mode: 'id', value: '0FTDWRJleS3uOfwn' }, mode: 'once', options: { waitForSubWorkflow: true } } } });
const sendInApp = node({ type: 'n8n-nodes-base.executeWorkflow', version: 1.4, config: { name: 'Send In-app Alert', onError: 'continueRegularOutput',
  parameters: { source: 'database', workflowId: { __rl: true, mode: 'id', value: 'fhsyfIxfYovmqAxb' }, mode: 'once', options: { waitForSubWorkflow: true } } } });

export default workflow('lovewanshi-error-monitor', 'LOVEWANSHI - Automation Error Monitor', { settings: { timezone: 'Asia/Kolkata' } })
  .add(workflowFailed)
  .to(logFailure)
  .to(buildAlert)
  .to(sendEmail)
  .add(buildAlert)
  .to(sendInApp);
