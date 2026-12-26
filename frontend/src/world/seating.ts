import type { SeatNow } from '../api'

/*
 * Turns the real seat plan of a showing into places in the 3D hall, in metres from the cinema's
 * door. Row A is nearest to the screen, as on the plan. Big halls get narrower seats, not fewer.
 */
export interface Seating {
  spots: Map<number, { x: number; z: number }>
  size: [number, number, number] // how much a seat shrinks to fit
  front: number
  back: number
  aisles: { x: number; w: number }[]
  blocks: [number, number][] // from x to x, one for each group of columns without a walkway
}

const MIDDLE = -29.4

export function arrange(seats: SeatNow[]): Seating {
  const used = new Set(seats.map((s) => s.x))
  const columns = Math.max(0, ...used) + 1, rows = Math.max(0, ...seats.map((s) => s.y)) + 1
  const walkway = 1.2 // in seats
  const units = Array.from({ length: columns }, (_, x) => (used.has(x) ? 1 : walkway))
  const wide = units.reduce((a, b) => a + b, 0)
  const px = Math.min(1.6, 17.4 / wide), pz = Math.min(1.8, 12.6 / Math.max(1, rows - 1))
  const front = MIDDLE - ((rows - 1) * pz) / 2
  const at: number[] = [], aisles: Seating['aisles'] = [], blocks: Seating['blocks'] = []
  let x = (-wide * px) / 2
  units.forEach((u, i) => {
    const w = u * px
    at.push(x + w / 2)
    if (!used.has(i)) aisles.push({ x: x + w / 2, w })
    else if (blocks.length && used.has(i - 1)) blocks[blocks.length - 1][1] = x + w
    else blocks.push([x, x + w])
    x += w
  })
  return {
    spots: new Map(seats.map((s) => [s.id, { x: at[s.x], z: front + s.y * pz }])),
    size: [px / 1.6, Math.min(1, 0.55 + (pz / 1.8) * 0.45), pz / 1.8],
    front, back: front + (rows - 1) * pz, aisles, blocks,
  }
}

/** The hall as it is now. The guest walks around these seats. */
export const seating = { now: arrange([]) }

export const seatInTheWay = (x: number, z: number) =>
  z > seating.now.front - 0.75 && z < seating.now.back + 0.95 && seating.now.blocks.some(([a, b]) => x > a - 0.05 && x < b + 0.05)
