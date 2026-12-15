const DAY_MS = 86_400_000

function validTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone })
    return true
  } catch {
    return false
  }
}

export function resolveTimeZone(siteTimeZone, browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  if (validTimeZone(siteTimeZone)) return { timeZone: siteTimeZone, usesBrowserTime: false }
  return { timeZone: validTimeZone(browserTimeZone) ? browserTimeZone : 'UTC', usesBrowserTime: true }
}

function calendarFormatter(timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, calendar: 'iso8601', numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit',
  })
}

function dateKey(formatter, timestamp) {
  const parts = formatter.formatToParts(timestamp)
  const year = parts.find(({ type }) => type === 'year').value.padStart(4, '0')
  const month = parts.find(({ type }) => type === 'month').value
  const day = parts.find(({ type }) => type === 'day').value
  return `${year}-${month}-${day}`
}

export function localDate(timestamp, timeZone) {
  return dateKey(calendarFormatter(timeZone), timestamp)
}

function calendarDateUtc(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const timestamp = Date.parse(`${date}T00:00:00Z`)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(date) ? timestamp : null
}

function shiftDate(date, days) {
  return new Date(calendarDateUtc(date) + days * DAY_MS).toISOString().slice(0, 10)
}

function localDateBoundary(date, formatter) {
  const reference = calendarDateUtc(date)
  if (reference === null) return null

  // Search by local calendar date so an offset change cannot turn a day into a fixed 24-hour interval.
  let left = reference - 2 * DAY_MS
  let right = reference + 2 * DAY_MS
  while (left < right) {
    const midpoint = left + Math.floor((right - left) / 2)
    if (dateKey(formatter, midpoint) < date) left = midpoint + 1
    else right = midpoint
  }
  return left
}

export function getDateRange(selection, timeZone, now) {
  const formatter = calendarFormatter(timeZone)
  const today = dateKey(formatter, now)
  const yesterday = shiftDate(today, -1)
  const { mode } = selection
  const startDate = mode === 'custom' ? selection.startDate : mode === 'yesterday' ? yesterday : today
  const endDate = mode === 'custom' ? selection.endDate : startDate

  if (calendarDateUtc(startDate) === null || calendarDateUtc(endDate) === null || startDate > endDate || endDate > today) return null

  const fromUtc = localDateBoundary(startDate, formatter)
  const endStart = startDate === endDate ? fromUtc : localDateBoundary(endDate, formatter)
  if (fromUtc === null || endStart === null || dateKey(formatter, fromUtc) !== startDate || dateKey(formatter, endStart) !== endDate) return null

  const nextStart = endDate === today ? null : localDateBoundary(shiftDate(endDate, 1), formatter)
  const toUtc = endDate === today ? now : nextStart === null ? null : nextStart - 1
  if (fromUtc === null || toUtc === null || toUtc <= fromUtc) return null

  let previous = null
  if (mode === 'today') {
    const increment = localDateBoundary(yesterday, formatter)
    const previousStart = increment !== null && dateKey(formatter, increment) === yesterday ? increment : null
    const previousEnd = previousStart === null ? null : previousStart + (toUtc - fromUtc)
    if (previousEnd !== null && previousEnd < fromUtc) previous = { fromUtc: previousStart, toUtc: previousEnd }
  }
  return { fromUtc, toUtc, previous, multipleDays: startDate !== endDate }
}

export function chartTimeFormatters(siteZone, analyticsZone, multipleDays) {
  const timeZone = validTimeZone(analyticsZone) ? analyticsZone : siteZone
  const clock = { hour: 'numeric', minute: '2-digit', timeZone }
  const axis = new Intl.DateTimeFormat('en', multipleDays ? { month: 'short', day: 'numeric', ...clock } : clock)
  const tooltip = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZoneName: 'short', ...clock })
  return {
    axis: (value) => Number.isFinite(value) ? axis.format(value) : '',
    tooltip: (value) => Number.isFinite(value) ? tooltip.format(value) : '',
    timeZone,
  }
}
