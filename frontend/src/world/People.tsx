import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useRef, type RefObject } from 'react'
import type { Group, Mesh } from 'three'

export interface Look {
  skin: string; top: string; bottom: string; hair: string
  style?: 'short' | 'afro' | 'bun'
  dress?: boolean // a white habesha kemis with a woven tilet band
}

interface Props {
  look: Look
  /** Metres per second; read every frame. */
  speed?: RefObject<number>
  gesture?: 'wave' | 'none'
  onClick?: (e: ThreeEvent<MouseEvent>) => void
}

export function Person({ look, speed, gesture = 'none', onClick }: Props) {
  const body = useRef<Group>(null)
  const head = useRef<Group>(null)
  const legL = useRef<Group>(null), legR = useRef<Group>(null)
  const armL = useRef<Group>(null), armR = useRef<Group>(null)
  const eyes = useRef<Group>(null)
  const step = useRef(Math.random() * 6)

  useFrame(({ clock }, delta) => {
    const v = speed?.current ?? 0
    const t = clock.elapsedTime
    step.current += Math.min(delta, 0.05) * v * 2.5
    const swing = Math.sin(step.current) * Math.min(1, v / 2.5)
    legL.current!.rotation.x = swing * 0.75
    legR.current!.rotation.x = -swing * 0.75
    armL.current!.rotation.x = -swing * 0.65
    armR.current!.rotation.x = swing * 0.65
    armL.current!.rotation.z = -0.1
    armR.current!.rotation.z = 0.1
    const waving = gesture === 'wave' && t % 6 < 2.4
    if (waving) {
      armR.current!.rotation.x = 0
      armR.current!.rotation.z = 2.55 + Math.sin(t * 9) * 0.28
    }
    body.current!.position.y = Math.abs(Math.cos(step.current)) * 0.045 * Math.min(1, v) + Math.sin(t * 1.8) * 0.006
    head.current!.rotation.z = v ? 0 : Math.sin(t * 0.9) * 0.05
    eyes.current!.scale.y = t % 3.7 < 0.12 ? 0.1 : 1
  })

  const skin = <meshStandardMaterial color={look.skin} roughness={0.65} />
  const top = <meshStandardMaterial color={look.top} roughness={0.8} />
  const hair = <meshStandardMaterial color={look.hair} roughness={0.95} />
  const arm = (ref: RefObject<Group | null>, x: number) => (
    <group ref={ref} position={[x, 1.33, 0]}>
      <mesh castShadow position={[0, -0.19, 0]}><capsuleGeometry args={[0.062, 0.3, 4, 10]} />{top}</mesh>
      <mesh castShadow position={[0, -0.47, 0]}><capsuleGeometry args={[0.047, 0.12, 4, 10]} />{skin}</mesh>
    </group>
  )
  const leg = (ref: RefObject<Group | null>, x: number) => (
    <group ref={ref} position={[x, 0.82, 0]}>
      <mesh castShadow position={[0, -0.36, 0]}><capsuleGeometry args={[0.085, 0.56, 4, 10]} /><meshStandardMaterial color={look.dress ? look.skin : look.bottom} roughness={0.9} /></mesh>
      <mesh castShadow position={[0, -0.76, 0.05]} scale={[1, 0.62, 1.7]}><sphereGeometry args={[0.095, 12, 10]} /><meshStandardMaterial color="#1b1516" /></mesh>
    </group>
  )

  return (
    <group onClick={onClick} onPointerOver={onClick && (() => { document.body.style.cursor = 'pointer' })} onPointerOut={onClick && (() => { document.body.style.cursor = '' })}>
      <group ref={body}>
        {leg(legL, -0.11)}{leg(legR, 0.11)}
        <mesh castShadow position={[0, 1.12, 0]} scale={[1, 1, 0.72]}><capsuleGeometry args={[0.2, 0.34, 6, 16]} />{top}</mesh>
        {look.dress && (
          <>
            <mesh castShadow position={[0, 0.6, 0]}><cylinderGeometry args={[0.17, 0.36, 0.86, 24]} />{top}</mesh>
            {[['#f7a516', 0.235], ['#8e1528', 0.2], ['#1e8e50', 0.165]].map(([color, y]) => (
              <mesh key={color} position={[0, y as number, 0]}><cylinderGeometry args={[0.365, 0.37, 0.034, 24]} /><meshStandardMaterial color={color} /></mesh>
            ))}
            <mesh position={[0, 1.13, 0.147]}><boxGeometry args={[0.085, 0.42, 0.01]} /><meshStandardMaterial color="#8e1528" /></mesh>
            <mesh position={[0, 1.13, 0.152]}><boxGeometry args={[0.032, 0.42, 0.01]} /><meshStandardMaterial color="#f7a516" /></mesh>
          </>
        )}
        {arm(armL, -0.225)}{arm(armR, 0.225)}
        <mesh position={[0, 1.46, 0]}><cylinderGeometry args={[0.058, 0.065, 0.12, 12]} />{skin}</mesh>
        <group ref={head} position={[0, 1.62, 0]}>
          <mesh castShadow scale={[0.92, 1.08, 0.96]}><sphereGeometry args={[0.145, 24, 20]} />{skin}</mesh>
          <group ref={eyes} position={[0, 0.018, 0]}>
            {[-0.05, 0.05].map((x) => <mesh key={x} position={[x, 0, 0.127]}><sphereGeometry args={[0.0165, 10, 10]} /><meshBasicMaterial color="#150d0b" /></mesh>)}
          </group>
          <mesh position={[0, -0.045, 0.119]} rotation={[0.2, 0, Math.PI]}><torusGeometry args={[0.036, 0.007, 6, 14, Math.PI]} /><meshBasicMaterial color="#6e2222" /></mesh>
          {/* Hair sits back, so the face stays clear. */}
          <mesh castShadow position={[0, look.style === 'afro' ? 0.075 : 0.042, look.style === 'afro' ? -0.05 : -0.026]}
            rotation={[-0.42, 0, 0]}>
            <sphereGeometry args={[look.style === 'afro' ? 0.205 : 0.157, 20, 16, 0, Math.PI * 2, 0, Math.PI * (look.style === 'afro' ? 0.62 : 0.55)]} />{hair}
          </mesh>
          {look.style === 'bun' && <mesh castShadow position={[0, 0.17, -0.08]}><sphereGeometry args={[0.075, 14, 12]} />{hair}</mesh>}
        </group>
      </group>
    </group>
  )
}

/** Somebody who walks up and down the pavement. */
export function Passerby({ look, z, from, to, pace, offset }: { look: Look; z: number; from: number; to: number; pace: number; offset: number }) {
  const group = useRef<Group>(null)
  const speed = useRef(pace)
  useFrame(({ clock }) => {
    const span = to - from
    const d = (clock.elapsedTime * pace + offset) % (span * 2)
    const back = d > span
    group.current!.position.x = back ? to - (d - span) : from + d
    group.current!.rotation.y = back ? -Math.PI / 2 : Math.PI / 2
  })
  return <group ref={group} position={[from, 0, z]}><Person look={look} speed={speed} /></group>
}

/** A soft ring on the floor under something you can use. */
export function Ring({ position, radius = 0.6 }: { position: [number, number, number]; radius?: number }) {
  const ref = useRef<Mesh>(null)
  useFrame(({ clock }) => { ref.current!.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.09) })
  return (
    <mesh ref={ref} position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius * 0.84, radius, 48]} /><meshBasicMaterial color={[2.2, 1.3, 0.2]} transparent opacity={0.85} depthWrite={false} />
    </mesh>
  )
}
