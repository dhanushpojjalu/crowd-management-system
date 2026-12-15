import { Fragment, useMemo, useState } from 'react'
import { useAuth } from '../hooks/useAuth.js'
import { useSites } from '../hooks/useSites.js'
import { DateRangeControl } from '../features/overview/DateRangeControl.jsx'
import { GenderDistribution, TimelinePanel } from '../features/overview/OverviewCharts.jsx'
import { LiveOccupancyCard, MetricCard } from '../features/overview/OverviewPanel.jsx'
import { formatDwell } from '../features/overview/analyticsValues.js'
import { getDateRange, resolveTimeZone } from '../features/overview/dateRanges.js'
import { useOverviewAnalytics } from '../features/overview/useOverviewAnalytics.js'
import { useRealtime } from '../features/realtime/useRealtime.js'
import { useDashboardTiming } from '../features/performance/useDashboardTiming.js'

const count = new Intl.NumberFormat('en')
const useOverviewTiming = import.meta.env.DEV ? useDashboardTiming : () => ({})

function SiteOverview({ site, session, request, onChange }) {
  const [siteOpenedAt] = useState(Date.now)
  const now = Math.max(siteOpenedAt, request.now)
  const { timeZone, usesBrowserTime } = useMemo(() => resolveTimeZone(site.timezone), [site.timezone])
  const range = useMemo(() => getDateRange(request.selection, timeZone, now), [request.selection, timeZone, now])
  const { dashboard, runId } = useOverviewTiming(range)
  const { footfall, dwell, occupancy, demographics, previousFootfall, previousDwell } = useOverviewAnalytics(session, site.siteId, range, runId)
  const { occupancy: realtimeOccupancy } = useRealtime()
  const today = request.selection.mode === 'today'
  const showComparison = today
  const footfallValue = footfall.data?.footfall
  const dwellValue = dwell.data?.dwellRecords > 0 ? dwell.data.avgDwellMinutes : null
  const previousDwellValue = previousDwell.data?.dwellRecords > 0 ? previousDwell.data.avgDwellMinutes : null

  return (
    <div ref={import.meta.env.DEV ? dashboard : undefined} className="grid min-w-0 gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="page-heading">Overview</h1>
        <DateRangeControl selection={request.selection} timeZone={timeZone} usesBrowserTime={usesBrowserTime} now={now} onChange={onChange} />
      </header>
      {range ? (
        <Fragment key={`${range.fromUtc}:${range.toUtc}`}>
          <section aria-labelledby="occupancy-section" className="grid gap-3">
            <h2 id="occupancy-section" className="text-base font-semibold">Occupancy</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <LiveOccupancyCard occupancy={realtimeOccupancy} timeZone={timeZone} />
              <MetricCard title={today ? 'Today’s Footfall' : 'Footfall'} label="footfall" query={footfall}
                value={footfallValue == null ? null : count.format(footfallValue)} current={footfallValue}
                previousQuery={previousFootfall} previous={previousFootfall.data?.footfall} showComparison={showComparison}
                unavailable="Footfall is unavailable for this range." />
              <MetricCard title="Average Dwell Time" label="average dwell time" query={dwell} value={formatDwell(dwellValue)}
                current={dwellValue} previousQuery={previousDwell} previous={previousDwellValue} showComparison={showComparison}
                unavailable={dwell.data?.dwellRecords === 0 ? 'No dwell observations' : 'Average dwell time is unavailable for this range.'} />
            </div>
            <TimelinePanel kind="occupancy" query={occupancy} zone={timeZone} multipleDays={range.multipleDays} />
          </section>
          <section aria-labelledby="demographics-section" className="grid gap-3">
            <h2 id="demographics-section" className="text-base font-semibold">Demographics</h2>
            <div className="grid gap-3 lg:grid-cols-[minmax(12rem,0.31fr)_minmax(0,1fr)]">
              <GenderDistribution />
              <TimelinePanel kind="demographics" query={demographics} zone={timeZone} multipleDays={range.multipleDays} />
            </div>
          </section>
        </Fragment>
      ) : <p role="status" className="text-sm text-slate-600">This date range is unavailable for the selected site.</p>}
    </div>
  )
}

export function Overview() {
  const { session } = useAuth()
  const { selectedSite, query } = useSites()
  const [request, setRequest] = useState(() => ({ selection: { mode: 'today' }, now: Date.now() }))

  function changeRange(selection) {
    setRequest({ selection, now: Date.now() })
  }

  if (!selectedSite) return (
    <>
      <h1 className="page-heading">Overview</h1>
      {!query.isPending && <p className="mt-3 text-sm text-slate-600">An accessible site is required to view analytics.</p>}
    </>
  )

  return <SiteOverview key={selectedSite.siteId} site={selectedSite} session={session} request={request} onChange={changeRange} />
}
