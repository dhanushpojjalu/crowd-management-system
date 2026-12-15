import { axiosClient } from '../../api/axiosClient.js'
import { ApiError } from '../../utils/errorUtils.js'
import { normalizeAnalytics } from './analyticsValues.js'

export async function getAnalytics(metric, session, siteId, { fromUtc, toUtc }, signal, dashboardTiming) {
  const { data } = await axiosClient.post(`/api/analytics/${metric}`, { siteId, fromUtc, toUtc }, { session, signal, dashboardTiming })
  const matchesSite = data && (data.siteId == null || data.siteId === siteId)
  const analytics = matchesSite && typeof data === 'object' && !Array.isArray(data) ? normalizeAnalytics(metric, data) : null
  if (!analytics) throw new ApiError('The service returned invalid analytics data.', { kind: 'response' })
  return analytics
}
