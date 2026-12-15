import { ChartNoAxesCombined, LogOut, UserRound, UsersRound } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { APP_NAME, Brand } from '../components/common/Brand.jsx'
import { SiteSelector } from '../components/layout/SiteSelector.jsx'
import { SiteProvider } from '../context/SiteContext.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { AlertsPanel } from '../features/realtime/AlertsPanel.jsx'
import { ConnectionStatus } from '../features/realtime/ConnectionStatus.jsx'
import { RealtimeProvider } from '../features/realtime/RealtimeProvider.jsx'

const navigationClasses = 'dashboard-nav-link flex items-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium whitespace-nowrap'
const ApiPerformancePanel = import.meta.env.DEV ? lazy(() => import('../features/performance/ApiPerformancePanel.jsx')) : null

function DashboardShell({ logout }) {
  const { pathname } = useLocation()
  const previousPath = useRef(pathname)
  const main = useRef(null)

  useEffect(() => {
    if (previousPath.current !== pathname) {
      main.current?.focus()
      previousPath.current = pathname
    }
  }, [pathname])

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className="dashboard-shell">
        <aside className="teal-pattern dashboard-sidebar relative" aria-label="Workspace">
          <div className="py-4 pr-28 pl-4 md:px-5 md:py-5">
            <Brand />
          </div>
          <nav aria-label="Main navigation" className="flex flex-wrap gap-1 px-3 pb-3 md:flex-col md:pb-0">
            <NavLink className={navigationClasses} to="/overview" end>
              <ChartNoAxesCombined className="size-4 shrink-0" aria-hidden="true" /> Overview
            </NavLink>
            <NavLink className={navigationClasses} to="/crowd-entries" end>
              <UsersRound className="size-4 shrink-0" aria-hidden="true" /> Crowd Entries
            </NavLink>
          </nav>
          <button type="button" className="dashboard-nav-link absolute top-2.5 right-3 flex items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm md:static md:mx-3 md:mt-auto md:mb-3" onClick={() => logout()}>
            <LogOut className="size-4" aria-hidden="true" /> Logout
          </button>
        </aside>
        <div className="min-w-0">
          <header className="relative flex min-h-17 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
            <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
              <span className="text-sm font-semibold">{APP_NAME}</span>
              <span aria-hidden="true" className="hidden h-5 w-px bg-slate-200 sm:block" />
              <SiteSelector />
            </div>
            <div className="flex items-center gap-2 text-sm font-medium text-slate-600 sm:gap-3">
              <ConnectionStatus />
              <AlertsPanel />
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-800">
                <UserRound className="size-4" aria-hidden="true" />
              </span>
              <span>Signed in</span>
            </div>
          </header>
          <main id="main-content" ref={main} tabIndex={-1} className="mx-auto w-full max-w-screen-2xl px-4 py-5 sm:px-6">
            <Suspense fallback={<p className="text-sm text-slate-700" role="status">Loading page…</p>}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
      {import.meta.env.DEV && ApiPerformancePanel && <Suspense fallback={null}><ApiPerformancePanel /></Suspense>}
    </>
  )
}

export function DashboardLayout() {
  const { session, logout } = useAuth()

  return (
    <SiteProvider key={session.id}>
      <RealtimeProvider><DashboardShell logout={logout} /></RealtimeProvider>
    </SiteProvider>
  )
}
