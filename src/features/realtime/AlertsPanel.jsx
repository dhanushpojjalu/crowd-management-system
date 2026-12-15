import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Bell, LogIn, LogOut, X } from 'lucide-react'
import { resolveTimeZone } from '../overview/dateRanges.js'
import { useRealtime } from './useRealtime.js'

function AlertRow({ alert, site, formatter, isUnread }) {
  const entry = alert.action === 'entry'
  const Icon = entry ? LogIn : LogOut
  const zones = Array.isArray(site?.zones) ? site.zones : []
  const zone = alert.zoneId == null ? null : zones.find((item) => item?.zoneId === alert.zoneId)
  const location = [site?.name, zone?.name].filter((name) => typeof name === 'string' && name).join(' · ')

  return (
    <li className="flex gap-2.5 px-4 py-3">
      <span className={`grid size-8 shrink-0 place-items-center rounded-full ${entry ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-700'}`}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
          {entry ? 'Entry' : 'Exit'}
          {isUnread && <><span className="size-1.5 rounded-full bg-teal-700" aria-hidden="true" /><span className="sr-only">Unread</span></>}
        </p>
        {location && <p className="mt-0.5 text-xs wrap-break-word text-slate-600">{location}</p>}
        {alert.occurredAt != null && <time dateTime={new Date(alert.occurredAt).toISOString()} className="mt-1 block text-xs text-slate-600">
          {formatter.format(alert.occurredAt)}
        </time>}
      </div>
      {alert.severity && <span className="max-w-24 self-start rounded bg-slate-100 px-1.5 py-1 text-xs wrap-break-word text-slate-700">{alert.severity}</span>}
    </li>
  )
}

export function AlertsPanel() {
  const { alerts, unreadCount, readThrough, markAllRead, status, connectionError, retrying, site } = useRealtime()
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const toggle = useRef(null)
  const panel = useRef(null)
  const id = useId()
  const formatter = useMemo(() => new Intl.DateTimeFormat('en', {
    timeZone: resolveTimeZone(site?.timezone).timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }), [site?.timezone])

  useEffect(() => {
    if (!open) return undefined
    panel.current?.focus()
    function dismissOutside(event) {
      if (!root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [open])

  function dismiss() {
    setOpen(false)
    toggle.current?.focus()
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && open) {
      event.stopPropagation()
      dismiss()
    }
  }

  function clearUnread() {
    markAllRead()
    panel.current?.focus()
  }

  return (
    <div ref={root} onKeyDown={handleKeyDown}>
      <button ref={toggle} type="button" onClick={() => open ? dismiss() : setOpen(true)}
        aria-label={`Alerts, ${unreadCount} unread`} aria-expanded={open} aria-controls={open ? id : undefined}
        className="relative grid size-9 shrink-0 place-items-center rounded-md text-slate-700 hover:bg-teal-50">
        <Bell className="size-5" aria-hidden="true" />
        {unreadCount > 0 && <span className="absolute -top-0.5 -right-1 min-w-4 rounded-full bg-teal-700 px-1 text-[0.625rem] leading-4 font-semibold text-white" aria-hidden="true">{unreadCount}</span>}
      </button>
      {open && <section id={id} ref={panel} tabIndex={-1} aria-labelledby={`${id}-title`}
        className="absolute top-full right-4 z-30 w-[min(23rem,calc(100vw-2rem))] rounded-lg border border-slate-200 bg-white shadow-lg sm:right-6">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2">
          <h2 id={`${id}-title`} className="text-sm font-semibold text-slate-900">Recent Alerts</h2>
          <div className="flex items-center gap-1">
            <button type="button" onClick={clearUnread} disabled={!unreadCount}
              className="rounded-md px-2 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50 disabled:text-slate-500">Mark all as read</button>
            <button type="button" onClick={dismiss} aria-label="Close alerts" className="grid size-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        {status !== 'connected' && <p className="bg-slate-50 px-4 py-2 text-xs text-slate-700">
          {retrying ? 'Reconnecting to live alerts…' : connectionError ?? (status === 'connecting' ? 'Connecting to live alerts…' : 'Live alerts are offline.')}
        </p>}
        {!alerts.length ? <p className="px-4 py-6 text-sm text-slate-600">
          {site ? 'No recent alerts for this site.' : 'Select a site to view its alerts.'}
        </p> : (
          <ol tabIndex={0} aria-label="Recent alerts list" className="max-h-[min(60dvh,23rem)] divide-y divide-slate-100 overflow-y-auto">
            {alerts.map((alert) => <AlertRow key={alert.sequence} alert={alert} site={site} formatter={formatter} isUnread={alert.sequence > readThrough} />)}
          </ol>
        )}
      </section>}
    </div>
  )
}
