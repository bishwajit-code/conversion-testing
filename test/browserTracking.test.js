import test from 'node:test'
import assert from 'node:assert/strict'
import { conversionConfig, directClickConfig, devBase, pixelURL, loadDevSDK, retryPixel } from '../src/browserTracking.js'

const values = {
  integrationId: 'integration',
  campaignId: 'campaign',
  publisherId: 'publisher',
  clickId: 'click',
  orderId: 'order',
  eventId: 'lead',
}

test('direct click requires integration, campaign and publisher', () => {
  assert.deepEqual(directClickConfig(values), {
    integrationId: 'integration', campaignId: 'campaign', publisherId: 'publisher',
  })
  assert.throws(() => directClickConfig({ ...values, publisherId: '' }), /Publisher ID/)
})

test('conversion uses explicit click and order identities and optional event', () => {
  assert.deepEqual(conversionConfig(values), {
    integrationId: 'integration', campaignId: 'campaign', clickId: 'click', orderId: 'order', eventId: 'lead',
  })
  assert.throws(() => conversionConfig({ ...values, orderId: '' }), /Order ID/)
  assert.equal(conversionConfig({ ...values, eventId: '' }).eventId, undefined)
})

test('pixel and iframe retries preserve the same URL and identities', () => {
  for (const method of ['pixel', 'iframe']) {
    const first = pixelURL(method, values)
    assert.equal(pixelURL(method, values), first)
    const url = new URL(first)
    assert.equal(url.origin + '/api/v1', devBase)
    assert.equal(url.pathname, '/api/v1/' + method)
    assert.equal(url.searchParams.get('integration_id'), 'integration')
    assert.equal(url.searchParams.get('click_id'), 'click')
    assert.equal(url.searchParams.get('order_id'), 'order')
    assert.equal(url.searchParams.get('event_id'), 'lead')
    assert.equal(url.searchParams.has('token'), false)
  }
  assert.throws(() => pixelURL('postback', values), /Unsupported/)
})

test('SDK is not loaded until requested and uses the fixed Dev origin', async () => {
  let appended
  const doc = {
    createElement: () => ({}),
    head: { appendChild(script) { appended = script } },
  }
  const scope = {}
  assert.equal(appended, undefined)
  const loading = loadDevSDK(doc, scope)
  assert.equal(appended.src, devBase + '/scripts/linkswatch.js')
  scope.LinksWatch = { click() {}, conversion() {} }
  appended.onload()
  assert.equal(await loading, scope.LinksWatch)
})

test('pixel replay makes a no-store request with the identical URL', async () => {
  const url = pixelURL('pixel', values)
  let request
  await retryPixel(url, async (...args) => { request = args })
  assert.deepEqual(request, [url, { method: 'GET', mode: 'no-cors', credentials: 'omit', cache: 'no-store' }])
})
