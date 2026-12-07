export const labels = { sets: 'Sets', reps: 'Reps', load_intensity: 'Load / intensity', duration: 'Duration', distance: 'Distance', work_rest: 'Work : rest', rest: 'Rest' }

export const formats = {
  'Sets and reps': ['sets', 'reps', 'load_intensity', 'rest'],
  Sprint: ['sets', 'reps', 'distance', 'load_intensity', 'rest'],
  Conditioning: ['sets', 'duration', 'work_rest', 'load_intensity', 'rest'],
  Timed: ['sets', 'duration', 'rest'],
  'All fields': Object.keys(labels),
}

export const defaultFormat = (category) =>
  ({ Sprinting: 'Sprint', 'Change of direction': 'Sprint', Conditioning: 'Conditioning', Mobility: 'Timed', 'Warm-up': 'Timed' })[category] || 'Sets and reps'
