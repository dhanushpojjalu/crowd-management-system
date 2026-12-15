export const ANALYTICS_TIMEOUT_MS = 30_000

const endpoints = new Set([
  '/api/analytics/footfall',
  '/api/analytics/dwell',
  '/api/analytics/occupancy',
  '/api/analytics/demographics',
  '/api/analytics/entry-exit',
])

export function isAnalyticsRequest({ method, url = '' }) {
  return method?.toLowerCase() === 'post' && endpoints.has(url.split('?')[0])
}
