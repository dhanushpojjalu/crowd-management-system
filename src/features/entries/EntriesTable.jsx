import { useMemo } from 'react'
import { QueryContent } from '../../components/common/QueryContent.jsx'
import { formatDwell } from '../overview/analyticsValues.js'
import { createEntryTimestampFormatter } from './entryFormatters.js'

const columns = ['Visitor Name', 'Gender', 'Entry Time', 'Exit Time', 'Dwell Time']

function Unavailable() {
  return <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></>
}

function EntryTime({ timestamp }) {
  if (!timestamp) return <Unavailable />
  return <time dateTime={timestamp.iso} className="whitespace-nowrap tabular-nums">
    {timestamp.time} <span className="block text-xs text-slate-600">{timestamp.date}</span>
  </time>
}

export function EntriesTable({ query, requestedPage, timeZone }) {
  const formatTimestamp = useMemo(() => createEntryTimestampFormatter(timeZone), [timeZone])
  const records = query.data?.records
  const emptyMessage = records?.length ? null : query.data?.totalRecords > 0
    ? 'No visitor records on this page.' : 'No visitor records found for this site and period.'
  const loading = query.isPending || query.isPlaceholderData

  return (
    <div role="region" aria-label="Visitor table scroll area" tabIndex={0} className="@container relative max-h-[min(62dvh,38rem)] min-w-0 overflow-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="w-full min-w-[38rem] table-fixed text-left text-sm text-slate-700">
        <caption className="sr-only">Crowd entry and exit records. The staging contract does not specify a gender field.</caption>
        <thead className="sticky top-0 bg-slate-200 text-xs font-semibold text-slate-900">
          <tr>{columns.map((column, index) => <th key={column} scope="col" className={`px-4 py-3 ${index === 0 ? 'w-1/4' : ''}`}>{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading || query.isError || emptyMessage ? (
            <tr><td colSpan={columns.length}>
              <div className="sticky left-0 w-[min(100cqw,100%)] px-4 py-8">
                <QueryContent query={query} label="visitor records" emptyMessage={emptyMessage}
                  loadingMessage={query.isPlaceholderData || requestedPage > 1 ? `Loading page ${requestedPage}…` : 'Loading visitor records…'} />
              </div>
            </td></tr>
          ) : records.map((record) => (
            <tr key={record.key}>
              <td className="px-4 py-2.5 font-medium text-slate-900 [overflow-wrap:anywhere]">{record.personName || <Unavailable />}</td>
              <td className="px-4 py-2.5"><Unavailable /></td>
              <td className="px-4 py-2.5"><EntryTime timestamp={formatTimestamp(record.entryUtc)} /></td>
              <td className="px-4 py-2.5"><EntryTime timestamp={formatTimestamp(record.exitUtc)} /></td>
              <td className="px-4 py-2.5 tabular-nums">{formatDwell(record.dwellMinutes) ?? <Unavailable />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
