import { addDays } from './dates.js'

// A programme week is a 7-day window. A workout can be done on any day inside its week.
export const startOf = (s) => s.week_start || s.scheduled_date
export const endOf = (s) => (s.week_start ? addDays(s.week_start, 6) : s.scheduled_date)

// completed | missed (its week is over) | todo (its week is now) | upcoming (a later week)
export function stateOf(s, today) {
  if (s.status === 'completed') return 'completed'
  if (s.status === 'skipped') return 'skipped'
  if (endOf(s) < today) return 'missed'
  if (startOf(s) <= today) return 'todo'
  return 'upcoming'
}

export const stateLabel = { completed: 'Completed', missed: 'Missed', todo: 'To do', upcoming: 'Upcoming', skipped: 'Skipped' }

// "Week 2 · Day 3 · Lower body"
export function sessionName(s, { week = true } = {}) {
  if (!s.day_number) return s.title || 'Workout'
  const base = `${week && s.week_number ? `Week ${s.week_number} · ` : ''}Day ${s.day_number}`
  return s.title ? `${base} · ${s.title}` : base
}

export const exerciseCount = (s) => s.training_days?.prescribed_exercises?.length ?? 0
