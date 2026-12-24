import type { ReactNode } from 'react'
import { useMedia } from '../motion'
import type { WorldDefinition } from '../worlds'

/** A page with the camp for company: beside it on a computer, along the foot of it on a phone. */
export function WithCamp({ world, className, children }: { world?: WorldDefinition; className: string; children: ReactNode }) {
  const wide = useMedia('(min-width: 900px)')
  return (
    <main className={`with-camp ${className} fade-in`}>
      <div className="with-camp-page">{children}</div>
      {world?.Camp && <world.Camp kind={wide ? 'side' : 'foot'} />}
    </main>
  )
}
