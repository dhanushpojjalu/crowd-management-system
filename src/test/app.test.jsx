import { AxiosError } from 'axios'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App.jsx'
import { axiosClient } from '../api/axiosClient.js'
import { createQueryClient } from '../queryClient.js'

const tokenKey = 'crowd.session.token'
const siteKey = 'crowd.session.site'
const sites = [
  { siteId: 'site-a', name: 'East Venue', timezone: 'UTC', zones: [] },
  { siteId: 'site-b', name: 'West Venue', timezone: 'UTC', zones: [] },
]
const originalAdapter = axiosClient.defaults.adapter

function jwt(expiresIn = 3600) {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + expiresIn }))
    .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `e30.${payload}.test-signature`
}

function response(config, status, data) {
  const value = { config, status, data, headers: {}, statusText: '' }
  if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, value)
  return value
}

function HistoryBack() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>Test back</button>
}

function renderApp(initialEntries = ['/']) {
  const queryClient = createQueryClient()
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={initialEntries}><App queryClient={queryClient} /><HistoryBack /></MemoryRouter>)
  return { user, queryClient }
}

async function fillLogin(user) {
  await user.type(screen.getByLabelText('Email'), 'sample@example.invalid')
  await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'local-test-fixture')
}

beforeEach(() => {
  sessionStorage.clear()
  axiosClient.defaults.adapter = vi.fn(async (config) => {
    if (config.url === '/api/auth/login') return response(config, 200, { token: jwt() })
    if (config.url === '/api/sites') return response(config, 200, sites)
    throw new Error('Unexpected endpoint in test')
  })
})

afterEach(() => {
  axiosClient.defaults.adapter = originalAdapter
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('authentication and routing', () => {
  it('keeps the API performance panel out of the production dashboard', async () => {
    vi.stubEnv('DEV', false)
    sessionStorage.setItem(tokenKey, jwt())
    renderApp(['/overview'])
    await screen.findByRole('heading', { name: 'Overview' }, { timeout: 4_000 })
    expect(screen.queryByText('API performance')).not.toBeInTheDocument()
  })

  it('validates required fields and a malformed email before sending a request', async () => {
    const { user } = renderApp()
    const submit = await screen.findByRole('button', { name: 'Sign in' })
    await user.click(submit)
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveFocus()
    await user.type(screen.getByLabelText('Email'), 'not-an-email')
    await user.click(submit)
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(axiosClient.defaults.adapter).not.toHaveBeenCalled()
  })

  it('toggles password visibility and signs in via the verified API contract', async () => {
    const { user } = renderApp(['/login'])
    await fillLogin(user)
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(screen.getByLabelText('Password', { selector: 'input' })).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(screen.getByLabelText('Password', { selector: 'input' })).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { name: 'Overview' }, { timeout: 4_000 })).toBeInTheDocument()
    expect(await screen.findByRole('combobox', { name: 'Site' })).toHaveValue('site-a')
    const [login, discovery] = axiosClient.defaults.adapter.mock.calls.map(([config]) => config)
    expect(login.method).toBe('post')
    expect(login.url).toBe('/api/auth/login')
    expect(JSON.parse(login.data)).toEqual({ email: 'sample@example.invalid', password: 'local-test-fixture' })
    expect(login.headers.has('Authorization')).toBe(false)
    expect(discovery.headers.get('Authorization')).toBe(`Bearer ${sessionStorage.getItem(tokenKey)}`)
    expect(discovery.signal).toBeInstanceOf(AbortSignal)
  }, 10_000)

  it('shows an inline invalid-credentials error and stays at login', async () => {
    axiosClient.defaults.adapter.mockImplementation(async (config) => response(config, 401, { errorMessage: 'Invalid credentials' }))
    const { user } = renderApp(['/login'])
    await fillLogin(user)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.')
    expect(sessionStorage.getItem(tokenKey)).toBeNull()
    expect(axiosClient.defaults.adapter).toHaveBeenCalledTimes(1)
  })

  it('redirects a protected deep link without a session', async () => {
    renderApp(['/crowd-entries'])
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Crowd Entries' })).not.toBeInTheDocument()
    expect(axiosClient.defaults.adapter).not.toHaveBeenCalled()
  })

  it('restores a valid session without showing login', async () => {
    sessionStorage.setItem(tokenKey, jwt())
    renderApp(['/login'])
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it.each(['malformed', 'expired'])('discards a %s stored token and its site selection', async (kind) => {
    sessionStorage.setItem(tokenKey, kind === 'expired' ? jwt(-1) : 'invalid-token')
    sessionStorage.setItem(siteKey, 'site-a')
    renderApp(['/overview'])
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(sessionStorage.getItem(tokenKey)).toBeNull()
    expect(sessionStorage.getItem(siteKey)).toBeNull()
  })

  it('automatically ends a session when its JWT expires', async () => {
    vi.useFakeTimers()
    sessionStorage.setItem(tokenKey, jwt(2))
    renderApp(['/overview'])
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument()
    await act(async () => vi.advanceTimersByTimeAsync(2_100))
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(sessionStorage.getItem(tokenKey)).toBeNull()
  })

  it('clears the session, site and private query cache on logout and blocks browser back', async () => {
    sessionStorage.setItem(tokenKey, jwt())
    const { user, queryClient } = renderApp(['/overview', '/crowd-entries'])
    expect(await screen.findByRole('combobox', { name: 'Site' })).toHaveValue('site-a')
    expect(queryClient.getQueriesData({ queryKey: ['sites'] })).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Logout' }))
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(sessionStorage.getItem(tokenKey)).toBeNull()
    expect(sessionStorage.getItem(siteKey)).toBeNull()
    expect(queryClient.getQueriesData({ queryKey: ['sites'] })).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Test back' }))
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Overview' })).not.toBeInTheDocument()
  })

  it('ends a session when the backend identifies an invalid token', async () => {
    sessionStorage.setItem(tokenKey, jwt())
    axiosClient.defaults.adapter.mockImplementation(async (config) => response(config, 403, { message: 'Invalid token' }))
    renderApp(['/overview'])
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(sessionStorage.getItem(tokenKey)).toBeNull()
    expect(axiosClient.defaults.adapter).toHaveBeenCalledTimes(1)
  })
})

describe('site selection', () => {
  beforeEach(() => sessionStorage.setItem(tokenKey, jwt()))

  it('restores an accessible site, saves changes and keeps selection across routes', async () => {
    sessionStorage.setItem(siteKey, 'site-b')
    const { user } = renderApp(['/overview'])
    const selector = await screen.findByRole('combobox', { name: 'Site' })
    expect(selector).toHaveValue('site-b')
    await user.selectOptions(selector, 'site-a')
    expect(sessionStorage.getItem(siteKey)).toBe('site-a')
    await user.click(screen.getByRole('link', { name: 'Crowd Entries' }))
    expect(await screen.findByRole('heading', { name: 'Crowd Entries' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
    expect(screen.getByRole('combobox', { name: 'Site' })).toHaveValue('site-a')
    expect(screen.getByRole('link', { name: 'Crowd Entries' })).toHaveAttribute('aria-current', 'page')
  })

  it('falls back to the first site when the saved ID is no longer accessible', async () => {
    sessionStorage.setItem(siteKey, 'removed-site')
    renderApp(['/overview'])
    expect(await screen.findByRole('combobox', { name: 'Site' })).toHaveValue('site-a')
    expect(sessionStorage.getItem(siteKey)).toBe('site-a')
  })

  it('shows the loading and empty states and clears a stale selection', async () => {
    sessionStorage.setItem(siteKey, 'removed-site')
    let resolveSites
    axiosClient.defaults.adapter.mockImplementation((config) => new Promise((resolve) => {
      resolveSites = () => resolve(response(config, 200, []))
    }))
    renderApp(['/overview'])
    expect(await screen.findByText('Loading sites…')).toBeInTheDocument()
    await waitFor(() => expect(resolveSites).toBeTypeOf('function'))
    await act(async () => resolveSites())
    expect(await screen.findByText('No accessible sites')).toBeInTheDocument()
    expect(sessionStorage.getItem(siteKey)).toBeNull()
  })

  it('preserves the session on a permission denial and allows manual retry', async () => {
    axiosClient.defaults.adapter.mockImplementationOnce(async (config) => response(config, 403, { message: 'Forbidden' }))
    const { user } = renderApp(['/overview'])
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load sites.')
    expect(sessionStorage.getItem(tokenKey)).not.toBeNull()
    expect(axiosClient.defaults.adapter).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('combobox', { name: 'Site' })).toHaveValue('site-a')
  })
})
