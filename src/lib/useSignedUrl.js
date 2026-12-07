import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// Files are private, so we ask Supabase for a temporary (1 hour) link.
export function useSignedUrl(bucket, path) {
  const [result, setResult] = useState({ path: null, url: null })
  useEffect(() => {
    if (!path) return
    let cancelled = false
    supabase.storage.from(bucket).createSignedUrl(path, 3600).then(({ data }) => {
      if (!cancelled) setResult({ path, url: data?.signedUrl ?? null })
    })
    return () => { cancelled = true }
  }, [bucket, path])
  return path && result.path === path ? result.url : null
}
