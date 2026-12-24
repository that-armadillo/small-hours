import { describe, expect, it } from 'vitest'
import { MAX_ZOOM, centerOn, clampView, minZoom, placeLabels, zoomAt } from './viewport'

const W = 1000, VW = 400, VH = 300

describe('map viewport', () => {
  it('never zooms out past fitting the whole map', () => {
    expect(clampView({ k: 0.01, x: 0, y: 0 }, VW, VH, W).k).toBeCloseTo(minZoom(VW, VH, W))
    expect(clampView({ k: 99, x: 0, y: 0 }, VW, VH, W).k).toBe(MAX_ZOOM)
  })

  it('keeps the map covering the viewport when panning', () => {
    const v = clampView({ k: 1, x: 500, y: -5000 }, VW, VH, W)
    expect(v.x).toBe(0)
    expect(v.y).toBe(VH - W)
  })

  it('zooms around the pointer', () => {
    const v = { k: 1, x: -200, y: -200 }
    const z = zoomAt(v, 2, 100, 100, VW, VH, W)
    // The world point under the pointer stays put.
    expect((100 - z.x) / z.k).toBeCloseTo((100 - v.x) / v.k)
  })

  it('centres on a point', () => {
    const v = centerOn(500, 500, 2, VW, VH, W)
    expect(500 * v.k + v.x).toBeCloseTo(VW / 2)
    expect(500 * v.k + v.y).toBeCloseTo(VH / 2)
  })
})

describe('whole-map view', () => {
  it('centres a map that is smaller than the viewport', () => {
    const k = minZoom(VW, VH, W)
    const v = clampView({ k, x: -999, y: -999 }, VW, VH, W)
    expect(v.y).toBeCloseTo(0)
    expect(v.x).toBeCloseTo((VW - W * k) / 2)
  })
})

describe('placeLabels', () => {
  const VIEW = { w: 1000, h: 800, top: 0 }
  it('puts a lone name below its marker', () => {
    expect(placeLabels([{ id: 'a', name: 'Cave', left: 200, top: 100 }], VIEW).get('a')).toBe('below')
  })

  it('moves a name aside for a neighbour, and gives the destination the first pick', () => {
    const spots = [{ id: 'a', name: 'The Patient Cave', left: 300, top: 100 }, { id: 'b', name: 'The Fernlit Pond', first: true, left: 330, top: 100 }]
    const at = placeLabels(spots, VIEW)
    expect(at.get('b')).toBe('below')
    expect(at.get('a')).toBe('left')
  })

  it('leaves a name out rather than overlapping', () => {
    const crowd = Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, name: 'Clearing of the Wind', left: 100 + (i % 3) * 20, top: 100 + Math.floor(i / 3) * 20 }))
    expect(placeLabels(crowd, VIEW).size).toBeLessThan(6)
  })

  it('keeps names inside the view', () => {
    expect(placeLabels([{ id: 'a', name: 'Windmill of the Owl', left: 500, top: 790 }], VIEW).get('a')).toBe(undefined)
    expect(placeLabels([{ id: 'a', name: 'Windmill of the Owl', left: 500, top: 785 }], VIEW).get('a')).toBe('right')
  })
})
