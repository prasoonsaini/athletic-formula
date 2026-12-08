import Notifications from './pages/Notifications'
import { lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import ErrorBoundary from './components/ErrorBoundary'
import CoachLayout from './layouts/CoachLayout'
import ClientLayout from './layouts/ClientLayout'
import Login from './pages/Login'
import ClientDashboard from './pages/ClientDashboard'
import History from './pages/History'
import MyProfile from './pages/MyProfile'
import SetPassword from './pages/SetPassword'
import Workout from './pages/Workout'
import { isConfigured } from './lib/supabase'

// Coach screens load only when a coach opens them, which keeps the client app light
const CoachDashboard = lazy(() => import('./pages/CoachDashboard'))
const Clients = lazy(() => import('./pages/Clients'))
const ClientProfile = lazy(() => import('./pages/ClientProfile'))
const ExerciseLibrary = lazy(() => import('./pages/ExerciseLibrary'))
const Programmes = lazy(() => import('./pages/Programmes'))
const ProgrammeBuilder = lazy(() => import('./pages/ProgrammeBuilder'))

export default function App() {
  if (!isConfigured) return <p className="p-8">Setup needed: create a <code>.env.local</code> file (see <code>.env.example</code>), then restart <code>npm run dev</code>.</p>
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/set-password" element={<SetPassword />} />
            <Route path="/coach" element={<ProtectedRoute role="coach"><CoachLayout /></ProtectedRoute>}>
              <Route index element={<CoachDashboard />} />
              <Route path="clients" element={<Clients />} />
              <Route path="clients/:id" element={<ClientProfile />} />
              <Route path="exercises" element={<ExerciseLibrary />} />
              <Route path="programmes" element={<Programmes />} />
              <Route path="programmes/:id" element={<ProgrammeBuilder />} />
              <Route path="sessions/:id" element={<Workout />} />
            </Route>
            <Route path="/client" element={<ProtectedRoute role="client"><ClientLayout /></ProtectedRoute>}>
              <Route index element={<ClientDashboard />} />
              <Route path="history" element={<History />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="profile" element={<MyProfile />} />
              <Route path="workout/:id" element={<Workout isClient />} />
            </Route>
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  )
}
