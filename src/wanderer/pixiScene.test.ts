import { describe, expect, it } from 'vitest'
import { FAST_DAY_MS, skyAt } from '../sky'
import { skyStops } from './pixiScene'

describe('sky colours', () => {
  it('differ between night, dawn, day and dusk', () => {
    const at = (part: number) => skyStops(skyAt(FAST_DAY_MS * part, 'fast')).join()
    expect(new Set([at(0), at(0.25), at(0.5), at(0.75)]).size).toBe(4)
  })
})
