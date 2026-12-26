import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, type Show } from '../api'
import { day, dayKey, time } from '../format'
import { Loading, Meter, Poster, Problem } from '../ui'

/** Today's showings first, for reception and the doors. */
export function ShowList({ place, title }: { place: 'desk' | 'door'; title: string }) {
  const { data, error, isPending, refetch } = useQuery({ queryKey: [place, 'shows'], queryFn: () => api<Show[]>(`/${place}/showtimes`), refetchInterval: 15_000 })
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  const days = [...new Set(data.map((s) => dayKey(s.starts_at)))].slice(0, place === 'door' ? 2 : 7)
  return (
    <div className="stack wide-gap">
      <h1>{title}</h1>
      {!data.length && <div className="state"><h2>Nothing planned</h2><p>The manager adds showings to the schedule.</p></div>}
      {days.map((d) => (
        <section key={d} className="stack"><h2>{day(d)}</h2>
          <ul className="work">
            {data.filter((s) => dayKey(s.starts_at) === d).map((s) => {
              const off = s.status === 'cancelled'
              const value = place === 'door' ? s.checked_in : s.taken, of = place === 'door' ? s.taken : s.seats
              const body = <><b className="clock-time">{time(s.starts_at)}</b><Poster movie={s} /><div><h3>{s.title}</h3><small className="muted">{s.hall}{new Date(s.starts_at) < new Date() ? ', playing now' : ''}</small></div>
                {off ? <span className="tag cancelled">Cancelled</span> : <div className="fill"><small>{value} of {of} {place === 'door' ? 'inside' : 'taken'}</small><Meter value={value} of={of} label={place === 'door' ? 'Inside' : 'Taken'} /></div>}</>
              return <li key={s.id}>{off ? <span>{body}</span> : <Link to={`/${place}/${s.id}`}>{body}</Link>}</li>
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
