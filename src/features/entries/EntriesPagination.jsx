import { ChevronLeft, ChevronRight } from 'lucide-react'

const number = new Intl.NumberFormat('en')

function pageItems(current, total) {
  if (total <= 5) return Array.from({ length: total }, (_, index) => index + 1)

  const center = Math.max(3, Math.min(current, total - 2))
  const first = center - 1
  const last = center + 1
  return [1, ...(first > 2 ? ['start'] : []), first, center, last, ...(last < total - 1 ? ['end'] : []), total]
}

function recordRange({ records, pageNumber, pageSize, totalRecords }) {
  if (totalRecords === 0) return '0 records'
  const first = (pageNumber - 1) * pageSize + 1
  if (!records.length || first > totalRecords) return `${number.format(totalRecords)} records`
  const last = Math.min(first + records.length - 1, totalRecords)
  const shown = first === last ? number.format(first) : `${number.format(first)}–${number.format(last)}`
  return `Showing ${shown} of ${number.format(totalRecords)} records`
}

export function EntriesPagination({ data, isLoading, requestedPage, onPageChange }) {
  const { pageNumber, totalPages, totalRecords } = data
  const current = isLoading ? requestedPage : pageNumber
  const disabled = isLoading || totalRecords === 0
  const selection = totalRecords > 0 && current <= totalPages ? pageItems(current, totalPages) : []
  const arrowClass = 'grid size-9 place-items-center rounded-md text-slate-700 hover:bg-slate-100 disabled:cursor-default disabled:opacity-40'

  return (
    <footer className="grid items-center gap-2 text-sm text-slate-600 lg:grid-cols-[1fr_auto_1fr]">
      <p className="text-center lg:text-left">{!isLoading && recordRange(data)}</p>
      <nav aria-label="Entries pagination" className="flex flex-wrap items-center justify-center gap-0.5">
        <button type="button" className={arrowClass} aria-label="Previous page" disabled={disabled || current <= 1}
          onClick={() => onPageChange(Math.min(current - 1, totalPages))}>
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        {selection.map((item) => typeof item === 'string' ? <span key={item} aria-hidden="true" className="px-1">…</span> : (
          <button key={item} type="button" aria-label={`Page ${item}`} aria-current={!isLoading && item === current ? 'page' : undefined}
            className="min-h-9 min-w-8 rounded-md px-1.5 tabular-nums hover:bg-slate-100 disabled:cursor-default disabled:opacity-60 aria-[current=page]:bg-teal-50 aria-[current=page]:font-semibold aria-[current=page]:text-teal-800"
            disabled={disabled} onClick={() => onPageChange(item)}>{item}</button>
        ))}
        <button type="button" className={arrowClass} aria-label="Next page" disabled={disabled || current >= totalPages}
          onClick={() => onPageChange(current + 1)}>
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </nav>
      <p className="text-center tabular-nums lg:text-right">
        {!isLoading && (totalPages === 0 ? '0 pages' : current > totalPages ? `${number.format(totalPages)} pages available` : `Page ${number.format(current)} of ${number.format(totalPages)}`)}
      </p>
    </footer>
  )
}
