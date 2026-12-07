import { useCallback, useEffect, useState } from 'react'

// Runs a Supabase query and tracks loading / error state.
export function useQuery(run, deps = []) {
  const [state, setState] = useState({ data: null, count: null, error: null, loading: true })
  const reload = useCallback(async () => {
    try {
      const { data, count, error } = await run()
      setState({ data, count, error, loading: false })
    } catch (err) {
      setState({ data: null, count: null, error: { message: err.message || 'Network problem. Check your connection.' }, loading: false })
    }
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { reload() }, [reload])
  return { ...state, reload }
}
