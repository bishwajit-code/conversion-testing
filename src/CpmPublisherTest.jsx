import { useRef, useState } from 'react'
import { cpmOffers, createImpression, retryImpression, sendImpression } from './impressionTracking.js'

export default function CpmPublisherTest() {
  const [campaignId, setCampaignId] = useState(cpmOffers[0].campaignId)
  const [lastImpression, setLastImpression] = useState(null)
  const [sending, setSending] = useState(false)
  const [status, setStatus] = useState('')
  const pending = useRef(false)

  function changeCampaign(event) {
    if (pending.current) return
    setCampaignId(event.target.value)
    setLastImpression(null)
    setStatus('')
  }

  async function send(retry) {
    if (pending.current || (retry && !lastImpression)) return

    pending.current = true
    setSending(true)
    setStatus(retry ? 'Retrying the same impression…' : 'Sending a new impression…')

    try {
      const impression = retry ? lastImpression : createImpression(campaignId)
      setLastImpression(impression)
      if (retry) {
        await retryImpression(impression)
        setStatus('Retry dispatched. Check the Dev impression and offer reports for recorded results.')
      } else {
        await sendImpression(impression)
        setStatus('Pixel returned. Check the Dev impression and offer reports for recorded results.')
      }
    } catch (error) {
      setStatus(error.message)
    } finally {
      setSending(false)
      pending.current = false
    }
  }

  return (
    <section className="config-form" aria-labelledby="cpm-impressions-heading">
      <div className="form-heading">
        <div><h2 id="cpm-impressions-heading">Dev CPM impressions</h2></div>
      </div>
      <p className="field-help">Send a new impression to create an event ID. Retry resends that impression’s exact URL.</p>
      <label>Campaign and publisher
        <select value={campaignId} onChange={changeCampaign} disabled={sending}>
          {cpmOffers.map((offer) => (
            <option key={offer.campaignId} value={offer.campaignId}>
              {offer.campaignId} · Publisher {offer.publisherId}
            </option>
          ))}
        </select>
      </label>
      <div className="form-actions">
        <button type="button" disabled={sending} onClick={() => send(false)}>New impression</button>
        <button type="button" className="button-secondary" disabled={sending || !lastImpression} onClick={() => send(true)}>
          Retry same impression
        </button>
      </div>
      {lastImpression && <dl className="details">
        <div><dt>Impression event ID</dt><dd>{lastImpression.eventId}</dd></div>
        <div><dt>Impression URL</dt><dd>{lastImpression.url}</dd></div>
      </dl>}
      <p className="field-help" role="status" aria-live="polite">{status}</p>
    </section>
  )
}
