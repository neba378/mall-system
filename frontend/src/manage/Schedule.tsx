import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type Plan, type Show } from '../api'
import { day, hourOf, money, plusDays, time, today, when } from '../format'
import { DayStrip } from '../pages/Home'
import { Legend, SeatMap } from '../SeatMap'
import { Button, ConfirmButton, Dialog, Field, Loading, Meter, Notice, Problem, Select, toast } from '../ui'
import { useHalls } from './Halls'
import { useAllMovies } from './Movies'

export function Schedule() {
  const [date, setDate] = useState(today)
  const [adding, setAdding] = useState(false)
  const halls = useHalls()
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['manage', 'shows', date], queryFn: () => api<Show[]>('/manage/showtimes?day=' + date), refetchInterval: 20_000 })
  const days = Array.from({ length: 7 }, (_, i) => plusDays(today(), i))
  // The timeline covers opening hours, and grows for early or late movies.
  const shows = data ?? []
  const from = Math.floor(Math.min(10, ...shows.map((s) => hourOf(s.starts_at, date))))
  const to = Math.ceil(Math.max(24, ...shows.map((s) => hourOf(s.ends_at, date))))
  // On a phone the timeline is wider than the screen: start at the first movie.
  const lanes = useRef<HTMLDivElement>(null)
  const ready = Boolean(data && halls.data)
  useEffect(() => {
    const box = lanes.current
    const first = Math.min(...[...(box?.querySelectorAll('a') ?? [])].map((a) => a.getBoundingClientRect().left))
    if (box && Number.isFinite(first)) box.scrollLeft += first - box.getBoundingClientRect().left - 110
  }, [ready, date])
  const place = (s: Show) => ({ left: `${((hourOf(s.starts_at, date) - from) / (to - from)) * 100}%`, width: `${((hourOf(s.ends_at, date) - hourOf(s.starts_at, date)) / (to - from)) * 100}%` })
  return (
    <div className="stack">
      <div className="head"><h1>Schedule</h1><Button onClick={() => setAdding(true)}>Add showtimes</Button></div>
      <div className="head"><DayStrip days={days} value={date} onChange={setDate} /><Field label="Any day" name="day" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></div>
      <h2>{day(date)}</h2>
      {(isPending || halls.isPending) && <Loading />}
      {error && <Problem error={error} retry={refetch} />}
      {data && halls.data && (
        <div className="lanes" ref={lanes} tabIndex={0} aria-label="Timeline by hall"><div>
          <div className="hours" aria-hidden>{Array.from({ length: Math.ceil((to - from) / 2) }, (_, i) => <span key={i} style={{ left: `${((i * 2) / (to - from)) * 100}%` }}>{String((from + i * 2) % 24).padStart(2, '0')}:00</span>)}</div>
          {halls.data.map((h) => (
            <div key={h.id} className="lane"><b>{h.name}</b><div>
              {shows.filter((s) => s.hall_id === h.id).map((s) => (
                <Link key={s.id} to={'/manage/showtimes/' + s.id} className={s.status} style={place(s)} title={`${s.title}, ${time(s.starts_at)}`}>
                  <b>{s.title}</b><small>{time(s.starts_at)}</small><small>{s.status === 'cancelled' ? 'Cancelled' : `${s.taken} of ${s.seats}`}</small></Link>))}
            </div></div>))}
        </div></div>
      )}
      {data && !data.length && <p className="muted">Nothing is planned on this day.</p>}
      {adding && <Add date={date} onClose={() => setAdding(false)} />}
    </div>
  )
}

function Add({ date, onClose }: { date: string; onClose: () => void }) {
  const client = useQueryClient()
  const movies = useAllMovies(), halls = useHalls()
  const [form, setForm] = useState({ movie_id: '', hall_id: '', day: date, days: '1', price: '250', vip: '400' })
  const [times, setTimes] = useState(['14:00', '17:00', '20:00'])
  const save = useMutation({
    mutationFn: () => api<{ added: number }>('/manage/showtimes', 'POST', {
      movie_id: Number(form.movie_id), hall_id: Number(form.hall_id), day: form.day, days: Number(form.days), times: times.filter(Boolean),
      price_cents: Math.round(Number(form.price) * 100), vip_price_cents: Math.round(Number(form.vip) * 100),
    }),
    onSuccess: ({ added }) => { toast(added === 1 ? 'The showing is on sale.' : `${added} showings are on sale.`); client.invalidateQueries({ queryKey: ['manage'] }); client.invalidateQueries({ queryKey: ['movies'] }); onClose() },
  })
  const fields = save.error instanceof ApiError ? save.error.fields : {}
  const field = (name: keyof typeof form, error = name as string) => ({ name, value: form[name], error: fields[error], required: true, onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }) })
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }
  const movie = movies.data?.find((m) => m.id === Number(form.movie_id))
  return (
    <Dialog title="Add showtimes" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <h2>Add showtimes</h2>
        <Select label="Movie" {...field('movie_id')}><option value="">Choose a movie</option>{movies.data?.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</Select>
        <Select label="Hall" {...field('hall_id')}><option value="">Choose a hall</option>{halls.data?.map((h) => <option key={h.id} value={h.id}>{h.name} ({h.seats.length} seats)</option>)}</Select>
        <div className="pair"><Field label="First day" type="date" min={today()} {...field('day')} /><Field label="Repeat for days" type="number" min={1} max={31} {...field('days')} /></div>
        <fieldset className="time-list"><legend>Times</legend>
          {times.map((t, i) => <span key={i}><input type="time" aria-label={`Time ${i + 1}`} value={t} required onChange={(e) => setTimes(times.map((x, k) => (k === i ? e.target.value : x)))} />{times.length > 1 && <button type="button" aria-label={`Remove ${t}`} onClick={() => setTimes(times.filter((_, k) => k !== i))}>×</button>}</span>)}
          {times.length < 12 && <button type="button" className="link" onClick={() => setTimes([...times, ''])}>Add a time</button>}
          {fields.times && <small className="error">{fields.times}</small>}</fieldset>
        <div className="pair"><Field label="Standard price, ETB" type="number" min={0} step="0.01" {...field('price', 'price_cents')} /><Field label="VIP price, ETB" type="number" min={0} step="0.01" {...field('vip', 'vip_price_cents')} /></div>
        <p className="muted">{movie ? `The hall is kept for ${movie.minutes + 20} minutes: the movie and 20 minutes of cleaning.` : 'Each showing also keeps the hall for 20 minutes of cleaning.'}</p>
        {save.error && !Object.keys(fields).length && <Notice tone="bad">{save.error.message}</Notice>}
        <div className="row"><Button type="submit" busy={save.isPending}>Put on sale</Button><Button kind="quiet" onClick={onClose}>Close</Button></div>
      </form>
    </Dialog>
  )
}

/** One showing, live, for the manager. */
export function ManageShow() {
  const id = Number(useParams().id)
  const client = useQueryClient()
  const navigate = useNavigate()
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['desk', id], queryFn: () => api<Plan>('/desk/showtimes/' + id), refetchInterval: 4000 })
  const cancel = useMutation({
    mutationFn: () => api(`/manage/showtimes/${id}/cancel`, 'POST'),
    onSuccess: () => { toast('The showing is cancelled. Paid guests get their money back at reception.'); navigate('/manage/schedule') },
    onError: toast, onSettled: () => client.invalidateQueries(),
  })
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  const { show, seats } = data
  const count = (...states: string[]) => seats.filter((s) => states.includes(s.state)).length
  return (
    <div className="stack">
      <Link className="back" to="/manage/schedule">Schedule</Link>
      <div className="head"><div><h1>{show.title}</h1><p className="muted">{when(show.starts_at)}, {show.hall}. {money(show.price_cents)}, VIP {money(show.vip_price_cents)}.</p></div>{show.status === 'cancelled' && <span className="tag cancelled">Cancelled</span>}</div>
      <dl className="figures">
        <div><dt>Free</dt><dd>{count('free')}</dd></div><div><dt>Reserved, not paid</dt><dd>{count('reserved')}</dd></div>
        <div><dt>Paid</dt><dd>{count('sold', 'in')}</dd></div><div><dt>Guests inside</dt><dd>{count('in')}</dd><Meter value={count('in')} of={count('sold', 'in')} label="Inside" /></div>
      </dl>
      <section className="card"><SeatMap seats={seats} /><Legend staff /></section>
      {show.status === 'scheduled' && <div className="row"><Link className="button" to={'/desk/' + id}>Sell seats</Link><Link className="button quiet" to={'/door/' + id}>Open the door</Link>
        <ConfirmButton label="Cancel this showing" question="Sales stop, the tickets stop working, and paid guests get their money back at reception. This cannot be undone." confirm="Cancel the showing" busy={cancel.isPending} onConfirm={() => cancel.mutate()} /></div>}
    </div>
  )
}
