export default function Field({ label, area, options, wide, ...props }) {
  return (
    <label className={`block text-sm ${wide ? 'md:col-span-2' : ''}`}>
      {label}
      {area ? <textarea className="input" rows={3} {...props} />
        : options ? <select className="input" {...props}>{options.map((o) => <option key={o}>{o}</option>)}</select>
        : <input className="input" {...props} />}
    </label>
  )
}
