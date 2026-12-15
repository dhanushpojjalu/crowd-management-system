import { AxiosError, CanceledError } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axiosClient } from '../api/axiosClient.js'
import { getPerformanceSnapshot, performanceRating } from '../features/performance/performanceStore.js'

const defaultAdapter = axiosClient.defaults.adapter
const analytics = ['/api/analytics/footfall', '/api/analytics/dwell', '/api/analytics/occupancy', '/api/analytics/demographics', '/api/analytics/entry-exit']

function response(config, status = 200) {
  return { data: {}, headers: {}, status, config }
}

function latest() {
  return getPerformanceSnapshot().requests[0]
}

afterEach(() => {
  axiosClient.defaults.adapter = defaultAdapter
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('analytics API timing', () => {
  it('sets 30 seconds only on the supported analytics POST requests', async () => {
    const adapter = vi.fn(async (config) => response(config))
    axiosClient.defaults.adapter = adapter

    await Promise.all(analytics.map((url) => axiosClient.post(url, {})))
    await axiosClient.post('/api/auth/login', {})
    await axiosClient.get('/api/sites')
    await axiosClient.get(analytics[0])
    await axiosClient.post('/api/analytics/other', {})

    expect(adapter.mock.calls.map(([config]) => config.timeout)).toEqual([
      30_000, 30_000, 30_000, 30_000, 30_000, 12_000, 12_000, 12_000, 12_000,
    ])
  })

  it('accepts a successful analytics response after the former 15-second deadline', async () => {
    vi.useFakeTimers()
    const adapter = vi.fn((config) => new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new AxiosError('Timeout', 'ECONNABORTED', config)), config.timeout)
      setTimeout(() => {
        clearTimeout(deadline)
        resolve(response(config))
      }, 16_000)
    }))
    axiosClient.defaults.adapter = adapter
    const success = expect(axiosClient.post(analytics[0], {})).resolves.toMatchObject({ status: 200 })
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(16_000)
    await success
    expect(latest()).toMatchObject({ outcome: 'successful', status: 200 })
  })

  it('records sanitized transport timings and the HTTP status when a request succeeds', async () => {
    let now = 40
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    axiosClient.defaults.adapter = async (config) => {
      expect(config.headers.get('Authorization')).toBe('Bearer fixture-token')
      now = 2115
      return response(config)
    }

    await axiosClient.post(`${analytics[0]}?debug=fixture-query`, { siteId: 'fixture-site' }, { session: { token: 'fixture-token' } })

    expect(latest()).toEqual({
      id: expect.any(Number), endpoint: analytics[0], method: 'POST', startedAt: 40, completedAt: 2115,
      durationMs: 2075, status: 200, outcome: 'successful', network: null,
    })
    expect(performanceRating(latest())).toBe('Acceptable')
  })

  it('records HTTP failures and preserves timeout classification and messaging', async () => {
    let now = 10
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    axiosClient.defaults.adapter = async (config) => {
      now = 66
      throw new AxiosError('Sensitive fixture message', 'ERR_BAD_RESPONSE', config, undefined, response(config, 503))
    }
    await expect(axiosClient.post(analytics[1], {})).rejects.toMatchObject({ kind: 'server', status: 503 })
    expect(latest()).toMatchObject({ outcome: 'failed', status: 503, durationMs: 56 })

    axiosClient.defaults.adapter = async (config) => {
      now += 30_000
      throw new AxiosError('Sensitive fixture message', 'ECONNABORTED', config)
    }
    await expect(axiosClient.post(analytics[1], {})).rejects.toMatchObject({
      kind: 'timeout', message: 'Unable to load data. Please try again.',
    })
    expect(latest()).toMatchObject({ outcome: 'timed out', status: null, durationMs: 30_000 })
    expect(performanceRating(latest())).toBe('Timeout')
  })

  it('records cancellation without attributing it to a failed or timed-out request', async () => {
    const controller = new AbortController()
    axiosClient.defaults.adapter = vi.fn((config) => new Promise((resolve, reject) => {
      config.signal.addEventListener('abort', () => reject(new CanceledError('Fixture cancelled', config)), { once: true })
    }))

    const request = axiosClient.post(analytics[2], {}, { signal: controller.signal })
    const cancelled = expect(request).rejects.toMatchObject({ kind: 'canceled' })
    await vi.waitFor(() => expect(axiosClient.defaults.adapter).toHaveBeenCalledOnce())
    controller.abort()
    await cancelled
    expect(latest()).toMatchObject({ outcome: 'cancelled', status: null })
  })

  it('tracks parallel requests independently when they complete out of order', async () => {
    let now = 100
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const completions = new Map()
    axiosClient.defaults.adapter = (config) => new Promise((resolve) => {
      completions.set(config.url, () => resolve(response(config)))
    })
    const first = axiosClient.post(analytics[0], {})
    await vi.waitFor(() => expect(completions.has(analytics[0])).toBe(true))
    now = 120
    const second = axiosClient.post(analytics[3], {})
    await vi.waitFor(() => expect(completions.has(analytics[3])).toBe(true))
    now = 180
    completions.get(analytics[3])()
    await second
    now = 240
    completions.get(analytics[0])()
    await first

    expect(getPerformanceSnapshot().requests.slice(0, 2)).toMatchObject([
      { endpoint: analytics[0], startedAt: 100, completedAt: 240, durationMs: 140 },
      { endpoint: analytics[3], startedAt: 120, completedAt: 180, durationMs: 60 },
    ])
  })

  it('applies the response time thresholds and prioritizes an actual timeout', () => {
    expect(performanceRating({ durationMs: 2000 })).toBe('Fast')
    expect(performanceRating({ durationMs: 2000.1 })).toBe('Acceptable')
    expect(performanceRating({ durationMs: 5000 })).toBe('Acceptable')
    expect(performanceRating({ durationMs: 5000.1 })).toBe('Slow')
    expect(performanceRating({ durationMs: 29_999, outcome: 'timed out' })).toBe('Timeout')
  })
})
