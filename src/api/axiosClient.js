import axios from 'axios'
import { normalizeApiError } from '../utils/errorUtils.js'
import { ANALYTICS_TIMEOUT_MS, isAnalyticsRequest } from './analyticsRequest.js'
import { beginRequestTiming, finishRequestTiming } from '../features/performance/performanceStore.js'

const rejectionListeners = new Set()

export function subscribeToSessionRejection(listener) {
  rejectionListeners.add(listener)
  return () => rejectionListeners.delete(listener)
}

export const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || undefined,
  allowAbsoluteUrls: false,
  timeout: 12_000,
  headers: { Accept: 'application/json' },
})

axiosClient.interceptors.request.use((request) => {
  if (request.session) request.headers.set('Authorization', `Bearer ${request.session.token}`)
  if (isAnalyticsRequest(request)) {
    request.timeout = ANALYTICS_TIMEOUT_MS
    if (import.meta.env.DEV) beginRequestTiming(request)
  }
  return request
})

axiosClient.interceptors.response.use(
  (response) => {
    if (import.meta.env.DEV) finishRequestTiming(response.config, 'successful', response.status)
    return response
  },
  (error) => {
    const session = error.config?.session
    const normalized = normalizeApiError(error, {
      login: error.config?.url === '/api/auth/login',
      authenticated: Boolean(session),
      analytics: error.config != null && isAnalyticsRequest(error.config),
    })
    if (import.meta.env.DEV) {
      const outcome = normalized.kind === 'timeout' ? 'timed out' : normalized.kind === 'canceled' ? 'cancelled' : 'failed'
      finishRequestTiming(error.config, outcome, error.response?.status)
    }
    if (normalized.sessionRejected) {
      for (const listener of rejectionListeners) listener(session.id)
    }
    return Promise.reject(normalized)
  },
)
