import { useQuery } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type Art, type Movie, type Plan, type SeatNow } from '../api'
import { picture } from '../art'
import { day, length, money, plural, time } from '../format'
import { Poster } from '../ui'

/** The light each picture throws into the hall. */
const light: Record<Art, string> = {
  stadium: '#7fd39a', desert: '#f59a3c', neon: '#ff4f92', reel: '#f7a516', lantern: '#8f9bff', noir: '#c3ccd6',
  coffee: '#e8a457', highland: '#9cc7e8', orbit: '#5fe0cc',
}

/** The front page is the hall itself, seen from the back row. The seats are the real ones of the next showing. */
export function FrontHall({ movies, waiting }: { movies: Movie[]; waiting: boolean }) {
  const [picked, setPicked] = useState(0)
  const movie = movies.find((m) => m.id === picked) ?? movies[0]
  const show = movie && (movie.showtimes.find((s) => s.taken < s.seats) ?? movie.showtimes[0])
  const { data: plan } = useQuery({
    queryKey: ['show', show?.id], queryFn: () => api<Plan>('/showtimes/' + show!.id), enabled: !!show, refetchInterval: 30_000,
  })
  return (
    <section className={'front' + (waiting ? '' : ' open')} aria-label="The hall" style={{ '--light': movie ? light[movie.art] : '#6b5a5b' } as CSSProperties}>
      <div className="stage">
        <div className="big-screen">
          {movies.map((m) => <div key={m.id} className={'reel' + (m === movie ? ' on' : '')} style={{ backgroundImage: m === movie ? `url(${picture(m, true)})` : undefined }} />)}
          {movie
            ? <div className="titles" key={movie.id}><h2>{movie.title}</h2><p className="facts"><span>{movie.genre}</span><span>{length(movie.minutes)}</span><span className="age">{movie.age}</span></p></div>
            : !waiting && <div className="titles"><h2>The screen is resting</h2><p>New showings appear here first.</p></div>}
        </div>
        <i className="curtain left" aria-hidden /><i className="curtain right" aria-hidden />
      </div>
      <Rows seats={show && plan?.show.id === show.id ? plan.seats : undefined} show={show} />
      <div className="dock">
        <div className="dock-text">
          <h1>Take your seat</h1>
          {show
            ? <p>{day(show.starts_at)} at {time(show.starts_at)} in {show.hall}. {plural(show.seats - show.taken, 'seat is', 'seats are')} free, and these are the real ones: pick yours.</p>
            : <p>Century Mall Cinema, on the fifth floor. {waiting ? 'The curtains are about to open.' : ''}</p>}
          {show && <div className="row"><Link className="button" to={'/showtimes/' + show.id}>Choose seats</Link><a className="button quiet" href="#programme">All showtimes</a></div>}
        </div>
        {movies.length > 1 && (
          <ul className="playbill" aria-label="Put another movie on the screen">
            {movies.map((m) => (
              <li key={m.id}><button type="button" aria-pressed={m === movie} aria-label={m.title} title={m.title} onClick={() => setPicked(m.id)}><Poster movie={m} /></button></li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

const middle = (xs: number[]) => (Math.min(...xs) + Math.max(...xs)) / 2

/** For the mouse and the finger only. The button below leads everybody else to the same seats. */
function Rows({ seats, show }: { seats?: SeatNow[]; show?: Movie['showtimes'][0] }) {
  const navigate = useNavigate()
  if (!seats || !show) return <div className="rows" aria-hidden />
  const rows = [...new Set(seats.map((s) => s.y))].map((y) => seats.filter((s) => s.y === y))
  const wide = Math.max(...seats.map((s) => s.x)) + 1
  const centre = middle(seats.map((s) => s.x))
  return (
    <div className="rows" aria-hidden key={show.id} style={{ '--wide': wide, '--deep': rows.length } as CSSProperties}>
      {rows.map((row, i) => (
        <div key={row[0].row} style={{ '--near': rows.length > 1 ? i / (rows.length - 1) : 1, '--i': i } as CSSProperties}>
          {Array.from({ length: wide }, (_, x) => {
            const s = row.find((r) => r.x === x)
            const bend = ((x - centre) / wide) ** 2
            if (!s) return <i key={x} />
            const free = s.state === 'free'
            return (
              <button key={x} type="button" tabIndex={-1} disabled={!free} className={(s.vip ? 'vip ' : '') + (free ? '' : 'taken')} style={{ '--bend': bend } as CSSProperties}
                data-label={`${s.row}${s.number}, ${money(s.vip ? show.vip_price_cents : show.price_cents)}`}
                onClick={() => navigate('/showtimes/' + show.id, { state: { seat: s.id } })} />
            )
          })}
        </div>
      ))}
    </div>
  )
}
