export function readTokenExpiry(token) {
  if (typeof token !== 'string') return null

  const parts = token.split('.')
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return null

  try {
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(payload))
    const expiresAt = exp * 1000
    return Number.isFinite(exp) && Number.isSafeInteger(expiresAt) ? expiresAt : null
  } catch {
    return null
  }
}
