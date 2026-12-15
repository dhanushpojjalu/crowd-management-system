import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'

const SLOW_LOADING_DELAY_MS = 5_000

function AnalyticsLoading({ message }) {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_LOADING_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
      <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
      {slow ? 'Loading is taking longer than expected...' : message}
    </p>
  )
}

export function QueryContent({ query, label, loadingMessage, emptyMessage, children }) {
  if (query.isPending || query.isPlaceholderData || (query.isError && query.isFetching)) {
    return <AnalyticsLoading message={loadingMessage ?? `Loading ${label}…`} />
  }

  if (query.isError) return (
    <div className="space-y-2 text-sm">
      <p role="alert" className="text-red-800">{query.error?.kind === 'timeout'
        ? query.error.message : `Could not load ${label}. ${query.error?.message ?? ''}`}</p>
      <button type="button" aria-label={`Retry ${label}`} className="secondary-button" onClick={() => query.refetch()}>Retry</button>
    </div>
  )

  if (emptyMessage) return <p role="status" className="text-sm text-slate-600">{emptyMessage}</p>
  return children
}
