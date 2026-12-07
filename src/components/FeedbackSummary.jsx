import { useState } from 'react'
import { supabase } from '../lib/supabase'

// Shows submitted feedback. "compact" folds it into one line that opens on tap.
// The coach can mark reported discomfort as reviewed.
export default function FeedbackSummary({ feedback: f, heading, canReview, onChanged, compact }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function review() {
    setBusy(true)
    const { data, error } = await supabase.from('session_feedback').update({ reviewed_at: new Date().toISOString() }).eq('id', f.id).select('id')
    setBusy(false)
    if (error || !data?.length) setError(error?.message || 'Could not update.')
    else { setError(''); await onChanged?.() }
  }

  const body = (
    <div className="space-y-2">
      <p className="text-sm">
        <b>Effort (RPE): {f.rpe}/10</b> · Felt: {f.general_feedback ?? '–'} ·{' '}
        {f.had_discomfort ? <span className="text-amber-400">⚠ Discomfort reported</span> : 'No discomfort'}
      </p>
      {f.had_discomfort && f.discomfort_details && <p className="whitespace-pre-wrap text-sm">Details: {f.discomfort_details}</p>}
      {f.comments && <p className="whitespace-pre-wrap text-sm">Comments: {f.comments}</p>}
      <p className="text-xs text-neutral-500">Submitted {new Date(f.submitted_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</p>
      {f.had_discomfort && canReview && (f.reviewed_at
        ? <p className="text-xs text-lime-400">✓ Reviewed</p>
        : <button className="btn-ghost" disabled={busy} onClick={review}>Mark discomfort as reviewed</button>)}
      {error && <p role="alert" className="text-sm text-amber-400">{error}</p>}
    </div>
  )

  if (!compact) return <div className="card space-y-2">{heading && <p className="font-semibold">{heading}</p>}{body}</div>
  return (
    <details className="rounded-lg border border-neutral-800 bg-neutral-900">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3">
        <span className="min-w-0">
          <span className="block truncate font-medium">{heading}</span>
          <span className="text-sm text-neutral-400">RPE {f.rpe} · {f.general_feedback ?? '–'}</span>
        </span>
        {f.had_discomfort && <span className="shrink-0 text-sm text-amber-400">⚠ {f.reviewed_at ? 'reviewed' : 'discomfort'}</span>}
      </summary>
      <div className="border-t border-neutral-800 p-3">{body}</div>
    </details>
  )
}
