import { Html, RoundedBox } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CanvasTexture, Color, DoubleSide, ExtrudeGeometry, Object3D, Shape, SRGBColorSpace, type Group, type InstancedMesh, type Texture } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Movie, SeatNow } from '../api'
import { when } from '../format'
import { walkHere } from './City'
import { Many } from './Many'
import { Person, Ring } from './People'
import { arrange, seating, type Seating } from './seating'
import { mySeat, openDesk, openUsher, seatTap, set, sit, useWorld, viewZone, walkTo, type Zone } from './state'
import { fit, paintMovies, posterTexture, showtimesTexture, slate, textTexture } from './textures'

export const GOLD = <meshStandardMaterial color="#d39a35" metalness={0.75} roughness={0.32} />
type V3 = [number, number, number]

export function Box({ at, size, color, rough = 0.85, shadow = true }: { at: V3; size: V3; color: string; rough?: number; shadow?: boolean }) {
  return <mesh position={at} castShadow={shadow} receiveShadow><boxGeometry args={size} /><meshStandardMaterial color={color} roughness={rough} /></mesh>
}

/** Colours above 1 glow in the full picture. Without the glow they would turn white. */
export function Neon({ text, at, size, color, turn = 0 }: { text: string; at: V3; size: [number, number]; color: V3; turn?: number }) {
  const map = useMemo(() => textTexture(text, 1024, Math.round((1024 * size[1]) / size[0])), [text, size[0], size[1]])
  const high = useWorld((s) => s.high)
  const shown = high ? color : (color.map((v) => v / Math.max(...color)) as V3)
  return <mesh position={at} rotation={[0, turn, 0]}><planeGeometry args={size} /><meshBasicMaterial map={map} color={shown} toneMapped={false} transparent depthWrite={false} side={DoubleSide} /></mesh>
}

/** A real button that floats in the scene, so it also works with a keyboard. */
export function Hotspot({ at, zone, floor, children, onClick }: { at: V3; zone: Zone; floor?: number; children: ReactNode; onClick: () => void }) {
  const show = useWorld((s) => s.zone === zone && (floor === undefined || s.floor === floor) && s.phase === 'walk' && !s.panel && !s.above)
  if (!show) return null
  return <Html position={at} center zIndexRange={[4, 0]}><button className="hotspot" onClick={onClick}>{children}</button></Html>
}

export function PosterFrame({ movie, at, turn = 0, stand }: { movie?: Movie; at: V3; turn?: number; stand?: [number, number] }) {
  const map = useMemo(() => (movie ? posterTexture(movie) : null), [movie])
  useEffect(() => () => map?.dispose(), [map])
  const frame = useRef<Group>(null)
  const hover = useRef(false)
  useFrame((_, dt) => { const s = frame.current!.scale; s.setScalar(s.x + ((hover.current ? 1.05 : 1) - s.x) * Math.min(1, dt * 9)) })
  if (!movie) return <group ref={frame} />
  const open = () => { if (stand && !useWorld.getState().panel && !useWorld.getState().above) walkTo(stand, () => set({ panel: { kind: 'movie', id: movie.id } })) }
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <group ref={frame} onClick={(e) => { e.stopPropagation(); if (e.delta < 8) open() }}
        onPointerOver={() => { hover.current = true; document.body.style.cursor = 'pointer' }} onPointerOut={() => { hover.current = false; document.body.style.cursor = '' }}>
        <mesh castShadow><boxGeometry args={[1.86, 2.7, 0.12]} />{GOLD}</mesh>
        <mesh position={[0, 0, 0.07]}><planeGeometry args={[1.68, 2.52]} /><meshBasicMaterial map={map} color={[1.15, 1.15, 1.15]} /></mesh>
      </group>
    </group>
  )
}

// ---------- The lobby ----------

function Room({ z1, z2, height, wall, ceiling }: { z1: number; z2: number; height: number; wall: string; ceiling: string }) {
  const middle = (z1 + z2) / 2, length = z1 - z2
  return (
    <>
      {[-1, 1].map((s) => <group key={s}>
        <Box at={[s * 11.2, height / 2, middle]} size={[0.4, height, length]} color={wall} shadow={false} />
        <mesh position={[s * 10.97, 1.1, middle]}><boxGeometry args={[0.07, 0.08, length]} />{GOLD}</mesh>
        <mesh position={[s * 10.94, height - 0.3, middle]}><boxGeometry args={[0.1, 0.16, length]} /><meshBasicMaterial color={[1.7, 0.95, 0.35]} /></mesh>
      </group>)}
      <mesh position={[0, height, middle]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[22.6, length]} /><meshStandardMaterial color={ceiling} roughness={0.9} /></mesh>
    </>
  )
}

/** A lamp made of film reels. */
function ReelLamp({ at }: { at: V3 }) {
  const ref = useRef<Group>(null)
  useFrame((_, dt) => { ref.current!.rotation.y += dt * 0.22 })
  return (
    <group position={at}>
      <mesh position={[0, 0.7, 0]}><cylinderGeometry args={[0.03, 0.03, 1.4, 8]} />{GOLD}</mesh>
      <group ref={ref}>
        {[[1.5, 0], [0.95, -0.42]].map(([r, y]) => <group key={r} position={[0, y, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r, 0.06, 10, 44]} />{GOLD}</mesh>
          {Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return (
            <group key={i}>
              <mesh position={[Math.cos(a) * r * 0.5, 0, Math.sin(a) * r * 0.5]} rotation={[0, -a, 0]}><boxGeometry args={[r, 0.04, 0.07]} />{GOLD}</mesh>
              <mesh position={[Math.cos(a) * r, -0.12, Math.sin(a) * r]}><sphereGeometry args={[0.11, 12, 10]} /><meshBasicMaterial color={[4, 2.7, 1.2]} /></mesh>
            </group>) })}
        </group>)}
      </group>
    </group>
  )
}

function Popcorn() {
  const pieces = useMemo(() => Array.from({ length: 130 }, () => [(Math.random() - 0.5) * 1.15, Math.random() ** 2 * 0.5, (Math.random() - 0.5) * 0.8] as V3), [])
  return (
    <group position={[-8.9, 0, -7.6]} rotation={[0, 0.5, 0]}>
      <Box at={[0, 0.55, 0]} size={[3.5, 1.1, 1.3]} color="#7d1428" />
      <mesh position={[0, 1.13, 0]}><boxGeometry args={[3.7, 0.09, 1.5]} />{GOLD}</mesh>
      <group position={[-0.6, 1.2, 0]}>
        <Box at={[0, 0.1, 0]} size={[1.5, 0.2, 1.05]} color="#b3202c" />
        <mesh position={[0, 0.85, 0]}><boxGeometry args={[1.42, 1.3, 1]} /><meshPhysicalMaterial color="#fff3d0" transparent opacity={0.18} roughness={0.04} depthWrite={false} /></mesh>
        <Box at={[0, 1.6, 0]} size={[1.6, 0.26, 1.12]} color="#b3202c" />
        <Neon text="POPCORN" at={[0, 1.6, 0.575]} size={[1.35, 0.24]} color={[3, 2.2, 0.9]} />
        <Many at={pieces.map((p, i) => ({ position: [p[0], p[1] + 0.25, p[2]], rotation: [i, i * 2, 0] }))}><icosahedronGeometry args={[0.062, 0]} /><meshStandardMaterial color="#ffefb8" emissive="#c98a1c" emissiveIntensity={0.35} flatShading /></Many>
      </group>
      {[0.65, 1.05, 1.45].map((x) => <group key={x} position={[x, 1.18, 0.1]}>
        <mesh castShadow position={[0, 0.17, 0]}><cylinderGeometry args={[0.14, 0.1, 0.34, 16]} /><meshStandardMaterial color="#d6283a" /></mesh>
        <mesh position={[0, 0.36, 0]} scale={[1, 0.6, 1]}><icosahedronGeometry args={[0.14, 1]} /><meshStandardMaterial color="#ffe9a8" flatShading /></mesh>
      </group>)}
    </group>
  )
}

function Curtain({ at, width, height }: { at: V3; width: number; height: number }) {
  const folds = Math.round(width / 0.24)
  return (
    <Many position={at} castShadow at={Array.from({ length: folds }, (_, i) => ({ position: [(i + 0.5) * (width / folds) - width / 2, height / 2, (i % 2) * 0.07] }))}><cylinderGeometry args={[0.15, 0.17, height, 10]} /><meshStandardMaterial color="#8e1528" roughness={0.75} /></Many>
  )
}

/** Red columns, a yellow soffit and small lights in a blue ceiling. */
function LobbyShell() {
  const lights = [-8.6, -4.6, 4.6, 8.6].flatMap((x) => [-2.4, -5.8, -9.2, -12.6, -15.8].map((z) => [x, z]))
  return (
    <>
      {/* The inside of the front wall */}
      {[-1, 1].map((s) => <Box key={s} at={[s * 8.1, 3, -0.5]} size={[6.4, 6, 0.16]} color="#d9c08e" shadow={false} />)}
      <Box at={[0, 5.1, -0.5]} size={[9.8, 1.8, 0.16]} color="#d8481f" shadow={false} />
      {[[-10.4, -2.2], [10.4, -2.2], [-10.4, -11.5], [10.4, -8.3]].map(([x, z]) => <Box key={x + ' ' + z} at={[x, 3, z]} size={[1.1, 6, 1.1]} color="#c22a24" rough={0.5} />)}
      <Box at={[0, 5.65, -13.4]} size={[8.6, 0.7, 3.6]} color="#b98d2a" shadow={false} />
      <mesh position={[0, 5.29, -11.58]}><boxGeometry args={[8.6, 0.05, 0.05]} /><meshBasicMaterial color={[3, 2.1, 0.8]} /></mesh>
      <Many at={lights.map(([x, z]) => ({ position: [x, 5.98, z], rotation: [Math.PI / 2, 0, 0] }))}><circleGeometry args={[0.13, 14]} /><meshBasicMaterial color={[4, 3.6, 3]} /></Many>
      {/* A glass balustrade with a gold panel */}
      <group position={[10.1, 0, -5.2]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, 0.55, 0]}><boxGeometry args={[3.6, 1.05, 0.04]} /><meshPhysicalMaterial color="#cfe4f2" transparent opacity={0.22} roughness={0.05} depthWrite={false} /></mesh>
        <mesh position={[0, 1.1, 0]}><boxGeometry args={[3.7, 0.06, 0.08]} />{GOLD}</mesh>
      </group>
    </>
  )
}

/** The digital showtimes board. It shows the real movies, and a click leads to the desk. */
function Kiosk({ board }: { board: Texture }) {
  return (
    <group position={[-4.7, 0, -4.4]} rotation={[0, 0.28, 0]} onClick={(e) => { e.stopPropagation(); if (e.delta < 8) openDesk() }}
      onPointerOver={() => { document.body.style.cursor = 'pointer' }} onPointerOut={() => { document.body.style.cursor = '' }}>
      <Box at={[0, 1.35, 0]} size={[1.42, 2.7, 0.2]} color="#121216" rough={0.35} />
      <Box at={[0, 0.04, 0]} size={[1.6, 0.08, 0.7]} color="#121216" />
      {[0, Math.PI].map((turn) => <group key={turn} rotation={[0, turn, 0]}><mesh position={[0, 1.45, 0.105]}><planeGeometry args={[1.26, 2.24]} /><meshBasicMaterial map={board} color={[1.1, 1.1, 1.1]} /></mesh></group>)}
    </group>
  )
}

/** The curved yellow bench. */
function Bench() {
  const shape = useMemo(() => {
    const s = new Shape()
    s.moveTo(-1.5, 0.05)
    s.bezierCurveTo(-0.9, 0, 0.9, 0, 1.3, 0.25)
    s.bezierCurveTo(1.75, 0.6, 1.5, 1.05, 1.15, 1.15)
    s.bezierCurveTo(1.25, 0.75, 1, 0.52, 0.5, 0.5)
    s.bezierCurveTo(-0.2, 0.46, -1, 0.62, -1.5, 0.52)
    s.closePath()
    return new ExtrudeGeometry(s, { depth: 0.9, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 20 })
  }, [])
  return <mesh geometry={shape} position={[8.1, 0.06, -4.1]} rotation={[0, 0.9, 0]} castShadow receiveShadow><meshPhysicalMaterial color="#f0b21c" roughness={0.3} clearcoat={0.6} /></mesh>
}

const selam = { skin: '#8a5636', top: '#fbf7ee', bottom: '#fff', hair: '#17100e', style: 'bun', dress: true } as const
const abel = { skin: '#6f432b', top: '#8e1528', bottom: '#1c1719', hair: '#120c0a', style: 'short' } as const

export function Lobby({ movies, live, hall }: { movies: Movie[]; live: Movie[]; hall: string }) {
  const floor = useMemo(() => slate(5, 4), [])
  const board = useMemo(() => showtimesTexture(live), [live])
  useEffect(() => () => board.dispose(), [board])
  const open = useWorld((s) => s.hallOpen)
  const wall = '#d9c08e'
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, -9]} receiveShadow onClick={walkHere}><planeGeometry args={[22.6, 18]} /><meshStandardMaterial map={floor} roughness={0.3} metalness={0.25} /></mesh>
      <Room z1={0} z2={-18} height={6} wall={wall} ceiling="#16357f" />
      <LobbyShell />
      <Kiosk board={board} />
      {/* The back wall, with an opening into the hall */}
      <Box at={[-2.75, 3, -18]} size={[16.7, 6, 0.4]} color={wall} shadow={false} />
      <Box at={[9.3, 3, -18]} size={[3.4, 6, 0.4]} color={wall} shadow={false} />
      <Box at={[6.6, 4.8, -18]} size={[2.1, 2.4, 0.4]} color={wall} shadow={false} />
      <ReelLamp at={[0, 4.9, -6]} />

      {/* Reception */}
      <RoundedBox args={[6.6, 1.1, 1.1]} radius={0.12} position={[0, 0.55, -11.5]} castShadow receiveShadow onClick={(e) => { e.stopPropagation(); if (e.delta < 8) openDesk() }}><meshStandardMaterial color="#3b1a14" roughness={0.45} /></RoundedBox>
      <mesh position={[0, 1.13, -11.5]} receiveShadow><boxGeometry args={[6.9, 0.08, 1.35]} />{GOLD}</mesh>
      {Array.from({ length: 13 }, (_, i) => <mesh key={i} position={[-3 + i * 0.5, 0.55, -10.93]}><boxGeometry args={[0.05, 0.9, 0.04]} />{GOLD}</mesh>)}
      <mesh position={[0, 0.06, -10.92]}><boxGeometry args={[6.5, 0.05, 0.05]} /><meshBasicMaterial color={[3, 1.7, 0.4]} /></mesh>
      <Box at={[1.7, 1.5, -11.6]} size={[0.75, 0.5, 0.05]} color="#17120f" rough={0.3} />
      <Box at={[1.7, 1.21, -11.6]} size={[0.1, 0.12, 0.1]} color="#17120f" />
      <group position={[-2.2, 1.17, -11.4]}>
        <mesh castShadow position={[0, 0.16, 0]}><cylinderGeometry args={[0.12, 0.08, 0.32, 14]} /><meshStandardMaterial color="#1f4f46" roughness={0.4} /></mesh>
        {[0, 1, 2, 3, 4].map((i) => <mesh key={i} position={[Math.cos(i * 1.3) * 0.13, 0.46 + (i % 2) * 0.08, Math.sin(i * 1.3) * 0.13]}><icosahedronGeometry args={[0.1, 1]} /><meshStandardMaterial color="#ffd042" flatShading emissive="#a86a00" emissiveIntensity={0.3} /></mesh>)}
      </group>
      <Box at={[0, 2.6, -14.95]} size={[7.2, 5.2, 0.3]} color="#13275e" />
      <Neon text="CENTURY MALL" at={[0, 3.75, -14.77]} size={[4.4, 0.95]} color={[3.6, 1.9, 0.35]} />
      <Neon text="እንኳን ደህና መጡ" at={[0, 2.9, -14.77]} size={[3.2, 0.5]} color={[1.9, 1.7, 1.4]} />
      <group position={[0, 0, -12.7]}><Person look={selam} gesture="wave" onClick={(e) => { e.stopPropagation(); if (e.delta < 8) openDesk() }} /></group>
      <Ring position={[0, 0.03, -9.6]} radius={0.62} />
      <Hotspot at={[0, 2.25, -12.7]} zone="lobby" onClick={openDesk}>Talk to Selam at reception</Hotspot>

      <Hotspot at={[0, 2.2, -0.8]} zone="lobby" onClick={() => walkTo([0, -33])}>Back to the mall</Hotspot>
      <Popcorn />
      <Bench />

      <PosterFrame movie={movies[0]} at={[-9.2, 2.2, -17.7]} stand={[-9.2, -51.7]} />
      <PosterFrame movie={movies[1]} at={[-6.6, 2.2, -17.7]} stand={[-6.6, -51.7]} />
      <PosterFrame movie={movies[2]} at={[9.4, 2.2, -17.7]} stand={[9.4, -51.7]} />
      <PosterFrame movie={movies[3]} at={[10.85, 2.2, -13.6]} turn={-Math.PI / 2} stand={[8.9, -49.6]} />
      <PosterFrame movie={movies[4]} at={[10.85, 2.2, -10]} turn={-Math.PI / 2} stand={[8.9, -46]} />
      <PosterFrame movie={movies[5]} at={[-10.85, 2.2, -13.2]} turn={Math.PI / 2} stand={[-8.9, -49.2]} />

      {/* The way into the hall */}
      <mesh position={[6.5, 3.62, -17.75]}><boxGeometry args={[2.3, 0.14, 0.2]} />{GOLD}</mesh>
      {[5.45, 7.55].map((x) => <mesh key={x} position={[x, 1.8, -17.75]}><boxGeometry args={[0.14, 3.6, 0.2]} />{GOLD}</mesh>)}
      <Box at={[6.5, 4.15, -17.82]} size={[2.3, 0.8, 0.1]} color="#13275e" shadow={false} />
      <Neon text={hall.toUpperCase()} at={[6.5, 4.15, -17.72]} size={[2, 0.62]} color={[3.6, 1.9, 0.35]} />
      {open ? <><Curtain at={[5.72, 0, -18]} width={0.45} height={3.5} /><Curtain at={[7.28, 0, -18]} width={0.45} height={3.5} /></> : <Curtain at={[6.5, 0, -18]} width={2} height={3.5} />}
      <group position={[4.6, 0, -16.8]} rotation={[0, 0.3, 0]}><Person look={abel} onClick={(e) => { e.stopPropagation(); if (e.delta < 8) openUsher() }} /></group>
      <Ring position={[5.4, 0.03, -15.6]} radius={0.5} />
      <Hotspot at={[5.6, 2.75, -16.8]} zone="lobby" onClick={openUsher}>Go to the hall</Hotspot>
    </group>
  )
}

// ---------- The hall ----------

const cushion = new RoundedBoxGeometry(1.04, 0.32, 0.88, 3, 0.12)
const back = new RoundedBoxGeometry(1.04, 1.12, 0.27, 4, 0.13)
const rest = new RoundedBoxGeometry(0.17, 0.62, 0.82, 2, 0.06)

function Screen({ movies }: { movies: Movie[] }) {
  const now = useWorld((s) => s.show)
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 512
    const t = new CanvasTexture(canvas)
    t.colorSpace = SRGBColorSpace
    return t
  }, [])
  // The movie of this showing comes first, then the others.
  const slides = useMemo(() => {
    const list = movies.filter((m) => m.showtimes.length).map((m) => ({ m, show: m.showtimes.find((s) => s.id === now) }))
      .sort((a, b) => Number(!!b.show) - Number(!!a.show)).slice(0, 6)
    return list.map(({ m, show }) => paintMovies(1120, 560, [m], (c, art) => {
      art(m, 1120, 560)
      const g = c.createLinearGradient(0, 290, 0, 560)
      g.addColorStop(0, 'transparent')
      g.addColorStop(1, 'rgba(0,0,0,.88)')
      c.fillStyle = g
      c.fillRect(0, 290, 1120, 270)
      c.textAlign = 'center'
      c.fillStyle = '#fff'
      fit(c, m.title, 560, 440, 920, 62)
      c.fillStyle = '#f7a516'
      fit(c, when((show ?? m.showtimes[0]).starts_at), 560, 492, 920, 34)
    }).image as HTMLCanvasElement)
  }, [movies, now])
  const last = useRef(0)
  const booked = useMemo(() => movies.some((m) => m.showtimes.some((s) => s.id === now)), [movies, now])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (viewZone() !== 'hall' || t - last.current < 1 / 20) return
    last.current = t
    const c = texture.image.getContext('2d')!
    const LONG = 6
    // Somebody booking or holding a ticket sees that movie. Otherwise all of them take turns.
    const { panel, mine } = useWorld.getState()
    const still = booked && (panel?.kind === 'seats' || panel?.kind === 'order' || mine.length > 0)
    const turn = t / LONG, i = still ? 0 : Math.floor(turn), part = still ? (1 - Math.cos(t / 5)) * 0.4 : turn - i
    if (!slides.length) { c.fillStyle = '#f3e3c0'; c.fillRect(0, 0, 1024, 512) } else {
      c.drawImage(slides[i % slides.length], -90 * part, -44 * part)
      if (part > 0.88) { c.globalAlpha = (part - 0.88) / 0.12; c.drawImage(slides[(i + 1) % slides.length], 0, 0); c.globalAlpha = 1 }
    }
    texture.needsUpdate = true
  })
  return <mesh position={[0, 4.3, -41.3]}><planeGeometry args={[15, 6.6]} /><meshBasicMaterial map={texture} color={[1.35, 1.35, 1.35]} /></mesh>
}

const paint3D: Record<SeatNow['state'], Color> = {
  free: new Color('#3a56d6'), taken: new Color('#2a1c22'), mine: new Color('#22c065'), reserved: new Color('#2a1c22'), sold: new Color('#2a1c22'), in: new Color('#2a1c22'),
}
const VIP = new Color('#c98a1a'), CHOSEN = new Color(2.6, 1.55, 0.25), HOVER = new Color('#8fa2ff')

/** The real seats of the showing. While somebody chooses, a tap on a free seat takes it. */
function Seats({ seats, plan }: { seats: SeatNow[]; plan: Seating }) {
  const parts = useRef<(InstancedMesh | null)[]>([])
  const chosen = useWorld((s) => s.chosen)
  const choosing = useWorld((s) => s.panel?.kind === 'seats')
  const [over, setOver] = useState<number | null>(null)
  const { gl } = useThree()
  useLayoutEffect(() => {
    const [w, h, d] = plan.size
    const o = new Object3D()
    seats.forEach((s, i) => {
      const { x, z } = plan.spots.get(s.id)!
      const put = (part: number, n: number, dx: number, y: number, dz: number, tilt = 0) => {
        o.position.set(x + dx * w, y * h, z + dz * d)
        o.rotation.set(tilt, 0, 0)
        o.scale.set(w, h, d)
        o.updateMatrix()
        parts.current[part]!.setMatrixAt(n, o.matrix)
      }
      put(0, i, 0, 0.48, 0)
      put(1, i, 0, 0.98, 0.48, 0.14)
      put(2, i * 2, -0.6, 0.42, 0)
      put(2, i * 2 + 1, 0.6, 0.42, 0)
    })
    for (const p of parts.current) { p!.instanceMatrix.needsUpdate = true; p!.computeBoundingSphere() }
  }, [seats, plan])
  useLayoutEffect(() => {
    seats.forEach((s, i) => {
      const color = chosen.includes(s.id) && s.state === 'free' ? CHOSEN : s.id === over && choosing && s.state === 'free' ? HOVER : s.state === 'free' && s.vip ? VIP : paint3D[s.state]
      parts.current[0]!.setColorAt(i, color)
      parts.current[1]!.setColorAt(i, color)
    })
    for (const p of parts.current.slice(0, 2)) p!.instanceColor!.needsUpdate = true
    // The shadows of a still hall do not have to be drawn again for a new colour.
    gl.shadowMap.needsUpdate = true
  }, [seats, chosen, over, choosing, gl])
  useEffect(() => { document.body.style.cursor = choosing && over !== null ? 'pointer' : '' }, [choosing, over])
  const touch = {
    onClick: (e: ThreeEvent<MouseEvent>) => { if (!choosing) return; e.stopPropagation(); if (e.delta < 8) seatTap.pick?.(seats[e.instanceId!].id) },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => { if (!choosing) return; e.stopPropagation(); const s = seats[e.instanceId!]; setOver(s.state === 'free' ? s.id : null) },
    onPointerOut: () => setOver(null),
  }
  return (
    <>
      {[cushion, back].map((shape, part) => (
        <instancedMesh key={part} ref={(m) => { parts.current[part] = m }} args={[shape, undefined, seats.length]} castShadow dispose={null} {...touch}><meshStandardMaterial roughness={0.75} /></instancedMesh>))}
      <instancedMesh ref={(m) => { parts.current[2] = m }} args={[rest, undefined, seats.length * 2]} dispose={null}><meshStandardMaterial color="#1b1012" /></instancedMesh>
    </>
  )
}

export function Hall({ movies, seats }: { movies: Movie[]; seats: SeatNow[] }) {
  const plan = useMemo(() => arrange(seats), [seats])
  useLayoutEffect(() => { seating.now = plan }, [plan])
  const mine = useWorld((s) => s.mine)
  const own = seats.find((s) => s.id === mine[0])
  const { x: sx, z: sz } = useMemo(() => mySeat(plan), [plan, mine])
  const length = plan.back - plan.front + 3
  const lamps = plan.aisles.flatMap(({ x, w }) => Array.from({ length: 7 }, (_, i) => [-1, 1].map((s) => ({ position: [x + s * (w / 2 - 0.05), 0.04, plan.front + (i / 6) * (plan.back - plan.front)] }))).flat())
  const blocks = useMemo(() => Array.from({ length: 2 * 15 * 8 }, (_, i) => {
    const side = i % 2 ? 1 : -1, n = Math.floor(i / 2), row = n % 8, column = Math.floor(n / 8)
    return { position: [side * (11.05 - ((n * 7 + row * 3) % 5) * 0.09), 0.5 + row * 1.02, -19 - column * 1.6 - (row % 2) * 0.8] }
  }), [])
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, -30]} receiveShadow onClick={walkHere}><planeGeometry args={[22.6, 24]} /><meshStandardMaterial color="#20222e" roughness={1} /></mesh>
      {/* The red walkways, where the plan has them */}
      {plan.aisles.map(({ x, w }) => <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.02, (plan.front + plan.back) / 2]} receiveShadow onClick={walkHere}><planeGeometry args={[w, length]} /><meshStandardMaterial color="#8e2424" roughness={1} /></mesh>)}
      <Room z1={-18} z2={-42} height={9} wall="#1c2a66" ceiling="#0b0d18" />
      {/* Walls of blue blocks, which keep the sound soft */}
      <Many at={blocks}><boxGeometry args={[0.4, 1, 1.58]} /><meshStandardMaterial color="#4257b8" emissive="#1c2f8a" emissiveIntensity={0.35} roughness={0.95} /></Many>
      <Box at={[0, 4.5, -42]} size={[22.6, 9, 0.4]} color="#0b0d18" shadow={false} />
      <Box at={[0, 7.5, -18.25]} size={[22.6, 3, 0.1]} color="#1c2a66" shadow={false} />
      <Screen movies={movies} />
      {[-1, 1].map((s) => <Box key={s} at={[s * 9.4, 4.5, -41.2]} size={[3.4, 9, 0.6]} color="#101a44" shadow={false} />)}
      <Box at={[0, 0.3, -40.4]} size={[20, 0.6, 1.6]} color="#25100f" />
      {seats.length > 0 && <Seats key={seats.length} seats={seats} plan={plan} />}
      {lamps.length > 0 && <Many at={lamps}><boxGeometry args={[0.07, 0.04, 0.5]} /><meshBasicMaterial color={[3, 1.7, 0.4]} /></Many>}
      <Hotspot at={[sx, 1.95, sz]} zone="hall" onClick={sit}>{own ? `Sit in ${own.row}${own.number}` : 'Take a seat'}</Hotspot>
      <Hotspot at={[6.5, 2.2, -19.5]} zone="hall" onClick={() => walkTo([6.5, -51.5])}>Back to the lobby</Hotspot>
    </group>
  )
}
