/*
 * The inside of the mall, in metres. Five floors of galleries stand around two openings, with the
 * glass lifts between them. The cinema is behind the top floor, at `cinema`.
 */
export const HIGH = 3.4 // from one floor to the next
export const TOP = 4
export const cinema = { y: TOP * HIGH, z: -36 }
export const atrium = { wall: 13, shop: 9.2, back: -36, ceiling: TOP * HIGH + 4.7 }
/** The openings in the upper floors. The lifts stand in the front of the second one. */
export const voids = [{ x: 5, front: -6, back: -15 }, { x: 5, front: -18.9, back: -28.5 }] as const
export const shaft = { x: 3.2, front: -18.9, back: -21.8, car: 1.5, stand: -17.7, inside: -20.35 }

export const floorNames: [string, string][] = [
  ['Main hall', 'Coffee, beauty, phones and the piano'],
  ['Fashion', 'Clothes, habesha dresses and tailoring'],
  ['Shoes and gifts', 'Shoes, bags, toys and books'],
  ['Food court', 'Ethiopian and international kitchens'],
  ['Cinema and game zone', 'Century Mall Cinema, arcade, racing and VR'],
]

/** Round things that stand in the way: floor, x, z, radius. */
export const things: [number, number, number, number][] = [
  [0, -2.7, -10.5, 2.35], [0, -1.6, -25.4, 1.9], // the tree and the piano
  ...[0, 1, 2, 3, 4].flatMap((f) => [-5.5, 5.5].flatMap((x) => [-5.5, -15.5, -18.4, -29].map((z) => [f, x, z, 0.55] as [number, number, number, number]))), // pillars
]
export const plants: [number, number, number][] = [0, 1, 2, 3, 4].flatMap((f) => [
  [f, -8.5, -14.6], [f, 8.5, -19.6], [f, -5.75, -23.5], [f, 5.75, -10.5], ...(f ? [] : [[f, -4, -2], [f, 4, -2]]),
  ...(f === TOP ? [[f, -3, -34.9], [f, 3, -34.9]] : []),
] as [number, number, number][])
things.push(...plants.map(([f, x, z]) => [f, x, z, 0.5] as [number, number, number, number]))

/** Tables with four chairs: a coffee corner downstairs and the food court. */
export const tables: [number, number, number][] = [
  [0, 3.4, -31], [0, 6.4, -32.6], [0, 6.4, -30],
  ...[-6.6, -3.3, 0, 3.3, 6.6].map((x) => [3, x, -3.1] as [number, number, number]),
  ...[-7, -3.6, 0, 3.6, 7].map((x) => [3, x, -32] as [number, number, number]),
]
things.push(...tables.map(([f, x, z]) => [f, x, z, 1.05] as [number, number, number, number]))
/** The game zone on the top floor. */
export const games = { hockey: [-5.6, -3], cars: [[2.6, -3.4], [6.2, -2.6]], arcades: [-2.4, -1.2, 0] } as const
things.push([TOP, -5.6, -3, 1.5], [TOP, -1.2, -1.5, 1.7], [TOP, 2.6, -3.4, 1], [TOP, 6.2, -2.6, 1])
/** Screens on stands that show what is on at the cinema. */
export const stands: [number, number][] = [[-6.9, -4.4], [6.9, -4.4]]
things.push(...stands.map(([x, z]) => [0, x, z, 0.8] as [number, number, number, number]))

export function mallWalkable(x: number, z: number, floor: number) {
  const side = Math.abs(x)
  if (side > 8.9 || z > -0.9 || z < -35.4) return false
  if (side < shaft.x + 0.3 && z < shaft.front + 0.3 && z > shaft.back - 0.3) return false
  if (floor && voids.some((v) => side < v.x + 0.35 && z < v.front + 0.35 && z > v.back - 0.35)) return false
  return !things.some(([f, tx, tz, r]) => f === floor && (x - tx) ** 2 + (z - tz) ** 2 < r * r)
}
