import { useSignedUrl } from '../lib/useSignedUrl'

export default function Avatar({ name, path, size = 'h-10 w-10' }) {
  const url = useSignedUrl('client-photos', path)
  return url
    ? <img src={url} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
    : <span aria-hidden="true" className={`${size} shrink-0 rounded-full bg-neutral-800 grid place-items-center font-semibold`}>{name?.[0]?.toUpperCase()}</span>
}
