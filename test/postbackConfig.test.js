import test from 'node:test'
import assert from 'node:assert/strict'
import { STORAGE_KEY, clearLegacyConfig, makePostbackUrl, validatePostbackConfig, sendPostback } from '../src/postbackConfig.js'

const config = { postbackUrl: 'https://example.com/api/v1/postback', clickIdParam: 'click_id', fetchMode: 'cors' }
const values = { clickId: 'abc /123', token: 'secret+&value' }

test('constructs a token-authenticated URL with optional conversion data and preserves other parameters', () => {
  const url = new URL(makePostbackUrl({ ...config, postbackUrl: `${config.postbackUrl}?source=qa&token={server_postback_token}` }, {
    ...values, amount: '49.95', exact_sale_amount: '49.95', currency: 'usd', event_id: '1', order_id: 'o&1',
  }))
  assert.equal(url.searchParams.get('source'), 'qa')
  assert.equal(url.searchParams.get('token'), values.token)
  assert.equal(url.searchParams.get('click_id'), values.clickId)
  assert.equal(url.searchParams.get('event_id'), '1')
  assert.equal(url.searchParams.get('currency'), 'USD')
  assert.equal(url.searchParams.get('order_id'), 'o&1')
  assert.equal(url.searchParams.get('exact_sale_amount'), '49.95')
})

test('supports click ID placeholders and custom parameter names', () => {
  const url = new URL(makePostbackUrl({ ...config, postbackUrl: 'https://example.com/p/{click_id}', clickIdParam: 'cid' }, values))
  assert.equal(url.pathname, '/p/abc%20%2F123')
  assert.equal(url.searchParams.get('cid'), values.clickId)
})

test('rejects missing click IDs, credentials in URL, unsafe protocols and conflicting fields', () => {
  assert.match(validatePostbackConfig(config, {}), /click ID/)
  assert.match(validatePostbackConfig({ ...config, postbackUrl: 'https://example.com/?token=abc' }, values), /token field/)
  assert.match(validatePostbackConfig({ ...config, postbackUrl: 'http://example.com/' }, values), /HTTPS/)
  assert.match(validatePostbackConfig({ ...config, clickIdParam: 'token' }, values), /parameter name/)
  assert.match(validatePostbackConfig(config, { ...values, event_id: '1', adv_event_id: '2' }), /either/)
  assert.match(validatePostbackConfig(config, { ...values, amount: '4', exact_sale_amount: '5', currency: 'USD' }), /match/)
  assert.match(validatePostbackConfig(config, { ...values, exact_sale_amount: '0', currency: 'USD' }), /positive/)
  assert.match(validatePostbackConfig(config, { ...values, exact_sale_amount: '1.00' }), /currency/)
  assert.equal(validatePostbackConfig(config, { ...values, amount: '1.0', exact_sale_amount: '1.00', currency: 'USD' }), '')
})

test('cleans up the legacy stored URL without reading or retaining its contents', () => {
  let removed
  clearLegacyConfig({ removeItem: (key) => { removed = key } })
  assert.equal(removed, STORAGE_KEY)
})

test('opaque response is unverified, never described as a recorded conversion', async () => {
  let options
  const result = await sendPostback({ ...config, fetchMode: 'no-cors' }, values, async (_url, opts) => { options = opts; return { type: 'opaque', ok: false, status: 0 } })
  assert.equal(result.status, 'unverified')
  assert.match(result.detail, /hid the response/)
  assert.equal(options.referrerPolicy, 'no-referrer')
  assert.equal(JSON.stringify(result).includes(values.token), false)
})

test('handles visible HTTP results, network failure and validation without exposing tokens', async () => {
  assert.equal((await sendPostback(config, values, async () => ({ type: 'cors', ok: true, status: 200 }))).status, 'received')
  assert.match((await sendPostback(config, values, async () => ({ type: 'cors', ok: false, status: 403 }))).detail, /403/)
  const error = await sendPostback(config, values, async () => { throw new Error(`bad ${values.token}`) })
  assert.equal(error.status, 'error')
  assert.equal(error.detail.includes(values.token), false)
  let called = false
  await sendPostback(config, {}, async () => { called = true })
  assert.equal(called, false)
})

test('preserves event and conversion fields in a pasted endpoint and applies explicit overrides', () => {
  const pasted = { ...config, postbackUrl: `${config.postbackUrl}?event_id=42&amount=19.00&currency=usd&order_id=old&source=qa` }
  assert.equal(validatePostbackConfig(pasted, values), '')
  const retained = new URL(makePostbackUrl(pasted, values))
  assert.equal(retained.searchParams.get('event_id'), '42')
  assert.equal(retained.searchParams.get('amount'), '19.00')
  assert.equal(retained.searchParams.get('currency'), 'USD')
  assert.equal(retained.searchParams.get('order_id'), 'old')
  const overridden = new URL(makePostbackUrl(pasted, { ...values, event_id: '88', order_id: 'new' }))
  assert.equal(overridden.searchParams.get('event_id'), '88')
  assert.equal(overridden.searchParams.get('order_id'), 'new')
})

test('validates merged event IDs and amount/currency values before sending', async () => {
  const pasted = { ...config, postbackUrl: `${config.postbackUrl}?event_id=42&amount=19.00` }
  let called = false
  const conflict = await sendPostback(pasted, { ...values, adv_event_id: 'sales' }, async () => { called = true })
  assert.match(conflict.detail, /either/)
  assert.equal(called, false)
  assert.match(validatePostbackConfig(pasted, { ...values, exact_sale_amount: '20', currency: 'USD' }), /match/)
  assert.match(validatePostbackConfig({ ...config, postbackUrl: `${config.postbackUrl}?event_id=1&event_id=2` }, values), /duplicate/)
})

test('omits recognized unfilled placeholders and rejects unknown or embedded placeholders', () => {
  const pasted = { ...config, postbackUrl: `${config.postbackUrl}?token={server_postback_token}&click_id={click_id}&amount={amount}&currency={currency}&exact_sale_amount={exact_sale_amount}&event_id=42` }
  assert.equal(validatePostbackConfig(pasted, values), '')
  const result = new URL(makePostbackUrl(pasted, values))
  assert.equal(result.searchParams.get('token'), values.token)
  assert.equal(result.searchParams.has('amount'), false)
  assert.equal(result.searchParams.has('currency'), false)
  assert.equal(result.searchParams.has('exact_sale_amount'), false)
  assert.equal(result.searchParams.get('event_id'), '42')
  assert.match(validatePostbackConfig({ ...config, postbackUrl: `${config.postbackUrl}?source={unknown}` }, values), /placeholder/)
  assert.match(validatePostbackConfig({ ...config, postbackUrl: `${config.postbackUrl}?event_id=event-{event_id}` }, values), /placeholder/)
})

test('impression attribution requires an impression and excludes click and campaign IDs', () => {
  const pasted = { ...config, postbackUrl: `${config.postbackUrl}?click_id=old&campaign_id=123&event_id=2` }
  assert.match(validatePostbackConfig(pasted, { attribution: 'impression' }), /impression ID/)
  const request = { ...values, attribution: 'impression', impression_id: 'impression-123' }
  assert.equal(validatePostbackConfig(pasted, request), '')
  const url = new URL(makePostbackUrl(pasted, request))
  assert.equal(url.searchParams.get('impression_id'), 'impression-123')
  assert.equal(url.searchParams.has('click_id'), false)
  assert.equal(url.searchParams.has('campaign_id'), false)
  assert.equal(url.searchParams.get('event_id'), '2')
})

test('campaign and email attribution requires both and excludes click and impression IDs', () => {
  const pasted = { ...config, postbackUrl: `${config.postbackUrl}?click_id=old&impression_id=old&email=qa%40example.com` }
  assert.match(validatePostbackConfig(pasted, { attribution: 'campaign_email' }), /campaign ID and email/)
  const request = { ...values, attribution: 'campaign_email', campaign_id: '123' }
  assert.equal(validatePostbackConfig(pasted, request), '')
  const url = new URL(makePostbackUrl(pasted, request))
  assert.equal(url.searchParams.get('campaign_id'), '123')
  assert.equal(url.searchParams.get('email'), 'qa@example.com')
  assert.equal(url.searchParams.has('click_id'), false)
  assert.equal(url.searchParams.has('impression_id'), false)
})

test('click attribution strips other attribution IDs but preserves optional email', () => {
  const pasted = { ...config, postbackUrl: `${config.postbackUrl}?impression_id=old&campaign_id=123&email=qa%40example.com` }
  const url = new URL(makePostbackUrl(pasted, values))
  assert.equal(url.searchParams.get('click_id'), values.clickId)
  assert.equal(url.searchParams.has('impression_id'), false)
  assert.equal(url.searchParams.has('campaign_id'), false)
  assert.equal(url.searchParams.get('email'), 'qa@example.com')
})
