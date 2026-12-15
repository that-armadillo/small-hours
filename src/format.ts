/** Time formatting. Pure, so world code and node tests can use it without pulling in the store. */
const pad = (n: number) => String(n).padStart(2, '0')

export function clock(ms: number) {
  const t = Math.floor(ms / 1000)
  const h = Math.floor(t / 3600)
  return h ? `${h}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}` : `${pad(Math.floor(t / 60))}:${pad(t % 60)}`
}

export function duration(ms: number) {
  if (ms < 1000) return '0 min'
  // Compare the rounded seconds, so 59.6 s reads "1 min" rather than "60 sec".
  if (Math.round(ms / 1000) < 60) return `${Math.round(ms / 1000)} sec`
  const m = Math.round(ms / 60_000)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${pad(m % 60)}m`
}

// Day and month names stay in English to match the rest of the UI; the clock (12 or 24 hour) follows the user's own setting.
const hourCycle = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle

export const dateText = (t: number, opts: Intl.DateTimeFormatOptions) =>
  new Date(t).toLocaleString('en', opts.hour ? { hourCycle, ...opts } : opts)
