import { useState, useSyncExternalStore } from 'react'
import { ANALYTICS_TIMEOUT_MS } from '../../api/analyticsRequest.js'
import { getPerformanceSnapshot, performanceRating, subscribeToPerformance } from './performanceStore.js'

function milliseconds(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)} ms` : '—'
}

function DashboardMeasurements({ dashboard }) {
  if (!dashboard) return null
  return (
    <dl className="mb-3 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
      <dt>First current-period request</dt><dd>{milliseconds(dashboard.firstRequestMs)}</dd>
      <dt>First panel with data</dt><dd>{milliseconds(dashboard.firstDataMs)}</dd>
      <dt>All analytics panels settled</dt><dd>{milliseconds(dashboard.allPanelsMs)}</dd>
      <dt>Occupancy chart rendering</dt><dd>{milliseconds(dashboard.charts?.occupancy)}</dd>
      <dt>Demographics chart rendering</dt><dd>{milliseconds(dashboard.charts?.demographics)}</dd>
    </dl>
  )
}

function PerformanceDetails() {
  const { dashboard, requests } = useSyncExternalStore(subscribeToPerformance, getPerformanceSnapshot)
  return (
    <div className="max-h-[50vh] overflow-auto border-t border-slate-200 p-3">
      <p className="mb-2 text-slate-600">Analytics timeout {ANALYTICS_TIMEOUT_MS / 1000} seconds</p>
      <DashboardMeasurements dashboard={dashboard} />
      {requests.length === 0 ? <p>No completed analytics requests.</p> : (
        <table className="text-left whitespace-nowrap">
          <thead className="text-slate-600">
            <tr><th scope="col">API</th><th scope="col">Response time</th><th scope="col">HTTP</th><th scope="col">Outcome</th><th scope="col">Rating</th><th scope="col">Headers / download</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {requests.map((request) => (
              <tr key={request.id}>
                <td className="py-1 pr-3">{request.method} {request.endpoint.split('/').at(-1)}</td>
                <td className="pr-3">{milliseconds(request.durationMs)}</td>
                <td className="pr-3">{request.status ?? '—'}</td>
                <td className="pr-3">{request.outcome}</td>
                <td className="pr-3">{performanceRating(request)}</td>
                <td title={request.network ? undefined : 'Detailed Resource Timing unavailable'}>
                  {request.network ? `${milliseconds(request.network.toHeadersMs)} / ${milliseconds(request.network.downloadMs)}` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

export default function ApiPerformancePanel() {
  const [open, setOpen] = useState(false)
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)} className="fixed right-3 bottom-3 z-30 max-w-[calc(100vw-1.5rem)] rounded-md border border-slate-300 bg-white text-xs shadow-sm">
      <summary className="cursor-pointer px-3 py-2 font-semibold">API performance</summary>
      {open && <PerformanceDetails />}
    </details>
  )
}
