import { QRCodeSVG } from 'qrcode.react'
import type { Order, Ticket } from './api'
import { day, time } from './format'
import { Logo } from './ui'

/** One guest's ticket, on paper colours so that every camera reads it. */
export function TicketCard({ order, ticket }: { order: Order; ticket: Ticket }) {
  const { show } = order
  return (
    <article className={'ticket' + (ticket.checked_in_at ? ' used' : '')}>
      <div className="ticket-main">
        <Logo />
        <h3>{show.title}</h3>
        <dl>
          <div><dt>Day</dt><dd>{day(show.starts_at)}</dd></div>
          <div><dt>Time</dt><dd>{time(show.starts_at)}</dd></div>
          <div><dt>Hall</dt><dd>{show.hall}</dd></div>
        </dl>
        <dl>
          <div className="big"><dt>Row</dt><dd>{ticket.row}</dd></div>
          <div className="big"><dt>Seat</dt><dd>{ticket.number}</dd></div>
          {ticket.vip && <div className="big"><dt>Class</dt><dd>VIP</dd></div>}
        </dl>
      </div>
      <div className="ticket-stub">
        <QRCodeSVG value={ticket.code!} size={168} level="M" marginSize={1} bgColor="#fffaf0" fgColor="#1a1113" title={'QR code ' + ticket.code} />
        <code>{ticket.code}</code>
        {ticket.checked_in_at && <span className="stamp">Used {time(ticket.checked_in_at)}</span>}
      </div>
    </article>
  )
}
