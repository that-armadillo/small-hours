import { describe, expect, it } from 'vitest'
import { AMBIENCE, createSoundscape } from './audio'
import { Biome } from './generate'

describe('soundscape', () => {
  it('never throws when WebAudio is unavailable', () => {
    const s = createSoundscape()
    expect(() => {
      s.update({ on: true, biome: Biome.Forest, mode: 'walk' })
      s.arrive()
      s.update({ on: false, biome: Biome.Forest, mode: 'rest' })
      s.destroy()
    }).not.toThrow()
  })

  it('has ambience for every land biome', () => {
    for (const b of [Biome.Grass, Biome.Forest, Biome.Hills]) expect(AMBIENCE[b].gain).toBeGreaterThan(0)
  })
})
