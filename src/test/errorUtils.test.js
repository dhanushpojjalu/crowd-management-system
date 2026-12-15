import { describe, expect, it } from 'vitest'
import { normalizeApiError } from '../utils/errorUtils.js'

describe('API error normalization', () => {
  it('distinguishes invalid login from a rejected authenticated request', () => {
    const error = { response: { status: 401, data: { errorMessage: 'Invalid credentials' } } }
    expect(normalizeApiError(error, { login: true })).toMatchObject({ kind: 'credentials', sessionRejected: false })
    expect(normalizeApiError(error, { authenticated: true })).toMatchObject({ kind: 'session', sessionRejected: true })
  })

  it('only treats a token-specific 403 as a session rejection', () => {
    expect(normalizeApiError({ response: { status: 403, data: { message: 'Invalid token' } } }, { authenticated: true }))
      .toMatchObject({ kind: 'session', sessionRejected: true })
    expect(normalizeApiError({ response: { status: 403, data: { message: 'Forbidden' } } }, { authenticated: true }))
      .toMatchObject({ kind: 'forbidden', sessionRejected: false })
  })

  it('distinguishes cancellation, timeout, network and server errors without exposing response data', () => {
    expect(normalizeApiError({ code: 'ERR_CANCELED' }).kind).toBe('canceled')
    expect(normalizeApiError({ code: 'ECONNABORTED' }).kind).toBe('timeout')
    expect(normalizeApiError({}).kind).toBe('network')
    const error = normalizeApiError({ response: { status: 500, data: { message: 'private detail' } } })
    expect(error.kind).toBe('server')
    expect(error.message).not.toContain('private detail')
    expect(error).not.toHaveProperty('response')
  })
})
