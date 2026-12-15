import { readTokenExpiry } from '../utils/jwtUtils.js'

const TOKEN_KEY = 'crowd.session.token'
const SITE_KEY = 'crowd.session.site'
let sessionId = 0

function read(key) {
  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key, value) {
  try {
    if (value === null) window.sessionStorage.removeItem(key)
    else window.sessionStorage.setItem(key, value)
  } catch {
    // The in-memory session still works if the browser blocks storage.
  }
}

export function createSession(token) {
  const expiresAt = readTokenExpiry(token)
  if (expiresAt === null || expiresAt <= Date.now()) return null
  return { id: ++sessionId, token, expiresAt }
}

export function restoreSession() {
  return createSession(read(TOKEN_KEY))
}

export function saveSession(session) {
  write(TOKEN_KEY, session.token)
}

export function clearSessionStorage() {
  write(TOKEN_KEY, null)
  write(SITE_KEY, null)
}

export function readSiteSelection() {
  return read(SITE_KEY)
}

export function saveSiteSelection(siteId) {
  write(SITE_KEY, siteId)
}
