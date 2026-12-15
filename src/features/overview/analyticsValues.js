function nonNegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

export function normalizeAnalytics(metric, data) {
  if (metric === 'footfall') return { footfall: nonNegative(data.footfall) }
  if (metric === 'dwell') return {
    avgDwellMinutes: nonNegative(data.avgDwellMinutes),
    dwellRecords: nonNegative(data.dwellRecords),
  }

  if (!Array.isArray(data.buckets)) return null
  const fields = metric === 'occupancy' ? ['avg'] : ['male', 'female']
  const buckets = data.buckets.flatMap((bucket) => {
    if (!Number.isSafeInteger(bucket?.utc) || Math.abs(bucket.utc) > 8.64e15) return []
    return [{ utc: bucket.utc, ...Object.fromEntries(fields.map((field) => [field, nonNegative(bucket[field])])) }]
  }).sort((left, right) => left.utc - right.utc)

  return { timezone: typeof data.timezone === 'string' ? data.timezone : null, buckets }
}

export function compareMetric(current, previous) {
  if (nonNegative(current) === null || nonNegative(previous) === null) return null
  if (current === previous) return { direction: 'unchanged' }
  if (previous === 0) return { direction: 'zero-baseline' }
  const percent = Math.abs((current - previous) / previous) * 100
  if (!Number.isFinite(percent)) return null
  return { direction: current > previous ? 'up' : 'down', percent }
}

export function formatDwell(minutes) {
  if (nonNegative(minutes) === null) return null
  const totalSeconds = Math.round(minutes * 60)
  if (!Number.isSafeInteger(totalSeconds)) return null
  const hours = Math.floor(totalSeconds / 3600)
  const wholeMinutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours) return `${hours} hr ${wholeMinutes} min${seconds ? ` ${seconds} sec` : ''}`
  if (wholeMinutes || !seconds) return `${wholeMinutes} min${seconds ? ` ${seconds} sec` : ''}`
  return `${seconds} sec`
}
