import { describe, expect, it } from 'vitest'
import { placeOf, skyAt } from '../sky'
import { type CampKind, campLayout, campLife, campScale, paintCamp } from './camp'
import { paletteById } from './cosmetics'

const cloak = paletteById().cloak
const AMSTERDAM = placeOf('Europe/Amsterdam', -60)
const at = (iso: string) => skyAt(Date.parse(iso), 'real', AMSTERDAM)
const layoutFor = (kind: CampKind, width: number, height: number) => {
  const scale = campScale(kind, width, height)
  return { scale, layout: campLayout(kind, Math.ceil(width / scale), Math.ceil(height / scale), scale) }
}
const brightness = ({ data }: { data: Uint8ClampedArray }) => data.reduce((sum, v, i) => (i % 4 === 3 ? sum : sum + v), 0) / data.length

describe('camp', () => {
  it('keeps the book, the map and their labels in view on every size of screen', () => {
    for (const [w, h] of [[320, 568], [375, 667], [390, 844], [768, 1024], [844, 390], [1024, 700], [1280, 800], [1920, 1080]]) {
      const { scale, layout } = layoutFor('home', w, h)
      const { book, map, tent } = layout
      expect(tent! * scale, `${w}x${h} tent`).toBeGreaterThanOrEqual(0)
      expect(book!.x * scale, `${w}x${h} book`).toBeGreaterThanOrEqual(0)
      expect((map!.x + 60) * scale, `${w}x${h} map`).toBeLessThanOrEqual(w + scale)
      // On a phone the start buttons stand under the labels.
      expect((book!.y + 15) * scale + 28, `${w}x${h} label`).toBeLessThanOrEqual(w < h ? h - 120 : h)
    }
  })

  it('hangs the moon clear of the headline on a short phone', () => {
    const { layout } = layoutFor('home', 375, 667)
    for (const x of [0, 0.5, 1]) expect(layout.orb!({ x, up: 1 }).x).toBeGreaterThan(layout.w * 0.8)
  })

  it('paints the same picture for the same sky, brighter by day and under a full moon', () => {
    const { layout } = layoutFor('home', 1280, 800)
    const paint = (iso: string) => paintCamp(layout, at(iso), cloak)
    const full = paint('2026-12-24T22:00:00+01:00')
    expect(full.data).toEqual(paint('2026-12-24T22:00:00+01:00').data)
    expect([full.w, full.h]).toEqual([layout.w, layout.h])
    const dark = brightness(paint('2026-12-09T22:00:00+01:00'))
    expect(brightness(full)).toBeGreaterThan(dark)
    expect(brightness(paint('2026-12-24T12:30:00+01:00'))).toBeGreaterThan(brightness(full))
  })

  it('draws every kind at its smallest, with flames that move', () => {
    const sky = at('2026-12-24T22:00:00+01:00')
    for (const [kind, w, h] of [['home', 320, 400], ['side', 400, 400], ['foot', 320, 216]] as const) {
      const { layout } = layoutFor(kind, w, h)
      expect(() => paintCamp(layout, sky, cloak)).not.toThrow()
      expect(campLife(layout, sky, 1)).not.toEqual(campLife(layout, sky, 2))
    }
  })
})
