import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, type Order } from './api'
import { money, when } from './format'
import { isPayCode, lookFor, prefix } from './PayTicket'
import { Camera, PhotoScan } from './Scanner'
import { TicketCard } from './TicketCard'
import { Button, Dialog, Notice } from './ui'

const problem: Partial<Record<Order['status'], string>> = {
  expired: 'This reservation ran out of time and the seats are free again. Sell the guest new seats.',
  cancelled: 'This booking was cancelled. Sell the guest new seats.',
  refunded: 'This booking was refunded. Sell the guest new seats.',
  refund_due: 'The showing was cancelled. Give the money back under Bookings.',
}

/** Reception scans the guest's payment code, takes the cash, and the guest's phone turns into the ticket. */
export function ScanToPay() {
  const [scanning, setScanning] = useState(false)
  const [order, setOrder] = useState<Order | null>(null)
  const [typed, setTyped] = useState('')
  const find = useMutation({
    mutationFn: async (code: string) => {
      const wanted = lookFor(code)
      const found = await api<Order[]>('/desk/orders?' + new URLSearchParams({ q: wanted }))
      const one = isPayCode(code) ? found.find((o) => o.ref === wanted.toUpperCase()) : found[0]
      if (!one) throw new Error('No booking has this code. Ask the guest to open My tickets and try again.')
      return one
    },
    onSuccess: (one) => { navigator.vibrate?.(80); setScanning(false); setOrder(one) },
  })
  return (
    <>
      <Button onClick={() => { find.reset(); setTyped(''); setScanning(true) }}>Scan to take payment</Button>
      {scanning && (
        <Dialog title="Scan to take payment" onClose={() => setScanning(false)}>
          <h2>Scan the guest’s payment code</h2>
          <p className="muted">The guest opens My tickets and taps the booking.</p>
          <Camera paused={find.isPending} onCode={find.mutate} />
          {find.error && <Notice tone="bad">{find.error.message}</Notice>}
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) find.mutate(prefix + typed.trim()) }}>
            <input aria-label="Booking number" placeholder="Or type the booking number" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} /><Button busy={find.isPending}>Find</Button>
          </form>
          <div className="row"><PhotoScan onCode={find.mutate} /><Button kind="quiet" onClick={() => setScanning(false)}>Close</Button></div>
        </Dialog>
      )}
      {order && <PaymentDialog order={order} onClose={() => setOrder(null)} next={() => { setOrder(null); setTyped(''); find.reset(); setScanning(true) }} />}
    </>
  )
}

/** One booking at the counter: what it is, how much, and then done. */
export function PaymentDialog({ order: first, onClose, next }: { order: Order; onClose: () => void; next?: () => void }) {
  const client = useQueryClient()
  const pay = useMutation({
    mutationFn: () => api<Order>(`/desk/orders/${first.id}/pay`, 'POST'),
    onSettled: () => client.invalidateQueries({ queryKey: ['desk'] }),
  })
  const [printing, setPrinting] = useState(false)
  const order = pay.data ?? first
  const seats = order.tickets.map((t) => t.row + t.number).join(', ')
  return (
    <Dialog title={order.status === 'paid' ? 'Paid' : 'Take payment'} onClose={onClose}>
      <div className="no-print stack">
        <div><h2>{order.name}</h2><p className="muted">{order.show.title}, {when(order.show.starts_at)}<br />{order.show.hall}, {order.tickets.length > 1 ? 'seats' : 'seat'} {seats}</p></div>
        {order.status === 'paid' ? (
          <div className="paid-now" role="status"><strong>{pay.data ? 'Paid' : 'Already paid'}</strong><p>{money(order.total_cents)}. {first.status === 'reserved' ? 'The ticket is on the guest’s phone now.' : 'The guest can go to the hall.'}</p></div>
        ) : order.status === 'reserved' ? (
          <div className="to-pay"><span>To pay</span><b>{money(order.total_cents)}</b></div>
        ) : <Notice tone="bad">{problem[order.status] ?? 'This booking cannot be paid here.'}</Notice>}
        {pay.error && <Notice tone="bad">{pay.error.message}</Notice>}
        {order.status === 'reserved'
          ? <div className="row"><Button autoFocus busy={pay.isPending} onClick={() => pay.mutate()}>Cash received</Button><Button kind="quiet" onClick={onClose}>Not now</Button></div>
          : <div className="row"><Button autoFocus onClick={next ?? onClose}>{next ? 'Next guest' : 'Done'}</Button>
              {order.status === 'paid' && !printing && <Button kind="quiet" onClick={() => setPrinting(true)}>Paper tickets</Button>}
              {next && <Button kind="quiet" onClick={onClose}>Close</Button>}</div>}
      </div>
      {printing && <><div className="ticket-list">{order.tickets.map((t) => <TicketCard key={t.id} order={order} ticket={t} />)}</div><Button kind="quiet" className="no-print" onClick={() => print()}>Print</Button></>}
    </Dialog>
  )
}
