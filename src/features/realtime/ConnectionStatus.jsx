import { useRealtime } from './useRealtime.js'

const labels = {
  connecting: 'Connecting',
  connected: 'Live connected',
  disconnected: 'Live offline',
  reconnecting: 'Reconnecting',
  error: 'Live unavailable',
}

export function ConnectionStatus() {
  const { status, connectionError, retrying } = useRealtime()
  const dot = status === 'connected' ? 'bg-teal-700'
    : status === 'connecting' || status === 'reconnecting' || retrying ? 'bg-amber-600' : 'bg-slate-500'

  return (
    <span role="status" className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium whitespace-nowrap text-slate-700">
      <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
      <span>{labels[status]}</span>
      {connectionError && <span className="sr-only"> {connectionError}</span>}
    </span>
  )
}
