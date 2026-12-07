import { NavLink } from 'react-router-dom'

// Phone-style tab bar fixed to the bottom of the screen
export default function BottomTabs({ links, className = '' }) {
  return (
    <nav aria-label="Main" className={`fixed inset-x-0 bottom-0 z-20 grid border-t border-neutral-800 bg-black/95 pb-[env(safe-area-inset-bottom)] backdrop-blur ${className}`}
      style={{ gridTemplateColumns: `repeat(${links.length}, minmax(0, 1fr))` }}>
      {links.map(([to, label, end]) => (
        <NavLink key={to} to={to} end={end}
          className={({ isActive }) => `py-3 text-center text-sm ${isActive ? 'font-semibold text-lime-400' : 'text-neutral-400'}`}>{label}</NavLink>
      ))}
    </nav>
  )
}
