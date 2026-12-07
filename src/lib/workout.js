import { supabase, localDate } from './supabase'
import { startOf } from './sessions'

const shape = '*, training_days(session_notes, prescribed_exercises(*, exercises(*))), exercise_logs(*), session_feedback(*)'

// Loads a workout. For a client with an open workout, it first creates/refreshes their copy.
export async function loadWorkout(id, isClient) {
  const read = () => supabase.from('workout_sessions').select(shape).eq('id', id).maybeSingle()
  let result = await read()
  let s = result.data
  if (result.error || !s) return result
  if (isClient && s.status === 'scheduled' && startOf(s) <= localDate() && s.training_days) {
    const started = await supabase.rpc('start_workout', { sid: id })
    if (started.error) return { error: started.error }
    result = await read()
    if (result.error || !result.data) return result
    s = result.data
  }

  let items
  if (s.exercise_logs.length) {
    items = [...s.exercise_logs].sort((a, b) => a.position - b.position).map((l) => ({ id: l.id, done: l.completed, data: l.prescription }))
    // Use the newest video if the coach has replaced it since
    const live = await supabase.from('exercises').select('id, video_url, video_path').in('id', items.map((i) => i.data.exercise_id))
    items = items.map((i) => {
      const x = live.data?.find((e) => e.id === i.data.exercise_id)
      return x ? { ...i, data: { ...i.data, video_url: x.video_url, video_path: x.video_path } } : i
    })
  } else {
    items = [...(s.training_days?.prescribed_exercises ?? [])]
      .sort((a, b) => (a.section === 'main') - (b.section === 'main') || a.position - b.position)
      .map((p) => ({ id: p.id, data: { ...p.exercises, ...p, name: p.exercises.name, equipment: p.exercises.equipment, exercise_instructions: p.exercises.instructions } }))
  }
  const notes = s.exercise_logs[0]?.prescription.session_notes ?? s.training_days?.session_notes
  return { data: { ...s, items, notes } }
}
