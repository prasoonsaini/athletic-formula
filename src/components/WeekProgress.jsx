import { Link } from 'react-router-dom'
import { stateLabel, stateOf } from '../lib/sessions'

// A programme week as a simple checklist: Day 1, Day 2, ...
export default function WeekProgress({ sessions, base, today }) {
  return (
    <ul className="divide-y divide-neutral-800">
      {sessions.map((s) => {
        const state = stateOf(s, today)
        return (
          <li key={s.id}>
            <Link to={`${base}/${s.id}`} className="flex items-center gap-3 py-3 hover:text-lime-400">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${state === 'completed' ? 'bg-lime-400 text-black' : state === 'missed' ? 'bg-amber-400/20 text-amber-300' : 'bg-neutral-800 text-white'}`}>{state === 'completed' ? '✓' : s.day_number ?? '•'}</span>
              <span className="min-w-0 flex-1 truncate">Day {s.day_number}{s.title ? <span className="text-neutral-400"> · {s.title}</span> : ''}</span>
              <span className="shrink-0 text-sm text-neutral-400">{stateLabel[state]}</span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
