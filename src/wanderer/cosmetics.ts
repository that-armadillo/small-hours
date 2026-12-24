import { Biome } from './generate'
import type { JournalEntry } from './journal'

/** Purely cosmetic: a palette changes colours only, never speed, rewards or progress. */
export interface Palette {
  id: string
  name: string
  /** The biome whose first arrival unlocks this palette; the default has none. */
  biome?: Biome
  /** Cloak shades: shadow, body, highlight. */
  cloak: [number, number, number]
}

export const PALETTES: Palette[] = [
  { id: 'classic', name: 'Moss', cloak: [0x1f3a1c, 0x2f5a2a, 0x4a7a3c] },
  { id: 'meadow', name: 'Poppy', biome: Biome.Grass, cloak: [0x5e2338, 0x8a3a52, 0xb85a74] },
  { id: 'forest', name: 'Lake', biome: Biome.Forest, cloak: [0x173f4a, 0x23606e, 0x3a8896] },
  { id: 'hills', name: 'Dusk', biome: Biome.Hills, cloak: [0x4a3a1a, 0x7a5f2a, 0xa88a46] },
]

const DEFAULT = PALETTES[0]

/** Derived from the journal, so there is nothing extra to store or migrate. */
export function unlockedPalettes(journal: JournalEntry[] = []): Palette[] {
  return PALETTES.filter((p) => p.biome === undefined || journal.some((e) => e.biome === p.biome))
}

/** The chosen palette, or the default if none is chosen or it isn't unlocked. */
export function paletteFor(save: { palette?: string; journal?: JournalEntry[] }): Palette {
  return unlockedPalettes(save.journal).find((p) => p.id === save.palette) ?? DEFAULT
}

export const paletteById = (id?: string) => PALETTES.find((p) => p.id === id) ?? DEFAULT
