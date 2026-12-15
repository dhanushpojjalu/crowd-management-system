import { AxiosError } from 'axios'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App.jsx'
import { axiosClient } from '../api/axiosClient.js'
import { createQueryClient } from '../queryClient.js'

vi.mock('recharts', async (importOriginal) => {
  const { cloneElement } = await import('react')
  return {
    ...await importOriginal(),
    ResponsiveContainer: ({ children }) => cloneElement(children, { width: 580, height: 250 }),
  }
})

const originalAdapter = axiosClient.defaults.adapter
const sites = [
  { siteId: 'venue-a', name: 'Venue A', timezone: 'Asia/Kolkata' },
  { siteId: 'venue-b', name: 'Venue B', timezone: 'America/New_York' },
]
const paths = ['footfall', 'dwell', 'occupancy', 'demographics']

function reply(config, data, status = 200) {
  const response = { config, status, data, headers: {}, statusText: '' }
  if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, response)
  return response
}

function body(config) {
  return JSON.parse(config.data)
}

function chartReply(config, fields) {
  const { fromUtc, siteId } = body(config)
  return reply(config, { siteId, timezone: 'Asia/Kolkata', buckets: [
    { utc: fromUtc, ...fields[0] }, { utc: fromUtc + 3_600_000, ...fields[1] },
  ] })
}

function overviewAdapter(handler) {
  axiosClient.defaults.adapter = vi.fn(async (config) => {
    if (config.url === '/api/sites') return reply(config, sites)
    return handler(config, config.url.split('/').at(-1))
  })
  return axiosClient.defaults.adapter
}

function startOverview() {
  const queryClient = createQueryClient()
  const user = userEvent.setup()
  const component = render(<MemoryRouter initialEntries={['/overview']}><App queryClient={queryClient} /></MemoryRouter>)
  return { user, queryClient, ...component }
}

function region(name) {
  return within(screen.getByRole('region', { name }))
}

function analyticsCalls(adapter, metric) {
  return adapter.mock.calls.map(([config]) => config).filter((config) => config.url === `/api/analytics/${metric}`)
}

beforeEach(() => {
  sessionStorage.clear()
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'))
  const expiry = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).replace(/=+$/, '')
  sessionStorage.setItem('crowd.session.token', `e30.${expiry}.test-signature`)
})

afterEach(() => {
  axiosClient.defaults.adapter = originalAdapter
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Overview dashboard integration', () => {
  it('loads all four requests independently and forwards authentication, selected site, numeric timestamps and signals', async () => {
    const adapter = overviewAdapter(() => new Promise(() => {}))
    startOverview()
    expect(await screen.findByText('Loading footfall…', {}, { timeout: 4_000 })).toBeInTheDocument()
    expect(screen.getByText('Loading average dwell time…')).toBeInTheDocument()
    expect(screen.getByText('Loading occupancy timeline…')).toBeInTheDocument()
    expect(screen.getByText('Loading demographics timeline…')).toBeInTheDocument()
    await waitFor(() => expect(paths.every((metric) => analyticsCalls(adapter, metric).length === 1)).toBe(true))
    for (const metric of paths) {
      const [config] = analyticsCalls(adapter, metric)
      expect(config.method).toBe('post')
      expect(config.headers.get('Authorization')).toBe(`Bearer ${sessionStorage.getItem('crowd.session.token')}`)
      expect(config.signal).toBeInstanceOf(AbortSignal)
      expect(body(config)).toEqual({ siteId: 'venue-a', fromUtc: Date.parse('2026-12-13T18:30:00Z'), toUtc: Date.now() })
    }
  })

  it('distinguishes successful zero footfall, no dwell observations and empty chart data', async () => {
    overviewAdapter((config, metric) => {
      if (metric === 'footfall') return reply(config, { footfall: 0 })
      if (metric === 'dwell') return reply(config, { avgDwellMinutes: 0, dwellRecords: 0 })
      return reply(config, { timezone: 'UTC', buckets: [] })
    })
    startOverview()
    await screen.findByRole('region', { name: 'Today’s Footfall' })
    expect(await region('Today’s Footfall').findByText('0')).toBeInTheDocument()
    expect(await region('Average Dwell Time').findByText('No dwell observations')).toBeInTheDocument()
    expect(await region('Overall Occupancy').findByText('No occupancy data for this range.')).toBeInTheDocument()
    expect(await region('Demographics Analysis').findByText('No demographic data for this range.')).toBeInTheDocument()
    expect(region('Gender Distribution').getByText('Distribution unavailable')).toBeInTheDocument()
    expect(region('Live Occupancy').getByText('Awaiting live data')).toBeInTheDocument()
  })

  it('keeps other widgets usable when occupancy fails and retries only that panel', async () => {
    let occupancyRequests = 0
    const adapter = overviewAdapter((config, metric) => {
      if (metric === 'occupancy' && ++occupancyRequests === 1) return reply(config, {}, 400)
      if (metric === 'footfall') return reply(config, { footfall: 42 })
      if (metric === 'dwell') return reply(config, { avgDwellMinutes: 8.5, dwellRecords: 4 })
      return reply(config, { buckets: [] })
    })
    const { user } = startOverview()
    await screen.findByRole('region', { name: 'Overall Occupancy' })
    expect(await region('Overall Occupancy').findByRole('alert')).toHaveTextContent('Could not load occupancy timeline.')
    expect(await region('Today’s Footfall').findByText('42')).toBeInTheDocument()
    expect(await region('Average Dwell Time').findByText('8 min 30 sec')).toBeInTheDocument()
    const demographicsRequests = analyticsCalls(adapter, 'demographics').length
    await user.click(region('Overall Occupancy').getByRole('button', { name: 'Retry occupancy timeline' }))
    expect(await region('Overall Occupancy').findByText('No occupancy data for this range.')).toBeInTheDocument()
    expect(occupancyRequests).toBe(2)
    expect(analyticsCalls(adapter, 'demographics')).toHaveLength(demographicsRequests)
  })

  it('keeps the selected site and range when manually retrying a footfall timeout', async () => {
    const adapter = overviewAdapter((config, metric) => {
      if (metric !== 'footfall') return reply(config, { dwellRecords: 0, buckets: [] })
      if (analyticsCalls(adapter, 'footfall').length === 1) {
        throw new AxiosError('Request timed out', AxiosError.ECONNABORTED, config)
      }
      return reply(config, { footfall: 0 })
    })
    const { user } = startOverview()
    await screen.findByRole('region', { name: 'Today’s Footfall' })
    const today = region('Today’s Footfall')
    expect(await today.findByRole('alert')).toHaveTextContent(/^Unable to load data\. Please try again\.$/)
    const [timedOut] = analyticsCalls(adapter, 'footfall')
    expect(analyticsCalls(adapter, 'footfall')).toHaveLength(1)
    const occupancyRequests = analyticsCalls(adapter, 'occupancy').length
    await user.click(today.getByRole('button', { name: 'Retry footfall' }))
    expect(await today.findByText('0')).toBeInTheDocument()
    const retried = analyticsCalls(adapter, 'footfall')[1]
    expect(body(retried)).toEqual(body(timedOut))
    expect(retried.signal.aborted).toBe(false)
    expect(analyticsCalls(adapter, 'occupancy')).toHaveLength(occupancyRequests)
  })

  it('renders actual Recharts series from populated fixtures without deriving a distribution', async () => {
    overviewAdapter((config, metric) => {
      if (metric === 'footfall') return reply(config, { footfall: 6 })
      if (metric === 'dwell') return reply(config, { avgDwellMinutes: 3, dwellRecords: 1 })
      if (metric === 'occupancy') return chartReply(config, [{ avg: 0 }, { avg: 5 }])
      return chartReply(config, [{ male: 0, female: 5 }, { male: 3, female: 4 }])
    })
    const { container } = startOverview()
    await waitFor(() => {
      const series = [...container.querySelectorAll('.recharts-area')]
      expect(series).toHaveLength(3)
      expect(series.every((layer) => layer.querySelector('path[d]'))).toBe(true)
    }, { timeout: 9_000 })
    expect([...container.querySelectorAll('.recharts-surface title')].map((title) => title.textContent))
      .toContain('Hourly average occupancy')
    expect(region('Demographics Analysis').getByText('Male')).toBeInTheDocument()
    expect(region('Demographics Analysis').getByText('Female')).toBeInTheDocument()
    expect(region('Gender Distribution').queryByText('%', { exact: false })).not.toBeInTheDocument()
  }, 12_000)

  it('cancels obsolete requests on site switching and keeps selected-site data isolated', async () => {
    const obsolete = []
    const adapter = overviewAdapter((config, metric) => {
      if (body(config).siteId === 'venue-a') return new Promise((resolve) => obsolete.push({ config, resolve }))
      if (metric === 'footfall') return reply(config, { footfall: 77 })
      if (metric === 'dwell') return reply(config, { avgDwellMinutes: 0, dwellRecords: 0 })
      return reply(config, { buckets: [] })
    })
    const { user } = startOverview()
    await waitFor(() => expect(obsolete).toHaveLength(4))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Site' }), 'venue-b')
    expect(await region('Today’s Footfall').findByText('77')).toBeInTheDocument()
    expect(obsolete.every(({ config }) => config.signal.aborted)).toBe(true)
    for (const { config, resolve } of obsolete) resolve(reply(config, { footfall: 999 }))
    await waitFor(() => expect(body(analyticsCalls(adapter, 'occupancy').at(-1))).toMatchObject({
      siteId: 'venue-b', fromUtc: Date.parse('2026-12-14T05:00:00Z'),
    }))
    expect(region('Today’s Footfall').queryByText('999')).not.toBeInTheDocument()
  })

  it('applies yesterday and validated custom dates with fresh requests for the active site', async () => {
    const adapter = overviewAdapter((config) => reply(config, { footfall: 4, avgDwellMinutes: 0, dwellRecords: 0, buckets: [] }))
    const { user } = startOverview()
    await waitFor(() => expect(analyticsCalls(adapter, 'occupancy')).toHaveLength(1))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Date range' }), 'yesterday')
    await waitFor(() => expect(analyticsCalls(adapter, 'occupancy')).toHaveLength(2))
    expect(body(analyticsCalls(adapter, 'occupancy')[1])).toEqual({
      siteId: 'venue-a', fromUtc: Date.parse('2026-12-12T18:30:00Z'), toUtc: Date.parse('2026-12-13T18:29:59.999Z'),
    })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Date range' }), 'custom')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-09' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-10' } })
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    await waitFor(() => expect(analyticsCalls(adapter, 'occupancy')).toHaveLength(3))
    expect(body(analyticsCalls(adapter, 'occupancy')[2])).toEqual({
      siteId: 'venue-a', fromUtc: Date.parse('2026-12-08T18:30:00Z'), toUtc: Date.parse('2026-12-10T18:29:59.999Z'),
    })
  })

  it('cancels the old range and starts a new loading state when the date filter changes', async () => {
    const adapter = overviewAdapter(() => new Promise(() => {}))
    const { user } = startOverview()
    await waitFor(() => expect(analyticsCalls(adapter, 'footfall')).toHaveLength(1))
    const [first] = analyticsCalls(adapter, 'footfall')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Date range' }), 'yesterday')

    await waitFor(() => expect(analyticsCalls(adapter, 'footfall')).toHaveLength(2))
    expect(first.signal.aborted).toBe(true)
    expect(analyticsCalls(adapter, 'footfall')[1].signal.aborted).toBe(false)
    expect(region('Footfall').getByRole('status')).toHaveTextContent('Loading footfall…')
  })

  it('ends the session and clears private analytics on authentication failure', async () => {
    const adapter = overviewAdapter((config, metric) => metric === 'occupancy'
      ? reply(config, { message: 'Missing Authorization header' }, 401) : new Promise(() => {}))
    const { queryClient } = startOverview()
    expect(await screen.findByRole('button', { name: 'Sign in' }, { timeout: 4_000 })).toBeInTheDocument()
    expect(sessionStorage.getItem('crowd.session.token')).toBeNull()
    expect(queryClient.getQueriesData({ queryKey: ['analytics'] })).toHaveLength(0)
    expect(analyticsCalls(adapter, 'occupancy')).toHaveLength(1)
  })
})
