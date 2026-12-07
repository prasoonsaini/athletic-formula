// Writes happen one at a time, so "duplicate" never runs before your last edit is saved.
let chain = Promise.resolve()
export function queue(task) {
  const next = chain.then(task)
  chain = next.catch(() => {})
  return next
}
export const flush = () => chain
