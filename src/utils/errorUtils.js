export class ApiError extends Error {
  constructor(message, { kind, status = null, sessionRejected = false } = {}) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
    this.sessionRejected = sessionRejected
  }
}

const invalidTokenMessage = /\b(?:invalid|expired|malformed)\s+(?:bearer\s+)?(?:jwt|token)\b|\b(?:jwt|token)\s+(?:is\s+)?(?:invalid|expired|malformed)\b/i

export function isBearerTokenError(message) {
  return typeof message === 'string' && invalidTokenMessage.test(message)
}

export function normalizeApiError(error, { login = false, authenticated = false, analytics = false } = {}) {
  const status = error.response?.status
  const message = error.response?.data?.message

  if (error.code === 'ERR_CANCELED') return new ApiError('Request canceled.', { kind: 'canceled' })
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    const detail = analytics ? 'Unable to load data. Please try again.' : 'The request timed out. Please try again.'
    return new ApiError(detail, { kind: 'timeout' })
  }
  if (login && status === 401) {
    return new ApiError('Invalid email or password.', { kind: 'credentials', status })
  }
  if (authenticated && (status === 401 || (status === 403 && isBearerTokenError(message)))) {
    return new ApiError('Your session ended. Please sign in again.', { kind: 'session', status, sessionRejected: true })
  }
  if (status === 403) return new ApiError('You do not have access to this resource.', { kind: 'forbidden', status })
  if (status === 429) return new ApiError('Too many requests. Please try again shortly.', { kind: 'rate-limit', status })
  if (status >= 500) return new ApiError('The service is temporarily unavailable.', { kind: 'server', status })
  if (status) return new ApiError('The request could not be completed.', { kind: 'request', status })
  return new ApiError('Could not reach the service. Check your connection and try again.', { kind: 'network' })
}
