import { io } from 'socket.io-client'
import { isBearerTokenError } from '../../utils/errorUtils.js'

export const realtimeEvents = { alert: 'alert', occupancy: 'live_occupancy' }

export function createRealtimeSocket(token) {
  const configuredUrl = import.meta.env.VITE_SOCKET_URL
  const configuredPath = import.meta.env.VITE_SOCKET_PATH
  if (!token || !configuredUrl || !configuredPath) return null

  const url = new URL(configuredUrl)
  if (!['https:', 'http:'].includes(url.protocol) || !configuredPath.startsWith('/')) return null

  return io(url.origin, {
    path: configuredPath,
    auth: { token },
    transports: ['websocket'],
    autoConnect: false,
    forceNew: true,
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 5_000,
    timeout: 10_000,
  })
}

export function startRealtimeSocket(socket, { update, receive, rejectSession }) {
  let generation = 0
  let connected = false

  function publish(status, retrying = false, error = null) {
    update({ status, generation, retrying, error })
  }

  function deliver(event, payload) {
    if (connected) receive(event, payload, generation)
  }

  function connectionError(error) {
    connected = false
    if (!socket.active && isBearerTokenError(error?.message)) rejectSession()
    publish('error', socket.active, socket.active ? 'Live connection interrupted.' : 'Live connection was rejected.')
  }

  const socketListeners = {
    connect: () => {
      connected = true
      generation += 1
      publish('connected')
    },
    disconnect: () => {
      connected = false
      publish('disconnected', socket.active)
    },
    connect_error: connectionError,
    [realtimeEvents.alert]: (payload) => deliver(realtimeEvents.alert, payload),
    [realtimeEvents.occupancy]: (payload) => deliver(realtimeEvents.occupancy, payload),
  }

  const managerListeners = {
    reconnect_attempt: () => publish('reconnecting', true),
    reconnect_failed: () => publish('error', false, 'Live connection could not be restored.'),
  }

  for (const [event, handler] of Object.entries(socketListeners)) socket.on(event, handler)
  for (const [event, handler] of Object.entries(managerListeners)) socket.io.on(event, handler)
  function stop() {
    connected = false
    for (const [event, handler] of Object.entries(socketListeners)) socket.off(event, handler)
    for (const [event, handler] of Object.entries(managerListeners)) socket.io.off(event, handler)
    socket.disconnect()
    socket.auth = {}
  }

  try {
    socket.connect()
  } catch (error) {
    stop()
    throw error
  }
  return stop
}
