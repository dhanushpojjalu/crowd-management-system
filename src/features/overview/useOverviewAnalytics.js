import { useQueries } from '@tanstack/react-query'
import { getAnalytics } from './analyticsApi.js'

const metrics = ['footfall', 'dwell', 'occupancy', 'demographics']

function metricQuery(metric, session, siteId, range, enabled = true, dashboardTiming) {
  return {
    queryKey: ['analytics', session?.id, siteId, metric, range?.fromUtc, range?.toUtc],
    queryFn: ({ signal }) => getAnalytics(metric, session, siteId, range, signal, dashboardTiming),
    enabled: Boolean(session && siteId && range && enabled),
    staleTime: 60_000,
    refetchOnReconnect: false,
    retry: (attempt, error) => attempt < 1 && ['network', 'server'].includes(error.kind),
  }
}

export function useOverviewAnalytics(session, siteId, range, dashboardTiming) {
  const [footfall, dwell, occupancy, demographics] = useQueries({
    queries: metrics.map((metric) => metricQuery(metric, session, siteId, range, true, dashboardTiming)),
  })
  const [previousFootfall, previousDwell] = useQueries({ queries: [
    metricQuery('footfall', session, siteId, range?.previous, footfall.isSuccess && footfall.data?.footfall != null),
    metricQuery('dwell', session, siteId, range?.previous, dwell.isSuccess && dwell.data?.dwellRecords > 0 && dwell.data.avgDwellMinutes != null),
  ] })

  return { footfall, dwell, occupancy, demographics, previousFootfall, previousDwell }
}
