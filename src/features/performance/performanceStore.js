const limit = 30
const inFlight = new WeakMap()
const claimedEntries = new WeakSet()
const subscribers = new Set()
let snapshot = { requests: [], dashboard: null }
let nextRun = 0
let nextRequest = 0

export function getPerformanceSnapshot() {
  return snapshot
}

export function subscribeToPerformance(listener) {
  subscribers.add(listener)
  return () => subscribers.delete(listener)
}

function publish(change) {
  snapshot = { ...snapshot, ...change }
  for (const listener of subscribers) listener()
}

export function beginDashboardTiming(run) {
  publish({ dashboard: { run, firstRequestMs: null } })
}

export function createDashboardTiming() {
  return { id: ++nextRun, startedAt: performance.now() }
}

export function recordDashboardTiming(run, change) {
  if (snapshot.dashboard?.run === run) publish({ dashboard: { ...snapshot.dashboard, ...change } })
}

export function beginRequestTiming(config) {
  const startedAt = performance.now()
  inFlight.set(config, startedAt)
  const run = snapshot.dashboard?.run
  if (run && config.dashboardTiming === run.id && snapshot.dashboard.firstRequestMs === null) {
    recordDashboardTiming(run, { firstRequestMs: startedAt - run.startedAt })
  }
}

function resourceTiming(config, startedAt, completedAt) {
  let url
  try {
    const base = new URL(config.baseURL || '.', window.location.href)
    url = new URL(config.url, base).href
  } catch {
    return null
  }

  const entries = performance.getEntriesByName?.(url, 'resource') ?? []
  const entry = entries.find((item) => !claimedEntries.has(item)
    && ['xmlhttprequest', 'fetch'].includes(item.initiatorType)
    && item.startTime >= startedAt - 1 && item.responseEnd <= completedAt + 1)
  if (!entry) return null
  claimedEntries.add(entry)

  // Cross-origin responses can hide these fields unless the server grants Timing-Allow-Origin.
  if (!(entry.requestStart > 0 && entry.responseStart >= entry.requestStart)) return null
  return {
    toHeadersMs: entry.responseStart - entry.requestStart,
    downloadMs: entry.responseEnd - entry.responseStart,
  }
}

export function finishRequestTiming(config, outcome, status = null) {
  const startedAt = inFlight.get(config)
  if (startedAt === undefined) return
  inFlight.delete(config)
  const completedAt = performance.now()
  const entry = {
    id: ++nextRequest,
    endpoint: config.url.split('?')[0],
    method: config.method.toUpperCase(),
    startedAt,
    completedAt,
    durationMs: completedAt - startedAt,
    status,
    outcome,
    network: resourceTiming(config, startedAt, completedAt),
  }
  publish({ requests: [entry, ...snapshot.requests].slice(0, limit) })
}

export function performanceRating({ outcome, durationMs }) {
  if (outcome === 'timed out') return 'Timeout'
  if (durationMs <= 2000) return 'Fast'
  return durationMs <= 5000 ? 'Acceptable' : 'Slow'
}
