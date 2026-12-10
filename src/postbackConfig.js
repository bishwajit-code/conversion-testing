export const STORAGE_KEY = 'linkswatch.postback.config'

// Never import a VITE_POSTBACK_URL here: Vite embeds VITE_* values in public assets.
export const defaultPostbackConfig = Object.freeze({ postbackUrl: '', clickIdParam: 'click_id', fetchMode: 'no-cors' })

export function normalizePostbackConfig(config = {}) {
  return {
    postbackUrl: String(config.postbackUrl ?? '').trim(),
    clickIdParam: String(config.clickIdParam ?? '').trim() || 'click_id',
    fetchMode: config.fetchMode === 'cors' ? 'cors' : 'no-cors',
  }
}

export function clearLegacyConfig(storage) {
  try {
    const target = storage ?? globalThis.localStorage
    target?.removeItem(STORAGE_KEY)
  } catch {
    // Storage can be unavailable; the test still works in memory.
  }
}

const secretName = /token|secret|password|credential|api[_-]?key|authorization/i
const optionalFields = ['event_id', 'adv_event_id', 'amount', 'currency', 'exact_sale_amount', 'order_id', 'order_occurrence_id', 'transaction_id', 'user_id', 'email']
const attributionFields = ['impression_id', 'campaign_id']
const unresolved = /\{[^{}]*\}/

function configuredValue(url, values, field) {
  const supplied = String(values[field] ?? '').trim()
  if (supplied) return supplied
  const fromUrl = (url.searchParams.get(field) ?? '').trim()
  return fromUrl === `{${field}}` ? '' : fromUrl
}

export function validatePostbackConfig(config, values = {}) {
  const { postbackUrl, clickIdParam } = normalizePostbackConfig(config)
  if (!postbackUrl) return 'Enter a postback URL.'
  let url
  try {
    url = new URL(postbackUrl.replaceAll('{click_id}', 'test-click-id'))
  } catch {
    return 'Enter a valid absolute postback URL.'
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    return 'Use HTTPS, or HTTP for a local test endpoint.'
  }
  if (url.username || url.password) return 'Remove credentials from the postback URL.'
  if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(clickIdParam) || secretName.test(clickIdParam) || [...optionalFields, ...attributionFields].includes(clickIdParam)) {
    return 'Enter a valid click ID parameter name distinct from token and conversion fields.'
  }
  try {
    if (unresolved.test(decodeURIComponent(url.pathname))) return 'Replace unresolved placeholders in the endpoint path.'
  } catch {
    return 'Enter a valid absolute postback URL.'
  }
  for (const [key, value] of url.searchParams) {
    if (secretName.test(key) && !(key === 'token' && ['{server_postback_token}', '{token}', ''].includes(value))) {
      return 'Remove credentials from the URL and enter the token in the token field.'
    }
    if (unresolved.test(value) && !((key === 'token' && ['{server_postback_token}', '{token}'].includes(value)) || ([...optionalFields, ...attributionFields].includes(key) && value === `{${key}}`))) {
      return 'Replace unresolved placeholders in the postback URL.'
    }
  }
  for (const field of [...optionalFields, ...attributionFields]) {
    if (url.searchParams.getAll(field).length > 1) return `Remove duplicate ${field} parameters from the postback URL.`
    if (unresolved.test(String(values[field] ?? ''))) return `Replace the ${field} placeholder with a value.`
  }
  const attribution = values.attribution || 'click'
  if (!['click', 'impression', 'campaign_email'].includes(attribution)) return 'Select an attribution method.'
  if (attribution === 'click' && !String(values.clickId ?? '').trim()) return 'Enter a click ID or open the landing page through a tracking link.'
  if (attribution === 'impression' && !configuredValue(url, values, 'impression_id')) return 'Enter an impression ID.'
  if (attribution === 'campaign_email' && (!configuredValue(url, values, 'campaign_id') || !configuredValue(url, values, 'email'))) return 'Enter a campaign ID and email for view-through attribution.'
  const eventId = configuredValue(url, values, 'event_id')
  const advertiserEventId = configuredValue(url, values, 'adv_event_id')
  if (eventId && advertiserEventId) return 'Enter either an event ID or an advertiser event ID, not both.'
  for (const field of ['amount', 'exact_sale_amount']) {
    const value = configuredValue(url, values, field)
    if (value && (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value) || (field === 'exact_sale_amount' && Number(value) <= 0))) {
      return field === 'amount' ? 'Amount must be a non-negative decimal.' : 'Exact sale amount must be a positive decimal.'
    }
  }
  const amount = configuredValue(url, values, 'amount')
  const exact = configuredValue(url, values, 'exact_sale_amount')
  const canonical = (value) => value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value
  if (amount && exact && canonical(amount) !== canonical(exact)) return 'Amount and exact sale amount must match when both are provided.'
  const currency = configuredValue(url, values, 'currency')
  if (currency && !/^[A-Za-z]{3}$/.test(currency)) return 'Currency must be a three-letter code, such as USD.'
  if (exact && !currency) return 'Enter a currency with the exact sale amount.'
  return ''
}

export function makePostbackUrl(config, values) {
  const { postbackUrl, clickIdParam } = normalizePostbackConfig(config)
  const clickId = String(values.clickId ?? '').trim()
  const url = new URL(postbackUrl.replaceAll('{click_id}', encodeURIComponent(clickId)))
  const token = String(values.token ?? '').trim()
  const attribution = values.attribution || 'click'
  const impressionId = configuredValue(url, values, 'impression_id')
  const campaignId = configuredValue(url, values, 'campaign_id')
  // Keep exactly one attribution path, regardless of defaults in a pasted URL.
  for (const key of new Set(['click_id', clickIdParam, ...attributionFields])) url.searchParams.delete(key)
  if (attribution === 'click') url.searchParams.set(clickIdParam, clickId)
  if (attribution === 'impression') url.searchParams.set('impression_id', impressionId)
  if (attribution === 'campaign_email') url.searchParams.set('campaign_id', campaignId)
  url.searchParams.delete('token')
  if (token) url.searchParams.set('token', token)
  for (const key of optionalFields) {
    const value = configuredValue(url, values, key)
    if (value) url.searchParams.set(key, key === 'currency' ? value.toUpperCase() : value)
    else if ((url.searchParams.get(key) ?? '') === `{${key}}`) url.searchParams.delete(key)
  }
  return url.toString()
}

export async function sendPostback(config, values, fetcher = globalThis.fetch) {
  const error = validatePostbackConfig(config, values)
  if (error) return { status: 'error', detail: error }
  try {
    const response = await fetcher(makePostbackUrl(config, values), {
      method: 'GET', mode: normalizePostbackConfig(config).fetchMode, cache: 'no-store', referrerPolicy: 'no-referrer',
    })
    if (response.type === 'opaque') {
      return { status: 'unverified', detail: 'Request sent, but the browser hid the response. Check the tracking platform for the conversion.' }
    }
    if (!response.ok) return { status: 'error', detail: `Postback returned HTTP ${response.status}. Check the tracking platform for details.` }
    return { status: 'received', detail: `Endpoint returned HTTP ${response.status}. Check the tracking platform to confirm the conversion was recorded.` }
  } catch {
    return { status: 'error', detail: 'The request failed or was blocked by the browser. Check the endpoint, network, and CORS settings.' }
  }
}
