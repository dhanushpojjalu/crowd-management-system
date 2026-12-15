import { useMemo, useState } from 'react'
import { useAuth } from '../hooks/useAuth.js'
import { useSites } from '../hooks/useSites.js'
import { DateRangeControl } from '../features/overview/DateRangeControl.jsx'
import { getDateRange, resolveTimeZone } from '../features/overview/dateRanges.js'
import { DEFAULT_ENTRIES_PAGE_SIZE, isPositiveInteger } from '../features/entries/entriesApi.js'
import { EntriesPagination } from '../features/entries/EntriesPagination.jsx'
import { EntriesTable } from '../features/entries/EntriesTable.jsx'
import { useEntries } from '../features/entries/useEntries.js'

function EntriesResults({ session, siteId, range, timeZone, pageSize }) {
  const [pageNumber, setPageNumber] = useState(1)
  const query = useEntries(session, { siteId, fromUtc: range.fromUtc, toUtc: range.toUtc, pageNumber, pageSize })

  function changePage(next) {
    if (!query.isFetching && !query.isPlaceholderData && isPositiveInteger(next) && next <= query.data?.totalPages) {
      if (next !== query.data.pageNumber) setPageNumber(next)
    }
  }

  return (
    <div className="grid min-w-0 gap-3">
      <EntriesTable key={pageNumber} query={query} requestedPage={pageNumber} timeZone={timeZone} />
      {query.data && !query.isError && <EntriesPagination data={query.data} isLoading={query.isPlaceholderData}
        requestedPage={pageNumber} onPageChange={changePage} />}
      {query.isError && pageNumber > 1 && <button type="button" className="secondary-button justify-self-start text-sm"
        disabled={query.isFetching} onClick={() => setPageNumber(1)}>Back to first page</button>}
    </div>
  )
}

function SiteEntries({ site, session, request, onChange }) {
  const [siteOpenedAt] = useState(Date.now)
  const now = Math.max(siteOpenedAt, request.now)
  const { timeZone, usesBrowserTime } = useMemo(() => resolveTimeZone(site.timezone), [site.timezone])
  const range = useMemo(() => getDateRange(request.selection, timeZone, now), [request.selection, timeZone, now])
  const pageSize = DEFAULT_ENTRIES_PAGE_SIZE

  return (
    <div className="grid min-w-0 gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="page-heading">Crowd Entries</h1>
        <DateRangeControl controlId="entries-date-preset" selection={request.selection} timeZone={timeZone}
          usesBrowserTime={usesBrowserTime} now={now} onChange={onChange} />
      </header>
      {range ? <EntriesResults key={`${range.fromUtc}:${range.toUtc}:${pageSize}`} session={session} siteId={site.siteId}
        range={range} timeZone={timeZone} pageSize={pageSize} />
        : <p role="status" className="text-sm text-slate-600">This date range is unavailable for the selected site.</p>}
    </div>
  )
}

export function CrowdEntries() {
  const { session } = useAuth()
  const { selectedSite, query } = useSites()
  const [request, setRequest] = useState(() => ({ selection: { mode: 'today' }, now: Date.now() }))

  function changeRange(selection) {
    setRequest({ selection, now: Date.now() })
  }

  if (!selectedSite) return (
    <>
      <h1 className="page-heading">Crowd Entries</h1>
      {!query.isPending && <p className="mt-3 text-sm text-slate-600">An accessible site is required to view visitor records.</p>}
    </>
  )

  return <SiteEntries key={selectedSite.siteId} site={selectedSite} session={session} request={request} onChange={changeRange} />
}
