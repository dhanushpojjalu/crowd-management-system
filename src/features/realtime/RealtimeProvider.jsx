import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../../hooks/useAuth.js'
import { useSites } from '../../hooks/useSites.js'
import { decodeStagingEvent, validateRealtimeEvent } from './eventNormalizers.js'
import { applyRealtimeEvent, createSiteRealtimeState } from './realtimeState.js'
import { createRealtimeSocket, startRealtimeSocket } from './socketService.js'
import { RealtimeContext } from './useRealtime.js'

const connecting = { status: 'connecting', generation: 0, retrying: false, error: null }

export function RealtimeProvider({ children }) {
  const { session, logout } = useAuth()
  const { selectedSite, selectedSiteId } = useSites()
  const [connection, setConnection] = useState(connecting)
  const [siteState, setSiteState] = useState(() => createSiteRealtimeState(selectedSiteId))
  const activeSite = useRef(null)

  // Clear the previous site's state without remounting the dashboard or reconnecting the socket.
  if (siteState.siteId !== selectedSiteId) setSiteState(createSiteRealtimeState(selectedSiteId))

  useLayoutEffect(() => {
    activeSite.current = selectedSiteId
    return () => { activeSite.current = null }
  }, [selectedSiteId])

  useEffect(() => {
    if (!session) return undefined
    let disposed = false
    let stop

    function receive(type, payload, generation) {
      if (disposed || !activeSite.current) return
      const decoded = validateRealtimeEvent(type, decodeStagingEvent(type, payload))
      if (!decoded || decoded.siteId !== activeSite.current) return
      const receivedAt = Date.now()
      setSiteState((current) => applyRealtimeEvent(current, type, decoded, generation, receivedAt))
    }

    // StrictMode discards its first effect before the connection is opened.
    queueMicrotask(() => {
      if (disposed || session.expiresAt <= Date.now()) return
      try {
        const socket = createRealtimeSocket(session.token)
        if (!socket) {
          setConnection({ ...connecting, status: 'error', error: 'Live connection is not configured.' })
          return
        }
        stop = startRealtimeSocket(socket, {
          update: setConnection,
          receive,
          rejectSession: () => logout(session.id),
        })
      } catch {
        setConnection({ ...connecting, status: 'error', error: 'Could not start the live connection.' })
      }
    })

    return () => {
      disposed = true
      stop?.()
    }
  }, [session, logout])

  const { status, generation, retrying, error } = connection
  const occupancy = siteState.occupancy && {
    ...siteState.occupancy,
    stale: status !== 'connected' || siteState.occupancy.generation !== generation,
  }
  const unreadCount = siteState.alerts.filter((alert) => alert.sequence > siteState.readThrough).length

  function markAllRead() {
    setSiteState((state) => ({ ...state, readThrough: state.sequence }))
  }

  return <RealtimeContext.Provider value={{
    site: selectedSite, status, retrying, connectionError: error, occupancy, alerts: siteState.alerts,
    unreadCount, readThrough: siteState.readThrough, markAllRead, lastUpdate: siteState.lastUpdate,
  }}>{children}</RealtimeContext.Provider>
}
