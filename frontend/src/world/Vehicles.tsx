import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type RefObject } from 'react'
import type { Group } from 'three'
import { RIDE_STOPS, ride, useDay } from './state'
import { pool, signTexture } from './textures'

function Wheels({ at, spin }: { at: [number, number][]; spin: RefObject<number> }) {
  const refs = useRef<(Group | null)[]>([])
  useFrame(() => refs.current.forEach((w) => { if (w) w.rotation.z = spin.current }))
  return at.map(([x, z], i) => (
    <group key={i} position={[x, 0.33, z]} ref={(g) => { refs.current[i] = g }}>
      <mesh castShadow rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.33, 0.33, 0.22, 22]} /><meshStandardMaterial color="#141314" roughness={0.9} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.18, 0.18, 0.235, 6]} /><meshStandardMaterial color="#b9bcc2" metalness={0.8} roughness={0.3} /></mesh>
    </group>
  ))
}

function Lamp({ position, color, size = 0.1 }: { position: [number, number, number]; color: [number, number, number]; size?: number }) {
  const day = useDay()
  return <mesh position={position} scale={[0.35, 1, 1]}><sphereGeometry args={[size, 14, 12]} /><meshBasicMaterial color={day ? [color[0] * 0.26, color[1] * 0.26, color[2] * 0.3] : color} /></mesh>
}

/** The light a headlamp throws on the road. */
function Beam({ x }: { x: number }) {
  const light = useMemo(pool, [])
  const day = useDay()
  return <mesh visible={!day} position={[x, -0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[6, 4]} /><meshBasicMaterial map={light} color="#ffd894" transparent opacity={0.4} depthWrite={false} /></mesh>
}

const glass = <meshPhysicalMaterial color="#10161d" roughness={0.08} metalness={0.4} clearcoat={1} />

/** The blue and white minibus taxi of Addis Ababa. It drives towards -x. */
export function Taxi() {
  const group = useRef<Group>(null)
  const door = useRef<Group>(null)
  const spin = useRef(0)
  const sign = useMemo(() => signTexture('ታክሲ TAXI', 'GURD SHOLA · MEGENAGNA', '#ffd257', '#16110f'), [])
  useFrame(() => {
    const t = ride.time
    const before = ride.taxiX
    if (t < RIDE_STOPS) ride.taxiX = 75 * (1 - t / RIDE_STOPS) ** 2.1
    else if (t > RIDE_STOPS + 2.4) ride.taxiX = Math.max(-140, -1.7 * (t - RIDE_STOPS - 2.4) ** 2)
    else ride.taxiX = 0
    spin.current -= (ride.taxiX - before) / 0.33
    group.current!.position.x = ride.taxiX
    group.current!.visible = ride.taxiX > -130
    group.current!.position.y = t < RIDE_STOPS ? Math.sin(t * 21) * 0.008 : 0
    const open = Math.min(1, Math.max(0, (t - RIDE_STOPS) * 2.2)) * Math.min(1, Math.max(0, (RIDE_STOPS + 2.4 - t) * 2.2))
    door.current!.position.x = open * 1.05
  })
  return (
    <group ref={group} position={[75, 0, 12.4]}>
      <RoundedBox args={[4.7, 0.92, 1.8]} radius={0.16} position={[0, 0.78, 0]} castShadow><meshPhysicalMaterial color="#1668b8" roughness={0.3} clearcoat={0.8} /></RoundedBox>
      <RoundedBox args={[4.45, 1.02, 1.72]} radius={0.2} position={[0.1, 1.6, 0]} castShadow><meshPhysicalMaterial color="#f3f1ec" roughness={0.3} clearcoat={0.8} /></RoundedBox>
      {[0.866, -0.866].map((z) => [-1.4, -0.25, 0.85, 1.75].map((x) => (
        <mesh key={x + ' ' + z} position={[x, 1.63, z]}><boxGeometry args={[x === 1.75 ? 0.6 : 0.95, 0.52, 0.02]} />{glass}</mesh>
      )))}
      <mesh position={[-2.1, 1.62, 0]} rotation={[0, 0, -0.12]}><boxGeometry args={[0.06, 0.66, 1.5]} />{glass}</mesh>
      <mesh position={[2.31, 1.66, 0]}><boxGeometry args={[0.05, 0.5, 1.4]} />{glass}</mesh>
      <group ref={door}><mesh position={[0.1, 1.15, -0.915]}><boxGeometry args={[1.08, 1.4, 0.05]} /><meshPhysicalMaterial color="#1668b8" roughness={0.3} clearcoat={0.8} /></mesh></group>
      <mesh position={[-2.36, 0.62, 0]}><boxGeometry args={[0.08, 0.26, 1.5]} /><meshStandardMaterial color="#1c1f24" metalness={0.6} roughness={0.4} /></mesh>
      <mesh position={[-2.41, 0.62, 0]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[0.5, 0.13]} /><meshStandardMaterial color="#f7f4ea" /></mesh>
      {[0.66, -0.66].map((z) => <group key={z}><Lamp position={[-2.35, 0.86, z]} color={[4, 3.5, 2.4]} size={0.13} /><Lamp position={[2.35, 0.86, z]} color={[2.8, 0.15, 0.1]} /></group>)}
      <mesh position={[-0.6, 2.28, 0]}><boxGeometry args={[0.24, 0.32, 1.1]} /><meshStandardMaterial color="#c98f10" /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[-0.6 + s * 0.125, 2.28, 0]} rotation={[0, (s * Math.PI) / 2, 0]}><planeGeometry args={[1.06, 0.29]} /><meshBasicMaterial map={sign} /></mesh>)}
      <Wheels spin={spin} at={[[-1.5, 0.82], [-1.5, -0.82], [1.5, 0.82], [1.5, -0.82]]} />
      <Beam x={-4.4} />
    </group>
  )
}

/** Other traffic, in its own lane so it never meets the taxi or the player. */
export function Car({ color, speed, offset, z, way, van }: { color: string; speed: number; offset: number; z: number; way: 1 | -1; van?: boolean }) {
  const group = useRef<Group>(null)
  const spin = useRef(0)
  useFrame((_, delta) => {
    group.current!.position.x = way * (((ride.time * speed + offset) % 240) - 120)
    spin.current -= (delta * speed) / 0.33
  })
  const paint = <meshPhysicalMaterial color={color} roughness={0.3} metalness={0.2} clearcoat={0.8} />
  return (
    <group ref={group} position={[0, 0, z]} rotation={[0, way === 1 ? 0 : Math.PI, 0]}>
      <RoundedBox args={[4.1, 0.66, 1.72]} radius={0.17} position={[0, 0.66, 0]} castShadow>{paint}</RoundedBox>
      <RoundedBox args={van ? [3.7, 0.95, 1.6] : [2.2, 0.62, 1.5]} radius={0.2} position={[van ? -0.15 : -0.2, van ? 1.38 : 1.2, 0]} castShadow>{van ? <meshPhysicalMaterial color="#f3f1ec" roughness={0.3} /> : glass}</RoundedBox>
      {van && [0.805, -0.805].map((z) => <mesh key={z} position={[-0.15, 1.46, z]}><boxGeometry args={[3.2, 0.44, 0.02]} />{glass}</mesh>)}
      {[0.6, -0.6].map((z) => <group key={z}><Lamp position={[2.04, 0.72, z]} color={[4, 3.5, 2.4]} /><Lamp position={[-2.04, 0.72, z]} color={[2.8, 0.15, 0.1]} /></group>)}
      <Wheels spin={spin} at={[[-1.3, 0.78], [-1.3, -0.78], [1.3, 0.78], [1.3, -0.78]]} />
      <Beam x={4} />
    </group>
  )
}
