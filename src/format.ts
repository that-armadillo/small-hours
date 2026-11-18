/** Time formatting. Pure, so world code and node tests can use it without pulling in the store. */
const pad = (n: number) => String(n).padStart(2, '0')

export function clock(ms: number) {
  const t = Math.floor(ms / 1000)
  const h = Math.floor(t / 3600)
  return h ? `${h}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}` : `${pad(Math.floor(t / 60))}:${pad(t % 60)}`
}

export function duration(ms: number) {
  if (ms < 1000) return '0 min'
  if (ms < 60_000) return `${Math.round(ms / 1000)} sec`
  const m = Math.round(ms / 60_000)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${pad(m % 60)}m`
}
