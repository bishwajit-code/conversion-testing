import { useEffect, useState } from 'react'
import { clearLegacyConfig, defaultPostbackConfig, sendPostback } from './postbackConfig.js'
import CpmPublisherTest from './CpmPublisherTest.jsx'
import BrowserTrackingTest from './BrowserTrackingTest.jsx'

const fields = [
  ['event_id', 'Offer event ID', 'e.g. 1'],
  ['adv_event_id', 'Advertiser event ID', 'Use instead of offer event ID'],
  ['amount', 'Sale amount', 'e.g. 49.95'],
  ['exact_sale_amount', 'Exact sale amount', 'e.g. 49.95'],
  ['currency', 'Currency', 'e.g. USD'],
  ['transaction_id', 'Transaction ID', 'Optional'],
  ['order_id', 'Order ID', 'Optional'],
  ['order_occurrence_id', 'Order occurrence ID', 'Optional'],
  ['user_id', 'User ID', 'Optional'],
  ['email', 'Email', 'Optional'],
]

function App() {
  const [config, setConfig] = useState(defaultPostbackConfig)
  const [values, setValues] = useState(() => ({
    attribution: 'click',
    clickId: new URLSearchParams(window.location.search).get('click_id')?.trim() || '',
    impression_id: new URLSearchParams(window.location.search).get('impression_id')?.trim() || '',
    token: '',
  }))
  const [result, setResult] = useState({ status: 'idle', detail: 'Open this page through a tracking link or enter a click ID, then configure and send a postback.' })
  const [sending, setSending] = useState(false)

  useEffect(() => { clearLegacyConfig() }, [])

  function changeConfig(event) {
    const { name, value } = event.target
    setConfig((current) => ({ ...current, [name]: value }))
  }
  function changeValue(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
  }
  async function handleSubmit(event) {
    event.preventDefault()
    if (sending) return
    setSending(true)
    setResult({ status: 'sending', detail: 'Sending the postback request…' })
    const next = await sendPostback(config, values)
    setResult(next)
    setSending(false)
  }
  function reset() {
    setConfig(defaultPostbackConfig)
    setValues({ attribution: 'click', clickId: new URLSearchParams(window.location.search).get('click_id')?.trim() || '', impression_id: new URLSearchParams(window.location.search).get('impression_id')?.trim() || '', token: '' })
    setResult({ status: 'idle', detail: 'Configuration cleared. Enter your endpoint and send a test when ready.' })
  }

  const title = {
    idle: 'Test a conversion', sending: 'Sending postback…', received: 'Endpoint responded',
    unverified: 'Request sent — unverified', error: 'Postback not confirmed',
  }[result.status]
  const tone = { idle: 'warning', sending: 'loading', received: 'success', unverified: 'warning', error: 'error' }[result.status]

  return (
    <main className="page-shell">
      <section className="card">
        <div className={`status-icon ${tone}`} aria-hidden="true">{tone === 'success' ? '✓' : tone === 'error' ? '!' : '↗'}</div>
        <p className="eyebrow">Linkswatch test</p>
        <h1>{title}</h1>
        <p className="message" role="status" aria-live="polite">{result.detail}</p>

        <form className="config-form" onSubmit={handleSubmit}>
          <div className="form-heading">
            <div><p className="eyebrow">Runtime configuration</p><h2>Send a test conversion</h2></div>
            <span className="saved-note">Kept in this tab only</span>
          </div>
          <p className="field-help">Nothing is sent automatically. The token is kept in memory and sent to the endpoint you enter when you select Send postback.</p>
          <label>Postback URL
            <input name="postbackUrl" type="url" value={config.postbackUrl} onChange={changeConfig} placeholder="https://your-tracking-domain.example/api/v1/postback" spellCheck="false" autoComplete="off" />
          </label>
          <label>Postback token <span className="optional">Leave empty to test missing-token handling</span>
            <input name="token" type="password" value={values.token} onChange={changeValue} placeholder="Enter advertiser postback token" autoComplete="off" spellCheck="false" />
          </label>
          <label>Attribution method
            <select name="attribution" value={values.attribution} onChange={changeValue}>
              <option value="click">Click ID</option>
              <option value="impression">View-through: impression ID</option>
              <option value="campaign_email">Email ownership: campaign ID and email</option>
            </select>
          </label>
          {values.attribution === 'click' && <div className="form-row">
            <label>Click ID
              <input name="clickId" value={values.clickId} onChange={changeValue} placeholder="Captured from the landing URL or entered here" autoComplete="off" spellCheck="false" />
            </label>
            <label>Click ID parameter
              <input name="clickIdParam" value={config.clickIdParam} onChange={changeConfig} spellCheck="false" />
            </label>
          </div>}
          {values.attribution === 'impression' && <label>Impression ID
            <input name="impression_id" value={values.impression_id || ''} onChange={changeValue} placeholder="Enter an impression ID" autoComplete="off" spellCheck="false" />
          </label>}
          {values.attribution === 'campaign_email' && <div className="form-row">
            <label>Campaign ID<input name="campaign_id" value={values.campaign_id || ''} onChange={changeValue} autoComplete="off" spellCheck="false" /></label>
            <label>Email<input name="email" type="email" value={values.email || ''} onChange={changeValue} autoComplete="off" spellCheck="false" /></label>
          </div>}
          <label>Response mode
            <select name="fetchMode" value={config.fetchMode} onChange={changeConfig}>
              <option value="no-cors">No CORS — send only, response hidden</option>
              <option value="cors">CORS — show HTTP status if allowed</option>
            </select>
          </label>
          <p className="field-help">Some tracking endpoints do not allow CORS. In no-CORS mode, the browser cannot confirm whether a conversion was accepted.</p>
          <details className="advanced">
            <summary>Conversion fields (optional)</summary>
            <p className="field-help">Use either event ID or advertiser event ID. Exact sale amount requires a currency; if both amount fields are set, they must match. Reuse IDs to test duplicate handling.</p>
            <div className="advanced-grid">
              {fields.filter(([name]) => name !== 'email' || values.attribution !== 'campaign_email').map(([name, label, placeholder]) => (
                <label key={name}>{label}<input name={name} value={values[name] || ''} onChange={changeValue} placeholder={placeholder} autoComplete="off" spellCheck="false" /></label>
              ))}
            </div>
          </details>
          <div className="form-actions">
            <button type="submit" disabled={sending}>{sending ? 'Sending…' : 'Send postback'}</button>
            <button type="button" className="button-secondary" onClick={reset} disabled={sending}>Clear fields</button>
          </div>
        </form>
        <CpmPublisherTest />
        <BrowserTrackingTest />
      </section>
    </main>
  )
}

export default App
