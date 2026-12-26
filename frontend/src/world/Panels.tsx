import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useMovies, useOrders, useSession, type Order } from '../api'
import { AuthForm } from '../AuthForm'
import { day, dayKey, homeFor, length, money, plural, time, when } from '../format'
import { OrderView, useSeatChoice } from '../pages/Booking'
import { DayStrip } from '../pages/Home'
import { Legend, SeatMap } from '../SeatMap'
import { Button, Loading, Notice, Poster, Problem } from '../ui'
import { floorNames } from './floors'
import { get, openUsher, seatTap, set, sit, spots, takeLift, useWorld, walkTo } from './state'

const close = () => set({ panel: null, chosen: [] })
const toDesk = () => { close(); walkTo(spots.desk, () => set({ panel: { kind: 'desk' } })) }

/** Paid bookings for movies that are not over, the next one first. */
export const upcoming = (orders: Order[] | undefined) =>
  (orders ?? []).filter((o) => o.status === 'paid' && new Date(o.show.ends_at) > new Date()).sort((a, b) => a.show.starts_at.localeCompare(b.show.starts_at))

export function Panels({ hallOpen }: { hallOpen: boolean }) {
  const panel = useWorld((s) => s.panel)
  if (!panel) return null
  if (panel.kind === 'lift') return <Side title="Lift"><Floors /></Side>
  if (panel.kind === 'desk') return <Side title="Reception"><Desk /></Side>
  if (panel.kind === 'movie') return <Side title="Movie" key={panel.id}><Times id={panel.id} /></Side>
  if (panel.kind === 'seats') return <Side title="Choose your seats" key={'s' + panel.show}><Seats id={panel.show} /></Side>
  if (panel.kind === 'order') return <Side title="Your booking" key={'o' + panel.id}><Pay id={panel.id} /></Side>
  return <Side title="Hall entrance"><Usher open={hallOpen} /></Side>
}

function Side({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    ref.current?.focus()
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('dialog[open]') && close()
    addEventListener('keydown', escape)
    return () => removeEventListener('keydown', escape)
  }, [])
  return (
    <section className="panel" role="dialog" aria-label={title} tabIndex={-1} ref={ref} style={{ outline: 'none' }}>
      <Button kind="quiet" className="small close" onClick={close}>Close</Button>
      {children}
    </section>
  )
}

/** The buttons in the lift, with what is on each floor. */
function Floors() {
  const here = useWorld((s) => s.floor)
  return (
    <>
      <h2>Which floor?</h2>
      <ul className="pick floors">
        {floorNames.map(([name, what], i) => (
          <li key={name}><button disabled={i === here} onClick={() => takeLift(i)}><b className="floor">{i + 1}</b><span>{name}<small>{i === here ? 'You are here' : what}</small></span></button></li>
        )).reverse()}
      </ul>
    </>
  )
}

const Says = ({ who, children }: { who: string; children: ReactNode }) => <div className="says" aria-live="polite"><b>{who}</b>{children}</div>

/** Selam shows what is on and sells the seats. */
function Desk() {
  const { user } = useSession()
  const [movie, setMovie] = useState<number | null>(null)
  const orders = useOrders(user?.role === 'customer')
  const unpaid = orders.data?.filter((o) => o.status === 'reserved' && new Date(o.expires_at!) > new Date()) ?? []
  if (user && user.role !== 'customer') {
    return <><Says who="Selam, reception">Good to see you, {user.name}. Your work is waiting for you.</Says><Link className="button" to={homeFor[user.role]}>Open my page</Link></>
  }
  if (movie) return <><Button kind="quiet" className="small start" onClick={() => setMovie(null)}>All movies</Button><Times id={movie} /></>
  return <><Says who="Selam, reception">{user ? `Welcome, ${user.name}!` : 'Selam, and welcome to Century Mall!'} {unpaid.length ? 'You have seats waiting to be paid. Open them to see the code for reception.' : 'What would you like to see?'}</Says>
    {unpaid.length > 0 && <><ul className="pick">{unpaid.map((o) => <li key={o.id}><button onClick={() => set({ panel: { kind: 'order', id: o.id } })}><Poster movie={o.show} className="thumb" /><span>{o.show.title}<small>{when(o.show.starts_at)}, {o.tickets.map((t) => t.row + t.number).join(', ')}</small></span><b>Pay {money(o.total_cents)}</b></button></li>)}</ul><h3>Or see another movie</h3></>}
    <Choose onChoose={setMovie} /></>
}

function Choose({ onChoose }: { onChoose: (id: number) => void }) {
  const { data, error, isPending, refetch } = useMovies()
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  const playing = data.filter((m) => m.showtimes.length)
  if (!playing.length) return <p className="muted">There is nothing on sale right now. Please come back soon.</p>
  return (
    <ul className="pick">
      {playing.map((m) => (
        <li key={m.id}><button onClick={() => onChoose(m.id)}><Poster movie={m} className="thumb" />
          <span>{m.title}<small>{when(m.showtimes[0].starts_at)}</small></span><b>{money(m.showtimes[0].price_cents)}</b></button></li>
      ))}
    </ul>
  )
}

/** One movie and its real showings. A time leads to the seats in the hall. */
function Times({ id }: { id: number }) {
  const { data, error, isPending, refetch } = useMovies()
  const [picked, setPicked] = useState('')
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  const m = data.find((x) => x.id === id)
  if (!m) return <p className="muted">This movie is no longer showing.</p>
  const days = [...new Set(m.showtimes.map((s) => dayKey(s.starts_at)))]
  const chosen = days.includes(picked) ? picked : days[0]
  return (
    <>
      <div className="movie-line"><Poster movie={m} /><div><h2>{m.title}</h2><p className="facts"><span>{m.genre}</span><span>{length(m.minutes)}</span><span className="age">{m.age}</span></p></div></div>
      <p className="muted">{m.synopsis}</p>
      {!chosen ? <Notice tone="good">Coming soon. Showtimes are not planned yet.</Notice> : (
        <>
          <DayStrip days={days} value={chosen} onChange={setPicked} />
          <h3>{day(chosen)}</h3>
          <ul className="pick">
            {m.showtimes.filter((s) => dayKey(s.starts_at) === chosen).map((s) => {
              const left = s.seats - s.taken
              return <li key={s.id}><button disabled={left <= 0} onClick={() => set({ panel: { kind: 'seats', show: s.id }, show: s.id, chosen: [] })}>
                <b className="at">{time(s.starts_at)}</b><span>{s.hall}<small>{left > 0 ? `${plural(left, 'seat')} free` : 'Sold out'}</small></span><b>{money(s.price_cents)}</b></button></li>
            })}
          </ul>
        </>
      )}
    </>
  )
}

/** The seat plan beside the hall. A tap on either one chooses the seat. */
function Seats({ id }: { id: number }) {
  const chosen = useWorld((s) => s.chosen)
  const choice = useSeatChoice(id, [chosen, (change) => set({ chosen: change(get().chosen) })], (order) => set({ panel: { kind: 'order', id: order.id }, chosen: [] }))
  const { user, plan, picked, total, pick, go, closed, asking, setAsking, hold } = choice
  const live = useRef(pick)
  live.current = pick
  useEffect(() => {
    seatTap.pick = (seat) => { if (plan.data?.seats.some((s) => s.id === seat && s.state === 'free')) live.current(seat) }
    return () => { seatTap.pick = null }
  }, [plan.data])
  if (plan.isPending) return <Loading />
  if (plan.error) return <Problem error={plan.error} retry={plan.refetch} />
  const { show, seats } = plan.data
  const back = <Button kind="quiet" className="small start" onClick={() => set({ panel: { kind: 'movie', id: show.movie_id }, chosen: [] })}>Other times</Button>
  const title = <div><h2>{show.title}</h2><p className="muted">{when(show.starts_at)}, {show.hall}</p></div>
  if (closed) return <>{back}{title}<Notice tone="bad">{closed}</Notice></>
  if (asking && !user) {
    return <>
      <Button kind="quiet" className="small start" onClick={() => setAsking(false)}>Back to the seats</Button>
      <Says who="Selam, reception">{picked.map((s) => s.row + s.number).join(', ')}, a good choice. Who are the seats for? Your tickets are kept in your account.</Says>
      <AuthForm start="register" onDone={(u) => { setAsking(false); if (u.role === 'customer') hold.mutate() }} />
    </>
  }
  const staff = !!user && user.role !== 'customer'
  return (
    <>
      {back}{title}
      <SeatMap seats={seats} chosen={chosen} onPick={(s) => pick(s.id)} prices={show} />
      <Legend show={show} />
      {staff && <Notice tone="bad">You are signed in as staff. Sell seats on your own pages. <Link to={homeFor[user.role]}>Open them</Link></Notice>}
      <div className="paybar">
        <div aria-live="polite">{picked.length ? <><b>{picked.map((s) => s.row + s.number).join(', ')}</b><small className="muted">{plural(picked.length, 'seat')}</small></> : <span className="muted">Tap seats here or in the hall</span>}</div>
        <strong>{picked.length ? money(total) : ''}</strong>
        <Button disabled={!picked.length || staff} busy={hold.isPending} onClick={go}>Continue</Button>
      </div>
    </>
  )
}

function Pay({ id }: { id: number }) {
  return <OrderView id={id}
    again={(o) => set({ panel: { kind: 'seats', show: o.show.id }, show: o.show.id, chosen: [] })}
    after={(o) => o.status === 'paid'
      ? <Button className="wide" onClick={() => {
          close()
          set({ show: o.show.id })
          if (get().zone === 'lobby') openUsher()
          else if (get().zone === 'hall') sit()
        }}>{get().zone === 'street' || get().zone === 'mall' ? 'Walk on to the cinema' : 'Go to my seat'}</Button>
      : null} />
}

function Usher({ open }: { open: boolean }) {
  const { user } = useSession()
  const orders = useOrders(user?.role === 'customer')
  if (!open) {
    return <><Says who="Abel, usher">I need to see a paid ticket first. Selam at reception can help you get one.</Says><Button onClick={toDesk}>Go to reception</Button></>
  }
  const enter = (show?: number) => { close(); if (show) set({ show }); walkTo(spots.hall) }
  const mine = upcoming(orders.data)
  if (!mine.length) return <><Says who="Abel, usher">Welcome. The hall is open for you.</Says><Button onClick={() => enter()}>Walk in</Button></>
  return (
    <>
      <Says who="Abel, usher">Your ticket is good. {mine.length > 1 ? 'Which movie are you here for?' : 'Come in, I will show you your seat.'}</Says>
      <ul className="pick">
        {mine.map((o) => <li key={o.id}><button onClick={() => enter(o.show.id)}><Poster movie={o.show} className="thumb" /><span>{o.show.title}<small>{when(o.show.starts_at)}, {o.show.hall}</small></span><b>{o.tickets.map((t) => t.row + t.number).join(', ')}</b></button></li>)}
      </ul>
      {mine.length === 1 && <Button onClick={() => enter(mine[0].show.id)}>Walk in</Button>}
      <p className="muted">This visit does not use up your ticket. The QR code is scanned once, at the real door.</p>
    </>
  )
}
