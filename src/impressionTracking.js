const endpoint = 'https://noman.dev.checkmysolarquote.com/api/v1/impression'

export const cpmOffers = [
  { campaignId: '1094', trackingId: 'ff09e3d00000000000000007', publisherId: '1021' },
  { campaignId: '1079', publisherId: '1021' },
  { campaignId: '1070', publisherId: '1019' },
]

function secureEventId(secure) {
  if (typeof secure?.randomUUID === 'function') return secure.randomUUID()
  if (typeof secure?.getRandomValues !== 'function') {
    throw new Error('This browser cannot generate a secure impression ID.')
  }

  const bytes = secure.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export function createImpression(campaignId, secure = globalThis.crypto) {
  const offer = cpmOffers.find((option) => option.campaignId === campaignId)
  if (!offer) throw new Error('Choose a Dev CPM campaign.')

  const eventId = secureEventId(secure)
  const url = new URL(endpoint)
  url.searchParams.set('campaign_id', offer.trackingId ?? offer.campaignId)
  url.searchParams.set('pub_id', offer.publisherId)
  url.searchParams.set('event_id', eventId)

  return Object.freeze({ eventId, url: url.toString() })
}

export function sendImpression(impression, ImageRequest = globalThis.Image) {
  return new Promise((resolve, reject) => {
    const pixel = new ImageRequest(1, 1)
    pixel.onload = () => resolve()
    pixel.onerror = () => reject(new Error('The impression pixel did not load.'))
    pixel.src = impression.url
  })
}

export async function retryImpression(impression, fetchRequest = globalThis.fetch) {
  const response = await fetchRequest(impression.url, {
    method: 'GET',
    mode: 'no-cors',
    cache: 'no-store',
    credentials: 'omit',
  })
  if (response.type !== 'opaque' && !response.ok) {
    throw new Error('The impression retry returned HTTP ' + response.status + '.')
  }
}
