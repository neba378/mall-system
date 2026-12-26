import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMovies, type Movie, type Show } from '../api'
import { picture } from '../art'
import { day, dayKey, dayNumber, length, money, time, today, weekday, when } from '../format'
import { Loading, Poster, Problem } from '../ui'

export function Times({ shows }: { shows: Show[] }) {
  return (
    <ul className="times">
      {shows.map((s) => {
        const left = s.seats - s.taken
        return (
          <li key={s.id}>
            {left > 0
              ? <Link to={'/showtimes/' + s.id}><b>{time(s.starts_at)}</b><small>{s.hall}</small><small className={left <= 12 ? 'few' : ''}>{left <= 12 ? `${left} left` : money(s.price_cents)}</small></Link>
              : <span className="full"><b>{time(s.starts_at)}</b><small>{s.hall}</small><small>Sold out</small></span>}
          </li>
        )
      })}
    </ul>
  )
}

export function DayStrip({ days, value, onChange }: { days: string[]; value: string; onChange: (key: string) => void }) {
  return (
    <div className="days" role="group" aria-label="Choose a day">
      {days.map((d) => <button key={d} type="button" aria-pressed={d === value} onClick={() => onChange(d)}><small>{weekday(d)}</small><b>{dayNumber(d)}</b></button>)}
    </div>
  )
}

export function Home() {
  const { data, error, isPending, refetch } = useMovies()
  const [picked, setPicked] = useState('')
  const days = useMemo(() => [...new Set((data ?? []).flatMap((m) => m.showtimes.map((s) => dayKey(s.starts_at))))].sort(), [data])
  if (isPending) return <main id="main"><Loading label="Dimming the lights" /></main>
  if (error) return <main id="main"><Problem error={error} retry={refetch} /></main>
  const chosen = days.includes(picked) ? picked : days[0]
  const playing = data.map((m) => ({ movie: m, shows: m.showtimes.filter((s) => dayKey(s.starts_at) === chosen) }))
    .filter((m) => m.shows.length).sort((a, b) => a.shows[0].starts_at.localeCompare(b.shows[0].starts_at))
  const later = data.filter((m) => !m.showtimes.length)
  return (
    <>
      <Feature movies={data.filter((m) => m.showtimes.length)} />
      <main id="main" className="programme">
        <div className="head"><h2>What is on</h2>{chosen && <DayStrip days={days} value={chosen} onChange={setPicked} />}</div>
        {!playing.length && <div className="state"><h2>No showings planned yet</h2><p>Please come back soon.</p></div>}
        <ul className="listing">
          {playing.map(({ movie: m, shows }) => (
            <li key={m.id}>
              <Link to={'/movies/' + m.id} aria-label={m.title}><Poster movie={m} /></Link>
              <div>
                <h3><Link to={'/movies/' + m.id}>{m.title}</Link></h3>
                <p className="facts"><span>{m.genre}</span><span>{length(m.minutes)}</span><span className="age">{m.age}</span></p>
                <p className="muted clamp">{m.synopsis}</p>
                <Times shows={shows} />
              </div>
            </li>
          ))}
        </ul>
        {later.length > 0 && (
          <section><h2>Coming soon</h2>
            <ul className="shelf">{later.map((m) => <li key={m.id}><Link to={'/movies/' + m.id}><Poster movie={m} /><b>{m.title}</b><small className="muted">{m.genre}</small></Link></li>)}</ul>
          </section>
        )}
      </main>
    </>
  )
}

/** The big picture at the top turns through what is on. */
function Feature({ movies }: { movies: Movie[] }) {
  const [at, setAt] = useState(0)
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (still || movies.length < 2) return
    const timer = setInterval(() => setAt((n) => n + 1), 7000)
    return () => clearInterval(timer)
  }, [still, movies.length])
  if (!movies.length) return null
  const index = at % movies.length
  const m = movies[index]
  const next = m.showtimes[0]
  return (
    <section className="feature" aria-label="Now showing">
      {movies.map((x, i) => <div key={x.id} className={'backdrop' + (i === index ? ' on' : '') + (x.poster ? ' photo' : '')} style={{ backgroundImage: `url(${picture(x, true)})` }} />)}
      <div className="feature-text" key={m.id}>
        <p className="facts"><span>{m.genre}</span><span>{length(m.minutes)}</span><span className="age">{m.age}</span></p>
        <h1>{m.title}</h1>
        <p className="clamp">{m.synopsis}</p>
        <div className="row">
          <Link className="button" to={'/showtimes/' + next.id}>Choose seats, {day(next.starts_at) === 'Today' ? time(next.starts_at) : when(next.starts_at)}</Link>
          <Link className="button quiet" to={'/movies/' + m.id}>All times</Link>
          <Link className="button quiet" to="/3d">Walk in 3D</Link>
        </div>
      </div>
      <div className="dots">{movies.map((x, i) => <button key={x.id} type="button" aria-label={x.title} aria-current={i === index} onClick={() => { setAt(i); setStill(true) }} />)}</div>
    </section>
  )
}

export function MoviePage({ id }: { id: number }) {
  const { data, error, isPending, refetch } = useMovies()
  const [picked, setPicked] = useState('')
  if (isPending) return <main id="main"><Loading /></main>
  if (error) return <main id="main"><Problem error={error} retry={refetch} /></main>
  const m = data.find((x) => x.id === id)
  if (!m) return <main id="main"><div className="state"><h1>We could not find that movie</h1><Link className="button" to="/">See what is on</Link></div></main>
  const days = [...new Set(m.showtimes.map((s) => dayKey(s.starts_at)))]
  const chosen = days.includes(picked) ? picked : days[0]
  return (
    <>
      <div className="movie-back" style={{ backgroundImage: `url(${picture(m, true)})` }} />
      <main id="main" className="movie">
        <Poster movie={m} />
        <div className="stack">
          <h1>{m.title}</h1>
          <p className="facts"><span>{m.genre}</span><span>{length(m.minutes)}</span><span>{m.language}</span><span className="age">{m.age}</span></p>
          <p>{m.synopsis}</p>
          {chosen ? <><h2>{chosen === today() ? 'Showing today' : 'Showings'}</h2><DayStrip days={days} value={chosen} onChange={setPicked} />
            <Times shows={m.showtimes.filter((s) => dayKey(s.starts_at) === chosen)} /></> : <p className="notice good">Coming soon. Showtimes are not planned yet.</p>}
        </div>
      </main>
    </>
  )
}
