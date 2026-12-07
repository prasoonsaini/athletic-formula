import { Link } from 'react-router-dom'
import { niceDate, weekRange } from '../lib/dates'
import { sessionName, stateLabel, stateOf } from '../lib/sessions'
import { localDate } from '../lib/supabase'

const finished = (s) => new Date(s.completed_at).toLocaleDateString('en-CA')

export default function SessionList({ title, sessions, base, empty, limit = 6, bare = false }) {
  const today = localDate()
  const shown = sessions.slice(0, limit)
  return (
    <section className={bare ? 'px-4' : 'card'}>
      {title && <h2 className="mb-1 font-semibold">{title}</h2>}
      {!sessions.length ? <p className="text-neutral-400">{empty}</p>
        : <ul className="divide-y divide-neutral-800">{shown.map((s) => (
            <li key={s.id}>
              <Link className="flex items-center justify-between gap-3 py-3 hover:text-lime-400" to={`${base}/${s.id}`}>
                <span className="min-w-0">
                  <span className="block truncate">{s.client_name ? `${s.client_name}: ` : ''}{sessionName(s)}</span>
                  <span className="block text-sm text-neutral-400">{s.status === 'completed' && s.completed_at ? `Completed ${niceDate(finished(s))}` : s.week_start ? weekRange(s.week_start) : niceDate(s.scheduled_date)}</span>
                </span>
                <span className="shrink-0 text-sm text-neutral-400">{stateLabel[stateOf(s, today)]} →</span>
              </Link>
            </li>))}
        </ul>}
      {sessions.length > limit && <p className="pt-2 text-sm text-neutral-500">+ {sessions.length - limit} more</p>}
    </section>
  )
}
