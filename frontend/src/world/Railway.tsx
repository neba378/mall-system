import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Group } from 'three'
import { street } from './buildings'
import { Many } from './Many'
import { ride, useDay } from './state'
import { gravel, kerb, signTexture, tramWindow } from './textures'

const LONG = 260
const every = (step: number, reach = LONG / 2) => Array.from({ length: Math.floor((reach * 2) / step) + 1 }, (_, i) => -reach + i * step)
const [near, far] = street.tracks
const [south, north] = street.rail
const fences = [south + 0.45, north - 0.45]
const YELLOW = <meshStandardMaterial color="#d8a32c" roughness={0.6} metalness={0.2} />
const STEEL = <meshStandardMaterial color="#6d6b70" roughness={0.5} metalness={0.6} />

/** The black and white kerb stones of every main road in Addis. */
export function Kerb({ z, height = 0.2 }: { z: number; height?: number }) {
  const map = useMemo(() => kerb(LONG / 2), [])
  return <mesh position={[0, height / 2 - 0.1, z]} receiveShadow><boxGeometry args={[LONG, height, 0.32]} /><meshStandardMaterial map={map} roughness={0.9} /></mesh>
}

/** The Addis Ababa light railway, which runs down the middle of the A2. */
export function Railway() {
  const stones = useMemo(() => gravel(LONG / 4, 2), [])
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, (south + north) / 2]} receiveShadow><planeGeometry args={[LONG, north - south]} /><meshStandardMaterial map={stones} roughness={1} /></mesh>
      <Kerb z={south + 0.1} height={0.5} />
      <Kerb z={north - 0.1} height={0.5} />
      <Many at={[near, far].flatMap((z) => every(0.9, 100).map((x) => ({ position: [x, 0.02, z] })))}><boxGeometry args={[0.26, 0.1, 2.3]} /><meshStandardMaterial color="#8d8279" roughness={1} /></Many>
      <Many at={[near, far].flatMap((z) => [-0.72, 0.72].map((k) => ({ position: [0, 0.13, z + k] })))}><boxGeometry args={[LONG, 0.13, 0.08]} /><meshStandardMaterial color="#b9a99b" roughness={0.3} metalness={0.8} /></Many>
      {/* The yellow fence */}
      <Many at={fences.flatMap((z) => [0.55, 1.28].map((y) => ({ position: [0, y, z] })))}><boxGeometry args={[LONG, 0.08, 0.08]} />{YELLOW}</Many>
      <Many at={fences.flatMap((z) => every(2.6).map((x) => ({ position: [x, 0.82, z] })))}><boxGeometry args={[0.15, 1.25, 0.15]} />{YELLOW}</Many>
      <Many at={fences.flatMap((z) => every(0.325, 60).map((x) => ({ position: [x, 0.9, z] })))}><boxGeometry args={[0.035, 0.72, 0.035]} />{YELLOW}</Many>
      {/* Poles and wires */}
      <Many at={every(26, 117).map((x) => ({ position: [x, 3.3, (near + far) / 2] }))}><cylinderGeometry args={[0.1, 0.14, 6.8, 10]} />{STEEL}</Many>
      <Many at={every(26, 117).map((x) => ({ position: [x, 6.1, (near + far) / 2] }))}><boxGeometry args={[0.08, 0.08, 4]} />{STEEL}</Many>
      <Many at={[near, far].flatMap((z) => [5.2, 6.05].map((y) => ({ position: [0, y, z], rotation: [0, 0, Math.PI / 2] })))}><cylinderGeometry args={[0.014, 0.014, LONG, 4]} /><meshBasicMaterial color="#191319" /></Many>
      <Train z={near} way={-1} offset={-52} />
      <Train z={far} way={1} offset={150} />
    </>
  )
}

const GAP = 520

/** A green and white tram of the east-west line, in three parts. */
function Train({ z, way, offset }: { z: number; way: 1 | -1; offset: number }) {
  const group = useRef<Group>(null)
  const sign = useMemo(() => signTexture('አያት · AYAT', 'ጦር ኃይሎች · TOR HAILOCH', '#101510', '#ffc04a'), [])
  const day = useDay()
  const riders = useMemo(tramWindow, [])
  useFrame(({ camera }) => {
    const x = way * ((((ride.time * 11 + offset) % GAP) + GAP) % GAP - GAP / 2)
    group.current!.position.x = x
    // Never drive through the visitor's eyes.
    const inside = Math.abs(camera.position.x - x) < 17 && Math.abs(camera.position.z - z) < 2.2 && camera.position.y < 4.6
    group.current!.visible = Math.abs(x) < 135 && !inside
  })
  return (
    <group ref={group} position={[0, 0.2, z]}>
      {[-9.7, 0, 9.7].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 1.95, 0]} castShadow><boxGeometry args={[9.3, 2.9, 2.5]} /><meshPhysicalMaterial color="#eef1ec" roughness={0.3} clearcoat={0.7} /></mesh>
          <mesh position={[0, 0.85, 0]}><boxGeometry args={[9.34, 0.75, 2.56]} /><meshPhysicalMaterial color="#1f8a4c" roughness={0.3} clearcoat={0.7} /></mesh>
          <mesh position={[0, 3.3, 0]}><boxGeometry args={[9.34, 0.22, 2.54]} /><meshStandardMaterial color="#1f8a4c" /></mesh>
          <mesh position={[0, 0.3, 0]}><boxGeometry args={[8.4, 0.4, 2.1]} /><meshStandardMaterial color="#1a1a1d" /></mesh>
          {[-3.6, -2.15, 0, 2.15, 3.6].map((k, i) => <mesh key={k} position={[k, i === 2 ? 1.95 : 2.2, 0]}><boxGeometry args={[i === 2 ? 1.5 : 1.2, i === 2 ? 2 : 1.25, 2.54]} /><meshBasicMaterial map={riders} color={day ? [0.4, 0.43, 0.48] : [1.1, 1, 0.85]} /></mesh>)}
          {x < 9 && <mesh position={[4.85, 1.9, 0]}><boxGeometry args={[0.5, 2.6, 2.2]} /><meshStandardMaterial color="#232326" roughness={1} /></mesh>}
        </group>
      ))}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 14.36, 0, 0]} rotation={[0, (s * Math.PI) / 2, 0]}>
          <mesh position={[0, 2.15, 0.02]}><planeGeometry args={[2.1, 1.3]} /><meshPhysicalMaterial color="#10161d" roughness={0.08} clearcoat={1} /></mesh>
          <mesh position={[0, 3.05, 0.03]}><planeGeometry args={[1.7, 0.42]} /><meshBasicMaterial map={sign} /></mesh>
          {[-0.85, 0.85].map((k) => <mesh key={k} position={[k, 1.05, 0.05]}><circleGeometry args={[0.13, 14]} /><meshBasicMaterial color={s === way ? [4, 3.6, 2.8] : [2.8, 0.15, 0.1]} /></mesh>)}
        </group>
      ))}
      <mesh position={[0, 4.2, 0]} rotation={[0, 0, 0.7]}><boxGeometry args={[1.8, 0.06, 0.9]} />{STEEL}</mesh>
    </group>
  )
}
