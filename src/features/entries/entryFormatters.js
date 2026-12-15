export function createEntryTimestampFormatter(timeZone) {
  const date = new Intl.DateTimeFormat('en', { timeZone, month: 'short', day: 'numeric', year: 'numeric' })
  const time = new Intl.DateTimeFormat('en', { timeZone, hour: 'numeric', minute: '2-digit' })

  return (value) => {
    if (!Number.isSafeInteger(value) || Math.abs(value) > 8.64e15) return null
    return { date: date.format(value), time: time.format(value), iso: new Date(value).toISOString() }
  }
}
