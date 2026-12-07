import { statusLabels } from '../lib/adherence'

const styles = {
  ontrack: 'bg-lime-400/15 text-lime-400',
  attention: 'bg-amber-400/15 text-amber-300',
  followup: 'bg-red-500/15 text-red-400',
  none: 'bg-neutral-800 text-neutral-400',
}

export default function StatusBadge({ status }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${styles[status]}`}>{statusLabels[status]}</span>
}
