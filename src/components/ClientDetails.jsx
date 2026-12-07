const rows = [['email', 'Email'], ['phone', 'Phone'], ['age', 'Age'], ['start_date', 'Start date'],
  ['sport_objective', 'Sport / objective'], ['weekly_availability', 'Weekly availability'],
  ['training_experience', 'Training experience'], ['current_goals', 'Current goals'],
  ['injury_history', 'Injury history / limitations']]

export default function ClientDetails({ client }) {
  return (
    <dl className="card grid gap-4 sm:grid-cols-2">
      {rows.map(([key, label]) => (
        <div key={key} className="min-w-0">
          <dt className="text-sm text-neutral-400">{label}</dt>
          <dd className="whitespace-pre-wrap break-words">{client[key] || '–'}</dd>
        </div>
      ))}
    </dl>
  )
}
