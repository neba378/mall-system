import { MeshReflectorMaterial } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useMemo } from 'react'
import { BoxGeometry, BufferAttribute, Color, IcosahedronGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildings, seeded, street } from './buildings'
import { Landmarks } from './Landmarks'
import { Many } from './Many'
import { Passerby } from './People'
import { Kerb, Railway } from './Railway'
import { Sky } from './Sky'
import { get, player, useDay, walkTo } from './state'
import { furrows, paving, pool, signTexture, windowTextures } from './textures'
import { Car } from './Vehicles'

export const walkHere = (e: ThreeEvent<MouseEvent>) => {
  e.stopPropagation()
  if (e.delta < 8 && get().phase === 'walk' && !get().panel && !get().above && Math.abs(e.point.y - player.position.y) < 0.6) walkTo([e.point.x, e.point.z])
}

const walls = ['#a7937f', '#8a7b86', '#b08a68', '#7b8792', '#9c8f7a', '#a87862', '#6f7687']

function useBuildingShapes() {
  return useMemo(() => {
    const r = seeded(7)
    const parts = buildings.map(({ x, z, w, h, d }) => {
      const g = new BoxGeometry(w, h, d).translate(x, h / 2, z)
      const uv = g.attributes.uv
      const su = Math.floor(r() * 8) / 8, sv = Math.floor(r() * 8) / 8
      for (let i = 0; i < 24; i++) {
        const face = Math.floor(i / 4) // +x, -x, top, bottom, +z, -z
        if (face === 2 || face === 3) uv.setXY(i, 0.01, 0.01)
        else uv.setXY(i, su + uv.getX(i) * (Math.round((face < 2 ? d : w) / 2.1) / 8), sv + uv.getY(i) * (Math.round(h / 2.7) / 8))
      }
      const color = new Color(walls[Math.floor(r() * walls.length)])
      const colors = new Float32Array(72)
      for (let i = 0; i < 24; i++) color.toArray(colors, i * 3)
      return g.setAttribute('color', new BufferAttribute(colors, 3))
    })
    return mergeGeometries(parts)
  }, [])
}

const roof = seeded(11)
/** Black water tanks stand on almost every roof in Addis. */
const tanks = buildings.flatMap(({ x, z, w, h, d }) =>
  Array.from({ length: 1 + Math.floor(roof() * 3) }, () => ({
    position: [x + (roof() - 0.5) * (w - 3), h + 0.75, z + (roof() - 0.5) * (d - 3)], scale: 0.8 + roof() * 0.4,
  })))
const huts = buildings.map(({ x, z, w, h, d }) => ({ position: [x + w * 0.22, h + 1, z - d * 0.2] }))

const shops: [number, 1 | -1, string, string, string, string][] = [
  [-72, 1, 'የቤት ዕቃ', 'Furniture', '#7a3d12', '#ffe6c2'],
  [-84, 1, 'ጁስ ቤት', 'Juice bar', '#c2410c', '#fff3dc'],
  [73, 1, 'ሆቴል', 'Hotel', '#6d1029', '#ffdf9e'],
  [-58, -1, 'ዳቦ ቤት', 'Bakery', '#a35a10', '#fff6e0'],
  [51, -1, 'ሙዚቃ', 'Music', '#4a1a78', '#f4e4ff'],
  [64, -1, 'ምግብ ቤት', 'Restaurant', '#0c5a63', '#dffbff'],
]

function Shop({ shop: [x, side, top, bottom, back, ink] }: { shop: (typeof shops)[0] }) {
  const day = useDay()
  const sign = useMemo(() => signTexture(top, bottom, back, ink), [top, bottom, back, ink])
  return (
    <group position={[x, 0, side === 1 ? 0.05 : 45.95]} rotation={[0, side === 1 ? 0 : Math.PI, 0]}>
      <mesh position={[0, 1.45, 0.02]}><planeGeometry args={[6.2, 2.6]} /><meshBasicMaterial color={day ? [0.34, 0.3, 0.27] : [1.25, 0.86, 0.45]} /></mesh>
      {[-3.1, -1.05, 1.05, 3.1].map((k) => <mesh key={k} position={[k, 1.45, 0.06]}><boxGeometry args={[0.12, 2.6, 0.1]} /><meshStandardMaterial color="#1d1718" /></mesh>)}
      <mesh castShadow position={[0, 2.95, 0.75]} rotation={[0.38, 0, 0]}><boxGeometry args={[6.6, 0.08, 1.6]} /><meshStandardMaterial color={back} roughness={0.9} /></mesh>
      <mesh position={[0, 4.1, 0.14]}><boxGeometry args={[4.9, 1.5, 0.2]} /><meshStandardMaterial color="#1d1718" /></mesh>
      <mesh position={[0, 4.1, 0.25]}><planeGeometry args={[4.6, 1.3]} /><meshBasicMaterial map={sign} color={day ? [1, 1, 1] : [1.35, 1.35, 1.35]} /></mesh>
    </group>
  )
}

const lampSpots = [-60, -44, -28, -12, 12, 28, 44, 60].flatMap((x) => [[x, 9.9, 1], [x, 39.2, -1]] as const)
const jacarandas = [-58, -46, -22, -14, -7, 24, 36, 47, 60].map((x, i) => [x, 40.6 + (i % 3) * 0.7] as const)
const young = [-54, -41, -33, -22, -14.5, 14.5, 22, 33, 41, 54].map((x) => [x, 9.2] as const)
const blobs = Array.from({ length: 16 }, (_, i) => {
  const a = i * 2.4, out = 0.35 + (i % 4) * 0.4
  return [Math.cos(a) * out, 3 + ((i * 7) % 16) * 0.1, Math.sin(a) * out, 0.85 - out * 0.22]
})
const spray = new IcosahedronGeometry(1, 1).scale(1, 0.3, 0.85)
const grove = seeded(5)
/** Eucalyptus and scrub around the fields. */
const wild = Array.from({ length: 90 }, (_, i) => i < 60
  ? { position: [-70 + grove() * 140, 0, -50 - grove() * 66], scale: 0.7 + grove() * 0.9 }
  : { position: [44 + grove() * 20, 0, -30 - grove() * 14], scale: 0.7 + grove() * 0.6 })
  .filter(({ position: [x, , z] }) => !(x > -40 && x < 30 && z < -56 && z > -108) && !(x < -34 && z > -80))

function StreetFurniture() {
  const day = useDay()
  const light = useMemo(pool, [])
  return (
    <>
      <Many castShadow at={lampSpots.map(([x, z]) => ({ position: [x, 2.6, z] }))}><cylinderGeometry args={[0.05, 0.09, 5.2, 10]} /><meshStandardMaterial color="#20191a" metalness={0.6} roughness={0.5} /></Many>
      <Many at={lampSpots.map(([x, z, s]) => ({ position: [x, 5.2, z + s * 0.65] }))}><boxGeometry args={[0.12, 0.08, 1.5]} /><meshStandardMaterial color="#20191a" /></Many>
      <Many at={lampSpots.map(([x, z, s]) => ({ position: [x, 5.06, z + s * 1.3] }))}><sphereGeometry args={[0.17, 14, 12]} /><meshBasicMaterial color={day ? '#d5d2ca' : [3.4, 2.4, 1.2]} /></Many>
      <Many visible={!day} at={lampSpots.map(([x, z, s]) => ({ position: [x, 0.035, z + s], rotation: [-Math.PI / 2, 0, 0] }))}><planeGeometry args={[7.5, 7.5]} /><meshBasicMaterial map={light} color="#ffb85c" transparent opacity={0.4} depthWrite={false} /></Many>
      {/* Jacarandas on the north side */}
      <Many castShadow at={jacarandas.map(([x, z]) => ({ position: [x, 1.5, z] }))}><cylinderGeometry args={[0.1, 0.19, 3, 8]} /><meshStandardMaterial color="#4b3629" roughness={1} /></Many>
      <Many at={jacarandas.flatMap(([x, z], i) => blobs.map(([bx, by, bz, s], k) => ({ position: [x + bx * 1.3, by * 1.15, z + bz], scale: s * 1.15, rotation: [i, k, i + k] })))}><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial color="#8a62c9" emissive="#4b2b86" emissiveIntensity={0.35} roughness={1} flatShading /></Many>
      {/* Young flat-topped trees on the grass in front of the mall */}
      <Many castShadow at={young.map(([x, z]) => ({ position: [x, 1.3, z] }))}><cylinderGeometry args={[0.035, 0.06, 2.6, 7]} /><meshStandardMaterial color="#5a4534" roughness={1} /></Many>
      <Many castShadow at={young.flatMap(([x, z], i) => Array.from({ length: 13 }, (_, k) => { const y = (k % 5) / 4, out = 0.72 - y * 0.5; return { position: [x + Math.cos(k * 2.4 + i) * out, 1.75 + y * 1.15, z + Math.sin(k * 2.4 + i) * out * 0.85], rotation: [0.12, k, 0.1], scale: 0.5 - y * 0.16 } }))}><primitive object={spray} attach="geometry" /><meshStandardMaterial color="#6f9a2c" emissive="#2c4a10" emissiveIntensity={0.4} roughness={1} flatShading /></Many>
      {/* Trees around the fields */}
      <Many castShadow at={wild.map(({ position: [x, , z], scale }) => ({ position: [x, 1.4 * scale, z], scale }))}><cylinderGeometry args={[0.14, 0.22, 2.8, 7]} /><meshStandardMaterial color="#4b3629" roughness={1} /></Many>
      <Many castShadow at={wild.flatMap(({ position: [x, , z], scale }, i) => [0, 1, 2].map((k) => ({ position: [x + Math.cos(i + k * 2) * 0.7 * scale, (3.2 + k * 1.1) * scale, z + Math.sin(i + k * 2) * 0.7 * scale], scale: (1.6 - k * 0.3) * scale, rotation: [i, k, 0] })))}><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial color="#3f5e33" roughness={1} flatShading /></Many>
    </>
  )
}

export function City({ high, reflect }: { high: boolean; reflect: boolean }) {
  const houses = useBuildingShapes()
  const day = useDay()
  const windows = useMemo(windowTextures, [])
  const pavement = useMemo(() => paving(110, 3), [])
  const field = useMemo(() => furrows(16, 14), [])
  return (
    <>
      <Sky high={high} />

      <mesh geometry={houses} receiveShadow>
        <meshStandardMaterial vertexColors map={windows.map} emissiveMap={windows.light} emissive="#ffffff" emissiveIntensity={day ? 0 : 0.95} roughness={0.9} />
      </mesh>
      <Many at={tanks}><cylinderGeometry args={[0.8, 0.8, 1.5, 12]} /><meshStandardMaterial color="#17151a" roughness={0.5} /></Many>
      <Many at={huts}><boxGeometry args={[2.6, 2, 2.6]} /><meshStandardMaterial color="#75656a" roughness={1} /></Many>
      <Landmarks />
      <Railway />
      {shops.map((shop) => <Shop key={shop[2]} shop={shop} />)}
      <StreetFurniture />

      {/* The ground: open land, a ploughed field, two roads and their pavements */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.16, 0]}><planeGeometry args={[600, 400]} /><meshStandardMaterial color={day ? '#6e6a48' : '#2a241f'} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0.12]} position={[-5, -0.1, -82]} receiveShadow><planeGeometry args={[62, 48]} /><meshStandardMaterial map={field} roughness={1} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 15.5]} receiveShadow>
        <planeGeometry args={[260, 10.4]} />
        {reflect
          ? <MeshReflectorMaterial resolution={512} mixBlur={1} blur={[260, 80]} mixStrength={7} roughness={0.75} depthScale={0.6} minDepthThreshold={0.3} maxDepthThreshold={1.4} color="#221e20" metalness={0.45} mirror={0} />
          : <meshStandardMaterial color={day ? '#6b6260' : '#2b2729'} roughness={day ? 0.95 : 0.6} />}
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 33.5]} receiveShadow><planeGeometry args={[260, 10.4]} /><meshStandardMaterial color={day ? '#6b6260' : '#2b2729'} roughness={day ? 0.95 : 0.6} /></mesh>
      <Many at={[14.6, 33.5].flatMap((z) => Array.from({ length: 52 }, (_, i) => ({ position: [-128 + i * 5, -0.09, z] })))}><boxGeometry args={[2.2, 0.01, 0.14]} /><meshBasicMaterial color="#d9cba6" /></Many>
      <Many at={[20.1, 28.9].map((z) => ({ position: [0, -0.09, z] }))}><boxGeometry args={[260, 0.01, 0.14]} /><meshBasicMaterial color="#c99a2e" /></Many>
      {([[-1.2, street.path[0], '#b5a9a4'], [street.path[1], street.verge[1] + 0.3, '#b5a9a4'], [street.far[0], street.far[1] + 2, '#b5a9a4']] as const).map(([a, b, color]) => (
        <mesh key={a} position={[0, -0.1, (a + b) / 2]} receiveShadow onClick={walkHere}><boxGeometry args={[260, 0.2, b - a]} /><meshStandardMaterial map={pavement} roughness={0.85} color={color} /></mesh>
      ))}
      {/* The red cycle path and the grass beside the road */}
      <mesh position={[0, -0.1, (street.path[0] + street.path[1]) / 2]} receiveShadow onClick={walkHere}><boxGeometry args={[260, 0.2, street.path[1] - street.path[0]]} /><meshStandardMaterial map={pavement} roughness={0.9} color="#c0533c" /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 67.5, 0.02, 9.2]} receiveShadow onClick={walkHere}><boxGeometry args={[125, 0.06, 1.9]} /><meshStandardMaterial color="#4f7d2c" roughness={1} /></mesh>)}
      <Kerb z={street.south[0] - 0.15} />
      <Kerb z={street.north[1] + 0.15} />

      {/* Towards the city centre on the far side, out of town on the near side */}
      <Car color="#8e1528" speed={9} offset={20} z={31} way={1} />
      <Car color="#1668b8" speed={8} offset={95} z={31} way={1} van />
      <Car color="#d8d3c8" speed={11} offset={160} z={36} way={1} />
      <Car color="#e9e7e2" speed={10} offset={60} z={36} way={1} />
      <Car color="#e9e7e2" speed={9} offset={150} z={17.4} way={-1} />
      <Car color="#5f6b78" speed={9} offset={172} z={17.4} way={-1} />
      <Passerby z={4.6} from={-36} to={-7} pace={1.2} offset={8} look={{ skin: '#7b4a2f', top: '#2f6f73', bottom: '#2a2530', hair: '#17100e' }} />
      <Passerby z={3.4} from={11} to={40} pace={1.05} offset={30} look={{ skin: '#8d5a3a', top: '#f5efe4', bottom: '#fff', hair: '#17100e', style: 'bun', dress: true }} />
      <Passerby z={41.9} from={-30} to={24} pace={1.3} offset={4} look={{ skin: '#6b3f28', top: '#c2410c', bottom: '#23303f', hair: '#120c0a', style: 'afro' }} />
      <Passerby z={43.2} from={-12} to={34} pace={1.1} offset={50} look={{ skin: '#8a5636', top: '#54428e', bottom: '#1f1b22', hair: '#17100e' }} />
    </>
  )
}
