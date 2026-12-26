import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, type Show } from '../api'
import { day, money, plural, time, weekday } from '../format'
import { Loading, Meter, Problem } from '../ui'

interface Summary { days: { day: string; tickets: number; revenue_cents: number }[]; cash_cents: number; online_test_cents: number; refund_due: number; today: Show[] }

export function Overview() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['manage', 'summary'], queryFn: () => api<Summary>('/manage/summary'), refetchInterval: 15_000 })
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  const now = data.days[data.days.length - 1]
  const best = Math.max(1, ...data.days.map((d) => d.revenue_cents))
  const on = data.today.filter((s) => s.status === 'scheduled')
  const inside = on.reduce((n, s) => n + s.checked_in, 0)
  return (
    <div className="stack wide-gap">
      <h1>Today at the cinema</h1>
      <dl className="figures">
        <div><dt>Sales today</dt><dd>{money(now.revenue_cents) === 'Free' ? '0 ETB' : money(now.revenue_cents)}</dd><small className="muted">{(data.cash_cents / 100).toLocaleString('en')} cash, {(data.online_test_cents / 100).toLocaleString('en')} online test</small></div>
        <div><dt>Tickets sold today</dt><dd>{now.tickets}</dd><small className="muted">for any day</small></div>
        <div><dt>Guests let in</dt><dd>{inside}</dd><small className="muted">{plural(on.length, 'showing')} today</small></div>
        <div className={data.refund_due ? 'alert' : ''}><dt>Refunds waiting</dt><dd>{data.refund_due}</dd>{data.refund_due > 0 ? <Link to="/desk/bookings">Open bookings</Link> : <small className="muted">Nothing to do</small>}</div>
      </dl>
      <div className="two">
        <section className="card stack"><h2>Showings today</h2>
          {!on.length && <p className="muted">Nothing is planned. <Link to="/manage/schedule">Open the schedule</Link></p>}
          <ul className="slim">{on.map((s) => <li key={s.id}><Link to={'/manage/showtimes/' + s.id}><b>{time(s.starts_at)}</b><span>{s.title}<small className="muted">{s.hall}</small></span><span className="fill"><small>{s.taken} of {s.seats}</small><Meter value={s.taken} of={s.seats} label="Taken" /></span></Link></li>)}</ul></section>
        <section className="card stack"><h2>Sales in the last seven days</h2>
          <ul className="bars">{data.days.map((d) => <li key={d.day} title={`${day(d.day)}: ${money(d.revenue_cents)}, ${plural(d.tickets, 'ticket')}`}>
            <small>{d.revenue_cents ? Math.round(d.revenue_cents / 100).toLocaleString('en') : ''}</small><i style={{ height: `${(d.revenue_cents / best) * 100}%` }} /><span>{weekday(d.day)}</span></li>)}</ul>
          <small className="muted">ETB, counted on the day of payment. Refunded bookings are left out.</small></section>
      </div>
    </div>
  )
}
