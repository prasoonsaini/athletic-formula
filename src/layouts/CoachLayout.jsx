import { Suspense } from 'react'
import { Link, Outlet } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import Header from '../components/Header'

export default function CoachLayout() {
  return (
    <div className="min-h-screen md:flex">
      <Sidebar />
      <div className="min-w-0 flex-1">
        <Header title={<><span className="font-bold uppercase tracking-wide md:hidden">Athletic <span className="text-lime-400">Formula</span></span><span className="hidden md:inline">Coach</span></>}>
          <Link to="/set-password" className="hover:text-white">Password</Link>
        </Header>
        <main className="mx-auto max-w-5xl p-4 pb-24 md:p-8"><Suspense fallback={<p className="text-neutral-400">Loading…</p>}><Outlet /></Suspense></main>
      </div>
    </div>
  )
}
