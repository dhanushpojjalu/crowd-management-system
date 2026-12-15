import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.js'

export function NotFound() {
  const { session } = useAuth()
  return (
    <main className="grid min-h-dvh place-content-center gap-4 px-6 text-center">
      <h1 className="page-heading">Page not found</h1>
      <Link to={session ? '/overview' : '/login'} className="primary-button">
        {session ? 'Back to Overview' : 'Go to sign in'}
      </Link>
    </main>
  )
}
