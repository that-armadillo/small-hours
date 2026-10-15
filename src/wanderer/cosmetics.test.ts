import { describe, expect, it } from 'vitest'
import { PALETTES, paletteFor, unlockedPalettes } from './cosmetics'
import { Biome } from './generate'
import { recordArrival } from './journal'
import { isSave, newSave, regionFor } from './save'

const poiIn = (biome: Biome) => regionFor(newSave(1234)).pois.find((p) => p.biome === biome)!

describe('cosmetics', () => {
  it('starts with only the default palette', () => {
    expect(unlockedPalettes([]).map((p) => p.id)).toEqual(['classic'])
  })

  it('unlocks one palette per biome reached', () => {
    const j = recordArrival([], poiIn(Biome.Forest), { id: 'a', creditedMs: 1 })
    expect(unlockedPalettes(j).map((p) => p.id)).toEqual(['classic', 'forest'])
  })

  it('falls back to the default for a locked or unknown choice', () => {
    expect(paletteFor({ palette: 'hills' }).id).toBe('classic')
    expect(paletteFor({ palette: 'nope' }).id).toBe('classic')
  })

  it('honours an unlocked choice', () => {
    const journal = recordArrival([], poiIn(Biome.Hills), { id: 'a', creditedMs: 1 })
    expect(paletteFor({ palette: 'hills', journal }).id).toBe('hills')
  })

  it('has one palette per land biome, with unique ids', () => {
    expect(new Set(PALETTES.map((p) => p.id)).size).toBe(PALETTES.length)
    expect(PALETTES.filter((p) => p.biome !== undefined)).toHaveLength(3)
  })

  it('keeps saves valid with or without a selection', () => {
    expect(isSave({ ...newSave(1), palette: 'forest' })).toBe(true)
    expect(isSave({ ...newSave(1), palette: 3 })).toBe(false)
  })
})
