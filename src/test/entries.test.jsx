import { AxiosError } from 'axios'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App.jsx'
import { axiosClient } from '../api/axiosClient.js'
import { createEntryTimestampFormatter } from '../features/entries/entryFormatters.js'
import { createQueryClient } from '../queryClient.js'

const endpoint = '/api/analytics/entry-exit'
const fixtureNow = new Date('2026-12-15T11:00:00Z')
const originalAdapter = axiosClient.defaults.adapter
const sites = [
  { siteId: 'venue-a', name: 'Venue A', timezone: 'Asia/Kolkata' },
  { siteId: 'venue-b', name: 'Venue B', timezone: 'UTC' },
]

function reply(config, data, status = 200) {
  const response = { status, data, config, headers: {}, statusText: '' }
  if (status >= 400) throw new AxiosError('Private error fixture', undefined, config, undefined, response)
  return response
}

function visit(personName, fields = {}) {
  return {
    personName, personId: `fixture-${personName}`, zoneId: 'fixture-zone',
    entryUtc: Date.parse('2026-12-14T18:25:00Z'), exitUtc: Date.parse('2026-12-14T18:35:00Z'),
    dwellMinutes: 10, ...fields,
  }
}

function page(config, records, options = {}) {
  const request = JSON.parse(config.data)
  return reply(config, {
    ...request, totalRecords: records.length, totalPages: 1, records, ...options,
  })
}

function setAdapter(entries) {
  const adapter = vi.fn(async (config) => {
    if (config.url === '/api/sites') return reply(config, sites)
    if (config.url === endpoint) return entries(config)
    return reply(config, { buckets: [], footfall: 0, dwellRecords: 0, avgDwellMinutes: 0 })
  })
  axiosClient.defaults.adapter = adapter
  return adapter
}

function entriesCalls(adapter) {
  return adapter.mock.calls.map(([config]) => config).filter(({ url }) => url === endpoint)
}

function BrowserBack() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>Test back</button>
}

function startEntries(initialEntries = ['/crowd-entries']) {
  const queryClient = createQueryClient()
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={initialEntries}><App queryClient={queryClient} /><BrowserBack /></MemoryRouter>)
  return { user, queryClient }
}

function storedSession() {
  const expiry = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).replace(/=+$/, '')
  sessionStorage.setItem('crowd.session.token', `e30.${expiry}.test-signature`)
}

beforeEach(() => {
  sessionStorage.clear()
  vi.setSystemTime(fixtureNow)
})

afterEach(() => {
  axiosClient.defaults.adapter = originalAdapter
  vi.useRealTimers()
})

describe('Crowd Entries', () => {
  it('does not request visitor data when the protected route has no session', async () => {
    const adapter = setAdapter((config) => page(config, []))
    startEntries()
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(entriesCalls(adapter)).toHaveLength(0)
  })

  it('waits for a site and sends page 1, size 50, bearer authentication, a cancellation signal, and numeric site-local bounds', async () => {
    storedSession()
    let resolveSites
    const adapter = vi.fn(async (config) => {
      if (config.url === '/api/sites') return new Promise((resolve) => { resolveSites = () => resolve(reply(config, sites)) })
      return page(config, [])
    })
    axiosClient.defaults.adapter = adapter
    startEntries()
    await waitFor(() => expect(resolveSites).toBeTypeOf('function'))
    expect(entriesCalls(adapter)).toHaveLength(0)
    await act(async () => resolveSites())
    await screen.findByText('No visitor records found for this site and period.', {}, { timeout: 4_000 })
    const [config] = entriesCalls(adapter)
    expect(config.method).toBe('post')
    expect(config.headers.get('Authorization')).toBe(`Bearer ${sessionStorage.getItem('crowd.session.token')}`)
    expect(config.signal).toBeInstanceOf(AbortSignal)
    expect(JSON.parse(config.data)).toEqual({ siteId: 'venue-a', fromUtc: Date.parse('2026-12-14T18:30:00Z'), toUtc: fixtureNow.getTime(), pageNumber: 1, pageSize: 50 })
  })

  it('renders documented values in server order and preserves zero dwell and the dates on a visit crossing midnight', async () => {
    storedSession()
    setAdapter((config) => page(config, [visit('Synthetic Visitor Z'), visit('Synthetic Visitor A', { entryUtc: 0, dwellMinutes: 0 })]))
    startEntries()
    const row = await screen.findByRole('row', { name: /Synthetic Visitor Z/ })
    const rows = within(screen.getByRole('table')).getAllByRole('row')
    expect(rows.slice(1).map((item) => within(item).getAllByRole('cell')[0].textContent)).toEqual(['Synthetic Visitor Z', 'Synthetic Visitor A'])
    expect(within(row).getByText('Dec 14, 2026')).toBeInTheDocument()
    expect(within(row).getByText('Dec 15, 2026')).toBeInTheDocument()
    expect(within(row).getByText('10 min')).toBeInTheDocument()
    const second = within(rows[2])
    expect(second.getByText('0 min')).toBeInTheDocument()
    expect(second.getByText('Jan 1, 1970')).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map((column) => column.textContent)).toEqual(['Visitor Name', 'Gender', 'Entry Time', 'Exit Time', 'Dwell Time'])
  })

  it('leaves missing values and undocumented gender unavailable without inventing an active status', async () => {
    storedSession()
    setAdapter((config) => page(config, [visit('Synthetic Incomplete', { gender: 'UNVERIFIED', exitUtc: null, dwellMinutes: null }),
      { personName: 7, entryUtc: 'broken', exitUtc: Infinity, dwellMinutes: '4' }]))
    startEntries()
    const [name, gender, entry, exit, dwell] = within(await screen.findByRole('row', { name: /Synthetic Incomplete/ })).getAllByRole('cell')
    expect(name).toHaveTextContent('Synthetic Incomplete')
    expect(entry).toHaveTextContent('Dec 14, 2026')
    for (const cell of [gender, exit, dwell]) expect(cell).toHaveTextContent('Unavailable')
    const malformed = screen.getAllByRole('row')[2]
    for (const cell of within(malformed).getAllByRole('cell')) expect(cell).toHaveTextContent('Unavailable')
    expect(screen.queryByText('UNVERIFIED')).not.toBeInTheDocument()
    expect(screen.queryByText(/still inside|active visit/i)).not.toBeInTheDocument()
  })

  it('formats invalid timestamps as unavailable and supports site timezone conversion', () => {
    const format = createEntryTimestampFormatter('America/New_York')
    expect(format(Date.parse('2026-12-15T03:10:00Z'))).toEqual({ date: 'Dec 14, 2026', time: '10:10 PM', iso: '2026-12-15T03:10:00.000Z' })
    expect(format(null)).toBeNull()
    expect(format('1765769400000')).toBeNull()
    expect(format(8.65e15)).toBeNull()
  })

  it('shows loading and the documented empty result without suggesting a record range', async () => {
    storedSession()
    let resolvePage
    setAdapter((config) => new Promise((resolve) => { resolvePage = () => resolve(page(config, [])) }))
    startEntries()
    expect(await screen.findByText('Loading visitor records…')).toBeInTheDocument()
    await act(async () => resolvePage())
    expect(await screen.findByText('No visitor records found for this site and period.')).toBeInTheDocument()
    expect(screen.getByText('0 records')).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    expect(screen.queryByText(/Showing/)).not.toBeInTheDocument()
  })

  it('fetches and navigates server pages with correct loading, totals, and bounds', async () => {
    storedSession()
    let resolveNext
    const adapter = setAdapter((config) => {
      const { pageNumber } = JSON.parse(config.data)
      const result = () => page(config, [visit(`Synthetic Page ${pageNumber}`)], { totalRecords: 101, totalPages: 3 })
      return pageNumber === 2 ? new Promise((resolve) => { resolveNext = () => resolve(result()) }) : result()
    })
    const { user } = startEntries()
    await screen.findByText('Synthetic Page 1')
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByText('Loading page 2…')).toBeInTheDocument()
    expect(screen.queryByText('Synthetic Page 1')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    await act(async () => resolveNext())
    expect(await screen.findByText('Synthetic Page 2')).toBeInTheDocument()
    expect(screen.getByText(/Showing 51.*of 101 records/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByText('Synthetic Page 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Previous page' }))
    expect(await screen.findByText('Synthetic Page 2')).toBeInTheDocument()
    expect(entriesCalls(adapter).map((config) => JSON.parse(config.data).pageNumber)).toEqual([1, 2, 3])
  })

  it('resets to the first page on a site change, cancels the obsolete request and keeps rows isolated', async () => {
    storedSession()
    let obsolete
    const adapter = setAdapter((config) => {
      const { siteId, pageNumber } = JSON.parse(config.data)
      if (siteId === 'venue-a' && pageNumber === 2) return new Promise((resolve) => {
        obsolete = { config, finish: () => resolve(page(config, [visit('Synthetic Obsolete')], { totalRecords: 75, totalPages: 2 })) }
      })
      return page(config, [visit(`Synthetic ${siteId}`)], { totalRecords: 75, totalPages: 2 })
    })
    const { user } = startEntries()
    await screen.findByText('Synthetic venue-a')
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await waitFor(() => expect(obsolete).toBeDefined())
    await user.selectOptions(screen.getByRole('combobox', { name: 'Site' }), 'venue-b')
    expect(await screen.findByText('Synthetic venue-b')).toBeInTheDocument()
    expect(obsolete.config.signal.aborted).toBe(true)
    await act(async () => obsolete.finish())
    expect(screen.queryByText('Synthetic Obsolete')).not.toBeInTheDocument()
    expect(screen.queryByText('Synthetic venue-a')).not.toBeInTheDocument()
    expect(JSON.parse(entriesCalls(adapter).at(-1).data)).toMatchObject({ siteId: 'venue-b', pageNumber: 1, fromUtc: Date.parse('2026-12-15T00:00:00Z') })
  })

  it('resets to the first page when applying a custom date and sends the inclusive site-local range', async () => {
    storedSession()
    const adapter = setAdapter((config) => page(config, [visit(`Synthetic Page ${JSON.parse(config.data).pageNumber}`)], { totalRecords: 75, totalPages: 2 }))
    const { user } = startEntries()
    await screen.findByText('Synthetic Page 1')
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await screen.findByText('Synthetic Page 2')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Date range' }), 'custom')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-11' } })
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('Synthetic Page 1')).toBeInTheDocument()
    expect(JSON.parse(entriesCalls(adapter).at(-1).data)).toMatchObject({ siteId: 'venue-a', pageNumber: 1,
      fromUtc: Date.parse('2026-12-09T18:30:00Z'), toUtc: Date.parse('2026-12-11T18:29:59.999Z') })
  })

  it('shows a normalized timeout, waits for a manual retry, and preserves the request scope', async () => {
    storedSession()
    let attempts = 0
    const adapter = setAdapter((config) => {
      if (++attempts === 1) throw new AxiosError('Sensitive timeout fixture', 'ECONNABORTED', config)
      return page(config, [])
    })
    const { user } = startEntries()
    expect(await screen.findByRole('alert')).toHaveTextContent(/^Unable to load data\. Please try again\.$/)
    expect(screen.queryByText(/Sensitive timeout/)).not.toBeInTheDocument()
    expect(entriesCalls(adapter)).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Retry visitor records' }))
    expect(await screen.findByText('No visitor records found for this site and period.')).toBeInTheDocument()
    const [initial, retry] = entriesCalls(adapter)
    expect(retry.data).toBe(initial.data)
  })

  it('ends the session without an entries retry when the server rejects authentication', async () => {
    storedSession()
    const adapter = setAdapter((config) => reply(config, { message: 'Unauthorized' }, 401))
    const { queryClient } = startEntries()
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(queryClient.getQueriesData({ queryKey: ['entries'] })).toHaveLength(0)
    expect(entriesCalls(adapter)).toHaveLength(1)
  })

  it('clears entries and analytics caches on logout and protects the previous browser entry', async () => {
    storedSession()
    setAdapter((config) => page(config, [visit('Synthetic Private Row')]))
    const { user, queryClient } = startEntries(['/crowd-entries', '/crowd-entries'])
    await screen.findByText('Synthetic Private Row')
    queryClient.setQueryData(['analytics', 'synthetic'], { footfall: 7 })
    await user.click(screen.getByRole('button', { name: 'Logout' }))
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(queryClient.getQueriesData({ queryKey: ['entries'] })).toHaveLength(0)
    expect(queryClient.getQueriesData({ queryKey: ['analytics'] })).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Test back' }))
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('Synthetic Private Row')).not.toBeInTheDocument()
  })
})
