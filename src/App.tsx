import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import { useAuth } from './auth/useAuth'
import { DashboardLayout } from './components/DashboardLayout'
import { LoginPage } from './pages/LoginPage'

function SessionLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 text-neutral-500">
      <div className="flex items-center gap-2 text-sm">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-800" />
        Checking session...
      </div>
    </div>
  )
}

function AppRoutes() {
  const { user, initializing } = useAuth()
  const location = useLocation()

  if (initializing) {
    return <SessionLoader />
  }

  // Signed out: only the login page is reachable.
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="*"
          element={
            <Navigate
              to="/login"
              replace
              state={{ from: `${location.pathname}${location.search}` }}
            />
          }
        />
      </Routes>
    )
  }

  // Signed in: the whole app is protected behind DashboardLayout.
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/*" element={<DashboardLayout />} />
    </Routes>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}

export default App
