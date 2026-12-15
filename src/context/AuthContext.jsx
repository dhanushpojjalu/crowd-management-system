import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { login } from '../api/authApi.js'
import { subscribeToSessionRejection } from '../api/axiosClient.js'
import { AuthContext } from '../hooks/useAuth.js'
import { clearSessionStorage, createSession, restoreSession, saveSession } from '../services/sessionService.js'
import { ApiError } from '../utils/errorUtils.js'

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState(restoreSession)
  const [isSigningIn, setIsSigningIn] = useState(false)
  const activeSession = useRef(session)
  const signInRequest = useRef(null)

  const logout = useCallback((rejectedSessionId) => {
    if (rejectedSessionId !== undefined && activeSession.current?.id !== rejectedSessionId) return

    activeSession.current = null
    signInRequest.current?.abort()
    clearSessionStorage()
    void queryClient.cancelQueries()
    queryClient.clear()
    setSession(null)
    if (rejectedSessionId !== undefined) toast.error('Your session ended. Please sign in again.', { id: 'session-ended' })
  }, [queryClient])

  useEffect(() => subscribeToSessionRejection(logout), [logout])
  useEffect(() => () => signInRequest.current?.abort(), [])

  useEffect(() => {
    if (!session) {
      clearSessionStorage()
      return undefined
    }

    let timer
    function checkExpiry() {
      window.clearTimeout(timer)
      const remaining = session.expiresAt - Date.now()
      if (remaining <= 0) logout(session.id)
      else timer = window.setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647))
    }

    checkExpiry()
    window.addEventListener('focus', checkExpiry)
    document.addEventListener('visibilitychange', checkExpiry)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', checkExpiry)
      document.removeEventListener('visibilitychange', checkExpiry)
    }
  }, [session, logout])

  async function signIn(credentials) {
    if (signInRequest.current) return
    const request = new AbortController()
    signInRequest.current = request
    setIsSigningIn(true)

    try {
      const token = await login(credentials, request.signal)
      if (request.signal.aborted) return
      const nextSession = createSession(token)
      if (!nextSession) throw new ApiError('Sign-in returned an invalid session. Please try again.', { kind: 'response' })

      clearSessionStorage()
      saveSession(nextSession)
      activeSession.current = nextSession
      setSession(nextSession)
    } finally {
      signInRequest.current = null
      setIsSigningIn(false)
    }
  }

  return <AuthContext.Provider value={{ session, signIn, isSigningIn, logout }}>{children}</AuthContext.Provider>
}
