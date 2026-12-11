import assert from 'node:assert/strict'
import test from 'node:test'
import { createImpression, retryImpression, sendImpression } from '../src/impressionTracking.js'

const ids = [
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
]

for (const [offer, trackingId, publisher] of [
  ['1094', 'ff09e3d00000000000000007', '1021'],
  ['1079', '1079', '1021'],
  ['1070', '1070', '1019'],
]) {
  test(`offer ${offer} sends a fresh ID per impression and the identical URL on retry`, async () => {
    let renders = 0
    const secure = { randomUUID: () => ids[renders++] }
    const requests = []
    class MockImage {
      set src(url) {
        requests.push(url)
        this.onload()
      }
    }

    const original = createImpression(offer, secure)
    assert.equal(requests.length, 0)
    await sendImpression(original, MockImage)
    await retryImpression(original, async (url, options) => {
      requests.push(url)
      assert.deepEqual(options, {
        method: 'GET',
        mode: 'no-cors',
        cache: 'no-store',
        credentials: 'omit',
      })
      return { type: 'opaque' }
    })
    const next = createImpression(offer, secure)
    await sendImpression(next, MockImage)

    assert.equal(renders, 2)
    assert.equal(requests.length, 3)
    assert.equal(requests[0], requests[1])
    assert.notEqual(requests[0], requests[2])
    for (const [request, eventId] of requests.map((url, index) => [url, ids[index === 2 ? 1 : 0]])) {
      const url = new URL(request)
      assert.equal(url.origin, 'https://noman.dev.checkmysolarquote.com')
      assert.equal(url.pathname, '/api/v1/impression')
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        campaign_id: trackingId,
        pub_id: publisher,
        event_id: eventId,
      })
    }
  })
}

test('a failed pixel can retry the same request without allocating another ID', async () => {
  const requests = []
  class MockImage {
    set src(url) {
      requests.push(url)
      if (requests.length === 1) this.onerror()
      else this.onload()
    }
  }
  const impression = createImpression('1094', { randomUUID: () => ids[0] })

  await assert.rejects(sendImpression(impression, MockImage), /pixel did not load/)
  await retryImpression(impression, async (url) => {
    requests.push(url)
    return { type: 'opaque' }
  })
  assert.deepEqual(requests, [impression.url, impression.url])
})

test('the secure random bytes fallback generates a version 4 impression UUID', () => {
  const secure = {
    getRandomValues(bytes) {
      return bytes.fill(0)
    },
  }

  assert.equal(createImpression('1094', secure).eventId, '00000000-0000-4000-8000-000000000000')
  assert.throws(() => createImpression('1094', {}), /secure impression ID/)
  assert.throws(() => createImpression('unknown'), /Choose a Dev CPM campaign/)
})
