import { useRef, useState } from 'react'
import { conversionConfig, directClickConfig, loadDevSDK, pixelURL, retryPixel } from './browserTracking.js'

const empty = {
  integrationId: '',
  campaignId: '',
  publisherId: '',
  clickId: new URLSearchParams(window.location.search).get('click_id') || '',
  orderId: '',
  eventId: '',
}

export default function BrowserTrackingTest() {
  const [values, setValues] = useState(empty)
  const [status, setStatus] = useState('')
  const [sending, setSending] = useState(false)
  const [pixel, setPixel] = useState(null)
  const pending = useRef(false)
  const sequence = useRef(0)

  function change(event) {
    const { name, value } = event.target
    setValues((previous) => ({ ...previous, [name]: value }))
  }

  async function invoke(action) {
    if (pending.current) return
    pending.current = true
    setSending(true)
    setStatus('Sending…')
    try {
      if (action === 'direct') {
        const config = directClickConfig(values)
        const sdk = await loadDevSDK()
        const result = await sdk.click(config)
        if (!result?.transaction_id) throw new Error('No click ID was returned. Check the Dev click report.')
        setValues((previous) => ({ ...previous, clickId: result.transaction_id }))
        setStatus(result.cached
          ? 'The SDK reused a cached click ID. No new direct click was sent.'
          : 'Direct click returned. Check the Dev click report.')
      } else if (action === 'clear') {
        const integrationId = values.integrationId.trim()
        const campaignId = values.campaignId.trim()
        if (!integrationId || !campaignId) throw new Error('Browser integration ID and campaign ID are required.')
        const sdk = await loadDevSDK()
        if (typeof sdk.clear !== 'function') throw new Error('This SDK does not support clearing attribution.')
        sdk.clear({ integrationId, campaignId })
        setValues((previous) => ({ ...previous, clickId: '' }))
        setStatus('SDK attribution and visitor state cleared for this integration and campaign.')
      } else if (action === 'js') {
        const config = conversionConfig(values)
        const sdk = await loadDevSDK()
        await sdk.conversion(config)
        setStatus('SDK conversion returned a receipt. Check the Dev conversion and ledger reports.')
      } else if (action === 'retry') {
        if (!pixel) throw new Error('Send an image or iframe pixel first.')
        await retryPixel(pixel.url)
        setStatus('Retry dispatched. Check the Dev conversion and ledger reports.')
      } else {
        const url = pixelURL(action, values)
        sequence.current += 1
        setPixel({ method: action, url, key: sequence.current })
        setStatus('Browser conversion element created. Check the Dev conversion and ledger reports.')
      }
    } catch (error) {
      setStatus(error.message || 'Request failed. Check the Dev reports before retrying.')
    } finally {
      pending.current = false
      setSending(false)
    }
  }

  return (
    <section className="config-form" aria-labelledby="browser-tracking-heading">
      <div className="form-heading"><h2 id="browser-tracking-heading">Dev browser tracking</h2></div>
      <p className="field-help">Requests run only when selected. Use an approved browser integration for this page. Keep the same click and order IDs for a retry.</p>
      <label>Browser integration ID<input name="integrationId" value={values.integrationId} onChange={change} autoComplete="off" /></label>
      <div className="form-row">
        <label>Campaign ID<input name="campaignId" value={values.campaignId} onChange={change} autoComplete="off" /></label>
        <label>Publisher ID<input name="publisherId" value={values.publisherId} onChange={change} autoComplete="off" /></label>
      </div>
      <div className="form-row">
        <label>Browser click ID<input name="clickId" value={values.clickId} onChange={change} autoComplete="off" /></label>
        <label>Order ID<input name="orderId" value={values.orderId} onChange={change} autoComplete="off" /></label>
      </div>
      <label>Offer event ID (optional)<input name="eventId" value={values.eventId} onChange={change} autoComplete="off" /></label>
      <div className="form-actions">
        <button type="button" disabled={sending} onClick={() => invoke('direct')}>Send direct click</button>
        <button type="button" disabled={sending} onClick={() => invoke('js')}>Send SDK conversion</button>
      </div>
      <button type="button" className="button-secondary" disabled={sending} onClick={() => invoke('clear')}>Clear SDK attribution for this campaign</button>
      <div className="form-actions">
        <button type="button" disabled={sending} onClick={() => invoke('pixel')}>Send image pixel</button>
        <button type="button" disabled={sending} onClick={() => invoke('iframe')}>Send iframe pixel</button>
      </div>
      <button type="button" className="button-secondary" disabled={sending || !pixel} onClick={() => invoke('retry')}>Retry last pixel</button>
      {pixel?.method === 'pixel' && <img key={pixel.key} src={pixel.url} width="1" height="1" alt="" style={{ display: 'none' }} />}
      {pixel?.method === 'iframe' && <iframe key={pixel.key} src={pixel.url} width="1" height="1" title="Dev conversion pixel" style={{ border: 0, display: 'none' }} />}
      <p className="field-help" role="status" aria-live="polite">{status}</p>
    </section>
  )
}
