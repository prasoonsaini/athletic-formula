const short = { day: 'numeric', month: 'short' }

export const niceDate = (iso) =>
  new Date(`${iso}T00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00`)
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('en-CA')
}

// "7 Dec – 13 Dec" for a 7-day programme week that starts on "iso"
export const weekRange = (iso) =>
  `${new Date(`${iso}T00:00`).toLocaleDateString('en-GB', short)} – ${new Date(`${addDays(iso, 6)}T00:00`).toLocaleDateString('en-GB', short)}`
