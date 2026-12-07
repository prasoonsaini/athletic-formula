import { niceDate, addDays } from './dates.js'
import { endOf } from './sessions.js'

export const one = (x) => (Array.isArray(x) ? x[0] : x) ?? null
const localDay = (ts) => new Date(ts).toLocaleDateString('en-CA')

export const statusLabels = { ontrack: 'On track', attention: 'Needs attention', followup: 'Follow-up required', none: 'No active programme' }

// Simple, explainable rules over the last 14 days. A workout counts as missed only when its whole
// programme week is over, and one missed workout never changes a client's status.
//  FOLLOW-UP REQUIRED: unreviewed pain/discomfort, 3+ missed workouts, or RPE 9+ in the last 3 sessions
//  NEEDS ATTENTION:    2 missed workouts, RPE 8+ in the last 3 sessions, or 2+ completed workouts with no feedback
export function assess({ sessions, hasProgramme, today }) {
  const recent = sessions.filter((s) => endOf(s) >= addDays(today, -13))
  const missed = recent.filter((s) => s.status === 'scheduled' && endOf(s) < today)
  const completed = recent.filter((s) => s.status === 'completed')
  const done = completed.length + missed.length
  const withFeedback = completed.filter((s) => s.feedback)
    .sort((a, b) => Date.parse(b.feedback.submitted_at) - Date.parse(a.feedback.submitted_at))
  const pain = withFeedback.filter((s) => s.feedback.had_discomfort && !s.feedback.reviewed_at)
  const noFeedback = completed.filter((s) => !s.feedback && s.completed_at && localDay(s.completed_at) < today)
  const lastThree = withFeedback.slice(0, 3).map((s) => s.feedback.rpe)

  const reasons = []
  const notes = []
  if (pain.length) reasons.push({ level: 'followup', text: `Reported discomfort on ${niceDate(localDay(pain[0].feedback.submitted_at))}${pain[0].feedback.discomfort_details ? `: "${pain[0].feedback.discomfort_details}"` : ''}` })
  if (missed.length >= 3) reasons.push({ level: 'followup', text: `${missed.length} missed workouts in the last 14 days` })
  else if (missed.length === 2) reasons.push({ level: 'attention', text: '2 missed workouts in the last 14 days' })
  else if (missed.length === 1) notes.push('1 missed workout (no action needed yet)')
  if (lastThree.length === 3 && lastThree.every((r) => r >= 9)) reasons.push({ level: 'followup', text: 'RPE 9 or higher in the last 3 sessions' })
  else if (lastThree.length === 3 && lastThree.every((r) => r >= 8)) reasons.push({ level: 'attention', text: 'RPE 8 or higher in the last 3 sessions' })
  if (noFeedback.length >= 2) reasons.push({ level: 'attention', text: `${noFeedback.length} completed workouts without feedback` })
  else if (noFeedback.length === 1) notes.push('1 completed workout without feedback')

  const status = reasons.some((r) => r.level === 'followup') ? 'followup' : reasons.length ? 'attention' : hasProgramme ? 'ontrack' : 'none'
  return { status, reasons, notes, missedCount: missed.length, completion: done ? Math.round((completed.length / done) * 100) : null }
}

// Turns raw rows (with embedded feedback) into what assess() needs
export const toAssessable = (rows) => rows.map((s) => ({ ...s, feedback: one(s.session_feedback) }))
