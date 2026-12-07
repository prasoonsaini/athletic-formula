import { Outlet, useLocation } from 'react-router-dom'
import BottomTabs from '../components/BottomTabs'
import Header from '../components/Header'
import InstallPrompt from '../components/InstallPrompt'

const links = [['/client', 'Home', true], ['/client/history', 'History'], ['/client/profile', 'Profile']]

export default function ClientLayout() {
  // While a workout is open the tab bar steps aside so the screen stays focused
  const inWorkout = useLocation().pathname.startsWith('/client/workout/')
  return (
    <div className="min-h-screen">
      <Header title={<span className="font-bold uppercase tracking-wide">Athletic <span className="text-lime-400">Formula</span></span>} />
      <main className={`mx-auto max-w-lg p-4 ${inWorkout ? 'pb-6' : 'pb-24'}`}><InstallPrompt /><Outlet /></main>
      {!inWorkout && <BottomTabs links={links} />}
    </div>
  )
}
