import { realtimeEvents } from './socketService.js'

function text(value, maxLength) {
  return typeof value === 'string' && value.trim() && value.length <= maxLength ? value : null
}

function timestamp(value) {
  return Number.isSafeInteger(value) && Math.abs(value) <= 8.64e15 ? value : null
}

const alertSeverities = new Set(['low', 'medium', 'high'])

export function decodeStagingEvent(type, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null

  const { siteId, ts } = payload
  if (type === realtimeEvents.alert && (payload.direction === 'entry' || payload.direction === 'exit')) {
    return {
      siteId,
      action: payload.direction,
      zoneId: payload.zoneId,
      severity: alertSeverities.has(payload.severity) ? payload.severity : null,
      eventId: payload.eventId,
      occurredAt: ts,
    }
  }

  if (type === realtimeEvents.occupancy && timestamp(ts) !== null) {
    return { siteId, scope: 'site', mode: 'absolute', count: payload.siteOccupancy, occurredAt: ts }
  }

  return null
}

// Validate the application's internal model after a verified wire adapter has decoded an event.
export function validateRealtimeEvent(type, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const siteId = text(value.siteId, 128)
  if (!siteId) return null

  if (type === realtimeEvents.alert) {
    if (value.action !== 'entry' && value.action !== 'exit') return null
    return {
      siteId,
      action: value.action,
      zoneId: text(value.zoneId, 128),
      severity: text(value.severity, 32),
      eventId: text(value.eventId, 128),
      occurredAt: timestamp(value.occurredAt),
    }
  }

  if (type === realtimeEvents.occupancy && value.scope === 'site' && value.mode === 'absolute'
    && Number.isSafeInteger(value.count) && value.count >= 0) {
    return { siteId, count: value.count, occurredAt: timestamp(value.occurredAt) }
  }

  return null
}
