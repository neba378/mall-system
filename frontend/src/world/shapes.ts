import { BoxGeometry, BufferAttribute, Color, PlaneGeometry, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Centre, size and colour of one box. */
export type Block = [x: number, y: number, z: number, w: number, h: number, d: number, color: string]

/** Many still boxes in one shape, so that hundreds cost one draw. Needs a material with vertexColors. */
export function blocks(list: Block[]) {
  const c = new Color()
  return mergeGeometries(list.map(([x, y, z, w, h, d, color]) => {
    const g = new BoxGeometry(w, h, d).translate(x, y, z)
    c.set(color)
    const colors = new Float32Array(72)
    for (let i = 0; i < 24; i++) c.toArray(colors, i * 3)
    return g.setAttribute('color', new BufferAttribute(colors, 3))
  }))
}

/** Floors: flat pieces whose tiles line up across all of them. */
export function floors(list: [x: number, y: number, z: number, w: number, d: number][], tile = 2.4) {
  return mergeGeometries(list.map(([x, y, z, w, d]) => {
    const g = new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z)
    const { position, uv } = g.attributes
    for (let i = 0; i < 4; i++) uv.setXY(i, position.getX(i) / tile, position.getZ(i) / tile)
    return g
  }))
}

export interface Card { x: number; y: number; z: number; w: number; h: number; turn: number; cell: number }
/** Pictures cut from one sheet of `cols` by `rows`. */
export function cards(list: Card[], cols: number, rows: number): BufferGeometry {
  return mergeGeometries(list.map(({ x, y, z, w, h, turn, cell }) => {
    const g = new PlaneGeometry(w, h).rotateY(turn).translate(x, y, z)
    const { uv } = g.attributes
    for (let i = 0; i < 4; i++) uv.setXY(i, ((cell % cols) + uv.getX(i)) / cols, 1 - (Math.floor(cell / cols) + 1 - uv.getY(i)) / rows)
    return g
  }))
}
