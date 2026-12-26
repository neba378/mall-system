import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { DoubleSide, ExtrudeGeometry, Shape } from 'three'
import type { Movie } from '../api'
import { mall, landmarks } from './buildings'
import { Box, GOLD, Hotspot, Neon, PosterFrame } from './Cinema'
import { walkHere } from './City'
import { GlassBlock } from './Landmarks'
import { Many } from './Many'
import { spots, useDay, useWorld, walkTo } from './state'
import { cladding, glassTextures, shopFloor, signTexture, swooshTexture, tickerTexture } from './textures'

const WHITE = '#dfe4ea'
const { block, roof } = mall
const span = (from: number, to: number, step: number) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)

/** Close dark slats, the skin of the real mall. */
function Slats({ x, w, y1, y2, z }: { x: number; w: number; y1: number; y2: number; z: number }) {
  return <Many at={span(y1, y2, 0.26).map((y) => ({ position: [x, y, z], rotation: [0.35, 0, 0] }))}><boxGeometry args={[w, 0.1, 0.2]} /><meshStandardMaterial color="#3a3a42" roughness={0.45} metalness={0.5} /></Many>
}

/** White panelled wing: a floor of shops, then bands of glass between white bands. */
function Wing({ from, to, seed }: { from: number; to: number; seed: number }) {
  const day = useDay()
  const w = to - from, x = (from + to) / 2
  const floors = useMemo(() => [0, 1, 2].map((i) => shopFloor(seed + i * 2, w / (i ? 22 : 26))), [seed, w])
  const small = useMemo(() => glassTextures('#28384f', '#dfe4ea', 0.35, '255,220,170'), [])
  const piers = span(from + 0.3, to - 0.3, (w - 0.6) / Math.round(w / 6.4))
  return (
    <group>
      {/* What is behind the glass, floor by floor */}
      {[[0, 4.3], [5.3, 3.1], [9.4, 3.1]].map(([y, h], i) => <mesh key={y} position={[x, y + h / 2, 0.04]}><planeGeometry args={[w, h]} /><meshBasicMaterial map={floors[i]} color={day ? (i ? [0.3, 0.35, 0.42] : [0.55, 0.55, 0.56]) : i ? [0.62, 0.6, 0.62] : [1.05, 0.98, 0.9]} /></mesh>)}
      <GlassBlock box={{ x, z: -0.1, w, d: 0.4, h: 15.4 }} from={13.4} glass={small} pane={[1.6, 2]} />
      {/* The white bands and piers */}
      {[[4.8, 1, 0.75], [8.9, 1, 0.55], [13, 0.9, 0.55], [16, 1.2, 0.55]].map(([y, h, d]) => <Box key={y} at={[x, y, d / 2 - 0.1]} size={[w, h, d]} color={WHITE} rough={0.5} />)}
      <Many castShadow at={piers.map((k) => ({ position: [k, 8, 0.2] }))}><boxGeometry args={[0.55, 16, 0.5]} /><meshStandardMaterial color={WHITE} roughness={0.5} /></Many>
      <Many at={span(from + 1.6, to - 1.6, 1.6).map((k) => ({ position: [k, 6.8, 0.12] }))}><boxGeometry args={[0.07, 13.4, 0.1]} /><meshStandardMaterial color="#4a525f" metalness={0.5} roughness={0.4} /></Many>
      {/* Railings in front of the upper floors */}
      <Many at={[6.2, 10.3].map((y) => ({ position: [x, y, 0.36] }))}><boxGeometry args={[w, 0.06, 0.06]} /><meshStandardMaterial color="#c6ccd4" metalness={0.8} roughness={0.3} /></Many>
    </group>
  )
}

/** The white crest that rises behind the west wing and curves down again. */
function Crest() {
  const map = useMemo(cladding, [])
  const shape = useMemo(() => {
    const s = new Shape()
    s.moveTo(-6, 16)
    s.lineTo(-6, 18.2)
    s.bezierCurveTo(6, 19.2, 15, 23.2, 25, 23)
    s.bezierCurveTo(33, 22.8, 38, 20, 41.6, 18.4)
    s.lineTo(41.6, 16)
    s.closePath()
    return new ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: false, curveSegments: 24 })
  }, [])
  return (
    <>
      <mesh geometry={shape} position={[0, 0, -5]} castShadow receiveShadow><meshStandardMaterial map={map} roughness={0.5} /></mesh>
      <Many at={span(8, 38, 2.5).map((x) => ({ position: [x, 19.4, -8.4], rotation: [-0.85, 0, 0] }))}><boxGeometry args={[0.16, 6, 0.16]} /><meshStandardMaterial color="#b9c0ca" /></Many>
    </>
  )
}

const shops: [number, string, string, string, string][] = [
  [-13.4, 'ፒዛ PIZZA', 'Restaurant', '#b3202c', '#ffffff'],
  [-20.6, 'ቡና BUNA', 'Coffee house', '#4b2413', '#ffd9a0'],
  [-28.4, 'መጫወቻ', 'Toys', '#e0a010', '#2a1300'],
  [13.4, 'ፋሽን', 'Fashion', '#15151c', '#f3e9ff'],
  [20.8, 'ፋርማሲ', 'Pharmacy', '#0d6b45', '#eafff3'],
  [28.4, 'መጻሕፍት', 'Books', '#1d3b78', '#e6eeff'],
]
function ShopSign({ shop: [x, top, bottom, back, ink] }: { shop: (typeof shops)[0] }) {
  const map = useMemo(() => signTexture(top, bottom, back, ink), [top, bottom, back, ink])
  return <mesh position={[x, 3.72, 0.34]}><boxGeometry args={[3.5, 1.1, 0.16]} /><meshBasicMaterial map={map} color={[1.2, 1.2, 1.2]} /></mesh>
}

function Ticker({ movies }: { movies: Movie[] }) {
  const map = useMemo(() => tickerTexture(['CENTURY MALL CINEMA', ...movies.slice(0, 3).map((e) => e.title.toUpperCase()), 'እንኳን ደህና መጡ'].join('   ·   ')), [movies])
  map.repeat.set(0.42, 1)
  useFrame(({ clock }) => { map.offset.x = (clock.elapsedTime * 0.035) % 1 })
  return <mesh position={[0, 5.0, 3.67]}><planeGeometry args={[10.6, 0.8]} /><meshBasicMaterial map={map} color={[1.6, 1.4, 1.2]} /></mesh>
}

export function Mall({ movies }: { movies: Movie[] }) {
  const day = useDay()
  const outside = useWorld((s) => s.zone === 'street')
  const inside = useMemo(() => glassTextures('#15151b', '#101014', 0.3, '255,190,120'), [])
  const blue = useMemo(() => glassTextures('#1f5fb0', '#2a4a78', 0.14, '200,225,255'), [])
  const swoosh = useMemo(swooshTexture, [])
  return (
    <group>
      {/* ---------- The dark middle block ---------- */}
      {[-1, 1].map((s) => <Box key={s} at={[s * 7.25, 2.3, -0.2]} size={[4.7, 4.6, 0.4]} color="#2b2a31" rough={0.5} />)}
      <GlassBlock box={{ x: 0, z: -0.2, w: block * 2, d: 0.4, h: mall.top }} from={4.6} glass={inside} pane={[2.4, 2.2]} glow={0.55} />
      <Slats x={0} w={block * 2} y1={4.9} y2={17.8} z={0.35} />
      {[-1, 1].map((s) => <Slats key={s} x={s * 7.4} w={4.4} y1={3.75} y2={4.7} z={0.2} />)}
      <Many at={[-9.6, -4.8, 0, 4.8, 9.6].map((x) => ({ position: [x, 11.3, 0.3] }))}><boxGeometry args={[0.13, 13.2, 0.34]} /><meshStandardMaterial color="#24242a" metalness={0.5} roughness={0.5} /></Many>
      <Box at={[0, 18.05, 0.1]} size={[19.6, 0.3, 1]} color="#3b3b43" rough={0.5} />

      {/* The sign */}
      <mesh position={[-3.3, 10.6, 0.75]}><planeGeometry args={[4.1, 4.1]} /><meshBasicMaterial map={swoosh} transparent toneMapped={false} depthWrite={false} side={DoubleSide} color={day ? [1, 1, 1] : [1.3, 1.3, 1.3]} /></mesh>
      <Neon text="entury" at={[1.15, 10.9, 0.8]} size={[5.6, 2.3]} color={day ? [0.95, 0.07, 0.16] : [1.9, 0.12, 0.24]} />
      <Neon text="mall" at={[3.2, 9.5, 0.8]} size={[2.2, 1]} color={day ? [0.95, 0.07, 0.16] : [1.9, 0.12, 0.24]} />

      {/* ---------- The pale portico ---------- */}
      <Box at={[0, 5.6, 1.75]} size={[11.8, 2, 3.7]} color="#cfd2d8" rough={0.4} />
      <Many at={[-3.95, -1.97, 0, 1.97, 3.95].map((x) => ({ position: [x, 5.6, 1.77] }))}><boxGeometry args={[0.03, 2.02, 3.7]} /><meshStandardMaterial color="#80858f" /></Many>
      <Ticker movies={movies} />
      {[-1, 1].map((s) => <Box key={s} at={[s * 5.35, 2.3, 1.9]} size={[1.1, 4.6, 3.3]} color="#cfd2d8" rough={0.4} />)}
      <Many castShadow at={[-3.3, 3.3].map((x) => ({ position: [x, 2.3, 2.6] }))}><cylinderGeometry args={[0.24, 0.24, 4.6, 22]} /><meshStandardMaterial color="#3a3436" metalness={0.8} roughness={0.25} /></Many>
      <mesh position={[0, 4.58, 1.8]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[9.6, 3.5]} /><meshStandardMaterial color="#e9dfd2" emissive="#ffcf94" emissiveIntensity={day ? 0.12 : 0.35} /></mesh>
      <Many at={[-3.1, 0, 3.1].map((x) => ({ position: [x, 4.55, 1.9], rotation: [Math.PI / 2, 0, 0] }))}><circleGeometry args={[0.5, 26]} /><meshBasicMaterial color={day ? [1.2, 1.1, 0.95] : [2.6, 2, 1.25]} /></Many>
      {/* Glass doors, held open */}
      <mesh position={[0, 4.3, 0]}><boxGeometry args={[9.8, 0.6, 0.3]} /><meshStandardMaterial color="#24242a" metalness={0.5} roughness={0.4} /></mesh>
      <Neon text="CENTURY MALL CINEMA · ሴንቸሪ ሞል ሲኒማ" at={[0, 4.3, 0.17]} size={[6.4, 0.5]} color={[3.4, 1.9, 0.5]} />
      {[-4.9, -3.4, -1.75, 1.75, 3.4, 4.9].map((x) => <mesh key={x} position={[x, 2, 0]}><boxGeometry args={[0.12, 4, 0.26]} /><meshStandardMaterial color="#8d929c" metalness={0.8} roughness={0.3} /></mesh>)}
      {[-1, 1].flatMap((s) => [2.57, 4.15].map((x) => <mesh key={s * x} position={[s * x, 2, 0]}><boxGeometry args={[1.5, 3.95, 0.05]} /><meshPhysicalMaterial color="#cfe4f2" transparent opacity={0.18} roughness={0.05} depthWrite={false} /></mesh>))}

      {[-8.45, -6.95, 6.95, 8.45].filter((_, i) => i === 0 || i === 3).map((x, i) => <PosterFrame key={x} movie={movies[i % Math.max(1, movies.length)]} at={[x, 2, 0.12]} stand={[x, 2.2]} />)}
      {/* Shrubs in tubs beside the portico */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 5.35, 0, 4.7]}>
          <mesh castShadow position={[0, 0.3, 0]}><cylinderGeometry args={[0.62, 0.5, 0.6, 20]} /><meshStandardMaterial color="#8d8a8e" roughness={0.8} /></mesh>
          <Many castShadow at={Array.from({ length: 9 }, (_, i) => ({ position: [Math.cos(i * 2.4) * 0.38, 0.85 + (i % 3) * 0.28, Math.sin(i * 2.4) * 0.38], scale: 0.42 - (i % 3) * 0.05, rotation: [i, i, 0] }))}><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial color="#8a9c3a" roughness={1} flatShading /></Many>
        </group>
      ))}

      {/* The red carpet, for the cinema */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 3.2]} receiveShadow onClick={walkHere}><planeGeometry args={[3, 6.4]} /><meshStandardMaterial color="#9c1730" roughness={1} /></mesh>
      {[-1.9, 1.9].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          {[2, 4, 6].map((z) => <group key={z} position={[0, 0, z]}>
            <mesh castShadow position={[0, 0.5, 0]}><cylinderGeometry args={[0.035, 0.035, 1, 10]} />{GOLD}</mesh>
            <mesh position={[0, 1.03, 0]}><sphereGeometry args={[0.07, 12, 10]} />{GOLD}</mesh>
            <mesh position={[0, 0.03, 0]}><cylinderGeometry args={[0.18, 0.2, 0.06, 18]} />{GOLD}</mesh>
          </group>)}
          {[3, 5].map((z) => <mesh key={z} position={[0, 0.93, z]} rotation={[0, Math.PI / 2, Math.PI]} scale={[1, 0.28, 1]}><torusGeometry args={[0.98, 0.045, 8, 20, Math.PI]} /><meshStandardMaterial color="#7d1428" roughness={0.9} /></mesh>)}
        </group>
      ))}
      <Hotspot at={[0, 2.9, 0.4]} zone="street" onClick={() => walkTo(spots.mall)}>Enter the mall</Hotspot>

      {/* ---------- The wings, the crest and the office tower ---------- */}
      <Wing from={mall.east + 3} to={-block} seed={1} />
      <Wing from={block} to={mall.west} seed={4} />
      <Slats x={mall.east + 1.5} w={3} y1={0.5} y2={roof} z={0.3} />
      {shops.map((shop) => <ShopSign key={shop[0]} shop={shop} />)}
      {/* From inside, the galleries are here instead */}
      <group visible={outside}>
      <Crest />
      <GlassBlock box={{ ...landmarks.office, x: -28.5, w: 9 }} from={roof} glass={blue} pane={[1.5, 1.9]} color="#a9c8ff" glow={0.7} />
      <GlassBlock box={{ ...landmarks.office, x: -19.6, w: 9, z: -18.6, h: 45.4 }} from={roof} glass={blue} pane={[1.5, 1.9]} color="#6d86b8" glow={0.9} />
      <Box at={[-24.1, 47.2, -18]} size={[18.4, 0.5, 18.4]} color={WHITE} />

      {/* ---------- The body of the building and its pale roofs ---------- */}
      <Box at={[(mall.east - 11.6) / 2, 8, -21.4]} size={[-11.6 - mall.east, 16, 42]} color="#c9ced6" />
      <Box at={[(mall.west + 11.6) / 2, 8, -21.4]} size={[mall.west - 11.6, 16, 42]} color="#c9ced6" />
      <Box at={[0, 14, -21.4]} size={[24, 4, 41.8]} color="#c9ced6" />
      <Box at={[0, 6, -42.35]} size={[24, 12, 0.3]} color="#c9ced6" />
      <Box at={[24, 16.9, -26]} size={[26, 1.8, 24]} color="#d9dde3" />
      <Many castShadow at={span(14, 34, 5).flatMap((x) => [-33, -26, -19].map((z) => ({ position: [x, 18.1, z] })))}><boxGeometry args={[3, 0.7, 3.6]} /><meshStandardMaterial color="#8fb4d4" emissive="#ffd9a0" emissiveIntensity={0.35} roughness={0.2} /></Many>
      <Many castShadow at={span(-10, 8, 4.5).map((x) => ({ position: [x, 16.8, -38] }))}><boxGeometry args={[2.4, 1.5, 1.8]} /><meshStandardMaterial color="#9da2ab" /></Many>
      <group position={[0, 16.2, -20]} rotation={[-Math.PI / 2, 0, 0]}><Neon text="CENTURY MALL" at={[0, 2, 0]} size={[19, 4.8]} color={[3.6, 1.9, 0.35]} /><Neon text="ሲኒማ" at={[0, -4, 0]} size={[11, 3.8]} color={[4.2, 0.55, 0.7]} /></group>
      </group>
    </group>
  )
}
