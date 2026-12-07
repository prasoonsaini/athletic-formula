import { supabase } from './supabase'

export async function uploadFile(bucket, folder, file, maxMB) {
  if (file.size > maxMB * 1024 * 1024) throw new Error(`File is too large. Maximum is ${maxMB} MB.`)
  const ext = file.name.split('.').pop().toLowerCase()
  const path = `${folder}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type })
  if (error) throw error
  return path
}

export const removeFile = (bucket, path) => path && supabase.storage.from(bucket).remove([path])

export const isWebUrl = (value) => {
  try { return ['http:', 'https:'].includes(new URL(value).protocol) } catch { return false }
}

export function youtubeId(value) {
  if (!isWebUrl(value)) return null
  const url = new URL(value)
  const host = url.hostname.replace(/^(www\.|m\.)/, '')
  let id = null
  if (host === 'youtu.be') id = url.pathname.split('/')[1]
  else if (host === 'youtube.com') id = url.searchParams.get('v') || url.pathname.match(/^\/(shorts|embed|live)\/([^/]+)/)?.[2]
  return /^[\w-]{11}$/.test(id || '') ? id : null
}
