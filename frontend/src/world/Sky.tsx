import { Stars } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BackSide, Color, MathUtils, PlaneGeometry, type DirectionalLight, type Fog, type HemisphereLight, type Mesh, type MeshBasicMaterial, type PointLight, type ShaderMaterial } from 'three'
import { cinema, TOP } from './floors'
import { get, player, useDay, useWorld, viewZone } from './state'

/** 0 in the evening, 1 by day. It glides between the two, so the light changes like a quick sunrise. */
const light = { day: -1 }

const vertex = 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const fragment = `varying vec3 p; uniform float day; uniform float time;
  float hash(vec2 v){ return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 v){ vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float cloud(vec2 v){ return noise(v) * .53 + noise(v * 2.1) * .27 + noise(v * 4.3) * .13 + noise(v * 8.9) * .07; }
  void main(){ vec3 d = normalize(p); float h = d.y;
    vec3 c = mix(vec3(.62,.21,.09), vec3(.24,.075,.19), smoothstep(-.02,.17,h));
    c = mix(c, vec3(.022,.018,.07), smoothstep(.12,.6,h));
    if (day > .01) {
      vec3 b = mix(vec3(.60,.74,.86), vec3(.10,.30,.70), smoothstep(-.02,.65,h));
      vec2 at = d.xz / (max(h, 0.) + .22) * 1.5 + vec2(time * .006, 0.);
      float n = cloud(at);
      b = mix(b, mix(vec3(.62,.68,.76), vec3(1.0), smoothstep(.5,.75,n)), smoothstep(.5,.68,n) * smoothstep(.0,.14,h) * .92);
      float sun = max(dot(d, normalize(vec3(-22., 34., 30.))), 0.);
      b += vec3(1.,.9,.7) * (pow(sun, 900.) * 5. + pow(sun, 24.) * .16);
      c = mix(c, b, day);
    }
    gl_FragColor = vec4(c, 1.0); }`

const haze = { evening: new Color('#3a1a34'), day: new Color('#a9bfd2') }
const ridge = { evening: new Color('#1d1030'), day: new Color('#5f7f86') }

/** The Entoto hills behind the city. */
function useHills() {
  return useMemo(() => {
    const g = new PlaneGeometry(700, 70, 140, 1)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0) continue
      const x = p.getX(i)
      p.setY(i, 22 + Math.sin(x * 0.021) * 15 + Math.sin(x * 0.053 + 1) * 8 + Math.sin(x * 0.13) * 2.4)
    }
    return g
  }, [])
}

export function Sky({ high }: { high: boolean }) {
  const day = useDay()
  const hills = useHills()
  const sky = useRef<ShaderMaterial>(null)
  const ridges = useRef<(Mesh | null)[]>([])
  const uniforms = useMemo(() => ({ day: { value: 0 }, time: { value: 0 } }), [])
  useFrame(({ clock }) => {
    sky.current!.uniforms.day.value = light.day
    sky.current!.uniforms.time.value = clock.elapsedTime
    for (const m of ridges.current) if (m) (m.material as MeshBasicMaterial).color.lerpColors(ridge.evening, ridge.day, light.day)
  })
  return (
    <>
      <mesh scale={330}><sphereGeometry args={[1, 32, 20]} /><shaderMaterial ref={sky} side={BackSide} depthWrite={false} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} /></mesh>
      <group visible={!day}>
        <Stars radius={180} depth={40} count={high ? 2500 : 900} factor={5} fade speed={0.6} />
        <mesh position={[-70, 95, -190]}><sphereGeometry args={[8, 28, 20]} /><meshBasicMaterial color={[1.5, 1.4, 1.15]} fog={false} /></mesh>
      </group>
      <mesh ref={(m) => { ridges.current[0] = m }} geometry={hills} position={[0, 12, -170]}><meshBasicMaterial fog={false} /></mesh>
      <mesh ref={(m) => { ridges.current[1] = m }} geometry={hills} position={[60, 12, 170]} rotation={[0, Math.PI, 0]}><meshBasicMaterial fog={false} /></mesh>
    </>
  )
}

const above = { evening: new Color('#a99be0'), day: new Color('#cfe2ff') }
const below = { evening: new Color('#7a4a35'), day: new Color('#9a8a78') }
const beam = { evening: new Color('#c3c8ff'), day: new Color('#fff0d6') }

const bright = new Color('#fff6e8'), tiles = new Color('#fffaf2')

/** The lamps of the cinema, measured from its door. */
const lamps = [
  { at: [0, 4.3, -5.5], color: '#ffd6a3', power: 125, reach: 24 },
  { at: [0.8, 3.2, -10], color: '#ffe2bd', power: 20, reach: 9 },
  { at: [-7.6, 3.6, -8], color: '#ffcf94', power: 52, reach: 13 },
  { at: [6.5, 3.9, -15], color: '#ffcf94', power: 52, reach: 13 },
  { at: [0, 4.5, -37.5], color: '#a9c3ff', power: 75, reach: 24 },
  { at: [0, 6, -23], color: '#ff9a5a', power: 34, reach: 17 },
] as const
const galleries = [[0, -3.5], [0, -32], [-7, -12], [7, -24], [7, -10], [-7, -26]] as const

/** The number of lights never changes, because that would make the picture stutter. */
export function Lights({ high }: { high: boolean }) {
  const scene = useThree((s) => s.scene)
  const air = useRef<HemisphereLight>(null)
  const sun = useRef<DirectionalLight>(null)
  const front = useRef<PointLight>(null)
  const sign = useRef<PointLight>(null)
  const indoors = useRef(0)
  const shops = useRef(0)
  const rooms = useRef<(PointLight | null)[]>([])
  useFrame((_, frame) => {
    const { day, floor } = get(), zone = viewZone()
    const dt = Math.min(frame, 0.1)
    light.day = light.day < 0 ? +day : MathUtils.damp(light.day, +day, 3.5, dt)
    // Daylight stops at the door: most of it reaches the mall, none of it the cinema.
    indoors.current = MathUtils.damp(indoors.current, zone === 'street' ? 0 : zone === 'mall' ? 0.25 : 1, 5, dt)
    shops.current = MathUtils.damp(shops.current, zone === 'mall' ? 1 : 0, 5, dt)
    const t = light.day * (1 - indoors.current)
    air.current!.color.lerpColors(above.evening, above.day, t)
    air.current!.groundColor.lerpColors(below.evening, below.day, t)
    air.current!.color.lerp(bright, shops.current * 0.85)
    air.current!.groundColor.lerp(tiles, shops.current)
    air.current!.intensity = MathUtils.lerp(MathUtils.lerp(2.1, 2.5, t), 1.75, shops.current)
    sun.current!.color.lerpColors(beam.evening, beam.day, t)
    // The cinema and the upper floors have no daylight, only a little light to give things shape.
    const deep = zone === 'lobby' || zone === 'hall' || (zone === 'mall' && floor > 0)
    sun.current!.intensity = deep ? 0.8 : MathUtils.lerp(2.1, 3.6, light.day)
    // The same lamps serve the cinema and, while we are there, the floor of the mall we are on.
    rooms.current.forEach((lamp, i) => {
      const at = lamps[i]
      if ((zone === 'mall' || zone === 'street') && (floor < TOP || i > 3)) {
        const [x, z] = galleries[i]
        lamp!.position.set(x, player.position.y + 1.75, z)
        lamp!.color.set('#fff0d8')
        lamp!.intensity = 9
        lamp!.distance = 12
      } else {
        lamp!.position.set(at.at[0], cinema.y + at.at[1], cinema.z + at.at[2])
        lamp!.color.set(at.color)
        lamp!.intensity = at.power
        lamp!.distance = at.reach
      }
    })
    front.current!.intensity = 70 * (1 - 0.75 * light.day)
    sign.current!.intensity = 110 * (1 - light.day)
    const fog = scene.fog as Fog
    fog.color.lerpColors(haze.evening, haze.day, light.day)
    fog.near = MathUtils.lerp(60, 90, light.day)
    fog.far = MathUtils.lerp(260, 420, light.day)
  })
  return (
    <>
      <fog attach="fog" args={['#3a1a34', 60, 260]} />
      <hemisphereLight ref={air} />
      <directionalLight ref={sun} position={[-22, 34, 30]} castShadow={high} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-44, 44, 44, -44, 1, 120]} />
      </directionalLight>
      <pointLight ref={front} position={[0, 3.6, 4.2]} color="#ffb45a" distance={18} />
      <pointLight ref={sign} position={[0, 11, 9]} color="#ff9a9a" distance={26} />
      {lamps.map((_, i) => <pointLight key={i} ref={(p) => { rooms.current[i] = p }} />)}
    </>
  )
}

export function DaySwitch() {
  const day = useDay()
  const zone = useWorld((s) => s.zone)
  const floor = useWorld((s) => s.floor)
  const panel = useWorld((s) => s.panel)
  if (!(zone === 'street' || (zone === 'mall' && floor === 0)) || panel) return null
  return (
    <button type="button" className="day-switch" aria-pressed={day} onClick={() => useWorld.setState({ day: !day })}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {day ? <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" /> : <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>}
      </svg>
      {day ? 'Evening' : 'Daylight'}
    </button>
  )
}
