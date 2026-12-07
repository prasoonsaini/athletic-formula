import { useState } from 'react'
import { supabase } from '../lib/supabase'

const feels = ['Great', 'Good', 'Okay', 'Tough', 'Poor']
const pick = (on) => (on ? 'btn' : 'btn-ghost')

export default function FeedbackForm({ sessionId, onDone }) {
  const [rpe, setRpe] = useState(null)
  const [pain, setPain] = useState(null)
  const [details, setDetails] = useState('')
  const [feel, setFeel] = useState(null)
  const [comments, setComments] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = rpe !== null && pain !== null && feel !== null

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('submit_feedback', {
      sid: sessionId, rpe_value: rpe, discomfort: pain, details: pain ? details : null,
      feedback_choice: feel, extra_comments: comments || null,
    })
    if (error) { setError(error.message); setBusy(false) } else await onDone()
  }

  return (
    <form onSubmit={submit} className="card space-y-5 border-lime-400/60">
      <div>
        <h2 className="text-lg font-semibold">How did it go?</h2>
        <p className="text-sm text-neutral-400">Your coach uses this to adjust your training.</p>
      </div>
      <div role="group" aria-labelledby="rpe-label" className="space-y-2">
        <p id="rpe-label" className="text-sm font-semibold">Session effort (RPE)</p>
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button type="button" key={n} aria-pressed={rpe === n} className={`${pick(rpe === n)} !px-0 !py-3 text-lg`} onClick={() => setRpe(n)}>{n}</button>
          ))}
        </div>
        <p className="text-xs text-neutral-400">1 = very easy, 10 = maximum effort</p>
      </div>
      <div role="group" aria-labelledby="pain-label" className="space-y-2">
        <p id="pain-label" className="text-sm font-semibold">Any pain or discomfort?</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={pain === false} className={`${pick(pain === false)} !py-3`} onClick={() => setPain(false)}>No discomfort</button>
          <button type="button" aria-pressed={pain === true} className={`${pick(pain === true)} !py-3`} onClick={() => setPain(true)}>Some discomfort</button>
        </div>
        {pain && <label className="block text-sm">Where and what did you feel?
          <textarea className="input" rows={2} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="e.g. Left knee, sharp pain on landings" /></label>}
      </div>
      <div role="group" aria-labelledby="feel-label" className="space-y-2">
        <p id="feel-label" className="text-sm font-semibold">How did the session feel overall?</p>
        <div className="grid grid-cols-5 gap-2">
          {feels.map((f) => <button type="button" key={f} aria-pressed={feel === f} className={`${pick(feel === f)} !px-0 !py-3 text-sm`} onClick={() => setFeel(f)}>{f}</button>)}
        </div>
      </div>
      <label className="block text-sm">Additional comments (optional)
        <textarea className="input" rows={3} value={comments} onChange={(e) => setComments(e.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-amber-400">{error}</p>}
      <button className="btn w-full !py-4 text-lg" disabled={!ready || busy}>{busy ? 'Sending…' : 'SEND FEEDBACK'}</button>
      {!ready && <p className="text-xs text-neutral-500">Choose an effort rating, discomfort answer and how it felt.</p>}
    </form>
  )
}
