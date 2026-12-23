// How the traveler walks. Pure: the feet follow the ground covered, never the clock, so a planted foot stays planted
// at any speed, and a stop always lands between strides instead of freezing mid-step or sliding to a halt.

/** Scene units per sprite pixel. */
export const PX = 1.5
/** Sprite pixels a planted foot travels back under the body before it lifts: one step. */
export const STEP_PX = 8
/** Scene units the ground moves in one step. */
export const STEP = STEP_PX * PX
/** Frames in a full cycle of two steps: each is one sprite pixel of ground. */
export const WALK_FRAMES = STEP_PX * 2

const ACCEL = 40
const BRAKE = 60
/** Slowest walking pace, so the last step of a stop doesn't drag on. */
const CREEP = 7

export interface Gait {
  /** Ground covered so far, in scene units. */
  offset: number
  speed: number
  /** Where a stop in progress ends. */
  stopAt?: number
}

export const newGait = (): Gait => ({ offset: 0, speed: 0 })

/** The next spot at or past `from` where the feet are together (halfway through a step). */
const feetTogether = (from: number) => Math.ceil(from / STEP - 0.5 - 1e-9) * STEP + STEP / 2

/** Moves on by `dt` seconds toward `target` speed. Returns how many feet landed on the way. */
export function advance(g: Gait, target: number, dt: number): number {
  const before = g.offset
  if (target > 0) {
    g.stopAt = undefined
    g.speed = g.speed < target ? Math.min(target, g.speed + ACCEL * dt) : Math.max(target, g.speed - BRAKE * dt)
    g.offset += g.speed * dt
  } else if (g.speed > 0) {
    g.stopAt ??= feetTogether(g.offset + g.speed ** 2 / (2 * BRAKE))
    const left = g.stopAt - g.offset
    g.speed = Math.max(CREEP, Math.min(g.speed, Math.sqrt(2 * BRAKE * left)))
    if (g.speed * dt >= left) {
      g.offset = g.stopAt
      g.speed = 0
      g.stopAt = undefined
    } else g.offset += g.speed * dt
  }
  return Math.floor(g.offset / STEP) - Math.floor(before / STEP)
}

/** Ground still to cover if a stop began now. */
export const stoppingDistance = (g: Gait) =>
  g.speed > 0 ? (g.stopAt ?? feetTogether(g.offset + g.speed ** 2 / (2 * BRAKE))) - g.offset : 0

export const walkFrame = (offset: number) => Math.floor(offset / PX + 1e-6) % WALK_FRAMES

/** One foot at a frame: `x` in sprite pixels ahead of the hip, `lift` off the ground. */
export function footAt(frame: number): { x: number; lift: number } {
  const f = ((frame % WALK_FRAMES) + WALK_FRAMES) % WALK_FRAMES
  if (f < STEP_PX) return { x: STEP_PX / 2 - f, lift: 0 } // planted: back by exactly the ground covered
  const s = (f - STEP_PX) / STEP_PX
  const eased = s * s * (3 - 2 * s)
  return { x: Math.round(-STEP_PX / 2 + STEP_PX * eased), lift: Math.round(2 * Math.sin(Math.PI * s)) }
}
