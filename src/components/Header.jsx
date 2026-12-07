import { useAuth } from '../context/AuthContext'

export default function Header({ title, children }) {
  const { signOut } = useAuth()
  return (
    <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-neutral-800 bg-neutral-950/95 px-4 py-3 backdrop-blur md:px-8">
      <span className="font-semibold">{title}</span>
      <span className="flex items-center gap-4 text-sm text-neutral-400">
        {children}
        <button onClick={signOut} className="hover:text-white">Sign out</button>
      </span>
    </header>
  )
}
