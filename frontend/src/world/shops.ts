import { fit, paint } from './textures'

/** What is behind the glass. The names are general ones: the real shops change, and their brands are theirs. */
export type Kind = 'clothes' | 'shelves' | 'food' | 'play'
export interface Shop { am: string; en: string; kind: Kind; back: string; ink: string }
const shop = (am: string, en: string, kind: Kind, back: string, ink = '#ffffff'): Shop => ({ am, en, kind, back, ink })

/** Ten shops on every floor: five on the left from the front to the back, then five on the right. */
export const shops: Shop[][] = [
  [
    shop('ቡና', 'Coffee', 'food', '#4b2413', '#ffd9a0'), shop('ሽቶ', 'Perfume', 'shelves', '#5a1d4a', '#ffe3f4'), shop('ውበት', 'Beauty', 'shelves', '#f3d3dc', '#6d1029'), shop('ሞባይል', 'Phones', 'shelves', '#14213d'), shop('ሱፐርማርኬት', 'Supermarket', 'shelves', '#0d6b45', '#eafff3'),
    shop('ጌጣጌጥ', 'Jewellery', 'shelves', '#1a1a1f', '#f3cf7a'), shop('መነጽር', 'Eyewear', 'shelves', '#f4f1ea', '#1d3b78'), shop('ፋርማሲ', 'Pharmacy', 'shelves', '#ffffff', '#0d6b45'), shop('ሰዓት', 'Watches', 'shelves', '#22252e', '#e6d3a8'), shop('ኬክ ቤት', 'Cakes', 'food', '#f7d9e3', '#8e1528'),
  ],
  [
    shop('የሴቶች ልብስ', 'Women', 'clothes', '#f1e4d6', '#5c2a1a'), shop('የወንዶች ልብስ', 'Men', 'clothes', '#1b2430'), shop('የሐበሻ ልብስ', 'Habesha dress', 'clothes', '#ffffff', '#1e8e50'), shop('ጂንስ', 'Denim', 'clothes', '#1f4e86'), shop('ስፖርት', 'Sport', 'clothes', '#c2410c'),
    shop('ሙሽራ', 'Bridal', 'clothes', '#fff7f2', '#a8803a'), shop('ልብስ ስፌት', 'Tailor', 'clothes', '#3a2a22', '#f0d9b5'), shop('ሻርፕ', 'Scarves', 'clothes', '#7a1f4e'), shop('ቆዳ', 'Leather', 'clothes', '#5a3216', '#ffe6c2'), shop('ወጣቶች', 'Young style', 'clothes', '#f7c12b', '#1b1512'),
  ],
  [
    shop('ጫማ', 'Shoes', 'shelves', '#ffffff', '#c22a24'), shop('ቦርሳ', 'Bags', 'shelves', '#2f2430', '#f6d9c0'), shop('መጫወቻ', 'Toys', 'shelves', '#e0a010', '#2a1300'), shop('መጻሕፍት', 'Books', 'shelves', '#1d3b78', '#e6eeff'), shop('ስጦታ', 'Gifts', 'shelves', '#b3202c'),
    shop('የልጆች ጫማ', 'Kids shoes', 'shelves', '#2f8f98'), shop('ኤሌክትሮኒክስ', 'Electronics', 'shelves', '#10131c', '#7fd0ff'), shop('የቤት ዕቃ', 'Home', 'shelves', '#e9e2d4', '#4b3629'), shop('ሻንጣ', 'Luggage', 'shelves', '#39424e'), shop('ሥነ ጥበብ', 'Art and craft', 'shelves', '#6b3fa0'),
  ],
  [
    shop('ባህላዊ ምግብ', 'Ethiopian kitchen', 'food', '#1e6b3c', '#ffe08a'), shop('ፒዛ', 'Pizza', 'food', '#b3202c'), shop('በርገር', 'Burgers', 'food', '#e0a010', '#2a1300'), shop('ጁስ', 'Fresh juice', 'food', '#e8590c'), shop('አይስክሬም', 'Ice cream', 'food', '#f9d5e5', '#7a1f4e'),
    shop('ጥብስ', 'Grill', 'food', '#2b1510', '#ff9d4d'), shop('ሻዋርማ', 'Shawarma', 'food', '#f4f1ea', '#8e1528'), shop('ኑድል', 'Noodles', 'food', '#10131c', '#ff6a6a'), shop('ዳቦ ቤት', 'Bakery', 'food', '#a35a10', '#fff6e0'), shop('ሻይ ቡና', 'Tea and coffee', 'food', '#4b2413', '#ffd9a0'),
  ],
  [
    shop('አርኬድ', 'Arcade', 'play', '#0d2f74', '#7fe0ff'), shop('ቪ አር', 'Virtual reality', 'play', '#2a0f52', '#e39bff'), shop('ውድድር', 'Racing', 'play', '#b3202c'), shop('ልደት', 'Birthday rooms', 'play', '#f062b4', '#ffffff'), shop('ኮንሶል', 'Console games', 'play', '#0c5a63', '#dffbff'),
    shop('የልጆች ዞን', 'Kids zone', 'play', '#f7c12b', '#0d2f74'), shop('ቦርድ ጌም', 'Board games', 'play', '#1e8e50'), shop('መኪና', 'Bumper cars', 'play', '#e8590c'), shop('ፎቶ', 'Photo booth', 'play', '#ffffff', '#b3202c'), shop('ፖፕኮርን', 'Popcorn', 'food', '#c22a24', '#ffe08a'),
  ],
]

export const SIGNS = [5, 10] as const
/** All fifty shop signs on one sheet. */
export const signSheet = () =>
  paint(2560, 1280, (c) => {
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    shops.flat().forEach((s, i) => {
      const x = (i % 5) * 512, y = Math.floor(i / 5) * 128
      c.fillStyle = s.back
      c.fillRect(x, y, 512, 128)
      c.fillStyle = s.ink
      fit(c, s.am, x + 256, y + 48, 460, 62)
      fit(c, s.en, x + 256, y + 100, 460, 34)
    })
  })

export const STOCK = [4, 4] as const
export const kinds: Kind[] = ['clothes', 'shelves', 'food', 'play']
/** Back walls of the shops: four looks for each kind. */
export const stockSheet = () =>
  paint(2048, 1024, (c) => {
    const back: Record<Kind, string[]> = {
      clothes: ['#efe6da', '#d9d3cc', '#f4efe8', '#c9b8a4'], shelves: ['#f3efe9', '#e4e9ee', '#f1e3d2', '#dfe6e2'],
      food: ['#5a2f1d', '#2c3a33', '#7a2a20', '#3a2a22'], play: ['#101a4a', '#24104a', '#0a3550', '#3a0f3a'],
    }
    kinds.forEach((kind, row) => {
      for (let n = 0; n < 4; n++) {
        c.save()
        c.translate(n * 512, row * 256)
        c.beginPath()
        c.rect(0, 0, 512, 256)
        c.clip()
        c.fillStyle = back[kind][n]
        c.fillRect(0, 0, 512, 256)
        const rnd = (k: number) => Math.abs(Math.sin(k * 12.9898 + row * 78.2 + n * 37.7) * 43758.5) % 1
        const muted = (k: number) => `hsl(${rnd(k) * 360},${18 + rnd(k + 9) * 34}%,${28 + rnd(k + 5) * 46}%)`
        if (kind === 'clothes') {
          for (const [y, h] of [[34, 88], [140, 96]]) for (let i = 0; i < 4; i++) {
            c.fillStyle = '#6b625c'
            c.fillRect(20 + i * 124, y, 104, 4)
            for (let k = 0; k < 13; k++) {
              c.fillStyle = muted(k + i * 13 + y)
              c.beginPath()
              c.roundRect(23 + i * 124 + k * 7.6, y + 6, 7, h - 22 + rnd(k + y) * 20, 3)
              c.fill()
            }
          }
        } else if (kind === 'shelves') {
          for (let y = 0; y < 4; y++) {
            for (let k = 0; k < 24; k++) {
              const h = 20 + rnd(k + y * 30) * 24
              c.fillStyle = muted(k + y * 31)
              c.beginPath()
              c.roundRect(18 + k * 20, 62 + y * 56 - h, 15, h, 3)
              c.fill()
            }
            c.fillStyle = '#a08c78'
            c.fillRect(10, 62 + y * 56, 492, 5)
          }
        } else if (kind === 'food') {
          for (let i = 0; i < 4; i++) { // lit menus over an open kitchen
            c.fillStyle = '#fff4dc'
            c.fillRect(20 + i * 122, 20, 108, 82)
            c.fillStyle = `hsl(${20 + rnd(i) * 30},70%,${38 + rnd(i + 3) * 20}%)`
            c.beginPath()
            c.arc(50 + i * 122, 62, 21, 0, 7)
            c.fill()
            c.fillStyle = '#6b4a35'
            for (let k = 0; k < 5; k++) c.fillRect(80 + i * 122, 34 + k * 13, 24 + rnd(k + i) * 18, 5)
          }
          c.fillStyle = '#b9bcc0'
          c.fillRect(0, 128, 512, 58)
          for (let k = 0; k < 14; k++) { c.fillStyle = k % 3 ? '#8d9196' : '#c98a4a'; c.fillRect(14 + k * 36, 136 + rnd(k) * 12, 25, 34) }
          c.fillStyle = 'rgba(0,0,0,.35)'
          c.fillRect(0, 186, 512, 70)
        } else {
          for (let k = 0; k < 40; k++) {
            c.fillStyle = `hsla(${rnd(k) * 360},90%,62%,.5)`
            c.beginPath()
            c.arc(rnd(k + 50) * 512, rnd(k + 90) * 256, 3 + rnd(k + 7) * 13, 0, 7)
            c.fill()
          }
          for (let i = 0; i < 4; i++) {
            const g = c.createLinearGradient(0, 60, 0, 150)
            g.addColorStop(0, `hsl(${rnd(i) * 360},95%,62%)`)
            g.addColorStop(1, `hsl(${rnd(i + 4) * 360},95%,40%)`)
            c.fillStyle = '#07070d'
            c.fillRect(30 + i * 120, 46, 92, 190)
            c.fillStyle = g
            c.fillRect(38 + i * 120, 62, 76, 74)
          }
        }
        c.restore()
      }
    })
  })

export const creamTiles = () =>
  paint(512, 512, (c) => {
    for (let i = 0; i < 16; i++) {
      const l = 84 + ((i * 7) % 5) * 0.9
      c.fillStyle = `hsl(38,34%,${l}%)`
      c.fillRect((i % 4) * 128, Math.floor(i / 4) * 128, 128, 128)
      c.strokeStyle = 'rgba(170,140,100,.16)'
      c.lineWidth = 2
      for (let k = 0; k < 3; k++) {
        const x = (i % 4) * 128, y = Math.floor(i / 4) * 128
        c.beginPath()
        c.moveTo(x + ((i * 31 + k * 47) % 120), y)
        c.bezierCurveTo(x + 30, y + 40, x + 90, y + 70, x + ((i * 53 + k * 29) % 120), y + 128)
        c.stroke()
      }
    }
    c.fillStyle = 'rgba(120,100,75,.55)'
    for (let i = 0; i < 4; i++) { c.fillRect(i * 128, 0, 1.5, 512); c.fillRect(0, i * 128, 512, 1.5) }
  }, [1, 1])

/** The patterned dark panels beside the lifts. */
export const liftPattern = () =>
  paint(128, 512, (c) => {
    c.fillStyle = '#26272c'
    c.fillRect(0, 0, 128, 512)
    c.strokeStyle = '#8d9097'
    c.lineWidth = 3
    for (let y = -1; y < 17; y++) for (let x = 0; x < 4; x++) {
      c.beginPath()
      c.ellipse(x * 32 + (y % 2 ? 32 : 16), y * 32 + 16, 11, 17, 0, 0, 7)
      c.stroke()
    }
  }, [1, 4])

/** The painted sea around the game zone. */
export const seaMural = () =>
  paint(2048, 384, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 384)
    g.addColorStop(0, '#0b2a7a')
    g.addColorStop(0.6, '#1187b8')
    g.addColorStop(1, '#35c3c6')
    c.fillStyle = g
    c.fillRect(0, 0, 2048, 384)
    c.fillStyle = 'rgba(255,255,255,.08)'
    for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(i * 240, 0); c.lineTo(i * 240 + 90, 0); c.lineTo(i * 240 - 60, 384); c.lineTo(i * 240 - 220, 384); c.fill() }
    for (let i = 0; i < 46; i++) { // coral
      const x = i * 45 + ((i * 37) % 30), h = 50 + ((i * 53) % 100)
      c.strokeStyle = `hsl(${[330, 15, 285, 45, 350][i % 5]},80%,${50 + (i % 3) * 8}%)`
      c.lineWidth = 13
      c.lineCap = 'round'
      for (const k of [-0.45, 0, 0.45]) { c.beginPath(); c.moveTo(x, 390); c.quadraticCurveTo(x, 384 - h * 0.6, x + k * h, 384 - h); c.stroke() }
    }
    for (let i = 0; i < 24; i++) { // fish
      const x = 50 + i * 84, y = 60 + ((i * 71) % 170), s = 15 + (i % 4) * 7, way = i % 2 ? 1 : -1
      c.fillStyle = ['#ffb12e', '#ff6a5a', '#ffe14a', '#c77dff', '#ff8ad1'][i % 5]
      c.beginPath()
      c.ellipse(x, y, s * 1.5, s, 0, 0, 7)
      c.fill()
      c.beginPath()
      c.moveTo(x - way * s * 1.2, y); c.lineTo(x - way * s * 2.4, y - s); c.lineTo(x - way * s * 2.4, y + s)
      c.fill()
      c.fillStyle = '#fff'
      c.beginPath(); c.arc(x + way * s * 0.8, y - s * 0.2, s * 0.28, 0, 7); c.fill()
      c.fillStyle = '#111'
      c.beginPath(); c.arc(x + way * s * 0.88, y - s * 0.2, s * 0.14, 0, 7); c.fill()
    }
    c.strokeStyle = 'rgba(255,255,255,.55)'
    c.lineWidth = 2
    for (let i = 0; i < 70; i++) { c.beginPath(); c.arc((i * 211) % 2048, (i * 97) % 340, 3 + (i % 5) * 2, 0, 7); c.stroke() }
  })

/** The board beside the lift that says what is where. */
export const directory = (names: [string, string][]) =>
  paint(512, 640, (c) => {
    c.fillStyle = '#17181d'
    c.fillRect(0, 0, 512, 640)
    c.textBaseline = 'middle'
    c.fillStyle = '#ffd23e'
    c.textAlign = 'center'
    fit(c, 'CENTURY MALL', 256, 52, 440, 46)
    names.forEach(([name], i) => {
      const y = 580 - i * 108
      c.fillStyle = i === 4 ? '#c22a24' : '#2a2c35'
      c.fillRect(20, y - 46, 472, 94)
      c.textAlign = 'left'
      c.fillStyle = '#fff'
      fit(c, String(i + 1), 42, y + 2, 60, 62)
      fit(c, name, 108, y + 2, 368, 36)
    })
  })
