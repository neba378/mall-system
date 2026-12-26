import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MathUtils, Vector3, type Group, type PerspectiveCamera } from 'three'
import { useMovies, useOrders, useSession, useShow, type Movie, type SeatNow } from '../api'
import { homeFor } from '../format'
import { Button, Loading, Logo } from '../ui'
import { Hall, Lobby } from './Cinema'
import { City } from './City'
import { Atrium } from './Atrium'
import { blocked } from './buildings'
import { atrium, cinema, floorNames, shaft, TOP } from './floors'
import { Mall } from './Mall'
import { orbit, resetOrbit, REST, turn as turnCamera, useOrbit } from './orbit'
import { Panels, upcoming } from './Panels'
import { Person } from './People'
import { endLift, endRide, get, moveLift, mySeat, openDesk, openLift, openUsher, player, ride, RIDE_ENDS, RIDE_STOPS, set, sit, seatView, spots, takeLift, useDay, useSeatView, useWorld, walkable, walkTo, zoneAt } from './state'
import { DaySwitch, Lights } from './Sky'
import { loadFonts, nextShows } from './textures'
import { Taxi } from './Vehicles'

const keys = new Set<string>()
const directions: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
}

function useKeys() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, .panel') || e.ctrlKey || e.metaKey) return
      if (directions[e.code] || spins[e.code]) { keys.add(e.code); e.preventDefault() }
    }
    const up = (e: KeyboardEvent) => keys.delete(e.code)
    const clear = () => keys.clear()
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', clear)
    return () => { clear(); removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear) }
  }, [])
}

const spins: Record<string, number> = { KeyQ: -1, KeyE: 1 }

const guest = { skin: '#7d4b30', top: '#f7a516', bottom: '#26304a', hair: '#140d0b', style: 'afro' } as const

/** True while the camera is so close that the guest would fill the picture. */
const hidden = { guest: false }

function Player() {
  const group = useRef<Group>(null)
  const speed = useRef(0)
  useFrame((_, frame) => {
    const dt = Math.min(frame, 0.1)
    const { phase, panel } = get()
    let dx = 0, dz = 0, pace = 0
    if (phase === 'ride') {
      ride.time += dt
      const t = ride.time - RIDE_STOPS
      if (t > 0.7) { // out of the taxi, onto the pavement
        player.visible = true
        const p = Math.min(1, (t - 0.7) / 1.5)
        const z = MathUtils.lerp(11, spots.curb[1], p)
        dz = p < 1 ? -1 : 0
        pace = p < 1 ? 1.6 : 0
        player.position.set(0, 0, z)
      }
      if (ride.time >= RIDE_ENDS) endRide()
    } else {
      ride.time += dt // the taxi drives off by itself
      const step = moveLift(dt)
      if (phase === 'lift') { pace = step.pace; dz = step.dz }
      if (!panel && phase === 'walk') {
        let right = 0, down = 0
        for (const k of keys) {
          if (spins[k]) { turnCamera(spins[k] * dt * 1.8, 0); continue }
          right += directions[k][0]
          down += directions[k][1]
        }
        // "Forward" is always away from the camera.
        dx = right * Math.cos(orbit.yaw) + down * Math.sin(orbit.yaw)
        dz = down * Math.cos(orbit.yaw) - right * Math.sin(orbit.yaw)
        if (right || down) {
          if (get().above) set({ above: false })
          player.path = []
          player.arrived = null
          pace = 4.2
          const step = (pace * dt) / Math.hypot(dx, dz)
          const p = player.position
          if (walkable(p.x + dx * step, p.z)) p.x += dx * step
          if (walkable(p.x, p.z + dz * step)) p.z += dz * step
        } else if (player.path.length) {
          pace = 5
          let left = pace * dt
          while (left > 0 && player.path.length) {
            const [x, z] = player.path[0]
            dx = x - player.position.x
            dz = z - player.position.z
            const d = Math.hypot(dx, dz)
            if (d <= left) { player.position.x = x; player.position.z = z; player.path.shift(); left -= d } else {
              player.position.x += (dx / d) * left
              player.position.z += (dz / d) * left
              left = 0
            }
          }
          if (!player.path.length) { const done = player.arrived; player.arrived = null; done?.() }
        }
      }
      const zone = zoneAt(player.position.z)
      if (zone !== get().zone) { set({ zone }); resetOrbit() } // the camera follows through the door
    }
    if (dx || dz) player.heading = Math.atan2(dx, dz)
    speed.current = MathUtils.damp(speed.current, pace, 12, dt)
    const g = group.current!
    g.position.copy(player.position)
    g.visible = player.visible && phase !== 'seat' && panel?.kind !== 'desk' && panel?.kind !== 'usher' && !hidden.guest
    const turn = Math.atan2(Math.sin(player.heading - g.rotation.y), Math.cos(player.heading - g.rotation.y))
    g.rotation.y += turn * Math.min(1, dt * 11)
  })
  return <group ref={group}><Person look={guest} speed={speed} /></group>
}

const wanted = new Vector3(), near = new Vector3(), look = new Vector3(), looking = new Vector3(20, 3, 6)

/** Is there a house between the camera in the air and the mall? */
const hides = () => [0.45, 0.55, 0.65, 0.75, 0.85, 1].some((t) =>
  blocked(MathUtils.lerp(look.x, wanted.x, t), MathUtils.lerp(look.y, wanted.y, t), MathUtils.lerp(look.z, wanted.z, t), t === 1 ? 4 : 8))

function CameraRig() {
  const { camera, size, pointer } = useThree()
  const started = useRef(false)
  const shift = useRef({ x: 0, y: 0 })
  const above3D = useRef(false)
  useOrbit()
  useFrame((_, frame) => {
    const dt = Math.min(frame, 0.1)
    const { phase, panel, zone, above } = get()
    const p = player.position
    const tall = size.height > size.width
    const sheet = size.width <= 560 // the panel opens from the bottom, as in styles.css
    let calm = 3.2, fov = 52
    const picking = seatView()

    if (picking) {
      // Straight over the seats, as far up as it takes to see them all beside the panel.
      const free = { x: sheet ? size.width : size.width - Math.min(460, size.width), y: sheet ? size.height * 0.28 : size.height }
      const far = MathUtils.clamp(Math.max(21.5 / ((22.4 * free.x) / size.height), 15 / ((22.4 * free.y) / size.height)), 1, 2.8)
      const side = MathUtils.clamp(orbit.yaw, -0.6, 0.6)
      look.set(0, cinema.y, cinema.z - 30.5)
      wanted.set(look.x + Math.sin(side) * 23 * far, cinema.y + 17.5 * far, look.z + Math.cos(side) * 14.5 * far)
      calm = 9
    } else if (phase === 'ride') {
      const t = ride.time
      const arrive = MathUtils.smoothstep(t, 2.6, RIDE_STOPS + 0.4)
      wanted.set(MathUtils.lerp(ride.taxiX - 7.5, 5.5, arrive), MathUtils.lerp(1.5, tall ? 8 : 7, arrive), MathUtils.lerp(15.6, tall ? 40 : 32, arrive))
      look.set(MathUtils.lerp(ride.taxiX, 0, arrive), MathUtils.lerp(1.6, 7.5, arrive), MathUtils.lerp(12, 0, arrive))
      calm = 9
      if (!started.current) { camera.position.copy(wanted); looking.copy(look); started.current = true }
    } else if (phase === 'seat') {
      // The true view from this seat. The lens gets wider when the screen does not fit.
      const seat = mySeat()
      wanted.set(seat.x + pointer.x * 0.25, cinema.y + 2.05, cinema.z + seat.z)
      const dx = -wanted.x, dz = cinema.z - 41.3 - wanted.z, distance = Math.hypot(dx, dz)
      const yaw = Math.atan2(-dx, -dz) + orbit.yaw
      look.set(wanted.x - Math.sin(yaw) * distance, cinema.y + 4 + (REST.tilt - orbit.tilt) * distance, wanted.z - Math.cos(yaw) * distance)
      fov = MathUtils.clamp(MathUtils.radToDeg(2 * Math.atan(8.4 / distance / (size.width / size.height))), 52, 82)
      calm = 2
    } else if (panel?.kind === 'desk') {
      wanted.set(0.35, cinema.y + 1.75, cinema.z - (sheet ? 9.1 : 10))
      look.set(0, cinema.y + (sheet ? 1.62 : 1.42), cinema.z - 12.7)
    } else if (panel?.kind === 'usher') {
      wanted.set(5.4, cinema.y + 1.7, cinema.z - 13.9)
      look.set(4.6, cinema.y + 1.4, cinema.z - 16.8)
    } else {
      const sin = Math.sin(orbit.yaw), cos = Math.cos(orbit.yaw)
      if (above) {
        // High over the mall, drifting slowly until the visitor takes over.
        if (performance.now() - orbit.touched > 2500) orbit.yaw += dt * 0.07
        const distance = (tall ? 118 : 92) * orbit.zoom, tilt = Math.max(0.55, orbit.tilt)
        look.set(2, 6, 0)
        wanted.set(2 + sin * Math.cos(tilt) * distance, 6 + Math.sin(tilt) * distance, cos * Math.cos(tilt) * distance)
        while (hides()) wanted.y += 1 // rise until no roof is in the way
        calm = performance.now() - orbit.touched < 700 ? 6 : 2.2
      } else {
        const distance = (tall ? 7.8 : 6.4) * orbit.zoom * (phase === 'lift' ? 1.25 : 1)
        // At rest the camera looks ahead of the guest. From far or high it looks at the guest.
        const ahead = MathUtils.clamp(2 - orbit.zoom, 0, 1) * MathUtils.clamp(1 - (orbit.tilt - REST.tilt) / 0.6, 0, 1)
        const eye = zone === 'street' || (zone === 'mall' && get().floor === 0) ? 2.6 : 1.55
        look.set(p.x - sin * 3.5 * ahead, p.y + MathUtils.lerp(1.3, eye, ahead) + Math.max(0, REST.tilt - orbit.tilt) * 12, p.z - cos * 3.5 * ahead)
        // Come closer when a house is in the way.
        let clear = distance
        for (let d = 0.8; d <= distance && zone === 'street'; d += 0.5) {
          wanted.set(p.x + sin * Math.cos(orbit.tilt) * d, 1.5 + Math.sin(orbit.tilt) * d, p.z + cos * Math.cos(orbit.tilt) * d)
          if (blocked(wanted.x, wanted.y, wanted.z)) { clear = Math.max(0.8, d - 0.5); break }
        }
        // In the mall the lift shaft is in the way, unless the guest is riding in it.
        for (let d = 0.6; d <= distance && zone === 'mall' && phase !== 'lift'; d += 0.2) {
          const x = p.x + sin * Math.cos(orbit.tilt) * d, z = p.z + cos * Math.cos(orbit.tilt) * d
          if (Math.abs(x) < shaft.x + 0.4 && z < shaft.front + 0.4 && z > shaft.back - 0.4) { clear = Math.max(0.8, d - 0.2); break }
        }
        wanted.set(p.x + sin * Math.cos(orbit.tilt) * clear, p.y + Math.max(0.35, 1.5 + Math.sin(orbit.tilt) * clear), p.z + cos * Math.cos(orbit.tilt) * clear)
        // Stay in the same room as the guest.
        if (zone === 'mall') {
          wanted.x = MathUtils.clamp(wanted.x, -8.9, 8.9)
          wanted.z = MathUtils.clamp(wanted.z, -35.3, -0.9)
          // The next gallery is just overhead, except in the lift and on the top floor.
          if (phase === 'lift') calm = 6
          else wanted.y = Math.min(wanted.y, get().floor === TOP ? atrium.ceiling - 0.5 : p.y + 2.75)
        } else if (zone !== 'street') {
          const z = wanted.z - cinema.z
          wanted.x = MathUtils.clamp(wanted.x, -10.3, 10.3)
          wanted.y = Math.min(wanted.y, cinema.y + (zone === 'lobby' ? 4.2 : 7.8))
          wanted.z = cinema.z + MathUtils.clamp(z, zone === 'lobby' ? (Math.abs(wanted.x) < 4 ? -14.3 : -17.2) : -40, zone === 'lobby' ? -0.9 : -18.9)
        }
        if (performance.now() - orbit.touched < 700) calm = 11
      }
    }
    // Between the hall seen from above and the guest there are walls: cut, do not fly.
    if (picking !== above3D.current) {
      above3D.current = picking
      if (picking) resetOrbit()
      camera.position.copy(wanted)
      looking.copy(look)
    }
    hidden.guest = !above && phase === 'walk' && camera.position.distanceTo(near.set(p.x, p.y + 1.5, p.z)) < 1.3
    camera.position.x = MathUtils.damp(camera.position.x, wanted.x, calm, dt)
    camera.position.y = MathUtils.damp(camera.position.y, wanted.y, calm, dt)
    camera.position.z = MathUtils.damp(camera.position.z, wanted.z, calm, dt)
    // Go through doors, not through walls.
    const c = camera.position
    const cz = c.z - cinema.z // from the cinema's door
    if (!picking && !above && zone !== 'hall' && ((c.y < 5 && c.z < 0.6 && c.z > -0.7) || (c.y > cinema.y && cz < 0.6 && cz > -0.7))) c.x = MathUtils.clamp(c.x, -1.3, 1.3)
    if (!picking && (zone === 'hall' || zone === 'lobby') && Math.abs(c.z - wanted.z) > 0.8 && cz < -17.4 && cz > -18.6) { c.x = MathUtils.clamp(c.x, 5.9, 7.1); c.y = Math.min(c.y, cinema.y + 3) }
    looking.x = MathUtils.damp(looking.x, look.x, calm, dt)
    looking.y = MathUtils.damp(looking.y, look.y, calm, dt)
    looking.z = MathUtils.damp(looking.z, look.z, calm, dt)
    camera.lookAt(looking)
    // Centre the scene in the part of the window that the panel leaves free.
    const s = shift.current
    s.x = MathUtils.damp(s.x, panel && !sheet ? Math.min(460, size.width) / 2 : 0, 5, dt)
    s.y = MathUtils.damp(s.y, panel && sheet ? size.height * 0.36 : 0, 5, dt)
    ;(camera as PerspectiveCamera).fov = MathUtils.damp((camera as PerspectiveCamera).fov, fov, 4, dt)
    ;(camera as PerspectiveCamera).setViewOffset(size.width, size.height, s.x, s.y, size.width, size.height)
  })
  return null
}

/** Development only: lets a test time a frame and move the guest. */
function Probe() {
  const store = useThree()
  useEffect(() => { Object.assign(window, { world: { store, player, ride, orbit, set, get, walkTo } }) }, [store])
  return null
}

function Scene({ movies, live, seats, hall, high }: { movies: Movie[]; live: Movie[]; seats: SeatNow[]; hall: string; high: boolean }) {
  const picking = useSeatView()
  const zone = useWorld((s) => s.zone)
  const floor = useWorld((s) => s.floor)
  const upstairs = zone === 'lobby' || zone === 'hall' || (zone === 'mall' && floor >= TOP - 1)
  const day = useDay()
  const above = useWorld((s) => s.above) // too far away to see reflections
  const gl = useThree((s) => s.gl)
  // Indoors the moon does not reach anything, so its shadows can rest.
  useEffect(() => { gl.shadowMap.autoUpdate = zone === 'street' && !picking }, [gl, zone, picking])
  return (
    <>
      <Lights high={high} />
      <CameraRig />
      <Player />
      <group visible={!picking && (zone === 'street' || (zone === 'mall' && floor === 0))}><City high={high} reflect={high && zone === 'street' && !above && !day} /><Taxi /><Mall movies={movies} /></group>
      <group visible={!picking && zone !== 'hall' && !above}><Atrium movies={movies} /></group>
      <group position={[0, cinema.y, cinema.z]}>
        <group visible={upstairs && !picking}><Lobby movies={movies} live={live} hall={hall} /></group>
        <group visible={picking || zone === 'hall' || zone === 'lobby'}><Hall movies={movies} seats={seats} /></group>
      </group>
      {high && (
        <EffectComposer multisampling={2}>
          <Bloom mipmapBlur intensity={zone === 'mall' ? 0.35 : day ? 0.3 : 0.75} luminanceThreshold={zone === 'mall' ? 1.35 : day ? 1.6 : 1} luminanceSmoothing={0.2} />
          <Vignette darkness={day ? 0.25 : 0.5} offset={0.3} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  )
}

const none: Movie[] = [], noSeats: SeatNow[] = []

export default function World() {
  const [ready, setReady] = useState(false)
  const high = useWorld((s) => s.high)
  const [soft, setSoft] = useState(false)
  // Below 40 frames a second: first draw fewer pixels, then drop the reflections, shadows and glow.
  const slower = () => (soft || !high ? set({ high: false }) : setSoft(true))
  const { data } = useMovies()
  const live = useMemo(() => data ?? none, [data])
  // Posters are only painted again when what they say changes, not after every sale.
  const key = JSON.stringify(live.map((m) => [m.id, m.title, m.art, m.poster, m.showtimes.map((s) => [s.id, s.starts_at, s.taken >= s.seats])]))
  const movies = useMemo(() => live, [key])
  const { user } = useSession()
  const orders = useOrders(user?.role === 'customer')
  const paid = upcoming(orders.data)
  const hallOpen = paid.length > 0 || (!!user && user.role !== 'customer')
  // The hall shows the visitor's own showing, or else the next one.
  const usual = paid[0]?.show.id ?? nextShows(live)[0]?.show.id ?? null
  const show = useWorld((s) => s.show) ?? usual
  useEffect(() => { if (get().show === null && usual !== null && data && (orders.data || user?.role !== 'customer')) set({ show: usual }) }, [usual, data, orders.data, user])
  const plan = useShow(show)
  const seats = plan.data?.seats ?? noSeats
  useEffect(() => {
    // A held seat is not a ticket yet: only paid seats count as the visitor's own place.
    const own = paid.filter((o) => o.show.id === show).flatMap((o) => o.tickets.map((t) => t.row + t.number))
    set({ mine: seats.filter((s) => own.includes(s.row + s.number)).map((s) => s.id) })
  }, [seats, show, orders.data])
  useKeys()
  useEffect(() => { set({ hallOpen }) }, [hallOpen])
  useEffect(() => {
    // Phones start with the lighter picture. Slow computers switch to it by themselves.
    if (matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4) set({ high: false })
    loadFonts().finally(() => setReady(true))
    endLift()
    set({ chosen: [], show: null, panel: null })
    if (get().phase !== 'ride') set({ phase: 'walk', above: false }) // coming back from another page
    return () => { document.body.style.cursor = '' }
  }, [])
  if (!ready) return <div className="world-loading"><Logo /><Loading label="Calling your taxi" /></div>
  return (
    <div className="world">
      <Canvas shadows={high ? 'percentage' : false} dpr={!high ? [1, 1.3] : soft ? 0.8 : [1, 1.6]} camera={{ fov: 52, near: 0.1, far: 500 }} gl={{ antialias: !high, powerPreference: 'high-performance' }}
        aria-label="A 3D view of Gurd Shola in Addis Ababa, with Century Mall and its cinema on the fifth floor. Everything here is also in the buttons and on the ordinary booking pages.">
        {import.meta.env.DEV && <Probe />}
        <PerformanceMonitor bounds={() => [40, 1000]} onDecline={slower} />
        <Scene movies={movies} live={live} seats={seats} hall={plan.data?.show.hall ?? 'Cinema'} high={high} />
      </Canvas>
      <Hud hallOpen={hallOpen} />
      <Panels hallOpen={hallOpen} />
    </div>
  )
}

const touch = matchMedia('(pointer: coarse)').matches

function seeCity() {
  player.path = []
  player.arrived = null
  Object.assign(orbit, { yaw: 0.5, tilt: 0.62, zoom: 1 })
  set({ above: true })
}

function Hud({ hallOpen }: { hallOpen: boolean }) {
  const { user } = useSession()
  const { phase, zone, floor, panel, above } = useWorld()
  const orders = useOrders(user?.role === 'customer')
  const held = orders.data?.find((o) => o.status === 'held' && new Date(o.expires_at!) > new Date())
  useEffect(() => { if (phase === 'seat') resetOrbit() }, [phase])
  const next = zone === 'street' ? { label: 'Enter the mall', go: () => walkTo(spots.mall) }
    : zone === 'mall' ? (floor === TOP ? { label: 'Enter the cinema', go: () => walkTo(spots.entrance) } : { label: 'Take the lift to the cinema', go: () => takeLift(TOP) })
    : zone === 'hall' ? { label: 'Take a seat', go: sit }
    : hallOpen && user ? { label: 'Go to the hall', go: openUsher }
    : { label: 'Talk to the receptionist', go: openDesk }
  return (
    <>
      <div className="hud-top">
        <Logo />
        <div className="row">
          <Link className="button quiet small" to="/">Simple view</Link>
          <Link className="button quiet small" to={user ? (user.role === 'customer' ? '/tickets' : homeFor[user.role]) : '/sign-in'} state={user ? undefined : { from: '/3d' }}>
            {!user ? 'Sign in' : user.role === 'customer' ? 'My tickets' : 'My work'}
          </Link>
        </div>
      </div>
      <DaySwitch />
      {phase === 'ride' && <div className="arrival"><h1>More than<br />just a <em>movie.</em></h1></div>}
      {!panel && (
        <div className="hud-bottom">
          {phase === 'ride' ? <Button kind="quiet" onClick={endRide}>Skip the ride</Button>
            : phase === 'seat' ? <Button kind="quiet" onClick={() => { resetOrbit(); set({ phase: 'walk' }) }}>Stand up</Button>
            : phase === 'lift' ? <p className="floor-now" role="status"><b>{floor + 1}</b> {floorNames[floor][0]}</p>
            : above ? <><p>Drag to circle the city, {touch ? 'pinch' : 'scroll'} to zoom</p><Button onClick={() => { resetOrbit(); set({ above: false }) }}>Back to the street</Button></>
            : <>
                <p>{touch ? 'Drag to look around, pinch to zoom, tap the floor to walk' : 'Drag to look around, scroll to zoom, click the floor to walk'}</p>
                <div className="row">
                  {zone === 'street' && <Button kind="quiet" onClick={seeCity}>See the city</Button>}
                  {zone === 'mall' && <Button kind="quiet" onClick={openLift}>Choose a floor</Button>}
                  {held && <Button kind="quiet" onClick={() => set({ panel: { kind: 'order', id: held.id }, show: held.show.id })}>Pay for your seats</Button>}
                  <Button onClick={next.go}>{next.label}</Button>
                </div>
              </>}
        </div>
      )}
    </>
  )
}
