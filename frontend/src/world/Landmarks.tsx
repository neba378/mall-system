import { useMemo } from 'react'
import { BoxGeometry } from 'three'
import { landmarks, type Building } from './buildings'
import { Many } from './Many'
import { useDay } from './state'
import { glassTextures, signTexture } from './textures'

type Glass = ReturnType<typeof glassTextures>

/** A block covered in window panes of `pane` metres. */
export function GlassBlock({ box, from = 0, glass, pane = [1.5, 1.9], color = '#ffffff', glow = 0.8 }: { box: Building; from?: number; glass: Glass; pane?: [number, number]; color?: string; glow?: number }) {
  const day = useDay()
  const shape = useMemo(() => {
    const { x, z, w, d, h } = box
    const g = new BoxGeometry(w, h - from, d).translate(x, (h + from) / 2, z)
    const uv = g.attributes.uv
    for (let i = 0; i < 24; i++) {
      const face = Math.floor(i / 4)
      if (face === 2 || face === 3) uv.setXY(i, 0.002, 0.002) // the roof is plain
      else uv.setXY(i, (uv.getX(i) * Math.round((face < 2 ? d : w) / pane[0])) / 8 + face / 8, (uv.getY(i) * Math.round((h - from) / pane[1])) / 8)
    }
    return g
  }, [box, from, pane[0], pane[1]])
  return <mesh geometry={shape} castShadow receiveShadow><meshStandardMaterial map={glass.map} emissiveMap={glass.light} emissive="#ffffff" emissiveIntensity={day ? glow * 0.06 : glow} color={color} roughness={0.25} metalness={0.25} /></mesh>
}

function Sign({ at, size, text, turn = 0, back = '#10131c', ink = '#ffffff' }: { at: [number, number, number]; size: [number, number]; text: [string, string]; turn?: number; back?: string; ink?: string }) {
  const map = useMemo(() => signTexture(text[0], text[1], back, ink), [text[0], text[1], back, ink])
  return <mesh position={at} rotation={[0, turn, 0]}><planeGeometry args={size} /><meshBasicMaterial map={map} color={[1.2, 1.2, 1.2]} /></mesh>
}

const slab = <meshStandardMaterial color="#cfc9cb" roughness={0.9} />

/** The neighbours that make this stretch of road easy to recognise. */
export function Landmarks() {
  const day = useDay()
  const lit = <meshBasicMaterial color={day ? '#2f3744' : [1.3, 0.86, 0.45]} />
  const teal = useMemo(() => glassTextures('#2f8f98', '#a9b9ba', 0.2, '190,240,235'), [])
  const grey = useMemo(() => glassTextures('#7383a8', '#a9abba', 0.2, '255,214,160'), [])
  const { abadir, mercy, mercyWing, white, lodge } = landmarks
  const floors = Array.from({ length: 9 }, (_, i) => 4.6 + i * 2.9)
  return (
    <>
      {/* Abadir shopping center: a sea-green glass front on a grey arcade */}
      <GlassBlock box={{ ...abadir, z: -10, d: 16, h: 23 }} from={6.6} glass={grey} pane={[2.6, 2.6]} color="#c9c2c4" glow={0.6} />
      <GlassBlock box={{ x: -52.5, z: -1.6, w: 11, d: 3.6, h: 25 }} from={7} glass={teal} pane={[1.4, 2]} />
      <mesh position={[-45.4, 14.5, -1.6]} castShadow><cylinderGeometry args={[1.9, 1.9, 17, 22]} /><meshStandardMaterial map={teal.map} emissiveMap={teal.light} emissive="#fff" emissiveIntensity={day ? 0 : 0.5} roughness={0.25} /></mesh>
      {[20.5, 22.9, 25.2].map((y) => <mesh key={y} position={[-45.4, y, -1.6]} castShadow><cylinderGeometry args={[2.5, 2.5, 0.45, 26]} />{slab}</mesh>)}
      <mesh position={[abadir.x, 6.75, -1.4]} castShadow><boxGeometry args={[20, 0.5, 4]} />{slab}</mesh>
      <mesh position={[abadir.x, 3.75, -1.2]}><boxGeometry args={[20, 0.35, 3]} />{slab}</mesh>
      <mesh position={[abadir.x, 3.3, -1.9]}><planeGeometry args={[19.4, 6.4]} /><meshBasicMaterial map={grey.light} color={day ? [0.4, 0.38, 0.36] : [1.1, 0.8, 0.5]} /></mesh>
      <Many at={Array.from({ length: 8 }, (_, i) => ({ position: [-61.6 + i * 2.67, 3.3, -0.1] }))}><boxGeometry args={[0.5, 6.6, 0.5]} />{slab}</Many>
      <Sign at={[-46.4, 5.3, 0.7]} size={[4.6, 1.5]} text={['ABADIR', 'SHOPPING CENTER']} back="#2b2a33" ink="#f7c12b" />
      <Sign at={[-53.4, 5.3, 0.7]} size={[4.6, 1.5]} text={['አባድር', 'የገበያ ማዕከል']} back="#f4f1ea" ink="#8e1528" />

      {/* Mercy Plaza, right across the road */}
      <GlassBlock box={mercy} from={7} glass={grey} pane={[1.6, 2]} color="#e6e0ee" />
      <GlassBlock box={mercyWing} glass={grey} pane={[2.4, 2.6]} color="#c9c1d2" glow={0.6} />
      <mesh position={[mercy.x, 4, 56]} castShadow><boxGeometry args={[27, 8, 19]} /><meshStandardMaterial map={grey.map} emissiveMap={grey.light} emissive="#fff" emissiveIntensity={day ? 0 : 0.7} color="#c8c2cf" roughness={0.3} /></mesh>
      {[-3, 19].map((x) => <mesh key={x} position={[x, 24, 48]} castShadow><boxGeometry args={[1.1, 48, 1.1]} />{slab}</mesh>)}
      <Sign at={[mercy.x, 44, 47.9]} size={[15, 3.4]} text={['ሜርሲ ፕላዛ', 'MERCY PLAZA']} turn={Math.PI} back="#1b1f30" />

      {/* The white frame building with its long balconies */}
      <mesh position={[white.x, white.h / 2, white.z + 0.6]} castShadow><boxGeometry args={[white.w, white.h, white.d - 1.2]} /><meshStandardMaterial color="#6c6878" roughness={0.9} /></mesh>
      <mesh position={[-45, white.h / 2 + 0.4, white.z]} castShadow><boxGeometry args={[4.4, white.h + 0.8, white.d + 0.4]} /><meshStandardMaterial color="#ddd8dc" roughness={0.9} /></mesh>
      <Many castShadow at={floors.map((y) => ({ position: [-34.6, y, 48.1] }))}><boxGeometry args={[15.6, 1.05, 1.5]} /><meshStandardMaterial color="#ddd8dc" roughness={0.9} /></Many>
      <Many at={floors.flatMap((y, f) => [0, 1, 2, 3, 4].filter((i) => (i * 3 + f * 5) % 7 < 2).map((i) => ({ position: [-40.4 + i * 2.9, y + 1.4, 48.55], rotation: [0, Math.PI, 0] })))}><planeGeometry args={[2, 1.5]} />{lit}</Many>
      <mesh position={[-35, 2, 47.9]} rotation={[0, Math.PI, 0]}><planeGeometry args={[15, 3.8]} /><meshBasicMaterial map={teal.light} color={day ? [0.5, 0.52, 0.55] : [1.2, 1.1, 1]} /></mesh>

      {/* The low house with the green roof, on its lawn west of the mall */}
      <mesh position={[lodge.x, 1.6, lodge.z]} castShadow><boxGeometry args={[lodge.w, 3.2, lodge.d]} /><meshStandardMaterial color="#cbb79c" roughness={1} /></mesh>
      <mesh position={[lodge.x, 4.1, lodge.z]} rotation={[0, Math.PI / 4, 0]} scale={[1, 1, 1]} castShadow><coneGeometry args={[9.6, 2, 4]} /><meshStandardMaterial color="#2f6b46" roughness={0.8} flatShading /></mesh>
      <Many at={[-4, 0, 4].map((k) => ({ position: [lodge.x + k, 1.7, lodge.z + lodge.d / 2 + 0.02] }))}><planeGeometry args={[1.8, 1.4]} />{lit}</Many>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[54, -0.03, -14]} receiveShadow><planeGeometry args={[22, 28]} /><meshStandardMaterial color="#3d5a2c" roughness={1} /></mesh>

      {/* The water tanks behind the mall */}
      {[[-46, -58, 6], [-58, -66, 4.6], [-42, -74, 4]].map(([x, z, r]) => <mesh key={x} position={[x, 2, z]} castShadow><cylinderGeometry args={[r, r, 4, 28]} /><meshStandardMaterial color="#a9a4a6" roughness={0.8} /></mesh>)}
    </>
  )
}
