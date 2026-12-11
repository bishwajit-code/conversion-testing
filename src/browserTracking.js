export const devBase = 'https://noman.dev.checkmysolarquote.com/api/v1'

function required(value, label) {
  const result = String(value || '').trim()
  if (!result) throw new Error(`${label} is required.`)
  return result
}

export function directClickConfig(values) {
  return {
    integrationId: required(values.integrationId, 'Browser integration ID'),
    campaignId: required(values.campaignId, 'Campaign ID'),
    publisherId: required(values.publisherId, 'Publisher ID'),
  }
}

export function conversionConfig(values) {
  const result = {
    integrationId: required(values.integrationId, 'Browser integration ID'),
    campaignId: required(values.campaignId, 'Campaign ID'),
    clickId: required(values.clickId, 'Click ID'),
    orderId: required(values.orderId, 'Order ID'),
  }
  if (values.eventId?.trim()) result.eventId = values.eventId.trim()
  return result
}

export function pixelURL(method, values) {
  if (method !== 'pixel' && method !== 'iframe') throw new Error('Unsupported browser conversion method.')
  const config = conversionConfig(values)
  const params = new URLSearchParams({
    integration_id: config.integrationId,
    campaign_id: config.campaignId,
    click_id: config.clickId,
    order_id: config.orderId,
  })
  if (config.eventId) params.set('event_id', config.eventId)
  return `${devBase}/${method}?${params.toString()}`
}

export async function loadDevSDK(doc = document, scope = window) {
  if (scope.LinksWatch?.click && scope.LinksWatch?.conversion) return scope.LinksWatch
  await new Promise((resolve, reject) => {
    const script = doc.createElement('script')
    script.src = `${devBase}/scripts/linkswatch.js`
    script.onload = resolve
    script.onerror = () => reject(new Error('Dev tracking SDK could not be loaded.'))
    doc.head.appendChild(script)
  })
  if (!scope.LinksWatch?.click || !scope.LinksWatch?.conversion) throw new Error('Dev tracking SDK did not initialize.')
  return scope.LinksWatch
}

// A retry uses the identical identity and URL while bypassing the image cache.
export async function retryPixel(url, request = fetch) {
  await request(url, { method: 'GET', mode: 'no-cors', credentials: 'omit', cache: 'no-store' })
}
