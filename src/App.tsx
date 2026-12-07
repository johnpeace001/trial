import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from '@/components/app/AppShell'
import { Splash } from '@/screens/Splash'
import { AuthScreen } from '@/screens/Auth'
import { OnboardingScreen } from '@/screens/Onboarding'
import { HomeScreen } from '@/screens/Home'
import { CycleScreen } from '@/screens/Cycle'
import { JournalScreen } from '@/screens/Journal'
import { InsightsScreen } from '@/screens/Insights'
import { ProfileScreen } from '@/screens/Profile'
import { useApp } from '@/state/AppContext'
import { SyncSubscriptionWatcher } from '@/components/app/SyncSubscriptionWatcher'
import { SharedViewScreen } from '@/screens/SharedView'

/** One splash per app session (not on every internal navigation). */
let splashShown = false
/** Remembers whether we arrived from the splash, so back-navigation is clean. */
let enteredAuth = false

export default function App() {
  const { status } = useApp()
  const location = useLocation()
  const [showSplash, setShowSplash] = useState(() => !splashShown)

  useEffect(() => {
    if (!showSplash) splashShown = true
  }, [showSplash])

  if (status === 'booting' && !showSplash && !enteredAuth) {
    // Session still restoring off a deep link — hold the splash rather than flash auth.
  }

  // A companion link is public: it must not wait for the splash, the session or
  // onboarding, and it must not redirect a signed-out visitor to /auth.
  const shareMatch = location.pathname.match(/^\/s\/([A-Za-z0-9]+)\/?$/)
  if (shareMatch) {
    return <SharedViewScreen token={shareMatch[1]} />
  }

  if (showSplash) {
    return (
      <Splash
        holdUntilReady
        onDone={() => {
          setShowSplash(false)
          splashShown = true
          if (status !== 'ready' && status !== 'onboarding') enteredAuth = true
        }}
      />
    )
  }

  return (
    <>
      <SyncSubscriptionWatcher />
      <Routes>
        <Route
          path="/auth"
          element={
            status === 'ready' ? (
              <Navigate to="/" replace />
            ) : status === 'onboarding' ? (
              <Navigate to="/onboarding" replace />
            ) : (
              <AuthScreen />
            )
          }
        />
        <Route
          path="/onboarding"
          element={
            status === 'ready' ? (
              <Navigate to="/" replace />
            ) : status === 'signedOut' ? (
              <Navigate to="/auth" replace />
            ) : (
              <OnboardingScreen />
            )
          }
        />

        <Route
          element={
            status === 'ready' ? (
              <AppShell />
            ) : status === 'onboarding' ? (
              <Navigate to="/onboarding" replace />
            ) : (
              <Navigate to="/auth" replace />
            )
          }
        >
          <Route path="/" element={<HomeScreen />} />
          <Route path="/cycle" element={<CycleScreen />} />
          <Route path="/journal" element={<JournalScreen />} />
          <Route path="/insights" element={<InsightsScreen />} />
          <Route path="/profile" element={<ProfileScreen />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
