import { QRCodeSVG } from 'qrcode.react'
import { Logo } from '../ui'

/** How booking works, told by the ticket itself. The code really leads to this site. */
export function PaperTicket() {
  return (
    <section className="wrap paper-section" aria-labelledby="paper-title">
      <h2 id="paper-title">Your phone is the ticket</h2>
      <ol className="paper">
        <li><Logo /><h3>Pick</h3><p>Your seats are held for 10 minutes while you decide. Nobody else can take them.</p></li>
        <li><h3>Reserve</h3><p>Show your code at reception and pay in cash, at the latest 30 minutes before the movie. It turns into your ticket.</p></li>
        <li><QRCodeSVG value={location.origin} size={116} level="M" bgColor="transparent" fgColor="#1a1113" title="QR code to this site" /><div><h3>Walk in</h3><p>We scan the code on your screen at the door. It opens one seat, once.</p></div></li>
      </ol>
    </section>
  )
}
