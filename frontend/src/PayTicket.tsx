import { QRCodeSVG } from 'qrcode.react'
import type { Order } from './api'
import { money, when } from './format'
import { Logo } from './ui'

// A reservation has its own kind of code, so nobody takes it for a ticket.
export const prefix = 'CML-PAY-'
export const isPayCode = (code: string) => code.trim().toUpperCase().startsWith(prefix)
/** What reception has to look for: the booking number, or a ticket code as it is. */
export const lookFor = (code: string) => isPayCode(code) ? code.trim().slice(prefix.length) : code.trim()

/** What a guest shows at reception to pay for reserved seats. */
export function PayTicket({ order }: { order: Order }) {
  return (
    <article className="pay-ticket">
      <header><Logo /><span>Not paid yet</span></header>
      <QRCodeSVG value={prefix + order.ref} size={208} level="M" marginSize={1} bgColor="#fffaf0" fgColor="#1a1113" title={'Payment code ' + order.ref} />
      <p>Booking number<strong>{order.ref}</strong></p>
      <footer><span>To pay<b>{money(order.total_cents)}</b></span><span>Before<b>{when(order.expires_at!)}</b></span></footer>
    </article>
  )
}
