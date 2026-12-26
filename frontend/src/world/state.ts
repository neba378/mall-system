import { Vector3 } from 'three'
import { create } from 'zustand'
import { seatInTheWay, seating } from './seating'
import { cinema, HIGH, mallWalkable, shaft, TOP } from './floors'

/*
 * One continuous place, in metres. The street runs along x and the front of the mall is at z = 0.
 * The mall reaches back to z = -36. Behind its top floor is the cinema: first the lobby (18 m),
 * then the hall (24 m). `player.position.y` and `floor` say which of the five floors we are on.
 */
export type Zone = 'street' | 'mall' | 'lobby' | 'hall'
export type Panel = { kind: 'desk' } | { kind: 'movie'; id: number } | { kind: 'seats'; show: number } | { kind: 'order'; id: number } | { kind: 'usher' } | { kind: 'lift' } | null

interface World {
  phase: 'ride' | 'walk' | 'lift' | 'seat'
  zone: Zone
  floor: number // 0 to 4; people call them 1 to 5
  panel: Panel
  hallOpen: boolean
  show: number | null // the showing whose seats stand in the hall
  chosen: number[] // seats the visitor is choosing
  mine: number[] // seats the visitor already has in that showing
  above: boolean // looking at the whole city from the air
  day: boolean // daylight instead of evening
  high: boolean // the full picture: reflections, shadows and glow
}
const saved = () => { try { return localStorage.getItem('century-mall-day') === '1' } catch { return false } }
export const useWorld = create<World>(() => ({ day: saved(), phase: 'ride', zone: 'street', floor: 0, panel: null, hallOpen: false, show: null, chosen: [], mine: [], above: false, high: true }))
export const set = useWorld.setState
export const get = useWorld.getState
/** While somebody chooses or pays for seats, the camera looks into the hall from above. */
const seatPanel = (s: World) => s.panel?.kind === 'seats' || s.panel?.kind === 'order'
export const useSeatView = () => useWorld(seatPanel)
export const seatView = () => seatPanel(get())
/** Where the camera is, which is not always where the guest is. */
export const viewZone = () => (seatView() ? 'hall' : get().zone)
/** The open seat plan listens here for seats that are tapped in the hall itself. */
export const seatTap = { pick: null as ((id: number) => void) | null }

export const useDay = () => useWorld((s) => s.day)
useWorld.subscribe((now, before) => {
  if (now.day !== before.day) try { localStorage.setItem('century-mall-day', now.day ? '1' : '0') } catch { /* private window: the choice lasts until reload */ }
})

/** Changes every frame, so it lives outside React. */
export const player = {
  position: new Vector3(0, 0, 10),
  heading: Math.PI,
  speed: 0,
  visible: false,
  path: [] as [number, number][],
  arrived: null as (() => void) | null,
}
export const ride = { time: 0, taxiX: 75 }
export const RIDE_STOPS = 6.5
export const RIDE_ENDS = 10

const C = cinema.z
export const spots = {
  curb: [0, 8.6], mall: [1.2, -13.4], lift: [shaft.car, shaft.stand],
  entrance: [0, C - 6.2], desk: [0, C - 9.6], usher: [5.4, C - 15.6], hall: [6.5, C - 20.5],
} satisfies Record<string, [number, number]>

export const zoneAt = (z: number): Zone => (z > -0.6 ? 'street' : z > C - 0.6 ? 'mall' : z > C - 18 ? 'lobby' : 'hall')

const inside = (x: number, z: number, x1: number, x2: number, z1: number, z2: number) => x > x1 && x < x2 && z > z1 && z < z2

function cinemaWalkable(x: number, z: number) {
  if (inside(x, z, -1.3, 1.3, -1.4, 1.1)) return true // the cinema's own door
  if (inside(x, z, -10.2, 10.2, -17.2, -0.9)) {
    return !(inside(x, z, -3.7, 3.7, -14.8, -10.5) || inside(x, z, -11, -6.4, -10.2, -5) || inside(x, z, 6.9, 11, -7.4, -2.6) || inside(x, z, -5.7, -3.7, -5.1, -3.8))
  }
  if (inside(x, z, 5.7, 7.3, -19, -17)) return get().hallOpen
  if (inside(x, z, -10.2, 10.2, -40, -18.7)) return !seatInTheWay(x, z)
  return false
}

export function walkable(x: number, z: number) {
  const { floor } = get()
  if (floor === TOP && cinemaWalkable(x, z - C)) return true
  if (mallWalkable(x, z, floor)) return true
  if (floor) return false
  if (inside(x, z, -24, 24, 0.9, 10)) {
    const side = Math.abs(x)
    return !((Math.abs(side - 1.9) < 0.35 && z > 1.5 && z < 6.5) // rope posts
      || (side > 4.5 && side < 6.2 && z < 5.6) || (Math.abs(side - 3.3) < 0.5 && z > 2.1 && z < 3.1)) // portico, tubs
  }
  return inside(x, z, -1.3, 1.3, -1.4, 1.1) // front door
}

// ---------- Finding a way: breadth-first search on a grid, then straightened ----------

const CELL = 0.4
const COLS = 122
const DEEP = 77.2 // how far back the grid reaches
const ROWS = 219
const cellX = (i: number) => (i % COLS) * CELL - 24.2
const cellZ = (i: number) => Math.floor(i / COLS) * CELL - DEEP
const cellAt = (x: number, z: number) => {
  const c = Math.round((x + 24.2) / CELL), r = Math.round((z + DEEP) / CELL)
  return Math.min(ROWS - 1, Math.max(0, r)) * COLS + Math.min(COLS - 1, Math.max(0, c))
}

function nearestOpen(x: number, z: number) {
  let best = -1, distance = Infinity
  for (let i = 0; i < COLS * ROWS; i++) {
    const d = (cellX(i) - x) ** 2 + (cellZ(i) - z) ** 2
    if (d < distance && walkable(cellX(i), cellZ(i))) { best = i; distance = d }
  }
  return best
}

function clear(a: [number, number], b: [number, number]) {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.15)
  for (let i = 0; i <= steps; i++) {
    const t = i / Math.max(1, steps)
    if (!walkable(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false
  }
  return true
}

export function walkTo([x, z]: [number, number], arrived: (() => void) | null = null) {
  if (get().above) set({ above: false })
  const start = nearestOpen(player.position.x, player.position.z)
  const goal = walkable(x, z) ? cellAt(x, z) : nearestOpen(x, z)
  const from = new Int32Array(COLS * ROWS).fill(-1)
  from[start] = start
  const queue = [start]
  for (let head = 0; head < queue.length && from[goal] < 0; head++) {
    const here = queue[head]
    const col = here % COLS
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = here + dc + dr * COLS
      if (col + dc < 0 || col + dc >= COLS || next < 0 || next >= from.length || from[next] >= 0) continue
      if (!walkable(cellX(next), cellZ(next))) continue
      from[next] = here
      queue.push(next)
    }
  }
  if (from[goal] < 0) return
  const cells: [number, number][] = []
  for (let i = goal; i !== start; i = from[i]) cells.unshift([cellX(i), cellZ(i)])
  const path: [number, number][] = []
  let here: [number, number] = [player.position.x, player.position.z]
  for (let i = 0; i < cells.length; ) {
    let far = i
    while (far + 1 < cells.length && clear(here, cells[far + 1])) far++
    here = cells[far]
    path.push(here)
    i = far + 1
  }
  player.path = path
  player.arrived = arrived
  if (!path.length) { player.arrived = null; arrived?.() }
}

export function endRide() {
  ride.time = Math.max(ride.time, RIDE_ENDS)
  player.position.set(spots.curb[0], 0, spots.curb[1])
  player.visible = true
  set({ phase: 'walk', floor: 0 })
}

export const openDesk = () => walkTo(spots.desk, () => set({ panel: { kind: 'desk' } }))
export const openUsher = () => walkTo(spots.usher, () => set({ panel: { kind: 'usher' } }))
/** The visitor's own seat, or for staff one in the middle. */
export function mySeat(plan = seating.now) {
  const { spots: all, front, back } = plan
  const own = all.get(get().mine[0])
  if (own) return own
  const middle = (front + back) / 2
  return [...all.values()].sort((a, b) => Math.hypot(a.x, a.z - middle) - Math.hypot(b.x, b.z - middle))[0] ?? { x: 0, z: middle }
}
export function sit() {
  const { x, z } = mySeat()
  walkTo([x, C + z], () => set({ phase: 'seat' }))
}

// ---------- The lift ----------

/** Changes every frame. `open` goes from 0 (doors shut) to 1. */
export const lift = { y: 0, open: 0, stage: 'idle' as 'idle' | 'call' | 'in' | 'close' | 'go' | 'open' | 'out', to: 0, time: 0, from: 0 }

export const openLift = () => walkTo(spots.lift, () => set({ panel: { kind: 'lift' } }))
/** Walk to the lift and ride to a floor, 0 to 4. */
export function takeLift(to: number) {
  set({ panel: null })
  if (to === get().floor) return
  walkTo(spots.lift, () => {
    lift.to = to
    lift.stage = 'call'
    set({ phase: 'lift' })
  })
}

/** Out of the lift on the floor it was going to, without the ride. */
export function endLift() {
  if (lift.stage === 'idle') return
  lift.y = lift.to * HIGH
  lift.stage = 'idle'
  player.position.set(spots.lift[0], lift.y, spots.lift[1])
  set({ phase: 'walk', floor: lift.to })
}

const towards = (v: number, goal: number, step: number) => (v < goal ? Math.min(goal, v + step) : Math.max(goal, v - step))

/** One step of the ride. Returns how fast the guest walks and in which direction. */
export function moveLift(dt: number): { pace: number; dz: number } {
  const p = player.position
  const { stage } = lift
  if (stage === 'idle') { lift.open = towards(lift.open, 0, dt * 1.4); return { pace: 0, dz: 0 } }
  if (stage === 'call') {
    lift.y = towards(lift.y, p.y, dt * 9)
    if (lift.y === p.y) lift.open = towards(lift.open, 1, dt * 1.8)
    if (lift.open === 1 && lift.y === p.y) lift.stage = 'in'
  } else if (stage === 'in') {
    p.x = shaft.car
    p.z = towards(p.z, shaft.inside, dt * 2)
    if (p.z === shaft.inside) lift.stage = 'close'
    return { pace: 2, dz: -1 }
  } else if (stage === 'close') {
    player.heading = 0
    lift.open = towards(lift.open, 0, dt * 1.8)
    if (!lift.open) { lift.stage = 'go'; lift.from = lift.y; lift.time = 0 }
  } else if (stage === 'go') {
    lift.time += dt
    const goal = lift.to * HIGH
    const part = Math.min(1, lift.time / (1.1 + Math.abs(goal - lift.from) * 0.3))
    lift.y = p.y = lift.from + (goal - lift.from) * part * part * (3 - 2 * part)
    const floor = Math.round(lift.y / HIGH)
    if (floor !== get().floor) set({ floor })
    if (part === 1) lift.stage = 'open'
  } else if (stage === 'open') {
    lift.open = towards(lift.open, 1, dt * 1.8)
    if (lift.open === 1) lift.stage = 'out'
  } else {
    p.z = towards(p.z, shaft.stand, dt * 2)
    if (p.z === shaft.stand) { lift.stage = 'idle'; set({ phase: 'walk', floor: lift.to }) }
    return { pace: 2, dz: 1 }
  }
  return { pace: 0, dz: 0 }
}
