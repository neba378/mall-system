import { useEffect, useRef, type CSSProperties } from 'react'
import type { Seat, SeatNow, SeatState } from './api'
import { money } from './format'

const words: Record<SeatState, string> = {
  free: 'free', taken: 'taken', mine: 'yours', reserved: 'reserved, not paid', sold: 'sold', in: 'guest is seated',
}

/** Rows are never called I or O, which look like numbers. */
export const rowNames = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

type Props = {
  seats: (SeatNow | Seat)[]
  chosen?: number[]
  onPick?: (seat: SeatNow) => void
  prices?: { price_cents: number; vip_price_cents: number }
  highlight?: number
  small?: boolean
}

/** The hall from above, with the screen at the top. */
export function SeatMap({ seats, chosen = [], onPick, prices, highlight, small }: Props) {
  const plan = useRef<HTMLDivElement>(null)
  // A phone shows part of a wide hall. Start at the middle, where the best seats are.
  useEffect(() => { const p = plan.current; if (p) p.scrollLeft = (p.scrollWidth - p.clientWidth) / 2 }, [])
  const wide = Math.max(...seats.map((s) => s.x)) + 1
  const used = new Set(seats.map((s) => s.x))
  // Walkways are half as wide as a seat.
  const columns = Array.from({ length: wide }, (_, x) => (used.has(x) ? 'var(--seat)' : 'calc(var(--seat) / 2)')).join(' ')
  const units = Array.from({ length: wide }, (_, x) => (used.has(x) ? 1 : 0.5) as number).reduce((a, b) => a + b, 0)
  const rows = [...new Map(seats.map((s) => [s.y, s.row])).entries()]
  return (
    <div className={'hall' + (small ? ' small' : '')} style={{ '--units': units } as CSSProperties}>
      <div className="hall-scroll" ref={plan}>
        <div className="hall-inner">
          <div className="screen" aria-hidden><span>Screen</span></div>
          <div className="seats" role="group" aria-label="Seat plan" style={{ gridTemplateColumns: `1.4rem ${columns}` }}>
            {rows.map(([y, label]) => <span key={label} className="row-label" style={{ gridArea: `${y + 1} / 1` }} aria-hidden>{label}</span>)}
            {seats.map((s) => {
              const state = 'state' in s ? s.state : 'free'
              const on = chosen.includes(s.id)
              const guest = 'guest' in s ? s.guest : ''
              const label = `Row ${s.row}, seat ${s.number}${s.vip ? ', VIP' : ''}, ${on ? 'chosen' : words[state]}${guest ? ', ' + guest : ''}${prices && state === 'free' ? ', ' + money(s.vip ? prices.vip_price_cents : prices.price_cents) : ''}`
              const look = `seat ${state}${s.vip ? ' vip' : ''}${on ? ' on' : ''}${highlight === s.id ? ' hot' : ''}`
              const place = { gridArea: `${s.y + 1} / ${s.x + 2}` }
              return onPick
                ? <button key={s.id} type="button" className={look} style={place} title={label} aria-label={label} aria-pressed={on} disabled={state !== 'free' && !on} onClick={() => onPick(s as SeatNow)}>{s.number}</button>
                : <span key={s.id} className={look} style={place} title={label}>{s.number}</span>
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export function Legend({ show, staff }: { show?: { price_cents: number; vip_price_cents: number }; staff?: boolean }) {
  return (
    <ul className="legend">
      <li><i className="seat free" />{staff ? 'Free' : 'Standard'}{show && <b>{money(show.price_cents)}</b>}</li>
      <li><i className="seat free vip" />VIP{show && <b>{money(show.vip_price_cents)}</b>}</li>
      {staff
        ? <><li><i className="seat reserved" />Reserved</li><li><i className="seat sold" />Sold</li><li><i className="seat in" />Seated</li></>
        : <><li><i className="seat free on" />Your choice</li><li><i className="seat taken" />Taken</li></>}
    </ul>
  )
}
