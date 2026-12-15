import { lazy, Suspense } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from './context/AuthContext.jsx'
import { useAuth } from './hooks/useAuth.js'
import { Login } from './pages/Login.jsx'
import { NotFound } from './pages/NotFound.jsx'
import { ProtectedRoute } from './routes/ProtectedRoute.jsx'

const DashboardLayout = lazy(() => import('./layouts/DashboardLayout.jsx').then(({ DashboardLayout }) => ({ default: DashboardLayout })))
const CrowdEntries = lazy(() => import('./pages/CrowdEntries.jsx').then(({ CrowdEntries }) => ({ default: CrowdEntries })))
const Overview = lazy(() => import('./pages/Overview.jsx').then(({ Overview }) => ({ default: Overview })))

function HomeRedirect() {
  const { session } = useAuth()
  return <Navigate to={session ? '/overview' : '/login'} replace />
}

export function App({ queryClient }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute />}>
            <Route element={
              <Suspense fallback={<main className="p-6"><p role="status">Loading dashboard…</p></main>}>
                <DashboardLayout />
              </Suspense>
            }>
              <Route path="/overview" element={<Overview />} />
              <Route path="/crowd-entries" element={<CrowdEntries />} />
            </Route>
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
        <Toaster position="top-center" />
      </AuthProvider>
    </QueryClientProvider>
  )
}
