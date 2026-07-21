import { useEffect, useMemo, useRef, useState } from 'react'

const postbackBaseUrl = import.meta.env.VITE_POSTBACK_URL?.trim()
const postbackClickIdParam =
  import.meta.env.VITE_POSTBACK_CLICK_ID_PARAM?.trim() || 'click_id'
const fetchMode = import.meta.env.VITE_POSTBACK_FETCH_MODE === 'cors' ? 'cors' : 'no-cors'

function makePostbackUrl(baseUrl, clickId) {
  if (baseUrl.includes('{click_id}')) {
    return baseUrl.replaceAll('{click_id}', encodeURIComponent(clickId))
  }

  const url = new URL(baseUrl)
  url.searchParams.set(postbackClickIdParam, clickId)
  return url.toString()
}

function App() {
  const clickId = useMemo(
    () => new URLSearchParams(window.location.search).get('click_id')?.trim() || '',
    [],
  )
  const [postback, setPostback] = useState({ status: 'idle', url: '', detail: '' })
  const sentRef = useRef(false)

  useEffect(() => {
    if (sentRef.current || !clickId || !postbackBaseUrl) return
    sentRef.current = true

    let postbackUrl
    try {
      postbackUrl = makePostbackUrl(postbackBaseUrl, clickId)
    } catch {
      setPostback({
        status: 'error',
        url: postbackBaseUrl,
        detail: 'VITE_POSTBACK_URL is not a valid absolute URL.',
      })
      return
    }

    setPostback({ status: 'sending', url: postbackUrl, detail: '' })

    fetch(postbackUrl, {
      method: 'GET',
      mode: fetchMode,
      cache: 'no-store',
      keepalive: true,
    })
      .then((response) => {
        if (fetchMode === 'cors' && !response.ok) {
          throw new Error(`Postback returned HTTP ${response.status}.`)
        }

        setPostback({
          status: 'success',
          url: postbackUrl,
          detail:
            fetchMode === 'no-cors'
              ? 'Request sent. The response is hidden because no-cors mode is enabled.'
              : `Postback accepted (HTTP ${response.status}).`,
        })
      })
      .catch((error) => {
        setPostback({ status: 'error', url: postbackUrl, detail: error.message })
      })
  }, [clickId])

  const state = !clickId
    ? {
        tone: 'warning',
        title: 'Missing click_id',
        detail: 'Open this page with a click_id query parameter to fire the postback.',
      }
    : !postbackBaseUrl
      ? {
          tone: 'warning',
          title: 'Postback URL not configured',
          detail: 'Copy .env.example to .env and set VITE_POSTBACK_URL, then restart Vite.',
        }
      : postback.status === 'success'
        ? { tone: 'success', title: 'Conversion recorded', detail: postback.detail }
        : postback.status === 'error'
          ? { tone: 'error', title: 'Postback failed', detail: postback.detail }
          : { tone: 'loading', title: 'Sending postback…', detail: 'Please keep this page open.' }

  return (
    <main className="page-shell">
      <section className="card">
        <div className={`status-icon ${state.tone}`} aria-hidden="true">
          {state.tone === 'success' ? '✓' : state.tone === 'error' ? '!' : '↗'}
        </div>
        <p className="eyebrow">Linkswatch test</p>
        <h1>{state.title}</h1>
        <p className="message">{state.detail}</p>

        <dl className="details">
          <div>
            <dt>Click ID</dt>
            <dd>{clickId || 'Not provided'}</dd>
          </div>
          {postback.url && (
            <div>
              <dt>Postback request</dt>
              <dd>{postback.url}</dd>
            </div>
          )}
        </dl>
      </section>
    </main>
  )
}

export default App
