import { supabase, localDate } from './supabase'
import { useQuery } from './useQuery'
import { assess, toAssessable } from './adherence'

export const sessionFields = 'id, title, status, scheduled_date, week_start, week_number, day_number, completed_at'

// One client's last ~3 weeks of workouts, plus the verdict from the adherence rules
export function useAdherence(clientId) {
  const sessions = useQuery(() => supabase.from('workout_sessions').select(`${sessionFields}, session_feedback(*)`).eq('client_id', clientId).gte('week_start', localDate(-20)).lte('week_start', localDate()).order('week_start').order('day_number'), [clientId])
  const active = useQuery(() => supabase.from('programmes').select('id, name, start_date').eq('client_id', clientId).eq('status', 'active'), [clientId])
  const loading = sessions.loading || active.loading
  const error = sessions.error || active.error
  const rows = sessions.data ? toAssessable(sessions.data) : []
  const result = loading || error ? null : assess({ sessions: rows, hasProgramme: active.data.length > 0, today: localDate() })
  return { loading, error, result, sessions: rows, programme: active.data?.[0] ?? null, reload: () => Promise.all([sessions.reload(), active.reload()]) }
}
