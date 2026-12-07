import { NavLink } from 'react-router-dom'
import BottomTabs from './BottomTabs'

export const coachLinks = [
  ['/coach', 'Dashboard', true],
  ['/coach/clients', 'Clients'],
  ['/coach/exercises', 'Exercises'],
  ['/coach/programmes', 'Programmes'],
]

// Side menu on desktop and tablet, tab bar on phones
export default function Sidebar() {
  return (
    <>
      <aside className="hidden md:block md:w-56 md:min-h-screen shrink-0 border-r border-neutral-800 bg-black p-4">
        <div className="mb-8 text-sm font-bold uppercase tracking-wide">Athletic <span className="text-lime-400">Formula</span></div>
        <nav aria-label="Coach menu" className="flex flex-col gap-1">
          {coachLinks.map(([to, label, end]) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `rounded-md px-3 py-2 text-sm ${isActive ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-white'}`}>{label}</NavLink>
          ))}
        </nav>
      </aside>
      <BottomTabs links={coachLinks} className="md:hidden" />
    </>
  )
}
