import type { Art } from './api'

// Posters are drawn in code, so a movie looks good before
// anyone uploads a picture for it.

export const artworks: Record<Art, string> = {
  stadium: 'Stadium', desert: 'Desert', neon: 'Neon city', reel: 'Film reel', lantern: 'Lantern', noir: 'Noir',
}

type Ctx = CanvasRenderingContext2D

function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

function sky(c: Ctx, w: number, h: number, ...stops: string[]) {
  const g = c.createLinearGradient(0, 0, 0, h)
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color))
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
}

function glow(c: Ctx, x: number, y: number, r: number, color: string, alpha = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'transparent')
  c.save()
  c.globalAlpha = alpha
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
}

function dunes(c: Ctx, w: number, h: number, base: number, height: number, color: string, shift: number) {
  c.beginPath()
  c.moveTo(0, h)
  for (let x = 0; x <= w; x += 4) c.lineTo(x, base - Math.sin((x / w) * 4 + shift) * height - Math.sin((x / w) * 9 + shift * 2) * height * 0.3)
  c.lineTo(w, h)
  c.fillStyle = color
  c.fill()
}

const draw: Record<Art, (c: Ctx, w: number, h: number, r: () => number) => void> = {
  stadium(c, w, h, r) {
    sky(c, w, h, '#050b0a', '#0d2018', '#123524')
    for (let i = 0; i < 700; i++) {
      c.fillStyle = `hsla(${r() * 60 + 10},60%,${40 + r() * 40}%,${0.15 + r() * 0.4})`
      c.fillRect(r() * w, h * (0.36 + r() * 0.2), 2, 2)
    }
    c.fillStyle = '#1c6b35'
    c.fillRect(0, h * 0.58, w, h * 0.42)
    for (let i = 0; i < 9; i += 2) {
      c.fillStyle = 'rgba(255,255,255,.05)'
      c.beginPath()
      c.moveTo(w * (0.3 + i * 0.045), h * 0.58)
      c.lineTo(w * (0.345 + i * 0.045), h * 0.58)
      c.lineTo(w * (i * 0.17 - 0.1), h)
      c.lineTo(w * (i * 0.17 - 0.27), h)
      c.fill()
    }
    c.strokeStyle = 'rgba(255,255,255,.75)'
    c.lineWidth = w / 220
    c.beginPath()
    c.ellipse(w / 2, h * 0.76, w * 0.2, h * 0.075, 0, 0, 7)
    c.moveTo(0, h * 0.76)
    c.lineTo(w, h * 0.76)
    c.stroke()
    for (const x of [0.12, 0.37, 0.63, 0.88]) {
      glow(c, w * x, h * 0.2, w * 0.24, '#cfe8c9', 0.75)
      glow(c, w * x, h * 0.2, w * 0.06, '#ffffff')
    }
  },
  desert(c, w, h) {
    sky(c, w, h, '#2a0f16', '#a33d17', '#f3a53a')
    glow(c, w * 0.62, h * 0.4, w * 0.5, '#ffb347', 0.7)
    c.fillStyle = '#ffe7b0'
    c.beginPath()
    c.arc(w * 0.62, h * 0.4, Math.min(w, h) * 0.13, 0, 7)
    c.fill()
    dunes(c, w, h, h * 0.62, h * 0.05, '#b3541e', 0.4)
    dunes(c, w, h, h * 0.74, h * 0.07, '#7c3014', 2.2)
    dunes(c, w, h, h * 0.88, h * 0.06, '#34120d', 4)
    c.fillStyle = '#1a0908'
    if (h > w) for (let i = 0; i < 4; i++) c.fillRect(w * (0.24 + i * 0.045), h * (0.675 + i * 0.012), w * 0.009, h * 0.05)
  },
  neon(c, w, h, r) {
    sky(c, w, h, '#0a0622', '#3a0f52', '#c02a63')
    glow(c, w * 0.5, h * 0.62, w * 0.6, '#ff3d81', 0.5)
    for (let layer = 0; layer < 3; layer++) {
      for (let x = -10; x < w; ) {
        const bw = w * (0.05 + r() * 0.07)
        const bh = h * (0.18 + r() * 0.3 + layer * 0.02)
        const top = h * (0.72 + layer * 0.14) - bh
        c.fillStyle = ['#2b1050', '#1a0a36', '#0b0519'][layer]
        c.fillRect(x, top, bw, h)
        for (let y = top + 8; y < h; y += h * 0.032)
          for (let k = x + 5; k < x + bw - 6; k += w * 0.016)
            if (r() > 0.62) {
              c.fillStyle = ['#ff77b7', '#56e0ff', '#ffcf5c'][Math.floor(r() * 3)]
              c.globalAlpha = 0.35 + layer * 0.25
              c.fillRect(k, y, w * 0.007, h * 0.012)
              c.globalAlpha = 1
            }
        x += bw + 2
      }
    }
  },
  reel(c, w, h) {
    sky(c, w, h, '#2b0d12', '#6b1420', '#1c0709')
    const s = Math.min(w, h)
    for (const [x, y, size] of [[0.36, 0.42, 0.3], [0.72, 0.6, 0.2]] as const) {
      glow(c, w * x, h * y, s * size * 1.8, '#f7a516', 0.35)
      c.fillStyle = '#f7a516'
      c.beginPath()
      c.arc(w * x, h * y, s * size, 0, 7)
      c.fill()
      c.fillStyle = '#2b0d12'
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + size
        c.beginPath()
        c.arc(w * x + Math.cos(a) * s * size * 0.6, h * y + Math.sin(a) * s * size * 0.6, s * size * 0.2, 0, 7)
        c.fill()
      }
      c.beginPath()
      c.arc(w * x, h * y, s * size * 0.12, 0, 7)
      c.fill()
    }
    c.save()
    c.translate(0, h * 0.84)
    c.rotate(-0.06)
    c.fillStyle = '#0e0b0c'
    c.fillRect(-20, 0, w + 60, h * 0.13)
    c.fillStyle = '#f3d9a4'
    for (let x = 0; x < w + 40; x += w * 0.045) {
      c.fillRect(x, h * 0.012, w * 0.018, h * 0.018)
      c.fillRect(x, h * 0.1, w * 0.018, h * 0.018)
    }
    c.restore()
  },
  lantern(c, w, h, r) {
    sky(c, w, h, '#0a1440', '#27378a', '#e08a4a')
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(255,255,255,${r()})`
      c.fillRect(r() * w, r() * h * 0.5, 2, 2)
    }
    dunes(c, w, h, h * 0.76, h * 0.06, '#1a2456', 1)
    dunes(c, w, h, h * 0.88, h * 0.05, '#0c1230', 3)
    for (const [x, y, size] of [[0.5, 0.42, 1], [0.2, 0.28, 0.45], [0.8, 0.22, 0.38], [0.7, 0.55, 0.3], [0.3, 0.6, 0.28]] as const) {
      const s = Math.min(w, h) * 0.13 * size
      glow(c, w * x, h * y, s * 4, '#ffb52e', 0.85)
      c.fillStyle = '#ffd36b'
      c.beginPath()
      c.roundRect(w * x - s * 0.7, h * y - s, s * 1.4, s * 2, s * 0.45)
      c.fill()
      c.fillStyle = '#a8480f'
      c.fillRect(w * x - s * 0.5, h * y - s * 1.12, s, s * 0.2)
      c.fillRect(w * x - s * 0.5, h * y + s * 0.92, s, s * 0.2)
    }
  },
  noir(c, w, h, r) {
    sky(c, w, h, '#0b0d10', '#2b3138', '#14171b')
    for (const [x, bw, top] of [[0, 0.27, 0.08], [0.76, 0.3, 0.02], [0.2, 0.12, 0.3], [0.68, 0.12, 0.26]] as const) {
      c.fillStyle = '#0a0b0d'
      c.fillRect(w * x, h * top, w * bw, h)
    }
    glow(c, w * 0.5, h * 0.33, w * 0.4, '#d8dde2', 0.65)
    c.fillStyle = 'rgba(220,225,230,.13)'
    c.beginPath()
    c.moveTo(w * 0.5, h * 0.33)
    c.lineTo(w * 0.24, h)
    c.lineTo(w * 0.76, h)
    c.fill()
    c.fillStyle = '#050506'
    c.fillRect(w * 0.497, h * 0.33, w * 0.008, h * 0.5)
    const s = h * 0.06
    c.beginPath() // a figure with a hat and a long coat
    c.arc(w * 0.44, h * 0.6, s * 0.42, 0, 7)
    c.fill()
    c.fillRect(w * 0.44 - s * 0.85, h * 0.6 - s * 0.38, s * 1.7, s * 0.16)
    c.fillRect(w * 0.44 - s * 0.45, h * 0.6 - s * 0.85, s * 0.9, s * 0.55)
    c.beginPath()
    c.moveTo(w * 0.44 - s * 0.6, h * 0.63)
    c.lineTo(w * 0.44 + s * 0.6, h * 0.63)
    c.lineTo(w * 0.44 + s * 0.95, h * 0.86)
    c.lineTo(w * 0.44 - s * 0.95, h * 0.86)
    c.fill()
    c.strokeStyle = 'rgba(220,230,240,.2)'
    c.beginPath()
    for (let i = 0; i < 130; i++) {
      const x = r() * w * 1.1, y = r() * h
      c.moveTo(x, y)
      c.lineTo(x - 5, y + 24)
    }
    c.stroke()
  },
}

/** The same art on a canvas that is already there, for the 3D cinema. */
export function drawArt(c: Ctx, art: Art, w: number, h: number) {
  c.save()
  c.beginPath()
  c.rect(0, 0, w, h)
  c.clip()
  ;(draw[art] ?? draw.reel)(c, w, h, random(art.length * 7919 + 3))
  c.restore()
}

const images = new Map<string, string>()

/** The drawn art as a tall poster or as a wide backdrop. */
export function drawn(art: Art, wide = false) {
  const key = art + wide
  let url = images.get(key)
  if (!url) {
    const canvas = document.createElement('canvas')
    const [w, h] = wide ? [1280, 640] : [480, 720]
    canvas.width = w
    canvas.height = h
    ;(draw[art] ?? draw.reel)(canvas.getContext('2d')!, w, h, random(art.length * 7919 + 3))
    url = canvas.toDataURL('image/jpeg', 0.86)
    images.set(key, url)
  }
  return url
}

type Pictured = { art: Art; poster: number; id?: number; movie_id?: number }

/** The uploaded poster if there is one, otherwise the drawn art. */
export const picture = (m: Pictured, wide = false) =>
  m.poster ? `/api/movies/${m.movie_id ?? m.id}/poster?v=${m.poster}` : drawn(m.art, wide)
