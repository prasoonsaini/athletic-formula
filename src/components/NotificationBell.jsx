import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

// Bell with an unread count. Also asks the database to create today's "workouts left" reminder.
export default function NotificationBell() {
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    let live = true
    const count = async () => {
      const { count: n, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
      if (live && !error) setUnread(n ?? 0)
    }
    supabase.rpc('ensure_reminders').then(count, count)
    const timer = setInterval(count, 60000)
    const onShow = () => document.visibilityState === 'visible' && count()
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('notifications-changed', count)
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('notifications-changed', count) }
  }, [])

  return (
    <Link to="/client/notifications" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} className="relative text-neutral-300 hover:text-white">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      {unread > 0 && <span className="absolute -right-2 -top-2 grid min-w-[18px] place-items-center rounded-full bg-lime-400 px-1 text-[11px] font-bold leading-[18px] text-black">{unread > 9 ? '9+' : unread}</span>}
    </Link>
  )
}
