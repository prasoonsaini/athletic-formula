import { useEffect, useState } from 'react'
import { disablePush, enablePush, pushState } from '../lib/push'

const hint = {
  unsupported: 'This browser cannot show phone notifications.',
  'needs-install': 'On iPhone: tap Share, choose "Add to Home Screen", then open the app from your home screen and turn this on.',
  'not-configured': 'Phone notifications are not switched on for this app yet. Ask your coach.',
  blocked: 'Notifications are blocked. Allow them for this app in your phone settings, then come back.',
}

// Card on the Notifications page: turn phone notifications on or off for this device
export default function PushToggle() {
  const [state, setState] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { pushState().then(setState).catch(() => setState('unsupported')) }, [])
  if (!state) return null

  async function flip() {
    setBusy(true); setError('')
    try { state === 'on' ? await disablePush() : await enablePush(); setState(await pushState()) } catch (e) { setError(e.message) }
    setBusy(false)
  }

  return (
    <section className="card flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="font-semibold">{state === 'on' ? 'Phone notifications are on' : 'Get notifications on this phone'}</p>
        <p className="text-sm text-neutral-400">{hint[state] ?? (state === 'on' ? 'You will get a notification for new weeks and workout reminders.' : 'New weeks and workouts left, even when the app is closed.')}</p>
        {error && <p role="alert" className="mt-1 text-sm text-amber-400">{error}</p>}
      </div>
      {(state === 'on' || state === 'off') && <button className={state === 'on' ? 'btn-ghost shrink-0' : 'btn shrink-0'} disabled={busy} onClick={flip}>{state === 'on' ? 'Turn off' : 'Turn on'}</button>}
    </section>
  )
}
