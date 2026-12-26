import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { floorNames, TOP } from '../world/floors'
import { shops } from '../world/shoplist'

/** Scrolling down takes the lift up, from the main hall to the cinema. */
export function LiftRide() {
  const ride = useRef<HTMLElement>(null)
  const [floor, setFloor] = useState(0)
  useEffect(() => {
    let frame = 0
    const move = () => {
      frame = 0
      const el = ride.current
      if (!el) return
      const { top, height } = el.getBoundingClientRect()
      const way = Math.min(1, Math.max(0, -top / (height - innerHeight)))
      // The lift waits a little at both ends.
      const up = Math.min(1, Math.max(0, (way - 0.06) / 0.8))
      el.style.setProperty('--up', String(up))
      setFloor(Math.round(up * TOP))
    }
    const ask = () => { frame ||= requestAnimationFrame(move) }
    move()
    addEventListener('scroll', ask, { passive: true })
    addEventListener('resize', ask)
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', ask); removeEventListener('resize', ask) }
  }, [])
  const [name, about] = floorNames[floor]
  return (
    <section className="ride" ref={ride} aria-labelledby="ride-title">
      <div className="ride-view">
        <div className="building" aria-hidden>
          <div className={'marquee' + (floor === TOP ? ' lit' : '')}><b>ሴንቸሪ ሞል ሲኒማ</b><span>Century Mall Cinema</span></div>
          <div className="storeys">
            {shops.map((all, f) => (
              <div key={f} className={'storey' + (f === floor ? ' here' : '')}>
                {[0, 1, 2, 5, 6, 7].map((n) => (
                  <div key={n} className="shop" style={{ '--back': all[n].back, '--ink': all[n].ink } as CSSProperties}><b>{all[n].am}</b><span>{all[n].en}</span></div>
                ))}
              </div>
            ))}
            <div className="shaft"><div className="car"><svg viewBox="0 0 40 80"><circle cx="20" cy="17" r="10" fill="#1b1212" /><circle cx="20" cy="20" r="7.5" fill="#8a5434" /><rect x="10" y="29" width="20" height="24" rx="7" fill="#f7b51f" /><rect x="12" y="50" width="7" height="25" rx="3" fill="#1d2b4a" /><rect x="21" y="50" width="7" height="25" rx="3" fill="#1d2b4a" /></svg></div></div>
          </div>
        </div>
        <div className="ride-text">
          <h2 id="ride-title">The cinema is on the fifth floor</h2>
          <div className="floor" key={floor}><b>{floor + 1}</b><div><h3>{name}</h3><p>{about}</p></div></div>
          <div className="row"><Link className={'button' + (floor === TOP ? '' : ' quiet')} to="/3d">Walk through it in 3D</Link></div>
        </div>
      </div>
    </section>
  )
}
