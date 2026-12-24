import { describe, expect, it } from 'vitest'
import { AMBIENCE, createSoundscape, footstepProfile, mixFor } from './audio'
import { Biome } from './generate'

describe('soundscape', () => {
  it('never throws when WebAudio is unavailable', () => {
    const s = createSoundscape()
    expect(() => {
      s.update({ volume: { master: 1, ambience: 1, footsteps: 1 }, biome: Biome.Forest, mode: 'walk', sky: 'fast' })
      s.arrive()
      s.bell()
      s.update({ volume: { master: 0, ambience: 1, footsteps: 1 }, biome: Biome.Forest, mode: 'rest', sky: 'fast' })
      s.destroy()
    }).not.toThrow()
  })

  it('has ambience for every land biome', () => {
    for (const b of [Biome.Grass, Biome.Forest, Biome.Hills]) expect(AMBIENCE[b].gain).toBeGreaterThan(0)
  })

  it('sings in a forest by day, and not at night or in the rain', () => {
    expect(mixFor(Biome.Forest, false, 'clear', 1).birds).toBeGreaterThan(mixFor(Biome.Grass, false, 'clear', 1).birds)
    expect(mixFor(Biome.Forest, false, 'clear', 0).birds).toBe(0)
    expect(mixFor(Biome.Forest, false, 'rain', 1).birds).toBe(0)
  })
  it('chirps with crickets at night in the open, never on bare hills or in the rain', () => {
    expect(mixFor(Biome.Grass, false, 'clear', 0).crickets).toBeGreaterThan(0)
    expect(mixFor(Biome.Grass, false, 'clear', 1).crickets).toBe(0)
    expect(mixFor(Biome.Hills, false, 'clear', 0).crickets).toBe(0)
    expect(mixFor(Biome.Grass, false, 'storm', 0).crickets).toBe(0)
  })
  it('adds a creek only near water, and rain only when it rains', () => {
    expect(mixFor(Biome.Grass, true, 'clear', 1).water).toBeGreaterThan(0)
    expect(mixFor(Biome.Grass, false, 'clear', 1).water).toBe(0)
    expect(mixFor(Biome.Grass, false, 'clear', 1).rain).toBe(0)
    expect(mixFor(Biome.Grass, false, 'rain', 1).rain).toBeGreaterThan(0)
    expect(mixFor(Biome.Grass, false, 'storm', 1).rain).toBeGreaterThan(mixFor(Biome.Grass, false, 'rain', 1).rain)
  })

  it('fades in campfire ambience only when camping', () => {
    expect(mixFor(Biome.Grass, false, 'clear', 0, false).fire).toBe(0)
    expect(mixFor(Biome.Grass, false, 'clear', 0, true).fire).toBeGreaterThan(0)
  })

  it('varies footsteps by biome and dampens them in rain/storm', () => {
    const grass = footstepProfile(Biome.Grass, 'clear')
    const forest = footstepProfile(Biome.Forest, 'clear')
    const hills = footstepProfile(Biome.Hills, 'clear')
    expect(forest.crisp).toBeDefined()
    expect(hills.crisp).toBeDefined()
    expect(grass.crisp).toBeUndefined()
    expect(hills.freqMin).toBeGreaterThan(grass.freqMin)

    const rainyHills = footstepProfile(Biome.Hills, 'rain')
    expect(rainyHills.freqMin).toBeLessThan(hills.freqMin)
    expect(rainyHills.gain).toBeLessThan(hills.gain)
    expect(rainyHills.crisp).toBeUndefined()

    const stormyForest = footstepProfile(Biome.Forest, 'storm')
    expect(stormyForest.freqMin).toBeLessThan(forest.freqMin)
    expect(stormyForest.crisp).toBeUndefined()
  })
})
