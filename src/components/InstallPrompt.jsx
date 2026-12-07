import { useEffect, useState } from 'react'

const KEY = 'af-install-hidden'

// Offers "Add to home screen" so the app installs from a shared link, with no app store
export default function InstallPrompt() {
  const [event, setEvent] = useState(null)
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === '1' } catch { return false } })
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone
  const ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent)

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setEvent(e) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (standalone || hidden || (!event && !ios)) return null
  const dismiss = () => { setHidden(true); try { localStorage.setItem(KEY, '1') } catch { /* ignore */ } }
  return (
    <div className="card mb-4 flex items-center justify-between gap-3 text-sm">
      <span>{event ? 'Install Athletic Formula on your phone for quick access.' : 'To install: tap the Share button, then "Add to Home Screen".'}</span>
      <span className="flex shrink-0 gap-2">
        {event && <button className="btn !py-1" onClick={async () => { event.prompt(); await event.userChoice; setEvent(null) }}>Install</button>}
        <button className="btn-ghost !py-1" onClick={dismiss}>Not now</button>
      </span>
    </div>
  )
}
