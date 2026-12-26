import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import type { Movie } from '../api'
import { when } from '../format'
import { drawArt, picture } from '../art'

const FONT = "Alata, 'Noto Sans Ethiopic', sans-serif"
export const loadFonts = () => Promise.all([document.fonts.load('40px Alata', 'CENTURY MALL'), document.fonts.load("40px 'Noto Sans Ethiopic'", 'ሲኒማ')])

export function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  if (repeat) {
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.repeat.set(...repeat)
  }
  return texture
}

export function fit(c: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, size: number) {
  c.font = `${size}px ${FONT}`
  const width = c.measureText(text).width
  if (width > max) c.font = `${(size * max) / width}px ${FONT}`
  c.fillText(text, x, y)
}

/** White text on nothing: the material gives it its colour and glow. */
export const textTexture = (text: string, w: number, h: number) =>
  paint(w, h, (c) => {
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    fit(c, text, w / 2, h * 0.53, w * 0.94, h * 0.78)
  })

export const signTexture = (top: string, bottom: string, back: string, ink: string) =>
  paint(512, 160, (c) => {
    c.fillStyle = back
    c.fillRect(0, 0, 512, 160)
    c.fillStyle = ink
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    fit(c, top, 256, 58, 470, 76)
    fit(c, bottom, 256, 124, 470, 42)
  })

function wrap(c: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && c.measureText(line + ' ' + word).width > max) { lines.push(line); line = word } else line = line ? line + ' ' + word : word
  }
  return [...lines, line].slice(0, 4)
}

const photos = new Map<string, Promise<HTMLImageElement>>()
function photo(m: Movie) {
  const url = picture(m)
  let image = photos.get(url)
  if (!image) {
    image = new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = no; i.src = url })
    photos.set(url, image)
  }
  return image
}

/** Paints with the drawn art at once, and again when the uploaded posters have arrived. */
export function paintMovies(w: number, h: number, movies: Movie[], draw: (c: CanvasRenderingContext2D, art: (m: Movie, w: number, h: number) => void) => void) {
  const ready = new Map<number, HTMLImageElement>()
  const all = (c: CanvasRenderingContext2D) => draw(c, (m, w, h) => {
    const image = ready.get(m.id)
    if (!image) return drawArt(c, m.art, w, h)
    const scale = Math.max(w / image.width, h / image.height), iw = w / scale, ih = h / scale
    c.drawImage(image, (image.width - iw) / 2, (image.height - ih) * 0.25, iw, ih, 0, 0, w, h)
  })
  const texture = paint(w, h, all)
  for (const m of movies) {
    if (m.poster) photo(m).then((image) => { ready.set(m.id, image); const c = (texture.image as HTMLCanvasElement).getContext('2d')!; c.reset(); all(c); texture.needsUpdate = true }, () => {})
  }
  return texture
}

const soldOut = (m: Movie) => m.showtimes.length > 0 && m.showtimes.every((s) => s.taken >= s.seats)
export const posterTexture = (movie: Movie) =>
  paintMovies(512, 768, [movie], (c, art) => {
    art(movie, 512, 768)
    const shade = c.createLinearGradient(0, 380, 0, 768)
    shade.addColorStop(0, 'transparent')
    shade.addColorStop(0.55, 'rgba(8,5,6,.9)')
    c.fillStyle = shade
    c.fillRect(0, 380, 512, 388)
    c.fillStyle = '#fff'
    c.font = `46px ${FONT}`
    const lines = movie.poster ? [] : wrap(c, movie.title, 440) // an uploaded poster has its own title
    lines.forEach((line, i) => c.fillText(line, 36, 690 - (lines.length - i) * 52 + 10))
    c.fillStyle = '#f7a516'
    c.font = `28px ${FONT}`
    c.fillText(soldOut(movie) ? 'SOLD OUT' : movie.showtimes[0] ? when(movie.showtimes[0].starts_at) : 'COMING SOON', 36, 726)
  })

export function windowTextures() {
  const cells = Array.from({ length: 64 }, () => ({ lit: Math.random() < 0.42, warm: Math.random(), power: 0.45 + Math.random() * 0.55 }))
  const grid = (c: CanvasRenderingContext2D, color: (cell: (typeof cells)[0]) => string, back: string) => {
    c.fillStyle = back
    c.fillRect(0, 0, 512, 512)
    cells.forEach((cell, i) => {
      c.fillStyle = color(cell)
      c.fillRect((i % 8) * 64 + 13, Math.floor(i / 8) * 64 + 12, 38, 36)
      c.fillStyle = back
      c.fillRect((i % 8) * 64 + 31, Math.floor(i / 8) * 64 + 12, 3, 36)
    })
  }
  return {
    map: paint(512, 512, (c) => grid(c, () => '#28303c', '#ffffff'), [1, 1]),
    light: paint(512, 512, (c) => grid(c, ({ lit, warm, power }) =>
      lit ? `rgba(255,${190 + warm * 50},${110 + warm * 110},${power})` : '#000', '#000'), [1, 1]),
  }
}

export const paving = (x: number, y: number) =>
  paint(256, 256, (c) => {
    c.fillStyle = '#8c8584'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 16; i++) {
      c.fillStyle = `hsl(${15 + (i % 3) * 8},6%,${48 + ((i * 7) % 5) * 3}%)`
      c.fillRect((i % 4) * 64 + 1.5, Math.floor(i / 4) * 64 + 1.5, 61, 61)
    }
  }, [x, y])

/** A round light that fades out. */
export const pool = () =>
  paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.5, 'rgba(255,255,255,.35)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })

// ---------- Gurd Shola ----------

export const kerb = (x: number) =>
  paint(256, 32, (c) => {
    for (let i = 0; i < 2; i++) {
      c.fillStyle = i ? '#26252a' : '#e6e2da'
      c.fillRect(i * 128, 0, 128, 32)
      c.fillStyle = 'rgba(90,70,50,.45)'
      c.fillRect(i * 128, 0, 3, 32)
    }
  }, [x, 1])

export const gravel = (x: number, y: number) =>
  paint(256, 256, (c) => {
    c.fillStyle = '#7d6658'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = `hsl(${14 + Math.random() * 18},${10 + Math.random() * 14}%,${26 + Math.random() * 34}%)`
      c.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 4)
    }
  }, [x, y])

/** Ploughed land. */
export const furrows = (x: number, y: number) =>
  paint(128, 128, (c) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? '#4a3323' : '#63472f'
      c.fillRect(0, i * 8, 128, 8)
    }
    for (let i = 0; i < 260; i++) {
      c.fillStyle = Math.random() < 0.4 ? 'rgba(90,110,50,.6)' : 'rgba(30,18,12,.4)'
      c.fillRect(Math.random() * 128, Math.random() * 128, 5, 2)
    }
  }, [x, y])

/** White cladding panels with thin joints, one repeat for every metre and a half. */
export const cladding = () =>
  paint(128, 128, (c) => {
    c.fillStyle = '#e9edf2'
    c.fillRect(0, 0, 128, 128)
    c.fillStyle = '#8f99a8'
    c.fillRect(0, 0, 128, 5)
    c.fillRect(0, 64, 128, 3)
    c.fillStyle = 'rgba(120,130,145,.5)'
    c.fillRect(0, 0, 2, 128)
  }, [0.66, 0.66])

/** Eight by eight panes of glass; `lit` is the share with a light on behind them. */
export function glassTextures(pane: string, frame: string, lit: number, glow: string) {
  const cells = Array.from({ length: 64 }, () => ({ on: Math.random() < lit, power: 0.3 + Math.random() * 0.6, shade: Math.random() * 0.22 }))
  const each = (c: CanvasRenderingContext2D, draw: (cell: (typeof cells)[0]) => void) => cells.forEach((cell, i) => {
    c.save()
    c.translate((i % 8) * 64, Math.floor(i / 8) * 64)
    draw(cell)
    c.restore()
  })
  return {
    map: paint(512, 512, (c) => {
      c.fillStyle = frame
      c.fillRect(0, 0, 512, 512)
      each(c, ({ shade }) => {
        c.fillStyle = pane
        c.fillRect(2, 5, 60, 54)
        c.fillStyle = `rgba(255,255,255,${shade})`
        c.fillRect(2, 5, 60, 54)
      })
    }, [1, 1]),
    light: paint(512, 512, (c) => {
      c.fillStyle = '#000'
      c.fillRect(0, 0, 512, 512)
      each(c, ({ on, power }) => {
        if (!on) return
        c.fillStyle = `rgba(${glow},${power})`
        c.fillRect(2, 5, 60, 54)
      })
    }, [1, 1]),
  }
}

/** One floor of lit shops seen through the glass, 4 shops wide. */
export const shopFloor = (seed: number, x: number) =>
  paint(1024, 256, (c) => {
    const looks = ['#ffd9a0', '#f7efe0', '#a9d8ff', '#ffc37a', '#ffe9cf', '#d9c4ff', '#ffb0a0', '#c8f0d8']
    for (let i = 0; i < 4; i++) {
      const left = i * 256
      const g = c.createLinearGradient(0, 0, 0, 256)
      g.addColorStop(0, looks[(i * 3 + seed) % looks.length])
      g.addColorStop(1, '#3b2a25')
      c.fillStyle = g
      c.fillRect(left, 0, 256, 256)
      const hue = (i * 97 + seed * 53) % 360
      if ((i + seed) % 2) for (let k = 0; k < 5; k++) { // figures in the window
        const x = left + 30 + k * 46, h = 74 + ((k * 17 + seed) % 14)
        c.fillStyle = `hsl(${(hue + k * 24) % 360},22%,${24 + ((k * 11) % 26)}%)`
        c.beginPath()
        c.moveTo(x - 6, 244 - h); c.lineTo(x + 6, 244 - h); c.lineTo(x + 13, 236); c.lineTo(x - 13, 236)
        c.fill()
        c.beginPath()
        c.arc(x, 236 - h, 7, 0, 7)
        c.fill()
      } else for (let row = 0; row < 3; row++) { // shelves
        const y = 128 + row * 42
        c.fillStyle = 'rgba(50,34,28,.75)'
        c.fillRect(left + 16, y, 226, 4)
        for (let k = 0; k < 20; k++) {
          const h = 12 + ((k * 7 + row * 5) % 14)
          c.fillStyle = `hsla(${(hue + ((k * 31) % 60)) % 360},28%,${34 + ((k * 13) % 34)}%,.85)`
          c.fillRect(left + 20 + k * 11, y - h, 8, h)
        }
      }
      c.fillStyle = 'rgba(255,255,255,.85)'
      for (let k = 0; k < 5; k++) c.fillRect(left + 24 + k * 48, 14, 18, 6)
      c.fillStyle = '#1c222c'
      c.fillRect(left, 0, 10, 256)
      for (const k of [64, 128, 192]) c.fillRect(left + k, 0, 4, 256)
    }
  }, [x, 1])

/** A line of light bulbs text that runs along the front of the portico. */
export const tickerTexture = (text: string) =>
  paint(2048, 128, (c) => {
    c.fillStyle = '#0b0a10'
    c.fillRect(0, 0, 2048, 128)
    c.fillStyle = '#ffb43c'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    fit(c, text, 1024, 68, 1980, 92)
  }, [1, 1])

/** The big "C" of the mall sign, going from blue to pink, drawn as a brush stroke. */
export const swooshTexture = () =>
  paint(512, 512, (c) => {
    const g = c.createLinearGradient(60, 90, 440, 430)
    g.addColorStop(0, '#5ac8f2')
    g.addColorStop(0.5, '#8c7be8')
    g.addColorStop(1, '#f062b4')
    c.fillStyle = g
    c.beginPath()
    c.arc(256, 256, 236, -0.85, 0.75, true)
    c.quadraticCurveTo(330, 395, 262, 392)
    c.arc(272, 262, 128, 1.65, -0.95, false)
    c.closePath()
    c.fill()
  })

/** Large dark floor tiles. */
export const slate = (x: number, y: number) =>
  paint(512, 512, (c) => {
    for (let i = 0; i < 16; i++) {
      const l = 17 + ((i * 7) % 5) * 1.6
      c.fillStyle = `hsl(24,9%,${l}%)`
      c.fillRect((i % 4) * 128, Math.floor(i / 4) * 128, 128, 128)
      for (let k = 0; k < 22; k++) {
        c.fillStyle = `hsla(26,14%,${l + 6}%,.35)`
        c.fillRect((i % 4) * 128 + Math.random() * 110, Math.floor(i / 4) * 128 + Math.random() * 120, 10 + Math.random() * 34, 1.5)
      }
    }
    c.fillStyle = '#0e0c0c'
    for (let i = 0; i < 4; i++) { c.fillRect(i * 128, 0, 2.5, 512); c.fillRect(0, i * 128, 512, 2.5) }
  }, [x, y])

export const nextShows = (movies: Movie[]) =>
  movies.flatMap((movie) => movie.showtimes.map((show) => ({ movie, show }))).sort((a, b) => a.show.starts_at.localeCompare(b.show.starts_at)).slice(0, 5)

/** Today's programme on a tall screen, made from the real showings. */
export const showtimesTexture = (movies: Movie[]) =>
  paintMovies(640, 1138, nextShows(movies).map((s) => s.movie), (c, art) => {
    const g = c.createLinearGradient(0, 0, 0, 1138)
    g.addColorStop(0, '#0d2f74')
    g.addColorStop(0.26, '#3f9ad8')
    g.addColorStop(1, '#dfeefa')
    c.fillStyle = g
    c.fillRect(0, 0, 640, 1138)
    c.fillStyle = '#fff'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    fit(c, 'CENTURY MALL', 320, 86, 560, 92)
    c.fillStyle = '#ffd23e'
    fit(c, 'NOW SHOWING · ዛሬ', 320, 172, 560, 46)
    const rows = nextShows(movies)
    rows.forEach(({ movie, show }, i) => {
      const y = 226 + i * 178, flip = i % 2 === 1
      c.fillStyle = '#123a86'
      c.fillRect(24, y, 592, 160)
      c.save()
      c.translate(flip ? 504 : 32, y + 8)
      c.beginPath()
      c.rect(0, 0, 104, 144)
      c.clip()
      art(movie, 104, 144)
      c.restore()
      const x = flip ? 264 : 376
      c.fillStyle = '#fff'
      fit(c, movie.title, x, y + 44, 440, 38)
      c.fillStyle = '#ffd23e'
      fit(c, `${when(show.starts_at)}, ${show.hall}`, x, y + 92, 440, 32)
      c.fillStyle = show.seats > show.taken ? '#bfe3ff' : '#ff9a8a'
      fit(c, show.seats > show.taken ? `${show.seats - show.taken} seats left` : 'Sold out', x, y + 130, 440, 26)
    })
    if (!rows.length) { c.fillStyle = '#123a86'; fit(c, 'New films are on their way', 320, 560, 540, 44) }
  })

/** A lit tram window with somebody behind it. */
export const tramWindow = () =>
  paint(256, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, '#fff0cf')
    g.addColorStop(1, '#b98f5c')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 128)
    for (const [x, h] of [[46, 58], [104, 76], [206, 52]]) {
      c.fillStyle = '#2a1d1c'
      c.beginPath()
      c.arc(x, 128 - h, 13, 0, 7)
      c.fill()
      c.beginPath()
      c.roundRect(x - 22, 128 - h + 15, 44, 90, 14)
      c.fill()
    }
    c.fillStyle = 'rgba(40,40,46,.9)'
    c.fillRect(0, 16, 256, 3)
  })
