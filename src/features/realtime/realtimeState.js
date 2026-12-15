import { realtimeEvents } from './socketService.js'

export function createSiteRealtimeState(siteId) {
  return { siteId, alerts: [], sequence: 0, readThrough: 0, occupancy: null, lastUpdate: null }
}

export function applyRealtimeEvent(state, type, event, generation, receivedAt) {
  if (state.siteId !== event.siteId) return state

  if (type === realtimeEvents.occupancy) {
    const previous = state.occupancy
    if (previous?.occurredAt != null && event.occurredAt != null
      && (event.occurredAt < previous.occurredAt
        || (event.occurredAt === previous.occurredAt && event.count === previous.count))) return state

    return { ...state, occupancy: { count: event.count, occurredAt: event.occurredAt, generation, receivedAt }, lastUpdate: receivedAt }
  }

  if (event.eventId && state.alerts.some((alert) => alert.eventId === event.eventId)) return state
  const sequence = state.sequence + 1
  return {
    ...state,
    sequence,
    alerts: [{ ...event, sequence }, ...state.alerts.slice(0, 49)],
    lastUpdate: receivedAt,
  }
}
