import Logo from '../components/Logo'
import { Outlet, useLocation } from 'react-router-dom'
import BottomTabs from '../components/BottomTabs'
import NotificationBell from '../components/NotificationBell'
import Header from '../components/Header'
import InstallPrompt from '../components/InstallPrompt'

const links = [['/client', 'Home', true], ['/client/history', 'History'], ['/client/profile', 'Profile']]

export default function ClientLayout() {
  // While a workout is open the tab bar steps aside so the screen stays focused
  const inWorkout = useLocation().pathname.startsWith('/client/workout/')
  return (
    <div className="min-h-screen">
      <Header title={<Logo className="h-7" />}><NotificationBell /></Header>
      <main className={`mx-auto max-w-lg p-4 ${inWorkout ? 'pb-6' : 'pb-24'}`}><InstallPrompt /><Outlet /></main>
      {!inWorkout && <BottomTabs links={links} />}
    </div>
  )
}
