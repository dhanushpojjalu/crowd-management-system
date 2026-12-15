import { StrictMode } from 'react'
import { AxiosError } from 'axios'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { io } from 'socket.io-client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App.jsx'
import { axiosClient } from '../api/axiosClient.js'
import { decodeStagingEvent } from '../features/realtime/eventNormalizers.js'
import { createRealtimeSocket } from '../features/realtime/socketService.js'
import { createQueryClient } from '../queryClient.js'

vi.mock('../features/realtime/eventNormalizers.js', async (importOriginal) => {
  const module = await importOriginal()
  return { ...module, decodeStagingEvent: vi.fn(module.decodeStagingEvent) }
})

const originalAdapter = axiosClient.defaults.adapter
const sites = [
  { siteId: 'site-alpha', name: 'Sample Alpha', timezone: 'UTC', zones: [{ zoneId: 'zone-alpha', name: 'Front Gate' }] },
  { siteId: 'site-beta', name: 'Sample Beta', timezone: 'Asia/Kolkata', zones: [] },
]

function makeEmitter() {
  const listeners = new Map()
  return {
    on: vi.fn((name, fn) => {
      if (!listeners.has(name)) listeners.set(name, new Set())
      listeners.get(name).add(fn)
    }),
    off: vi.fn((name, fn) => listeners.get(name)?.delete(fn)),
    emit: (name, payload) => { for (const fn of listeners.get(name) ?? []) fn(payload) },
    count: (name) => listeners.get(name)?.size ?? 0,
  }
}

function tokenFor(seconds = 3600) {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds })).replace(/=+$/, '')
  return `e30.${payload}.isolated-test-signature`
}

function authenticate(seconds) {
  sessionStorage.setItem('crowd.session.token', tokenFor(seconds))
}

function reply(config, data, status = 200) {
  const response = { config, status, data, headers: {}, statusText: '' }
  if (status >= 400) throw new AxiosError('test response error', undefined, config, undefined, response)
  return response
}

function renderApp(route = '/overview') {
  const queryClient = createQueryClient()
  return render(<StrictMode><MemoryRouter initialEntries={[route]}><App queryClient={queryClient} /></MemoryRouter></StrictMode>)
}

function socket() {
  return vi.mocked(io).mock.results.at(-1)?.value
}

function send(s, name, body) {
  act(() => s.emit(name, body))
}

function modelAlert(values = {}) {
  return { siteId: 'site-alpha', action: 'entry', zoneId: 'zone-alpha', ...values }
}

function modelCount(count, values = {}) {
  return { siteId: 'site-alpha', mode: 'absolute', scope: 'site', count, ...values }
}

async function connect() {
  await waitFor(() => expect(socket()?.connect).toHaveBeenCalledTimes(1))
  const client = socket()
  send(client, 'connect')
  await screen.findByText('Live connected')
  return client
}

beforeEach(() => {
  sessionStorage.clear()
  vi.stubEnv('VITE_SOCKET_URL', 'https://fixture.example.invalid')
  vi.stubEnv('VITE_SOCKET_PATH', '/socket.io/')
  vi.mocked(decodeStagingEvent).mockReset()
  vi.mocked(io).mockReset().mockImplementation(() => ({
    ...makeEmitter(), io: makeEmitter(), active: true, connect: vi.fn(), disconnect: vi.fn(),
  }))
  axiosClient.defaults.adapter = vi.fn(async (config) => {
    if (config.url === '/api/sites') return reply(config, sites)
    if (config.url === '/api/auth/login') return reply(config, { token: tokenFor(3700) })
    if (config.url.endsWith('/entry-exit')) return reply(config, { pageNumber: 1, pageSize: 50, records: [], totalRecords: 0, totalPages: 1 })
    return reply(config, { buckets: [], footfall: 0, dwellRecords: 0, avgDwellMinutes: 0 })
  })
})

afterEach(() => {
  axiosClient.defaults.adapter = originalAdapter
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('authenticated socket lifecycle', () => {
  it('uses the configured origin and path, bearer auth payload, WebSocket transport and bounded retries', () => {
    const credential = tokenFor()
    createRealtimeSocket(credential)
    const [url, opts] = vi.mocked(io).mock.calls[0]
    expect(url).toBe('https://fixture.example.invalid')
    expect(opts).toMatchObject({ path: '/socket.io/', auth: { token: credential }, transports: ['websocket'],
      forceNew: true, autoConnect: false, reconnection: true, reconnectionAttempts: 5, reconnectionDelayMax: 5000 })
    expect(opts).not.toHaveProperty('query')
    expect(createRealtimeSocket('')).toBeNull()
    vi.stubEnv('VITE_SOCKET_URL', '')
    expect(createRealtimeSocket(credential)).toBeNull()
  })

  it('opens no socket before the user authenticates', async () => {
    renderApp()
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(io).not.toHaveBeenCalled()
  })

  it('establishes one connection under StrictMode and reuses it across routes and selected sites', async () => {
    authenticate()
    const user = userEvent.setup()
    const view = renderApp()
    expect(await screen.findByText('Connecting', {}, { timeout: 4_000 })).toBeInTheDocument()
    const client = await connect()
    await user.click(screen.getByRole('link', { name: 'Crowd Entries' }))
    await screen.findByRole('heading', { name: 'Crowd Entries' })
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Site' }), 'site-beta')
    expect(io).toHaveBeenCalledTimes(1)
    for (const event of ['connect', 'disconnect', 'connect_error', 'alert', 'live_occupancy']) expect(client.count(event)).toBe(1)
    expect(client.io.count('reconnect_attempt')).toBe(1)
    view.unmount()
    expect(client.disconnect).toHaveBeenCalledTimes(1)
    for (const event of ['connect', 'disconnect', 'connect_error', 'alert', 'live_occupancy']) expect(client.count(event)).toBe(0)
    expect(client.io.count('reconnect_attempt')).toBe(0)
    expect(client.io.count('reconnect_failed')).toBe(0)
  })

  it('tracks transport interruption, retry attempts and namespace reconnection without adding listeners', async () => {
    authenticate()
    renderApp()
    const client = await connect()
    send(client, 'disconnect', 'transport close')
    expect(screen.getByText('Live offline')).toBeInTheDocument()
    send(client.io, 'reconnect_attempt', 1)
    expect(screen.getByText('Reconnecting')).toBeInTheDocument()
    send(client.io, 'reconnect', 1)
    expect(screen.queryByText('Live connected')).not.toBeInTheDocument()
    send(client, 'connect')
    expect(screen.getByText('Live connected')).toBeInTheDocument()
    expect(client.count('alert')).toBe(1)
    expect(client.count('live_occupancy')).toBe(1)
    expect(io).toHaveBeenCalledTimes(1)
  })

  it('keeps generic socket rejection inside the dashboard and handles exhausted retries', async () => {
    authenticate()
    renderApp()
    const client = await connect()
    client.active = false
    send(client, 'connect_error', new Error('Unauthorized'))
    expect(screen.getByText('Live unavailable')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
    send(client.io, 'reconnect_failed')
    expect(screen.getByText('Live connection could not be restored.')).toBeInTheDocument()
  })

  it('uses the shared session termination for an explicit token rejection', async () => {
    authenticate()
    renderApp()
    const client = await connect()
    client.active = false
    send(client, 'connect_error', new Error('Invalid token'))
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(client.disconnect).toHaveBeenCalledTimes(1)
  })

  it('stops retrying on logout and creates a new socket only after a new sign-in', async () => {
    authenticate()
    const user = userEvent.setup()
    renderApp()
    const old = await connect()
    send(old, 'disconnect', 'transport close')
    send(old.io, 'reconnect_attempt', 1)
    await user.click(screen.getByRole('button', { name: 'Logout' }))
    expect(old.disconnect).toHaveBeenCalledTimes(1)
    expect(old.io.count('reconnect_attempt')).toBe(0)
    expect(old.count('connect')).toBe(0)
    send(old.io, 'reconnect_attempt', 2)
    expect(io).toHaveBeenCalledTimes(1)
    await user.type(screen.getByLabelText('Email'), 'fixture@example.invalid')
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'isolated-fixture')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(io).toHaveBeenCalledTimes(2))
    expect(socket()).not.toBe(old)
  })

  it('disconnects when the authenticated session expires', async () => {
    vi.useFakeTimers()
    authenticate(3)
    renderApp()
    await act(async () => { await vi.advanceTimersByTimeAsync(10) })
    const client = socket()
    expect(client.connect).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(3100) })
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(client.disconnect).toHaveBeenCalledTimes(1)
    expect(client.io.count('reconnect_attempt')).toBe(0)
  })
})

describe('site-scoped alerts and occupancy', () => {
  it('registers both staging events while leaving every unverified wire payload undisplayed', async () => {
    authenticate()
    const user = userEvent.setup()
    renderApp()
    const client = await connect()
    await screen.findByRole('combobox', { name: 'Site' })
    send(client, 'alert', modelAlert())
    send(client, 'live_occupancy', modelCount(29))
    await user.click(screen.getByRole('button', { name: 'Alerts, 0 unread' }))
    expect(screen.getByText('No recent alerts for this site.')).toBeInTheDocument()
    expect(screen.getByText('Awaiting live data')).toBeInTheDocument()
  })

  it('shows verified entry and exit alerts once, without displaying visitor fields or other sites', async () => {
    authenticate()
    const user = userEvent.setup()
    renderApp()
    const client = await connect()
    await screen.findByRole('combobox', { name: 'Site' })
    const ts = Date.parse('2026-12-15T13:00:00Z')
    const alert = { direction: 'entry', eventId: 'example-entry', siteId: 'site-alpha', zoneId: 'zone-alpha',
      severity: 'low', ts, personName: 'Fixture Visitor' }

    send(client, 'alert', alert)
    send(client, 'alert', alert)
    send(client, 'alert', { ...alert, direction: 'exit', eventId: 'example-exit', severity: 'medium' })
    send(client, 'alert', { ...alert, direction: 'unverified', eventId: 'example-other' })
    send(client, 'alert', { ...alert, siteId: 'site-beta', eventId: 'example-other-site' })

    await user.click(screen.getByRole('button', { name: 'Alerts, 2 unread' }))
    const panel = screen.getByRole('region', { name: 'Recent Alerts' })
    expect(within(panel).getAllByRole('listitem')).toHaveLength(2)
    expect(within(panel).getByText('Entry')).toBeInTheDocument()
    expect(within(panel).getByText('Exit')).toBeInTheDocument()
    expect(within(panel).getByText('low')).toBeInTheDocument()
    expect(within(panel).getByText('medium')).toBeInTheDocument()
    expect(within(panel).queryByText('Fixture Visitor')).not.toBeInTheDocument()
    expect(panel.querySelector('time')).toHaveAttribute('datetime', new Date(ts).toISOString())
  })

  it('uses only the site total, preserves zero and ignores older or replayed snapshots', async () => {
    authenticate()
    renderApp()
    const client = await connect()
    await screen.findByRole('combobox', { name: 'Site' })
    const card = within(screen.getByRole('region', { name: 'Live Occupancy' }))
    const ts = Date.parse('2026-12-15T13:00:00Z')
    const snapshot = { siteId: 'site-alpha', zoneId: 'zone-alpha', siteOccupancy: 12, zoneOccupancy: 3, ts }

    send(client, 'live_occupancy', { ...snapshot, siteOccupancy: undefined })
    send(client, 'live_occupancy', { ...snapshot, siteOccupancy: -1 })
    send(client, 'live_occupancy', { ...snapshot, ts: '2026-12-15T13:00:00Z' })
    send(client, 'live_occupancy', { ...snapshot, siteId: 'site-beta' })
    expect(card.getByText('Awaiting live data')).toBeInTheDocument()

    send(client, 'live_occupancy', snapshot)
    expect(card.getByText('12')).toBeInTheDocument()
    expect(card.queryByText('3')).not.toBeInTheDocument()
    send(client, 'live_occupancy', { ...snapshot, siteOccupancy: 0, zoneOccupancy: 0, ts: ts + 1 })
    send(client, 'live_occupancy', snapshot)
    expect(card.getByText('0')).toBeInTheDocument()

    send(client, 'disconnect', 'transport close')
    send(client, 'connect')
    send(client, 'live_occupancy', { ...snapshot, siteOccupancy: 0, zoneOccupancy: 0, ts: ts + 1 })
    expect(card.getByText(/^Last known/)).toBeInTheDocument()
    send(client, 'live_occupancy', { ...snapshot, ts: ts + 2 })
    expect(card.getByText('12')).toBeInTheDocument()
    expect(card.getByText(/^Updated/)).toBeInTheDocument()
  })

  it('ignores malformed events and other sites, then resets alert and occupancy state on site change', async () => {
    authenticate()
    vi.mocked(decodeStagingEvent).mockImplementation((type, payload) => payload)
    const user = userEvent.setup()
    renderApp()
    const client = await connect()
    const selector = await screen.findByRole('combobox', { name: 'Site' })

    send(client, 'alert', null)
    send(client, 'alert', modelAlert({ action: 'unknown' }))
    send(client, 'alert', modelAlert({ siteId: 'site-beta' }))
    send(client, 'live_occupancy', modelCount(8, { scope: 'zone' }))
    send(client, 'live_occupancy', modelCount(8, { mode: 'increment' }))
    send(client, 'live_occupancy', modelCount(8, { siteId: 'site-beta' }))
    send(client, 'live_occupancy', modelCount(null))
    expect(screen.getByRole('button', { name: 'Alerts, 0 unread' })).toBeInTheDocument()
    expect(screen.getByText('Awaiting live data')).toBeInTheDocument()

    const occurredAt = Date.parse('2026-12-15T13:00:00Z')
    send(client, 'alert', modelAlert({ severity: 'Other severity', occurredAt }))
    send(client, 'live_occupancy', modelCount(9))
    const bell = screen.getByRole('button', { name: 'Alerts, 1 unread' })
    await user.click(bell)
    const panel = screen.getByRole('region', { name: 'Recent Alerts' })
    expect(panel).toHaveFocus()
    expect(within(panel).getByText('Sample Alpha · Front Gate')).toBeInTheDocument()
    expect(within(panel).getByText('Other severity')).toHaveClass('bg-slate-100')
    expect(panel.querySelector('time')).toHaveAttribute('datetime', new Date(occurredAt).toISOString())
    await user.keyboard('{Escape}')
    expect(bell).toHaveFocus()
    expect(panel).not.toBeInTheDocument()

    await user.selectOptions(selector, 'site-beta')
    expect(io).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Alerts, 0 unread' })).toBeInTheDocument()
    expect(screen.getByText('Awaiting live data')).toBeInTheDocument()
    send(client, 'live_occupancy', modelCount(9))
    expect(screen.getByText('Awaiting live data')).toBeInTheDocument()
    send(client, 'live_occupancy', modelCount(0, { siteId: 'site-beta' }))
    expect(within(screen.getByRole('region', { name: 'Live Occupancy' })).getByText('0')).toBeInTheDocument()
    await user.selectOptions(selector, 'site-alpha')
    expect(screen.getByText('Awaiting live data')).toBeInTheDocument()
  })

  it('marks retained alerts read, deduplicates reliable IDs, and keeps 50 recent alerts', async () => {
    authenticate()
    vi.mocked(decodeStagingEvent).mockImplementation((type, payload) => payload)
    const user = userEvent.setup()
    renderApp()
    const client = await connect()
    await screen.findByRole('combobox', { name: 'Site' })
    act(() => {
      for (let index = 0; index < 52; index += 1) client.emit('alert', modelAlert({ eventId: `example-${index}` }))
      client.emit('alert', modelAlert({ eventId: 'example-51', action: 'exit' }))
    })
    await user.click(screen.getByRole('button', { name: 'Alerts, 50 unread' }))
    const panel = screen.getByRole('region', { name: 'Recent Alerts' })
    expect(within(panel).getAllByRole('listitem')).toHaveLength(50)
    expect(within(panel).queryByText('Exit')).not.toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Mark all as read' }))
    expect(panel).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Alerts, 0 unread' })).toBeInTheDocument()
    act(() => { client.emit('alert', modelAlert({ action: 'exit' })); client.emit('alert', modelAlert({ action: 'exit' })) })
    expect(screen.getByRole('button', { name: 'Alerts, 2 unread' })).toBeInTheDocument()
    expect(within(panel).getAllByText('Exit')).toHaveLength(2)
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Alerts, 2 unread' })).toHaveFocus()
    expect(panel).not.toBeInTheDocument()
  }, 10_000)

  it('preserves zero and labels it last known until a fresh event arrives after reconnection', async () => {
    authenticate()
    vi.mocked(decodeStagingEvent).mockImplementation((type, payload) => payload)
    renderApp()
    const client = await connect()
    await screen.findByRole('combobox', { name: 'Site' })
    const card = within(screen.getByRole('region', { name: 'Live Occupancy' }))
    expect(card.getByText('Awaiting live data')).toBeInTheDocument()
    send(client, 'live_occupancy', modelCount(0))
    expect(card.getByText('0')).toBeInTheDocument()
    expect(card.getByText(/^Updated/)).toBeInTheDocument()
    send(client, 'disconnect', 'transport close')
    expect(card.getByText(/^Last known/)).toBeInTheDocument()
    send(client, 'connect')
    expect(card.getByText(/^Last known/)).toBeInTheDocument()
    send(client, 'live_occupancy', modelCount(-10))
    expect(card.getByText('0')).toBeInTheDocument()
    send(client, 'live_occupancy', modelCount(6))
    expect(card.getByText('6')).toBeInTheDocument()
    expect(card.getByText(/^Updated/)).toBeInTheDocument()
  })
})
