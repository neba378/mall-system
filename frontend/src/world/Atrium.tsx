import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type RefObject } from 'react'
import { ConeGeometry, DoubleSide, Float32BufferAttribute, BufferGeometry, SphereGeometry, type Group, type Mesh } from 'three'
import type { Movie } from '../api'
import { seeded } from './buildings'
import { Hotspot, Neon, PosterFrame } from './Cinema'
import { walkHere } from './City'
import { atrium, floorNames, games, HIGH, plants, shaft, stands, tables, TOP, voids } from './floors'
import { Many } from './Many'
import { Passerby, Person, Ring } from './People'
import { blocks, cards, floors, type Block, type Card } from './shapes'
import { shops } from './shoplist'
import { creamTiles, directory, kinds, liftPattern, seaMural, signSheet, SIGNS, STOCK, stockSheet } from './shops'
import { lift, openLift, spots, useDay, useWorld, walkTo } from './state'
import { paint } from './textures'

const WHITE = '#e9e4da', CREAM = '#dccdb2', DARK = '#26272c', STEEL = '#3b3d44'
const { wall, shop, back } = atrium
const [first, second] = voids
const SLAB = 0.42
const colored = <meshStandardMaterial vertexColors roughness={0.7} />
const BAY = (-0.9 - back) / 5
const middle = (bay: number) => -0.9 - BAY * (bay + 0.5)
const sides = [-1, 1] as const

/** Everything that never moves on the given floors, gathered by material. */
function build(list: number[]) {
  const solid: Block[] = [], glass: Block[] = [], glow: Block[] = [], under: Block[] = [], stock: Card[] = [], signs: Card[] = []
  const tops: [number, number, number, number, number][] = [], spotlights: number[][] = []
  const rnd = seeded(31 + list[0])
  for (const f of list) {
    const y = f * HIGH
    if (f === 0) tops.push([0, 0.006, (back - 0.6) / 2, wall * 2, -back - 0.6])
    else {
      // The slab in pieces around the openings: front, bridge, back, and two sides
      const pieces: [number, number, number, number][] = [
        [-wall, wall, -0.6, first.front], [-wall, wall, first.back, second.front], [-wall, wall, second.back, back],
        ...sides.flatMap((s) => [first, second].map((v) => [Math.min(s * v.x, s * wall), Math.max(s * v.x, s * wall), v.front, v.back] as [number, number, number, number])),
      ]
      for (const [x1, x2, z1, z2] of pieces) {
        solid.push([(x1 + x2) / 2, y - SLAB / 2, (z1 + z2) / 2, x2 - x1, SLAB, z1 - z2, WHITE])
        under.push([(x1 + x2) / 2, y - SLAB - 0.003, (z1 + z2) / 2, x2 - x1, 0.004, z1 - z2, '#f4f0e8'])
        tops.push([(x1 + x2) / 2, y + 0.006, (z1 + z2) / 2, x2 - x1, z1 - z2])
      }
      // White bands, glass and a dark rail around the openings
      const edge = (x: number, z: number, w: number, d: number) => {
        solid.push([x, y - 0.12, z, w + 0.08, 0.68, d + 0.08, '#fbf9f4'], [x, y + 1.12, z, w + 0.06, 0.07, d + 0.06, STEEL], [x, y + 0.24, z, w + 0.03, 0.04, d + 0.03, '#a9adb3'])
        glass.push([x, y + 0.66, z, w, 0.86, d, '#dcefe9'])
        const n = Math.max(1, Math.round(Math.max(w, d) / 1.6))
        for (let i = 0; i <= n; i++) solid.push([x + (w > d ? (i / n - 0.5) * w : 0), y + 0.62, z + (d > w ? (i / n - 0.5) * d : 0), 0.04, 1, 0.04, '#8d9198'])
      }
      for (const v of voids) {
        const z = (v.front + v.back) / 2, d = v.front - v.back
        for (const s of sides) edge(s * v.x, z, 0.05, d)
        edge(0, v.back, v.x * 2, 0.05)
        if (v === first) edge(0, v.front, v.x * 2, 0.05)
        else for (const s of sides) edge(s * (v.x + shaft.x + 0.3) / 2, v.front, v.x - shaft.x - 0.3, 0.05)
      }
    }
    // Pillars
    for (const x of [-5.5, 5.5]) for (const z of [-5.5, -15.5, -18.4, -29]) {
      const h = f === TOP ? atrium.ceiling - y : HIGH
      solid.push([x, y + h / 2, z, 0.62, h, 0.62, f === TOP ? ['#c22a24', '#1b78a8'][x < 0 ? 0 : 1] : WHITE], [x, y + 0.1, z, 0.68, 0.2, 0.68, '#6d6a66'])
    }
    // Shops
    for (const s of sides) {
      solid.push([s * (wall + 0.05), y + HIGH / 2, back / 2, 0.1, HIGH, -back, CREAM])
      solid.push([s * (shop + 0.05), y + 2.72, back / 2, 0.24, 0.52, -back - 0.6, f === TOP ? '#16357f' : '#faf7f0'])
      if (f === TOP) solid.push([s * (shop + 0.1), y + 3.85, back / 2, 0.2, 1.75, -back - 0.6, CREAM])
      for (let b = 0; b < 5; b++) {
        const z = middle(b), n = b + (s === 1 ? 5 : 0), it = shops[f][n]
        solid.push([s * (shop + wall) / 2, y + HIGH / 2 - 0.2, z + BAY / 2, wall - shop, HIGH - 0.4, 0.16, WHITE], [s * shop, y + 1.23, z + BAY / 2, 0.42, 2.46, 0.42, f === TOP ? '#c22a24' : '#e8e2d6'])
        stock.push({ x: s * (wall - 0.03), y: y + 1.32, z, w: BAY - 0.16, h: 2.62, turn: (-s * Math.PI) / 2, cell: kinds.indexOf(it.kind) * 4 + ((n * 3 + f) % 4) })
        signs.push({ x: s * (shop - 0.13), y: y + (f === TOP ? 2.72 : 2.5), z, w: 3.1, h: 0.76, turn: (-s * Math.PI) / 2, cell: f * 10 + n })
        solid.push([s * (shop - 0.03), y + (f === TOP ? 2.72 : 2.5), z, 0.16, 0.82, 3.2, it.back])
        glow.push([s * (shop + 1.9), y + 2.88, z, 2.2, 0.03, 0.5, '#fff6e2'], [s * (shop + 1.9), y + 2.88, z - 2, 2.2, 0.03, 0.5, '#fff6e2'], [s * (shop + 1.9), y + 2.88, z + 2, 2.2, 0.03, 0.5, '#fff6e2'])
        // Glass on both sides of an open door
        for (const k of [-1, 1]) {
          glass.push([s * shop, y + 1.23, z + k * 2.05, 0.04, 2.42, 2.1, '#dfeef2'])
          solid.push([s * shop, y + 1.23, z + k * 0.98, 0.07, 2.46, 0.07, STEEL])
        }
        inside(solid, glow, it.kind, s, y, z, rnd)
      }
    }
    for (const x of [-7.1, 7.1]) for (let z = -2.6; z > -35; z -= 3.2) if (f < TOP) spotlights.push([x, y + HIGH - SLAB - 0.01, z])
    if (f < TOP) for (const z of [-3.2, -16.9, -31]) for (const x of [-3, 0, 3]) spotlights.push([x, y + HIGH - SLAB - 0.01, z])
  }
  return { solid: blocks(solid), under: under.length ? blocks(under) : null, glass: blocks(glass), glow: blocks(glow), stock: cards(stock, ...STOCK), signs: cards(signs, ...SIGNS), tops: floors(tops), spotlights: spotlights.map((p) => ({ position: p, rotation: [Math.PI / 2, 0, 0] })) }
}

/** The furniture of one shop. */
function inside(solid: Block[], glow: Block[], kind: string, s: number, y: number, z: number, rnd: () => number) {
  const cloth = () => `hsl(${Math.round(rnd() * 360)},${Math.round(16 + rnd() * 34)}%,${Math.round(26 + rnd() * 50)}%)`
  const x = (d: number) => s * (shop + d)
  if (kind === 'clothes') {
    for (const k of [-1.9, 1.9]) {
      solid.push([x(1.9), y + 1.38, z + k, 1.7, 0.04, 0.04, '#777'], [x(1.1), y + 0.7, z + k, 0.04, 1.4, 0.04, '#777'], [x(2.7), y + 0.7, z + k, 0.04, 1.4, 0.04, '#777'])
      for (let i = 0; i < 9; i++) solid.push([x(1.18 + i * 0.18), y + 0.97, z + k, 0.09, 0.74, 0.42, cloth()])
      // A figure in the window
      const c = cloth()
      solid.push([x(0.5), y + 1.2, z + k, 0.24, 0.62, 0.4, c], [x(0.5), y + 0.56, z + k, 0.3, 0.7, 0.46, cloth()], [x(0.5), y + 1.64, z + k, 0.17, 0.22, 0.17, '#e8dccb'], [x(0.5), y + 0.1, z + k, 0.5, 0.2, 0.6, WHITE])
    }
  } else if (kind === 'shelves') {
    for (const k of [-1.9, 1.9]) {
      solid.push([x(1.7), y + 0.45, z + k, 2, 0.9, 0.8, '#d8cab4'])
      for (let i = 0; i < 7; i++) solid.push([x(0.9 + i * 0.27), y + 1.02, z + k, 0.19, 0.16 + rnd() * 0.2, 0.3 + rnd() * 0.3, cloth()])
      solid.push([x(0.42), y + 0.4, z + k, 0.44, 0.8, 1.5, WHITE])
      for (let i = 0; i < 4; i++) solid.push([x(0.42), y + 0.92, z + k - 0.55 + i * 0.36, 0.2, 0.18 + rnd() * 0.16, 0.2, cloth()])
    }
  } else if (kind === 'food') {
    solid.push([x(1.3), y + 0.55, z, 0.7, 1.1, BAY - 1.4, '#6b3d22'], [x(1.3), y + 1.13, z, 0.86, 0.07, BAY - 1.2, '#e8dcc8'], [x(1.9), y + 1.42, z - 1.3, 0.5, 0.5, 0.6, '#9da2ab'])
    for (let i = 0; i < 6; i++) solid.push([x(1.25), y + 1.24, z - 1.9 + i * 0.72, 0.24, 0.12 + rnd() * 0.12, 0.3, ['#c98a4a', '#e6b866', '#a33b22', '#7fa53a'][i % 4]])
    glow.push([x(1), y + 2.2, z - 1.4, 0.16, 0.16, 0.16, '#ffd08a'], [x(1), y + 2.2, z, 0.16, 0.16, 0.16, '#ffd08a'], [x(1), y + 2.2, z + 1.4, 0.16, 0.16, 0.16, '#ffd08a'])
  } else {
    for (const k of [-2.1, -1.2, 1.2, 2.1]) {
      const c = `hsl(${Math.round(rnd() * 360)},70%,45%)`
      solid.push([x(1.6), y + 0.95, z + k, 0.7, 1.9, 0.7, '#15151d'], [x(1.2), y + 0.9, z + k, 0.4, 0.12, 0.66, c], [x(1.45), y + 1.98, z + k, 0.8, 0.22, 0.74, c])
      glow.push([x(1.24), y + 1.42, z + k, 0.03, 0.5, 0.56, `hsl(${Math.round(rnd() * 360)},90%,65%)`])
    }
  }
}

function Part({ list, sheets }: { list: number[]; sheets: { tiles: ReturnType<typeof paint>; stock: ReturnType<typeof paint>; signs: ReturnType<typeof paint> } }) {
  const g = useMemo(() => build(list), [list])
  return (
    <>
      <mesh geometry={g.solid}>{colored}</mesh>
      {g.under && <mesh geometry={g.under}><meshStandardMaterial vertexColors roughness={1} emissive="#f4efe6" emissiveIntensity={0.28} /></mesh>}
      <mesh geometry={g.tops} onClick={walkHere}><meshStandardMaterial map={sheets.tiles} roughness={0.38} metalness={0.08} /></mesh>
      <mesh geometry={g.stock}><meshBasicMaterial map={sheets.stock} color={[0.86, 0.84, 0.8]} /></mesh>
      <mesh geometry={g.signs}><meshBasicMaterial map={sheets.signs} color={[1.05, 1.05, 1.05]} /></mesh>
      <mesh geometry={g.glow}><meshBasicMaterial vertexColors color={[1.5, 1.5, 1.5]} /></mesh>
      <mesh geometry={g.glass}><meshStandardMaterial vertexColors transparent opacity={0.17} roughness={0.05} metalness={0.3} depthWrite={false} /></mesh>
      <Many at={g.spotlights}><circleGeometry args={[0.12, 14]} /><meshBasicMaterial color={[2.6, 2.4, 2]} /></Many>
    </>
  )
}

// ---------- The lifts ----------

function Car({ x, state }: { x: number; state: RefObject<{ y: number; open: number }> }) {
  const group = useRef<Group>(null), left = useRef<Mesh>(null), right = useRef<Mesh>(null)
  useFrame(() => {
    group.current!.position.y = state.current.y
    left.current!.position.x = -0.55 - state.current.open * 0.62
    right.current!.position.x = 0.55 + state.current.open * 0.62
  })
  const z = (shaft.front + shaft.back) / 2 - 0.1
  return (
    <group ref={group} position={[x, 0, z]}>
      <mesh position={[0, 0.03, 0]}><boxGeometry args={[2.3, 0.1, 2.3]} /><meshStandardMaterial color="#4a3a30" roughness={0.5} /></mesh>
      <mesh position={[0, 2.62, 0]}><boxGeometry args={[2.3, 0.16, 2.3]} /><meshStandardMaterial color="#8d9198" metalness={0.7} roughness={0.3} /></mesh>
      <mesh position={[0, 2.52, 0]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[1.7, 1.7]} /><meshBasicMaterial color={[1.6, 1.5, 1.3]} /></mesh>
      <mesh position={[0, 1.3, -1.12]}><boxGeometry args={[2.3, 2.5, 0.05]} /><meshStandardMaterial color="#b9bdc4" metalness={0.75} roughness={0.28} /></mesh>
      {sides.map((s) => <mesh key={s} position={[s * 1.13, 1.3, 0]}><boxGeometry args={[0.04, 2.5, 2.2]} /><meshStandardMaterial color="#cfe6ee" transparent opacity={0.16} roughness={0.05} depthWrite={false} /></mesh>)}
      {[0.95, 1.05].map((y) => <mesh key={y} position={[0, y, -1.02]}><boxGeometry args={[2, 0.05, 0.05]} /><meshStandardMaterial color="#d8dbe0" metalness={0.9} roughness={0.2} /></mesh>)}
      <mesh position={[0.92, 1.35, 1]}><boxGeometry args={[0.2, 0.62, 0.05]} /><meshStandardMaterial color="#d8dbe0" metalness={0.8} roughness={0.25} /></mesh>
      <Many at={[0, 1, 2, 3, 4].map((i) => ({ position: [0.92, 1.13 + i * 0.11, 0.97], rotation: [0, Math.PI, 0] }))}><circleGeometry args={[0.035, 14]} /><meshBasicMaterial color={[2.4, 1.5, 0.4]} /></Many>
      {[left, right].map((ref, i) => <mesh key={i} ref={ref} position={[i ? 0.55 : -0.55, 1.3, 1.16]}><boxGeometry args={[1.1, 2.5, 0.04]} /><meshStandardMaterial color="#d5e8ee" transparent opacity={0.3} metalness={0.4} roughness={0.08} depthWrite={false} /></mesh>)}
    </group>
  )
}

function Lifts() {
  const pattern = useMemo(liftPattern, [])
  const board = useMemo(() => directory(floorNames), [])
  const numbers = useMemo(() => [1, 2, 3, 4, 5].map((n) => paint(64, 64, (c) => { c.fillStyle = '#120d08'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#ffb43c'; c.font = '50px Alata, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 32, 35) })), [])
  const other = useRef({ y: HIGH * 2, open: 0 })
  const ours = useRef(lift)
  useFrame(({ clock }) => { // the second lift serves other guests
    const t = (clock.elapsedTime / 9) % 6, i = Math.floor(t), part = Math.min(1, (t - i) * 1.8), stops = [0, 3, 1, 4, 2, 4]
    const a = stops[i], b = stops[(i + 1) % 6]
    other.current.y = HIGH * (a + (b - a) * part * part * (3 - 2 * part))
    other.current.open = part < 1 ? 0 : Math.min(1, Math.sin(((t - i) - 0.556) / 0.444 * Math.PI) * 2)
  })
  const frame = useMemo(() => {
    const list: Block[] = [], top = atrium.ceiling, z = (shaft.front + shaft.back) / 2
    for (const x of [-shaft.x + 0.2, 0, shaft.x - 0.2]) list.push([x, top / 2, shaft.back + 0.2, 0.35, top, 0.3, DARK])
    for (let f = 0; f < 5; f++) {
      list.push([0, f * HIGH + 2.7, shaft.front - 0.06, shaft.x * 2, 0.42, 0.12, STEEL])
      for (const x of [-1.5, 1.5]) for (const s of sides) list.push([x + s * 1.2, f * HIGH + 1.32, shaft.front - 0.05, 0.12, 2.64, 0.12, '#a9adb3'])
      list.push([0, f * HIGH + 1.25, shaft.front + 0.06, 0.16, 0.36, 0.05, '#d8dbe0'])
    }
    list.push([0, top - 0.3, z, shaft.x * 2, 0.4, 2.8, DARK])
    return blocks(list)
  }, [])
  return (
    <group>
      <mesh geometry={frame}><meshStandardMaterial vertexColors metalness={0.4} roughness={0.45} /></mesh>
      {[-shaft.x + 0.15, shaft.x - 0.15].map((x) => <mesh key={x} position={[x, atrium.ceiling / 2, shaft.front - 0.1]}><boxGeometry args={[0.62, atrium.ceiling, 0.3]} /><meshStandardMaterial map={pattern} roughness={0.4} metalness={0.3} /></mesh>)}
      <mesh position={[0, atrium.ceiling / 2, shaft.back]}><planeGeometry args={[shaft.x * 2, atrium.ceiling]} /><meshStandardMaterial color="#cfe6ee" transparent opacity={0.12} side={DoubleSide} depthWrite={false} /></mesh>
      {numbers.map((map, f) => [-1.5, 1.5].map((x) => <mesh key={f + ' ' + x} position={[x, f * HIGH + 2.7, shaft.front + 0.01]}><planeGeometry args={[0.34, 0.34]} /><meshBasicMaterial map={map} color={[1.8, 1.8, 1.8]} /></mesh>))}
      {[0, 1, 2, 3, 4].map((f) => <mesh key={f} position={[-4.15, f * HIGH + 1.55, shaft.front + 0.07]}><planeGeometry args={[1.2, 1.5]} /><meshBasicMaterial map={board} /></mesh>)}
      <mesh position={[-4.15, 1.2, shaft.front]}><boxGeometry args={[1.3, 2.4, 0.1]} /><meshStandardMaterial color={DARK} /></mesh>
      <Car x={shaft.car} state={ours} />
      <Car x={-shaft.car} state={other} />
    </group>
  )
}

// ---------- What stands in the hall ----------

const cone = new ConeGeometry(1, 1, 20)
const leaf = new SphereGeometry(1, 6, 5).scale(0.07, 0.5, 0.02).translate(0, 0.5, 0)

/** The tree of red and gold baubles from the photos, on its green carpet. */
function Tree() {
  const baubles = useMemo(() => {
    const spread = (n: number, seed: number) => {
      const r = seeded(seed)
      return Array.from({ length: n }, () => {
        const h = 1 - Math.sqrt(r()), a = r() * 6.283, out = (1 - h) * 1.72 + 0.05
        return { position: [Math.cos(a) * out, 0.7 + h * 7.4, Math.sin(a) * out], scale: 0.7 + r() * 0.6 }
      })
    }
    return [spread(560, 3), spread(130, 9), spread(150, 17)]
  }, [])
  return (
    <group position={[-2.7, 0, -10.5]}>
      <mesh position={[0, 0.03, 0]}><cylinderGeometry args={[2.3, 2.3, 0.05, 40]} /><meshStandardMaterial color="#3f8f2c" roughness={1} /></mesh>
      <mesh geometry={cone} position={[0, 4.4, 0]} scale={[1.75, 7.6, 1.75]}><meshStandardMaterial color="#123d22" roughness={1} /></mesh>
      <Many at={baubles[0]}><sphereGeometry args={[0.105, 10, 8]} /><meshStandardMaterial color="#c4122a" roughness={0.25} metalness={0.35} /></Many>
      <Many at={baubles[1]}><sphereGeometry args={[0.09, 10, 8]} /><meshStandardMaterial color="#e6b13c" roughness={0.25} metalness={0.6} /></Many>
      <Many at={baubles[2]}><sphereGeometry args={[0.03, 6, 5]} /><meshBasicMaterial color={[3, 2.5, 1.5]} /></Many>
      <mesh position={[0, 8.5, 0]} rotation={[0, 0.5, 0]}><octahedronGeometry args={[0.36, 0]} /><meshBasicMaterial color={[3, 2.2, 0.8]} /></mesh>
      {[[-1.3, 1.1, '#c4122a', '#f4f1ea'], [1.2, 1.3, '#1e8e50', '#e6b13c'], [0.2, 1.75, '#e6b13c', '#c4122a']].map(([x, z, a, b]) => (
        <group key={x as number} position={[x as number, 0.3, z as number]}>
          <mesh><boxGeometry args={[0.55, 0.5, 0.55]} /><meshStandardMaterial color={a as string} /></mesh>
          <mesh><boxGeometry args={[0.57, 0.51, 0.1]} /><meshStandardMaterial color={b as string} /></mesh>
        </group>
      ))}
    </group>
  )
}

const pianist = { skin: '#6f432b', top: '#17171c', bottom: '#17171c', hair: '#120c0a', style: 'short' } as const

/** The live piano that the mall has on Saturday afternoons. */
function Piano() {
  return (
    <group position={[-1.6, 0, -25.4]} rotation={[0, 0.5, 0]}>
      <mesh position={[0, 0.02, 0]}><cylinderGeometry args={[1.85, 1.85, 0.03, 40]} /><meshStandardMaterial color="#8e1528" roughness={1} /></mesh>
      <mesh position={[0.15, 0.86, -0.15]}><boxGeometry args={[1.5, 0.3, 1.1]} /><meshPhysicalMaterial color="#0b0b0e" roughness={0.1} clearcoat={1} /></mesh>
      <mesh position={[-0.1, 0.86, -0.75]}><cylinderGeometry args={[0.5, 0.5, 0.3, 28]} /><meshPhysicalMaterial color="#0b0b0e" roughness={0.1} clearcoat={1} /></mesh>
      <mesh position={[0.05, 1.36, -0.62]} rotation={[-0.62, 0, 0.0]}><boxGeometry args={[1.45, 0.04, 1.1]} /><meshPhysicalMaterial color="#0b0b0e" roughness={0.1} clearcoat={1} /></mesh>
      <mesh position={[0.15, 0.9, 0.5]}><boxGeometry args={[1.36, 0.05, 0.22]} /><meshStandardMaterial color="#f7f4ea" /></mesh>
      <Many at={Array.from({ length: 18 }, (_, i) => ({ position: [-0.47 + i * 0.073, 0.935, 0.45] })).filter((_, i) => i % 7 !== 2 && i % 7 !== 6)}><boxGeometry args={[0.03, 0.03, 0.12]} /><meshStandardMaterial color="#111" /></Many>
      {[[-0.5, 0.3], [0.8, 0.3], [0, -1]].map(([x, z]) => <mesh key={x} position={[x, 0.36, z]}><cylinderGeometry args={[0.05, 0.035, 0.72, 10]} /><meshStandardMaterial color="#0b0b0e" /></mesh>)}
      <mesh position={[0.15, 0.4, 1.08]}><boxGeometry args={[0.8, 0.12, 0.36]} /><meshStandardMaterial color="#17171c" /></mesh>
      <group position={[0.15, -0.36, 1.06]} rotation={[0, Math.PI, 0]}><Person look={pianist} /></group>
    </group>
  )
}

/** A lit sign on a dark board on the back wall. */
function WallSign({ text, x = 0, y, w }: { text: string; x?: number; y: number; w: number }) {
  return (
    <group position={[x, y, back + 0.04]}>
      <mesh><boxGeometry args={[w, 0.86, 0.08]} /><meshStandardMaterial color="#241a18" roughness={0.6} /></mesh>
      <Neon text={text} at={[0, 0, 0.06]} size={[w - 0.4, 0.6]} color={[3, 1.9, 0.7]} />
    </group>
  )
}

function Plants({ list }: { list: [number, number, number][] }) {
  const r = seeded(77)
  return (
    <>
      <Many at={list.map(([f, x, z]) => ({ position: [x, f * HIGH + 0.36, z] }))}><cylinderGeometry args={[0.32, 0.22, 0.72, 18]} /><meshStandardMaterial color="#efece4" roughness={0.35} /></Many>
      <Many at={list.map(([f, x, z]) => ({ position: [x, f * HIGH + 0.71, z] }))}><cylinderGeometry args={[0.28, 0.28, 0.04, 18]} /><meshStandardMaterial color="#3a2618" roughness={1} /></Many>
      <Many at={list.flatMap(([f, x, z]) => Array.from({ length: 16 }, (_, i) => ({ position: [x, f * HIGH + 0.7 + (i % 4) * 0.08, z], rotation: [0.15 + (i % 4) * 0.24, 0, 0].map((v, k) => (k === 0 ? v * Math.cos(i * 2.4) : k === 2 ? (0.15 + (i % 4) * 0.24) * Math.sin(i * 2.4) : i * 2.4)), scale: 0.85 + r() * 0.5 })))}><primitive object={leaf} attach="geometry" /><meshStandardMaterial color="#3f7a35" roughness={0.8} side={DoubleSide} /></Many>
    </>
  )
}

function Tables({ list }: { list: [number, number, number][] }) {
  const shape = useMemo(() => blocks(list.flatMap(([f, x, z]) => {
    const y = f * HIGH
    const seat = [[0.78, 0], [-0.78, 0], [0, 0.78], [0, -0.78]].flatMap(([a, b]): Block[] => [
      [x + a, y + 0.45, z + b, 0.42, 0.05, 0.42, '#b9824a'], [x + a * 1.24, y + 0.75, z + b * 1.24, a ? 0.04 : 0.42, 0.5, a ? 0.42 : 0.04, '#b9824a'],
      ...[-1, 1].flatMap((i) => [-1, 1].map((k): Block => [x + a + i * 0.17, y + 0.22, z + b + k * 0.17, 0.035, 0.44, 0.035, '#9a9ea5'])),
    ])
    return [[x, y + 0.74, z, 0.86, 0.05, 0.86, '#c99a5e'], [x, y + 0.37, z, 0.09, 0.72, 0.09, '#8d9198'], [x, y + 0.02, z, 0.5, 0.04, 0.5, '#8d9198'],
      [x + 0.18, y + 0.81, z + 0.1, 0.08, 0.1, 0.08, '#ffffff'], [x - 0.2, y + 0.79, z - 0.14, 0.26, 0.03, 0.2, f ? '#c22a24' : '#ffffff'], ...seat] as Block[]
  })), [list])
  return <mesh geometry={shape}>{colored}</mesh>
}

/** Strings of small lights that hang down through the openings. */
function Garlands() {
  const { stars, lines } = useMemo(() => {
    const r = seeded(19), stars: { position: number[]; scale: number }[] = [], points: number[] = []
    for (const [cx, cz, n] of [[3.5, -10.5, 7], [-3.4, -25.4, 6], [3.4, -25.4, 6]]) for (let i = 0; i < n; i++) {
      let x = cx + (r() - 0.5) * 1.8, y = atrium.ceiling - 0.4, z = cz + (r() - 0.5) * 5.4
      points.push(x, y + 0.4, z)
      for (let k = 0; k < 9; k++) {
        points.push(x, y, z, x, y, z)
        for (const a of [0, 2.1, 4.2]) { // little branches with a light on each end
          const bx = x + Math.cos(a + k) * 0.34, by = y + (r() - 0.3) * 0.3, bz = z + Math.sin(a + k) * 0.34
          points.push(bx, by, bz, x, y, z)
          stars.push({ position: [bx, by, bz], scale: 0.7 + r() * 0.7 })
        }
        x += (r() - 0.5) * 0.3; z += (r() - 0.5) * 0.5; y -= 0.95
      }
      points.push(x, y, z)
    }
    return { stars, lines: new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points.length % 6 ? points.slice(0, points.length - 3) : points, 3)) }
  }, [])
  return (
    <>
      <lineSegments geometry={lines}><lineBasicMaterial color="#b9a98c" transparent opacity={0.5} /></lineSegments>
      <Many at={stars}><sphereGeometry args={[0.02, 6, 5]} /><meshBasicMaterial color={[3.4, 2.8, 1.9]} /></Many>
    </>
  )
}

/** The game zone in front of the painted sea, on the top floor. */
function GameZone() {
  const sea = useMemo(seaMural, [])
  const y = TOP * HIGH
  const [hx, hz] = games.hockey
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, 2.3, -0.68]} rotation={[0, Math.PI, 0]}><planeGeometry args={[shop * 2, 4.6]} /><meshBasicMaterial map={sea} color={[0.85, 0.85, 0.85]} /></mesh>
      <group position={[0, 3.75, -0.95]} rotation={[0, Math.PI, 0]}><Neon text="GAME ZONE" at={[0, 0, 0]} size={[5.4, 1]} color={[3.2, 0.8, 2.6]} /></group>
      {/* Air hockey */}
      <group position={[hx, 0, hz]}>
        <mesh position={[0, 0.62, 0]}><boxGeometry args={[2.3, 0.36, 1.2]} /><meshStandardMaterial color="#8e1528" roughness={0.4} /></mesh>
        <mesh position={[0, 0.81, 0]}><boxGeometry args={[2.1, 0.03, 1.02]} /><meshStandardMaterial color="#1f3fae" emissive="#1f3fae" emissiveIntensity={0.7} /></mesh>
        <mesh position={[0, 0.83, 0]}><boxGeometry args={[0.04, 0.01, 1]} /><meshBasicMaterial color="#fff" /></mesh>
        {[-0.95, 0.95].flatMap((x) => [-0.45, 0.45].map((z) => <mesh key={x + ' ' + z} position={[x, 0.22, z]}><boxGeometry args={[0.16, 0.44, 0.16]} /><meshStandardMaterial color="#17171c" /></mesh>))}
        <mesh position={[0.4, 0.84, 0.2]}><cylinderGeometry args={[0.06, 0.06, 0.02, 16]} /><meshBasicMaterial color={[3, 0.5, 0.3]} /></mesh>
        {[-0.75, 0.75].map((x) => <mesh key={x} position={[x, 0.87, 0]}><cylinderGeometry args={[0.05, 0.1, 0.1, 16]} /><meshStandardMaterial color="#e6b13c" /></mesh>)}
      </group>
      {/* Arcade machines */}
      {games.arcades.map((x, i) => (
        <group key={x} position={[x, 0, -1.4]}>
          <mesh position={[0, 0.95, 0.1]}><boxGeometry args={[0.85, 1.9, 0.7]} /><meshStandardMaterial color="#15151d" roughness={0.4} /></mesh>
          <mesh position={[0, 0.92, -0.42]}><boxGeometry args={[0.8, 0.12, 0.4]} /><meshStandardMaterial color={['#e8590c', '#1f3fae', '#8e1528'][i]} /></mesh>
          <mesh position={[0, 1.42, -0.27]} rotation={[0, Math.PI, 0]}><planeGeometry args={[0.7, 0.55]} /><meshBasicMaterial color={([[0.4, 1.6, 2.4], [2.2, 0.5, 1.6], [0.6, 2, 0.8]] as [number, number, number][])[i]} /></mesh>
          <mesh position={[0, 1.98, -0.1]}><boxGeometry args={[0.88, 0.24, 0.5]} /><meshBasicMaterial color={([[2, 0.9, 0.2], [0.4, 1.2, 2.4], [2.2, 0.4, 0.5]] as [number, number, number][])[i]} /></mesh>
        </group>
      ))}
      {/* Bumper cars */}
      {games.cars.map(([x, z], i) => (
        <group key={x} position={[x, 0, z]} rotation={[0, i ? 2.4 : 0.6, 0]}>
          <mesh position={[0, 0.2, 0]} scale={[1, 1, 1.25]}><cylinderGeometry args={[0.72, 0.72, 0.24, 28]} /><meshStandardMaterial color="#1b1b20" roughness={0.9} /></mesh>
          <mesh position={[0, 0.42, 0.1]} scale={[1, 0.62, 1.3]}><sphereGeometry args={[0.6, 22, 14]} /><meshPhysicalMaterial color={i ? '#1f63c9' : '#d6283a'} roughness={0.25} clearcoat={0.9} /></mesh>
          <mesh position={[0, 0.72, -0.25]}><boxGeometry args={[0.62, 0.44, 0.14]} /><meshStandardMaterial color="#17171c" /></mesh>
          <mesh position={[0, 0.82, 0.28]} rotation={[-0.6, 0, 0]}><torusGeometry args={[0.15, 0.025, 8, 20]} /><meshStandardMaterial color="#17171c" /></mesh>
          {[-0.28, 0.28].map((k) => <mesh key={k} position={[k, 0.5, 0.82]}><sphereGeometry args={[0.08, 12, 10]} /><meshBasicMaterial color={[2.6, 2.4, 1.8]} /></mesh>)}
        </group>
      ))}
    </group>
  )
}

/** The dark, shining ceiling with slanted strips of light, and the cinema's own front. */
function Top() {
  const day = useDay()
  const y = atrium.ceiling
  const base = TOP * HIGH
  const front = useMemo(() => blocks([
    [-9, base + 2.35, back, 8.2, 4.7, 0.24, '#16357f'], [9, base + 2.35, back, 8.2, 4.7, 0.24, '#16357f'], [0, base + 4.35, back, 9.9, 0.75, 0.24, '#16357f'],
    [-5.1, base + 2.35, back + 0.12, 0.7, 4.7, 0.5, '#c22a24'], [5.1, base + 2.35, back + 0.12, 0.7, 4.7, 0.5, '#c22a24'], [0, base + 3.72, back + 0.2, 9.6, 0.62, 0.6, '#0d1a45'],
    ...[-4.6, -3.1, -1.6, 1.6, 3.1, 4.6].map((x): Block => [x, base + 1.7, back, 0.1, 3.4, 0.16, '#8d9198']),
  ]), [base])
  return (
    <>
      <mesh position={[0, y, back / 2 - 0.3]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[wall * 2, -back]} /><meshStandardMaterial color="#121319" roughness={0.42} metalness={0.5} /></mesh>
      <Many at={Array.from({ length: 22 }, (_, i) => ({ position: [(i % 2 ? 2.6 : -2.6) + Math.sin(i * 1.9) * 0.7, y - 0.03, -3.4 - Math.floor(i / 2) * 2.8], rotation: [Math.PI / 2, 0, i % 2 ? 0.55 : -0.55] }))}><planeGeometry args={[3.4, 0.42]} /><meshBasicMaterial color={day ? [1.5, 1.75, 1.95] : [1.25, 1.35, 1.6]} /></Many>
      <mesh position={[0, y - 0.5, -10.5]} rotation={[Math.PI / 2, 0, 0]} scale={[1.7, 1, 1]}><torusGeometry args={[1.5, 0.045, 8, 60]} /><meshBasicMaterial color={[1.2, 2.2, 2.6]} /></mesh>
      <mesh position={[0, y - 0.5, -25]} rotation={[Math.PI / 2, 0, 0]} scale={[1.7, 1, 1]}><torusGeometry args={[1.4, 0.045, 8, 60]} /><meshBasicMaterial color={[2.6, 1.9, 0.6]} /></mesh>
      <mesh geometry={front}>{colored}</mesh>
      {sides.flatMap((s) => [2.35, 3.85].map((x) => <mesh key={s * x} position={[s * x, base + 1.7, back]}><boxGeometry args={[1.45, 3.4, 0.04]} /><meshStandardMaterial color="#cfe4f2" transparent opacity={0.16} roughness={0.05} depthWrite={false} /></mesh>))}
      <Neon text="CENTURY MALL CINEMA" at={[0, base + 3.72, back + 0.52]} size={[6.6, 0.56]} color={[3.2, 2, 0.6]} />
      <Neon text="ሲኒማ · 5" at={[0, base + 4.35, back + 0.14]} size={[3, 0.5]} color={[3, 2, 0.6]} />
    </>
  )
}

const people = [
  { x: -7.2, from: 8, to: 28, pace: 1.1, offset: 5, look: { skin: '#8d5a3a', top: '#f5efe4', bottom: '#fff', hair: '#17100e', style: 'bun', dress: true } },
  { x: 7.4, from: 7, to: 30, pace: 1.3, offset: 22, look: { skin: '#6b3f28', top: '#2f6f73', bottom: '#23303f', hair: '#120c0a' } },
  { x: 7, from: 12, to: 27, pace: 1, offset: 9, look: { skin: '#7b4a2f', top: '#7a1f4e', bottom: '#1f1b22', hair: '#17100e', style: 'afro' } },
  { x: -7.6, from: 16, to: 33, pace: 0.9, offset: 14, look: { skin: '#8a5636', top: '#c9a13a', bottom: '#2a2530', hair: '#17100e' } },
] as const

/** Guests on the floor that the visitor is on. */
function Shoppers() {
  const floor = useWorld((s) => s.floor)
  return <group position={[0, floor * HIGH, 0]}>{people.map((p, i) => (
    <group key={i} position={[p.x + (floor % 2) * 0.3, 0, 0]} rotation={[0, Math.PI / 2, 0]}><Passerby z={0} from={p.from} to={p.to} pace={p.pace} offset={p.offset + floor * 11} look={p.look} /></group>
  ))}</group>
}

const LOW = [0, 1], UP = [2, 3, 4]
const lowPlants = plants.filter(([f]) => f < 2), upPlants = plants.filter(([f]) => f > 1)
const cafe = tables.filter(([f]) => f === 0), court = tables.filter(([f]) => f === 3)

/** The five floors between the front door and the cinema. */
export function Atrium({ movies }: { movies: Movie[] }) {
  const outside = useWorld((s) => s.zone === 'street')
  const floor = useWorld((s) => s.floor)
  const sheets = useMemo(() => ({ tiles: creamTiles(), stock: stockSheet(), signs: signSheet() }), [])
  const walls = useMemo(() => {
    const front = (y1: number, y2: number): Block => [0, (y1 + y2) / 2, -0.58, wall * 2, y2 - y1, 0.12, CREAM]
    const end = (y1: number, y2: number): Block => [0, (y1 + y2) / 2, back - 0.1, wall * 2, y2 - y1, 0.2, CREAM]
    const band = (x: number, z: number, w: number, d: number): Block => [x, 0.008, z, w, 0.012, d, '#1c1a1b']
    return [
      blocks([[-8.95, 2.3, -0.58, 8.1, 4.6, 0.12, CREAM], [8.95, 2.3, -0.58, 8.1, 4.6, 0.12, CREAM], front(4.4, 6.8), end(0, 6.8),
        band(-4.4, -18, 0.3, 34), band(4.4, -18, 0.3, 34), band(0, -5.3, 17.8, 0.3), band(0, -16.9, 17.8, 0.3), band(0, -29.4, 17.8, 0.3)]),
      blocks([front(6.8, atrium.ceiling), end(6.8, TOP * HIGH), [0, 3 * HIGH + 0.75, back + 0.03, 18, 1.5, 0.06, '#c2601f'], [0, HIGH + 0.6, back + 0.03, 18, 1.2, 0.06, '#7a5a6a'], [0, 2 * HIGH + 0.6, back + 0.03, 18, 1.2, 0.06, '#2f6f73']]),
    ]
  }, [])
  return (
    <group>
      <Part list={LOW} sheets={sheets} />
      <mesh geometry={walls[0]}>{colored}</mesh>
      <Plants list={lowPlants} />
      <Tables list={cafe} />
      <Tree />
      <Piano />
      <WallSign text="LIVE PIANO · SATURDAY 1 PM" x={-3.4} y={2.2} w={6.2} />
      <WallSign text="ቡና · COFFEE" x={5.4} y={2.2} w={3.4} />
      {stands.map(([x, z], i) => (
        <group key={x}>
          <mesh position={[x, 0.42, z - 0.1]}><boxGeometry args={[0.16, 0.84, 0.1]} /><meshStandardMaterial color="#17171c" /></mesh>
          <mesh position={[x, 0.03, z - 0.1]}><boxGeometry args={[1.3, 0.06, 0.6]} /><meshStandardMaterial color="#17171c" /></mesh>
          <PosterFrame movie={movies[i]} at={[x, 2, z]} stand={[x * 0.9, z + 1.5]} />
        </group>
      ))}
      <Lifts />
      <group visible={!outside}>
        <Part list={UP} sheets={sheets} />
        <mesh geometry={walls[1]}>{colored}</mesh>
        <Plants list={upPlants} />
        <Tables list={court} />
        <Garlands />
        <GameZone />
        <Top />
        <WallSign text="FASHION · ፋሽን" y={HIGH * 2 - 1.2} w={5} />
        <WallSign text="SHOES AND GIFTS · ስጦታ" y={HIGH * 3 - 1.2} w={6.4} />
        <WallSign text="FOOD COURT · ምግብ" y={HIGH * 4 - 1.2} w={6} />
      </group>
      <Shoppers />
      <Ring position={[spots.lift[0], floor * HIGH + 0.03, spots.lift[1]]} radius={0.55} />
      <Hotspot at={[shaft.car, floor * HIGH + 2.25, shaft.front + 0.4]} zone="mall" onClick={openLift}>Lift</Hotspot>
      <Hotspot at={[0, TOP * HIGH + 2.4, back + 0.4]} zone="mall" floor={TOP} onClick={() => walkTo(spots.entrance)}>Enter the cinema</Hotspot>
    </group>
  )
}
