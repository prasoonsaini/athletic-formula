import { supabase } from './supabase'

const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY
const toBytes = (b64) => {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
export const isInstalled = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
export const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

// 'unsupported' | 'needs-install' | 'not-configured' | 'blocked' | 'off' | 'on'
export async function pushState() {
  if (!pushSupported) return isIos && !isInstalled ? 'needs-install' : 'unsupported'
  if (!publicKey) return 'not-configured'
  if (Notification.permission === 'denied') return 'blocked'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub || Notification.permission !== 'granted') return 'off'
  const { data } = await supabase.rpc('has_push_subscription', { p_endpoint: sub.endpoint })
  return data ? 'on' : 'off'
}

export async function enablePush() {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notifications were not allowed. You can change this in your phone settings.')
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) })
  const { error } = await supabase.rpc('save_push_subscription', { p_endpoint: sub.endpoint, p_p256dh: b64(sub.getKey('p256dh')), p_auth: b64(sub.getKey('auth')) })
  if (error) throw error
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await supabase.rpc('delete_push_subscription', { p_endpoint: sub.endpoint })
  await sub.unsubscribe()
}
