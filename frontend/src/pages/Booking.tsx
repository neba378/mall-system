import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, useOrder, useOrders, useSession, useShow, type Order } from '../api'
import { AuthForm } from '../AuthForm'
import { homeFor, money, plural, when } from '../format'
import { PayTicket } from '../PayTicket'
import { Legend, SeatMap } from '../SeatMap'
import { TicketCard } from '../TicketCard'
import { Button, ConfirmButton, Dialog, Loading, Notice, Poster, Problem, toast } from '../ui'

const most = 8

// ---------- Choosing seats ----------

/** Choosing and holding seats. The seat page and the 3D cinema both use it. */
export function useSeatChoice(id: number, [chosen, setChosen]: [number[], (change: (old: number[]) => number[]) => void], onHeld: (order: Order) => void) {
  const { user } = useSession()
  const plan = useShow(id)
  const [asking, setAsking] = useState(false)
  const client = useQueryClient()
  const hold = useMutation({
    mutationFn: () => api<Order>(`/showtimes/${id}/hold`, 'POST', { seats: chosen }),
    onSuccess: (order) => { client.setQueryData(['orders', order.id], order); client.invalidateQueries({ queryKey: ['orders'], exact: true }); onHeld(order) },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 401) return setAsking(true)
      toast(e)
      client.invalidateQueries({ queryKey: ['show', id] })
    },
  })
  // If somebody else takes a chosen seat, drop it and say so.
  const lostKey = (plan.data?.seats.filter((s) => chosen.includes(s.id) && s.state === 'taken') ?? []).map((s) => s.id).join()
  useEffect(() => {
    if (!lostKey) return
    setChosen((c) => c.filter((x) => !lostKey.split(',').includes(String(x))))
    toast(new Error('Somebody has just taken a seat you chose.'))
  }, [lostKey])

  const show = plan.data?.show
  const picked = plan.data?.seats.filter((s) => chosen.includes(s.id)) ?? []
  const total = show ? picked.reduce((sum, s) => sum + (s.vip ? show.vip_price_cents : show.price_cents), 0) : 0
  const pick = (seat: number) => {
    if (chosen.length >= most && !chosen.includes(seat)) return toast(`You can choose up to ${most} seats.`)
    setChosen((c) => (c.includes(seat) ? c.filter((x) => x !== seat) : [...c, seat].slice(0, most)))
  }
  const go = () => (user ? hold.mutate() : setAsking(true))
  const closed = !show ? '' : show.status === 'cancelled' ? 'This showing has been cancelled.' : new Date(show.starts_at) <= new Date() ? 'This movie has started. Please ask at reception.' : ''
  return { user, plan, picked, total, pick, go, closed, asking, setAsking, hold }
}

export function ChooseSeats() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const seat = (useLocation().state as { seat?: number } | null)?.seat // picked in the hall on the front page
  const [chosen, setChosen] = useState<number[]>(seat ? [seat] : [])
  const { user, plan, picked, total, pick, go, closed, asking, setAsking, hold } = useSeatChoice(id, [chosen, setChosen], (order) => navigate('/orders/' + order.id))
  if (plan.isPending) return <Loading />
  if (plan.error) return <Problem error={plan.error} retry={plan.refetch} />
  const { show, seats } = plan.data
  return (
    <div className="booking">
      <header className="show-head">
        <Poster movie={show} />
        <div><Link className="back" to={'/movies/' + show.movie_id}>Other times</Link><h1>{show.title}</h1><p className="muted">{when(show.starts_at)}, {show.hall}</p></div>
      </header>
      {closed ? <Notice tone="bad">{closed}</Notice> : (
        <>
          <SeatMap seats={seats} chosen={chosen} onPick={(s) => pick(s.id)} prices={show} />
          <Legend show={show} />
          {seats.some((s) => s.state === 'mine') && <p className="center muted">Seats you already have are ringed. <Link to="/tickets">My tickets</Link></p>}
          <div className="paybar">
            <div aria-live="polite">
              {picked.length ? <><b>{picked.map((s) => s.row + s.number).join(', ')}</b><small className="muted">{plural(picked.length, 'seat')}</small></> : <span className="muted">Tap the seats you want</span>}
            </div>
            <strong>{picked.length ? money(total) : ''}</strong>
            <Button disabled={!picked.length || (!!user && user.role !== 'customer')} busy={hold.isPending} onClick={go}>Continue</Button>
          </div>
          {user && user.role !== 'customer' && <Notice tone="bad">You are signed in as staff. Sell seats on your own pages. <Link to={homeFor[user.role]}>Open them</Link></Notice>}
        </>
      )}
      {asking && (
        <Dialog title="Sign in to book" onClose={() => setAsking(false)}>
          <h2>Who are the seats for?</h2>
          <p className="muted">Your tickets are kept in your account.</p>
          <AuthForm start="register" onDone={(u) => { setAsking(false); if (u.role === 'customer') hold.mutate() }} />
        </Dialog>
      )}
    </div>
  )
}

// ---------- Paying, and the tickets ----------

function useCountdown(until: string | null) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!until) return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [until])
  return until ? Math.max(0, Math.ceil((Date.parse(until) - now) / 1000)) : 0
}

export const OrderPage = () => <OrderView id={Number(useParams().id)} />

/** One booking: pay, reserve or give up, then the tickets. In the 3D cinema `again` and `after` keep the guest there. */
export function OrderView({ id, again, after }: { id: number; again?: (order: Order) => void; after?: (order: Order) => ReactNode }) {
  const { testPayments } = useSession()
  const { data: order, error, isPending, refetch } = useOrder(id)
  const client = useQueryClient()
  const left = useCountdown(order?.status === 'held' ? order.expires_at : null)
  const act = useMutation({
    mutationFn: ({ step, body }: { step: string; body?: unknown }) => api<Order | undefined>(`/orders/${id}/${step}`, 'POST', body),
    onSuccess: (next) => { if (next) { client.setQueryData(['orders', id], next); scrollTo(0, 0) } },
    onSettled: () => { client.invalidateQueries({ queryKey: ['orders'] }); client.invalidateQueries({ queryKey: ['show'] }) },
  })
  useEffect(() => { if (order?.status === 'held' && left === 0) refetch() }, [left, order?.status, refetch])
  // Reception has just taken the money: this page becomes the ticket.
  const before = useRef(order?.status)
  useEffect(() => {
    if (before.current === 'reserved' && order?.status === 'paid') { navigator.vibrate?.(80); scrollTo(0, 0); toast('Paid. Here is your ticket.') }
    before.current = order?.status
  }, [order?.status])
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  const { show } = order
  const seats = order.tickets.map((t) => t.row + t.number).join(', ')
  const over = order.status === 'expired' || (order.status === 'held' && left === 0)

  if (order.status === 'paid') {
    return (
      <div className="tickets-page">
        <div className="center stack no-print"><h1>{order.tickets.length > 1 ? 'Your tickets' : 'Your ticket'}</h1>
          <p className="muted">Show each QR code at the door of {show.hall}. Every code lets one guest in, once.</p></div>
        {after?.(order)}
        <div className="ticket-list">{order.tickets.map((t) => <TicketCard key={t.id} order={order} ticket={t} />)}</div>
        <div className="row middle no-print"><Button kind="quiet" onClick={() => print()}>Print or save</Button><Link className="button quiet" to="/tickets">My tickets</Link></div>
        <p className="center muted no-print">Booking {order.ref}. {order.method === 'cash' ? 'Paid at reception' : 'Paid online (test)'}: {money(order.total_cents)}. To cancel, ask at reception before the movie.</p>
      </div>
    )
  }
  if (over || order.status === 'cancelled') {
    return <div className="state"><h1>{over ? 'The time ran out' : 'This booking is cancelled'}</h1><p>The seats are free for others again. You have not paid anything.</p>{again ? <Button onClick={() => again(order)}>Choose seats again</Button> : <Link className="button" to={'/showtimes/' + show.id}>Choose seats again</Link>}</div>
  }
  if (order.status === 'refund_due' || order.status === 'refunded') {
    return <div className="state"><h1>{show.status === 'cancelled' ? 'This showing was cancelled' : 'This booking was refunded'}</h1>
      <p>{order.status === 'refunded' ? `You got ${money(order.total_cents)} back at reception.` : `Reception will give you ${money(order.total_cents)} back. Show them this number.`}</p><strong className="ref">{order.ref}</strong></div>
  }
  return (
    <div className="checkout">
      {order.status === 'held'
        ? <div className={'clock' + (left < 60 ? ' late' : '')} role="timer"><span>Seats held for</span><b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b></div>
        : <div className="center stack"><h1>Your seats are reserved</h1><p className="muted">Show this code at the cinema reception and pay in cash. This page then turns into your ticket by itself.</p><PayTicket order={order} /><small className="muted">If you do not pay in time, the seats go back on sale.</small></div>}
      {order.status === 'reserved' && after?.(order)}
      <section className="summary">
        <Poster movie={show} />
        <div><h2>{show.title}</h2><p className="muted">{when(show.starts_at)}<br />{show.hall}, {order.tickets.length > 1 ? 'seats' : 'seat'} {seats}</p></div>
        <ul>{order.tickets.map((t) => <li key={t.id}><span>{t.row}{t.number}{t.vip ? ', VIP' : ''}</span><span>{money(t.price_cents)}</span></li>)}
          <li className="total"><span>Total</span><b>{money(order.total_cents)}</b></li></ul>
      </section>
      {act.error && <Notice tone="bad">{act.error.message}</Notice>}
      <div className="stack">
        {testPayments && (
          <div className="stack">
            <Button className="wide" busy={act.isPending} onClick={() => act.mutate({ step: 'pay', body: { succeed: true } })}>Pay {money(order.total_cents)} online</Button>
            <small className="muted center">Test payment: no real money moves. <button className="link" type="button" disabled={act.isPending} onClick={() => act.mutate({ step: 'pay', body: { succeed: false } })}>Try a declined card</button></small>
          </div>
        )}
        {order.status === 'held' && <div className="stack"><Button kind={testPayments ? 'quiet' : 'primary'} className="wide" disabled={act.isPending} onClick={() => act.mutate({ step: 'reserve' })}>Reserve now, pay at reception</Button>
          <small className="muted center">You get a QR code. Show it at reception, pay {money(order.total_cents)} in cash, and it becomes your ticket.</small></div>}
        <ConfirmButton label="Give up these seats" question="They go back on sale straight away." confirm="Give them up" busy={act.isPending} onConfirm={() => act.mutate({ step: 'cancel' })} />
      </div>
    </div>
  )
}

const words: Partial<Record<Order['status'], string>> = { held: 'Waiting for payment', reserved: 'Show QR to pay', refund_due: 'Refund waiting', refunded: 'Refunded' }

export function MyTickets() {
  const { data, error, isPending, refetch } = useOrders()
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  if (!data.length) return <div className="state"><h1>No tickets yet</h1><p>Your tickets appear here after you book.</p><Link className="button" to="/">See what is on</Link></div>
  const next = data.filter((o) => new Date(o.show.ends_at) > new Date()).reverse()
  const past = data.filter((o) => new Date(o.show.ends_at) <= new Date())
  return (
    <div className="stack wide-gap">
      <h1>My tickets</h1>
      {next.length > 0 && <ul className="bookings">{next.map((o) => <Row key={o.id} order={o} />)}</ul>}
      {past.length > 0 && <><h2>Earlier</h2><ul className="bookings past">{past.map((o) => <Row key={o.id} order={o} />)}</ul></>}
    </div>
  )
}

function Row({ order: o }: { order: Order }) {
  const inside = o.tickets.filter((t) => t.checked_in_at).length
  return (
    <li><Link to={'/orders/' + o.id}><Poster movie={o.show} />
      <div><h2>{o.show.title}</h2><p className="muted">{when(o.show.starts_at)}, {o.show.hall}</p><p>{o.tickets.length > 1 ? 'Seats' : 'Seat'} {o.tickets.map((t) => t.row + t.number).join(', ')}</p></div>
      <span className={'tag ' + o.status}>{words[o.status] ?? (inside === o.tickets.length ? 'Used' : 'Show QR')}</span></Link></li>
  )
}
