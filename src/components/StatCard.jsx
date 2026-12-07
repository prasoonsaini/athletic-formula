export default function StatCard({ label, value }) {
  return (
    <div className="card">
      <p className="text-sm text-neutral-400">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums">{value ?? '–'}</p>
    </div>
  )
}
