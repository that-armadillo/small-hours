import { useEffect, useMemo, useState } from 'react'
import { type Sky, skyAt } from './sky'
import { useStore } from './store'

/** The sky now, in the mode chosen in Settings. Looked at once a minute; every few seconds when a day takes 20 minutes. */
export function useSky(): Sky {
  const mode = useStore((s) => s.prefs.sky)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const look = () => setNow(Date.now())
    const id = setInterval(look, mode === 'fast' ? 5000 : 60_000)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', look)
    }
  }, [mode])
  return useMemo(() => skyAt(now, mode), [now, mode])
}
