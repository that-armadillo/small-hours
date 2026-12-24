// Time as candles: drawn in art pixels, three screen pixels each.
const PX = 3
const LIT = { edge: '#fff0b0', wax: '#ffcf74', shade: '#e09a48', dish: '#a86a32' }
const UNLIT = { edge: '#8aa39a', wax: '#5f7f7a', shade: '#3e5f5f', dish: '#24484d' }

type Rect = [x: number, y: number, w: number, h: number, fill: string]

function Pixels({ w, h, rects }: { w: number; h: number; rects: Rect[] }) {
  return (
    <svg className="candle" width={w * PX} height={h * PX} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" aria-hidden="true">
      {rects.map(([x, y, rw, rh, fill], i) => <rect key={i} x={x} y={y} width={rw} height={rh} fill={fill} />)}
    </svg>
  )
}

/** A candle `tall` art pixels high, burning if `lit`. None at all leaves only its dish. */
export function Candle({ tall, lit }: { tall: number; lit?: boolean }) {
  const c = lit ? LIT : UNLIT
  const top = 8
  const h = tall + top + 2
  const rects: Rect[] = [[0, h - 2, 13, 2, c.dish]]
  if (tall > 0) {
    rects.push([2, top, 9, tall, c.wax], [2, top, 2, tall, c.edge], [9, top, 2, tall, c.shade], [6, top - 2, 1, 2, '#1a1410'])
    if (tall > 9) rects.push([10, top + 2, 2, 4, c.wax]) // a run of wax
    if (lit) rects.push([5, top - 6, 3, 4, '#ffb84a'], [6, top - 8, 1, 3, '#ffb84a'], [6, top - 5, 1, 3, '#fffbe0'])
  }
  return <Pixels w={13} h={h} rects={rects} />
}

/** What is left of the candle when a session is over. */
export function BurntCandle() {
  const smoke: Rect[] = [[12, 8], [13, 6], [12, 4], [11, 2], [12, 0]].map(([x, y]) => [x, y, 1, 1, '#7fa09a'])
  return (
    <Pixels
      w={24}
      h={25}
      rects={[
        [0, 21, 24, 2, LIT.dish], [4, 23, 16, 2, '#7a4a24'], [5, 13, 14, 8, LIT.wax], [5, 13, 3, 8, LIT.edge], [16, 13, 3, 8, LIT.shade],
        [3, 18, 2, 3, LIT.wax], [19, 16, 2, 5, LIT.shade], [11, 11, 2, 2, '#1a1410'], ...smoke,
      ]}
    />
  )
}
