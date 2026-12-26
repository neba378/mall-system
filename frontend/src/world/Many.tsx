import type { ThreeElements } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import { Object3D, type InstancedMesh } from 'three'

export interface Place {
  position: number[]
  rotation?: number[]
  scale?: number
}

/** Many copies of one still shape, drawn in one go. */
export function Many({ at, children, ...rest }: { at: Place[] } & Omit<ThreeElements['instancedMesh'], 'args'>) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new Object3D()
    at.forEach(({ position: [x, y, z], rotation: [a, b, c] = [0, 0, 0], scale = 1 }, i) => {
      o.position.set(x, y, z)
      o.rotation.set(a, b, c)
      o.scale.setScalar(scale)
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
    })
    ref.current!.instanceMatrix.needsUpdate = true
    ref.current!.computeBoundingSphere()
  })
  return <instancedMesh key={at.length} ref={ref} args={[undefined, undefined, at.length]} {...rest}>{children}</instancedMesh>
}
