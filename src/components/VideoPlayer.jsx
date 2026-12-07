import { useSignedUrl } from '../lib/useSignedUrl'
import { isWebUrl, youtubeId } from '../lib/files'

export default function VideoPlayer({ url, path, title }) {
  const signed = useSignedUrl('exercise-videos', path)
  if (path) return signed ? <video src={signed} controls playsInline className="w-full aspect-video rounded-md bg-black" /> : <p className="text-sm text-neutral-400">Loading video…</p>
  const id = youtubeId(url)
  if (id) return <iframe className="w-full aspect-video rounded-md" src={`https://www.youtube-nocookie.com/embed/${id}`} title={title} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
  if (url && isWebUrl(url)) return <a className="text-lime-400 underline" href={url} target="_blank" rel="noreferrer">Open demonstration video</a>
  return <p className="text-sm text-neutral-500">No video yet.</p>
}
