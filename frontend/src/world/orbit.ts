import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { MathUtils } from 'three'
import { get, seatView, type Zone } from './state'

/** Where the visitor looks from: turned around the guest, tilted, and near or far. */
export const REST = { yaw: 0, tilt: 0.22, zoom: 1 }
export const orbit = { ...REST, touched: -Infinity }

const farthest: Record<Zone, number> = { street: 11, mall: 1.9, lobby: 1.7, hall: 2.4 }

/** Back behind the guest, by the shortest way round. */
export function resetOrbit() {
  orbit.yaw = REST.yaw
  orbit.tilt = REST.tilt
  orbit.zoom = REST.zoom
}

export function turn(yaw: number, tilt: number) {
  if ((get().panel && !seatView()) || get().phase === 'ride') return
  orbit.yaw = MathUtils.euclideanModulo(orbit.yaw + yaw + Math.PI, Math.PI * 2) - Math.PI
  orbit.tilt = MathUtils.clamp(orbit.tilt + tilt, -0.12, 1.4)
  orbit.touched = performance.now()
}

export function zoom(factor: number) {
  if (get().panel || get().phase !== 'walk') return
  orbit.zoom = MathUtils.clamp(orbit.zoom * factor, 0.45, get().above ? 1.5 : farthest[get().zone])
  orbit.touched = performance.now()
}

/**
 * Touch screens: one or two fingers turn, pinching zooms. Mouse: drag turns, the wheel zooms.
 * Touchpads: two fingers turn, pinching zooms. A short tap still means "walk here".
 */
export function useOrbit() {
  const canvas = useThree((s) => s.gl.domElement)
  useEffect(() => {
    const fingers = new Map<number, { x: number; y: number }>()
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    const down = (e: PointerEvent) => { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }) }
    const move = (e: PointerEvent) => {
      const finger = fingers.get(e.pointerId)
      if (!finger) return
      const before = fingers.size === 2 ? spread() : 0
      // With two fingers each one reports its own move, so each counts for half.
      turn(-((e.clientX - finger.x) * 0.0062) / fingers.size, ((e.clientY - finger.y) * 0.0045) / fingers.size)
      finger.x = e.clientX
      finger.y = e.clientY
      if (before > 20) zoom(before / Math.max(20, spread()))
    }
    const up = (e: PointerEvent) => { fingers.delete(e.pointerId) }
    const clear = () => fingers.clear()
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      // A mouse wheel moves in big straight steps. A touchpad moves in small ones, in any direction.
      const mouse = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50)
      if (e.ctrlKey) zoom(Math.exp(MathUtils.clamp(e.deltaY, -40, 40) * 0.012))
      else if (mouse) zoom(e.deltaY > 0 ? 1.16 : 1 / 1.16)
      else turn(e.deltaX * 0.004, e.deltaY * 0.003)
    }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('wheel', wheel, { passive: false })
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    addEventListener('blur', clear)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('wheel', wheel)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      removeEventListener('blur', clear)
    }
  }, [canvas])
}
