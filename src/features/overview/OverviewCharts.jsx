import { ChartPie } from 'lucide-react'
import { lazy, Suspense, useMemo } from 'react'
import { QueryContent } from '../../components/common/QueryContent.jsx'
import { chartTimeFormatters } from './dateRanges.js'
import { OverviewPanel } from './OverviewPanel.jsx'

const occupancySeries = [{ key: 'avg', label: 'Average occupancy', color: '#087d79' }]
const demographicsSeries = [
  { key: 'male', label: 'Male', color: '#087d79' },
  { key: 'female', label: 'Female', color: '#539e9b', dash: '4 3' },
]

const TimelinePlot = lazy(() => import('./ChartPlots.jsx').then(({ TimelinePlot }) => ({ default: TimelinePlot })))

function PlotFrame({ children }) {
  return <div className="h-58 min-w-0 sm:h-65">
    <Suspense fallback={<p className="text-sm text-slate-600" role="status">Loading chart…</p>}>{children}</Suspense>
  </div>
}

export function TimelinePanel({ kind, query, zone, multipleDays }) {
  const occupancy = kind === 'occupancy'
  const series = occupancy ? occupancySeries : demographicsSeries
  const formatters = useMemo(() => chartTimeFormatters(zone, query.data?.timezone, multipleDays), [zone, query.data?.timezone, multipleDays])
  const buckets = query.data?.buckets
  const hasValues = buckets?.some((bucket) => series.some(({ key }) => bucket[key] !== null))
  const detail = occupancy ? 'Hourly average number of people present' : 'Hourly male and female counts'
  const label = occupancy ? 'occupancy timeline' : 'demographics timeline'
  const timingState = import.meta.env.DEV
    ? query.isPending ? 'loading' : query.isSuccess && hasValues ? 'chart' : 'settled'
    : undefined

  return (
    <OverviewPanel title={occupancy ? 'Overall Occupancy' : 'Demographics Analysis'} detail={`${detail} · ${formatters.timeZone}`}>
      <div className={hasValues && !query.isError ? 'mt-3' : 'mt-3 grid h-58 place-content-center px-2 text-center sm:h-65'}
        data-analytics-panel={import.meta.env.DEV ? kind : undefined} data-analytics-state={timingState}>
        <QueryContent query={query} label={label} emptyMessage={hasValues ? null : `No ${occupancy ? 'occupancy' : 'demographic'} data for this range.`}>
          {hasValues && <PlotFrame><TimelinePlot buckets={buckets} series={series} formatters={formatters} peopleAxis={occupancy} /></PlotFrame>}
        </QueryContent>
      </div>
    </OverviewPanel>
  )
}

export function GenderDistribution() {
  return (
    <OverviewPanel title="Gender Distribution">
      <div className="mt-3 flex h-58 flex-col items-center justify-center gap-2 px-2 text-center sm:h-65" role="status">
        <ChartPie className="size-7 text-teal-700" aria-hidden="true" />
        <p className="text-sm font-medium text-slate-800">Distribution unavailable</p>
        <p className="max-w-54 text-xs leading-relaxed text-slate-600">A verified distribution for the selected period is unavailable.</p>
      </div>
    </OverviewPanel>
  )
}
