import { useId } from 'react'
import { ArrowDown, ArrowRight, ArrowUp } from 'lucide-react'
import { QueryContent } from '../../components/common/QueryContent.jsx'
import { compareMetric } from './analyticsValues.js'

const percentage = new Intl.NumberFormat('en', { maximumFractionDigits: 1 })

export function OverviewPanel({ title, detail, children }) {
  const heading = useId()
  return (
    <section aria-labelledby={heading} className="min-w-0 rounded-lg border border-slate-200/80 bg-white p-4 shadow-sm">
      <h3 id={heading} className="text-sm font-semibold text-slate-900">{title}</h3>
      {detail && <p className="mt-1 text-xs text-slate-600">{detail}</p>}
      {children}
    </section>
  )
}

function Comparison({ comparison, isPending }) {
  if (isPending) return <span role="status">Loading yesterday’s comparison…</span>
  if (!comparison) return <span>Yesterday’s comparison unavailable</span>
  if (comparison.direction === 'zero-baseline') return <span>Yesterday’s value was 0</span>
  if (comparison.direction === 'unchanged') return <span className="inline-flex items-center gap-1.5">
    <ArrowRight className="size-3.5 shrink-0 text-slate-600" aria-hidden="true" /> Unchanged from yesterday
  </span>

  const Direction = comparison.direction === 'up' ? ArrowUp : ArrowDown
  const percent = comparison.percent > 0 && comparison.percent < 0.1 ? '<0.1' : percentage.format(comparison.percent)
  return (
    <span className="inline-flex items-center gap-1.5">
      <Direction className="size-3.5 shrink-0 text-slate-600" aria-hidden="true" />
      {`${percent}% ${comparison.direction === 'up' ? 'higher' : 'lower'} than yesterday`}
    </span>
  )
}

export function MetricCard({ title, label, query, value, current, previousQuery, previous, showComparison, unavailable }) {
  const timingState = import.meta.env.DEV
    ? query.isPending ? 'loading' : query.isSuccess && value != null ? 'data' : 'settled'
    : undefined
  const comparisonPending = value != null && showComparison && previousQuery.isLoading
  return (
    <OverviewPanel title={title}>
      <div className="mt-2 min-h-18" data-analytics-panel={import.meta.env.DEV ? label : undefined}
        data-analytics-state={timingState} data-analytics-comparison={import.meta.env.DEV && comparisonPending ? 'loading' : undefined}>
        <QueryContent query={query} label={label}>
          <p className="text-[1.65rem] leading-tight font-semibold tracking-tight tabular-nums text-slate-950">{value ?? '—'}</p>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {value == null ? unavailable : showComparison && <Comparison comparison={compareMetric(current, previous)} isPending={comparisonPending} />}
          </p>
        </QueryContent>
      </div>
    </OverviewPanel>
  )
}

export function LiveOccupancyCard({ occupancy, timeZone }) {
  const label = !occupancy ? 'Awaiting live data' : occupancy.stale ? 'Last known' : 'Updated'
  const time = occupancy && new Intl.DateTimeFormat('en', { timeZone, hour: 'numeric', minute: '2-digit' }).format(occupancy.receivedAt)
  return (
    <OverviewPanel title="Live Occupancy">
      <div className="mt-2 min-h-18">
        <p className="text-[1.65rem] leading-tight font-semibold tracking-tight tabular-nums text-slate-950">{occupancy?.count ?? '—'}</p>
        <p className="mt-2 text-xs text-slate-600">{time ? `${label} · ${time}` : label}</p>
      </div>
    </OverviewPanel>
  )
}
