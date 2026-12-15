import { useState } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { getDateRange, localDate } from './dateRanges.js'

export function DateRangeControl({ selection, timeZone, usesBrowserTime, now, onChange, controlId = 'overview-date-preset' }) {
  const [editing, setEditing] = useState(selection.mode === 'custom')
  const [error, setError] = useState('')
  const [maxDate, setMaxDate] = useState(() => localDate(now, timeZone))
  const defaultDate = localDate(now, timeZone)

  function choosePreset(event) {
    const mode = event.target.value
    setError('')
    setEditing(mode === 'custom')
    if (mode === 'custom') setMaxDate(localDate(Date.now(), timeZone))
    else onChange({ mode })
  }

  function applyCustom(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const selected = { mode: 'custom', startDate: form.get('startDate'), endDate: form.get('endDate') }
    if (!getDateRange(selected, timeZone, Date.now())) {
      setError('Choose a valid date range ending today or earlier.')
      return
    }
    setError('')
    onChange(selected)
  }

  return (
    <div className="min-w-0 sm:text-right">
      <div className="relative inline-block min-w-38 text-left">
        <label htmlFor={controlId} className="sr-only">Date range</label>
        <CalendarDays className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
        <select id={controlId} value={editing ? 'custom' : selection.mode} onChange={choosePreset}
          className="min-h-10 w-full appearance-none rounded-md border border-slate-300 bg-white py-2 pr-9 pl-9 text-sm font-medium hover:border-teal-700">
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="custom">Custom range</option>
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
      </div>
      <p className="mt-1 text-xs text-slate-600">{usesBrowserTime ? 'Browser time' : 'Site time'} · {timeZone}</p>
      {editing && (
        <form noValidate onSubmit={applyCustom} className="mt-3 flex flex-wrap items-end gap-2 text-left">
          <label className="grid flex-1 gap-1 text-xs font-medium text-slate-700">
            From
            <input name="startDate" type="date" max={maxDate} required
              className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm" defaultValue={selection.startDate ?? defaultDate} />
          </label>
          <label className="grid flex-1 gap-1 text-xs font-medium text-slate-700">
            To
            <input name="endDate" type="date" max={maxDate} required
              className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm" defaultValue={selection.endDate ?? defaultDate} />
          </label>
          <button type="submit" className="secondary-button min-h-9 text-sm">Apply</button>
          {selection.mode !== 'custom' && <p className="basis-full text-xs text-slate-600">Showing {selection.mode === 'today' ? 'today' : 'yesterday'} until a range is applied.</p>}
          {error && <p className="field-error basis-full" role="alert">{error}</p>}
        </form>
      )}
    </div>
  )
}
