// Sends a phone push when a row is added to "notifications".
// Called by a Database Webhook (see README). Runs on Supabase with its own secret key, never in the app.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

Deno.serve(async (req) => {
  try {
    const { type, record } = await req.json()
    if (type !== 'INSERT' || !record?.client_id) return new Response('ignored')
    const { data: client } = await db.from('clients').select('profile_id').eq('id', record.client_id).maybeSingle()
    if (!client?.profile_id) return new Response('client has no login')
    const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('profile_id', client.profile_id)
    const payload = JSON.stringify({ title: record.title, body: record.body ?? '', url: record.link || '/client' })
    let sent = 0
    await Promise.all((subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 })
        sent++
      } catch (err) {
        // Phone uninstalled the app or revoked permission: forget it
        if (err.statusCode === 404 || err.statusCode === 410) await db.from('push_subscriptions').delete().eq('id', s.id)
        else console.error('push failed', err.statusCode, err.body)
      }
    }))
    return new Response(`sent ${sent}`)
  } catch (e) {
    console.error(e)
    return new Response('error', { status: 500 })
  }
})
