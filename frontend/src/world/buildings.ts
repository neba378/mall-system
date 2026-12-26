/*
 * What stands where, after the real Gurd Shola in Addis Ababa. +x is west and +z is north,
 * so the mall looks across the A2 road and the light railway. The city draws these boxes,
 * and the camera keeps out of them.
 */
export interface Building { x: number; z: number; w: number; h: number; d: number }

export function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

/** Across the street, in metres from the front of the mall. */
export const street = {
  path: [6.4, 8.2], verge: [8.2, 10.2], south: [10.5, 20.5], rail: [20.5, 28.5], north: [28.5, 38.5], far: [38.5, 45],
  tracks: [22.9, 26.1],
} as const

/** The mall: a dark middle block with a white wing on each side, and an office tower on the east wing. */
export const mall = { east: -36, west: 42, block: 9.6, roof: 16.6, top: 18, back: -42.3 }

const between = (x1: number, x2: number, z1: number, z2: number, h: number): Building =>
  ({ x: (x1 + x2) / 2, z: (z1 + z2) / 2, w: x2 - x1, d: z2 - z1, h })

export const landmarks = {
  mall: between(mall.east, mall.west, mall.back, 0, mall.top),
  office: between(-33, -15, -27, -9, 47),
  abadir: between(-62, -42.5, -18, 0, 25),
  lodge: between(47, 60, -24, -14, 4.6),
  mercy: between(-3, 19, 48, 66, 46),
  mercyWing: between(19, 40, 50, 66, 34),
  white: between(-47, -27, 48, 62, 31),
}

export const buildings: Building[] = []

const r = seeded(42)
function row(from: number, to: number, front: number, side: 1 | -1, low: number, high: number) {
  for (let x = from; x < to; ) {
    const w = Math.min(8 + r() * 7, to - x), d = 10 + r() * 6
    if (w > 3) buildings.push({ x: x + w / 2, z: front + (side * d) / 2, w: w - 0.35, h: low + r() * (high - low), d })
    x += w
  }
}
row(-130, -66, 0, -1, 8, 19)
row(66, 130, 0, -1, 7, 18)
row(-130, -66, -26, -1, 6, 14)
row(72, 130, -26, -1, 6, 14)
row(-130, -51, 46, 1, 8, 20)
row(46, 130, 46, 1, 8, 22)
row(-24, -6, 64, 1, 5, 9)
// Seen from above: the outskirts, beyond the fields and behind the north side.
row(-150, 150, -122, -1, 8, 24)
row(-150, 150, -146, -1, 14, 40)
row(-150, 150, 80, 1, 6, 18)
row(-150, 150, 102, 1, 10, 30)

const solid = [...Object.values(landmarks), ...buildings]

export const blocked = (x: number, y: number, z: number, gap = 0.8) =>
  solid.some((b) => y < b.h + gap && Math.abs(x - b.x) < b.w / 2 + gap && Math.abs(z - b.z) < b.d / 2 + gap)
