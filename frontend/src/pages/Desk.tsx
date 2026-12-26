import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useDeferredValue, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, ApiError, type Order, type Plan } from '../api'
import { money, plural, when } from '../format'
import { PaymentDialog, ScanToPay } from '../TakePayment'
import { Legend, SeatMap } from '../SeatMap'
import { TicketCard } from '../TicketCard'
import { Button, ConfirmButton, Dialog, Field, Loading, Notice, Problem, toast } from '../ui'

/** Selling at the counter: pick seats, take the money, hand over the tickets. */
export function DeskShow() {
  const id = Number(useParams().id)
  const client = useQueryClient()
  const [chosen, setChosen] = useState<number[]>([])
  const [guest, setGuest] = useState({ name: '', phone: '' })
  const [sold, setSold] = useState<Order | null>(null)
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['desk', id], queryFn: () => api<Plan>('/desk/showtimes/' + id), refetchInterval: 4000 })
  const sell = useMutation({
    mutationFn: () => api<Order>(`/desk/showtimes/${id}/sell`, 'POST', { seats: chosen, ...guest }),
    onSuccess: (order) => { setSold(order); setChosen([]); setGuest({ name: '', phone: '' }) },
    onError: (e) => { if (e instanceof ApiError && e.code === 'seat_taken') setChosen([]) },
    onSettled: () => client.invalidateQueries({ queryKey: ['desk'] }),
  })
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  const { show, seats } = data
  const picked = seats.filter((s) => chosen.includes(s.id) && s.state === 'free')
  const total = picked.reduce((sum, s) => sum + (s.vip ? show.vip_price_cents : show.price_cents), 0)
  const fields = sell.error instanceof ApiError ? sell.error.fields : {}
  const field = (name: keyof typeof guest) => ({ name, value: guest[name], error: fields[name], autoComplete: 'off', onChange: (e: { target: { value: string } }) => setGuest({ ...guest, [name]: e.target.value }) })
  return (
    <div className="stack">
      <Link className="back" to="/desk">All showings</Link>
      <div><h1>{show.title}</h1><p className="muted">{when(show.starts_at)}, {show.hall}. {plural(show.seats - show.taken, 'seat')} free.</p></div>
      <div className="desk">
        <section className="card"><SeatMap seats={seats} chosen={chosen} prices={show} onPick={(s) => { sell.reset(); setChosen((c) => c.includes(s.id) ? c.filter((x) => x !== s.id) : [...c, s.id]) }} /><Legend show={show} staff /></section>
        <form className="card stack till" onSubmit={(e) => { e.preventDefault(); sell.mutate() }}>
          <h2>Sale</h2>
          {picked.length ? <ul className="lines">{picked.map((s) => <li key={s.id}><span>{s.row}{s.number}{s.vip ? ', VIP' : ''}</span><span>{money(s.vip ? show.vip_price_cents : show.price_cents)}</span></li>)}
            <li className="total"><span>Total</span><b>{money(total)}</b></li></ul> : <p className="muted">Tap free seats on the plan.</p>}
          <Field label="Guest name (optional)" maxLength={80} {...field('name')} />
          <Field label="Phone (optional)" type="tel" {...field('phone')} />
          {sell.error && !Object.keys(fields).length && <Notice tone="bad">{sell.error.message}</Notice>}
          <Button type="submit" className="wide" disabled={!picked.length} busy={sell.isPending}>{picked.length ? `Cash received, ${money(total)}` : 'Cash received'}</Button>
        </form>
      </div>
      {sold && (
        <Dialog title="Sold" onClose={() => setSold(null)}>
          <h2 className="no-print">Sold, {money(sold.total_cents)}</h2>
          <p className="muted no-print">Print the tickets, or let the guest photograph the codes. Booking {sold.ref}.</p>
          <div className="ticket-list">{sold.tickets.map((t) => <TicketCard key={t.id} order={sold} ticket={t} />)}</div>
          <div className="row no-print"><Button onClick={() => setSold(null)}>Next guest</Button><Button kind="quiet" onClick={() => print()}>Print</Button></div>
        </Dialog>
      )}
    </div>
  )
}

const words: Record<Order['status'], string> = { held: 'Paying online', reserved: 'Not paid yet', paid: 'Paid', expired: 'Ran out of time', cancelled: 'Cancelled', refund_due: 'Give money back', refunded: 'Refunded' }

export function DeskBookings() {
  const [q, setQ] = useState('')
  const search = useDeferredValue(q)
  const client = useQueryClient()
  const [open, setOpen] = useState<Order | null>(null)
  const [paying, setPaying] = useState<Order | null>(null)
  const { data, error, refetch } = useQuery({
    queryKey: ['desk', 'orders', search], queryFn: () => api<Order[]>('/desk/orders?' + new URLSearchParams({ q: search })), refetchInterval: 10_000, placeholderData: (old) => old,
  })
  const act = useMutation({
    mutationFn: (id: number) => api<Order>(`/desk/orders/${id}/refund`, 'POST'),
    onSuccess: (order) => toast(`${money(order.total_cents)} given back. The seats are free again.`),
    onError: toast,
    onSettled: () => client.invalidateQueries({ queryKey: ['desk'] }),
  })
  return (
    <div className="stack">
      <div className="head"><h1>Bookings</h1><ScanToPay /></div>
      <Field label="Booking number, name, phone or ticket code" name="q" type="search" value={q} autoComplete="off" autoFocus onChange={(e) => setQ(e.target.value)} />
      {error && <Problem error={error} retry={refetch} />}
      {data && <p className="muted">{q ? plural(data.length, 'booking') + ' found' : 'Waiting for reception: to be paid, or to get money back.'}</p>}
      <ul className="found">
        {data?.map((o) => (
          <li key={o.id} className="card">
            <div><h3>{o.name} <code>{o.ref}</code></h3><p>{o.show.title}, {when(o.show.starts_at)}</p>
              <p className="muted">{o.show.hall}, {o.tickets.map((t) => t.row + t.number).join(', ')}{o.phone && `, ${o.phone}`}</p></div>
            <span className={'tag ' + o.status}>{words[o.status]}</span>
            <b>{money(o.total_cents)}</b>
            <div className="row">
              {(o.status === 'reserved') && <Button onClick={() => setPaying(o)}>Take payment</Button>}
              {o.status === 'paid' && <Button kind="quiet" onClick={() => setOpen(o)}>Tickets</Button>}
              {(o.status === 'refund_due' || (o.status === 'paid' && o.tickets.every((t) => !t.checked_in_at))) && (
                <ConfirmButton label="Refund" question={`Give ${money(o.total_cents)} back to ${o.name}. The tickets stop working at once.`} confirm="Money given back" busy={act.isPending} onConfirm={() => act.mutate(o.id)} />)}
            </div>
          </li>
        ))}
      </ul>
      {paying && <PaymentDialog order={paying} onClose={() => setPaying(null)} />}
      {open && (
        <Dialog title="Tickets" onClose={() => setOpen(null)}>
          <h2 className="no-print">{open.name}</h2>
          <div className="ticket-list">{open.tickets.map((t) => <TicketCard key={t.id} order={open} ticket={t} />)}</div>
          <div className="row no-print"><Button onClick={() => setOpen(null)}>Done</Button><Button kind="quiet" onClick={() => print()}>Print</Button></div>
        </Dialog>
      )}
    </div>
  )
}

/** The first thing on reception's page: guests who come to pay. */
export function PayFirst() {
  const { data } = useQuery({ queryKey: ['desk', 'orders', ''], queryFn: () => api<Order[]>('/desk/orders?q='), refetchInterval: 10_000 })
  const [paying, setPaying] = useState<Order | null>(null)
  const waiting = data?.filter((o) => o.status === 'reserved') ?? []
  return (
    <section className="card stack pay-first">
      <div className="head"><div><h2>Guests with a reservation</h2><p className="muted">They show a payment code on their phone.</p></div><ScanToPay /></div>
      {waiting.length > 0 && (
        <ul>{waiting.slice(0, 4).map((o) => (
          <li key={o.id}><span><b>{o.name}</b> <code>{o.ref}</code><small className="muted">{o.show.title}, {when(o.show.starts_at)}, {o.tickets.map((t) => t.row + t.number).join(', ')}</small></span><b>{money(o.total_cents)}</b><Button kind="quiet" onClick={() => setPaying(o)}>Take payment</Button></li>
        ))}</ul>
      )}
      {data && <Link to="/desk/bookings">{waiting.length > 4 ? `See all ${waiting.length}${waiting.length === 50 ? ' or more' : ''} waiting` : waiting.length ? 'Search all bookings' : 'Nobody is waiting to pay. Search all bookings'}</Link>}
      {paying && <PaymentDialog order={paying} onClose={() => setPaying(null)} />}
    </section>
  )
}
