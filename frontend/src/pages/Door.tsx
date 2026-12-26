import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, type Entry, type Plan, type Scan } from '../api'
import { scanWords, time, when } from '../format'
import { isPayCode } from '../PayTicket'
import { Camera, PhotoScan } from '../Scanner'
import { Legend, SeatMap } from '../SeatMap'
import { Button, Loading, Meter, Notice, Problem, toast } from '../ui'

function reason(e: Entry) {
  const other = e.other && `${e.other.title}, ${when(e.other.starts_at)} in ${e.other.hall}`
  switch (e.result) {
    case 'admitted': return e.guest
    case 'already_used': return `Seat ${e.seat}, ${e.guest}. This ticket came in at ${time(e.used_at!)}.`
    case 'wrong_show': return `This ticket is for ${other}.`
    case 'not_paid': return `Please send the guest to reception to pay${other ? ` for ${other}` : ''}.`
    case 'not_valid': return 'This booking was cancelled or refunded. Reception can help.'
    case 'not_found': return 'No ticket has this code. Try again, or type it.'
  }
}

export function DoorShow() {
  const id = Number(useParams().id)
  const client = useQueryClient()
  const [code, setCode] = useState('')
  const [camera, setCamera] = useState(false)
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['door', id], queryFn: () => api<Plan & { scans: Scan[] }>('/door/showtimes/' + id), refetchInterval: 4000,
  })
  const check = useMutation({
    mutationFn: (code: string) => api<Entry>(`/door/showtimes/${id}/scan`, 'POST', { code }),
    onSuccess: (entry) => {
      navigator.vibrate?.(entry.admitted ? 80 : [120, 80, 120])
      setCode('')
      client.invalidateQueries({ queryKey: ['door'] })
    },
  })
  const { data: entry, reset } = check
  // A good ticket clears itself, so the line keeps moving. A refusal waits for a tap.
  useEffect(() => {
    if (!entry?.admitted) return
    const timer = setTimeout(reset, 3500)
    return () => clearTimeout(timer)
  }, [entry, reset])
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  const { show, seats, scans } = data
  const scan = (text: string) => isPayCode(text) ? toast(new Error('This is a payment code, not a ticket. The guest pays at reception first, then the ticket is under My tickets.')) : check.mutate(text)
  const submit = (e: FormEvent) => { e.preventDefault(); if (code.trim()) scan(code) }
  return (
    <div className="door">
      <section className="stack">
        <Link className="back" to="/door">All showings</Link>
        <div className="door-head"><div><h1>{show.title}</h1><p className="muted">{when(show.starts_at)}, {show.hall}</p></div>
          <b>{show.checked_in}<small> of {show.taken} inside</small></b></div>
        <Meter value={show.checked_in} of={show.taken} label="Guests inside" />
        {show.status === 'cancelled' && <Notice tone="bad">This showing is cancelled. No ticket is valid.</Notice>}
        <div className="gate">
          {camera ? <Camera paused={!!entry || check.isPending} onCode={scan} /> : !entry && (
            <button type="button" className="open-camera" onClick={() => setCamera(true)}><span aria-hidden>▣</span>Scan tickets with the camera</button>)}
          <div aria-live="assertive">
            {entry && (
              <div className={'verdict ' + (entry.admitted ? 'yes' : 'no')}>
                <strong>{scanWords[entry.result]}</strong>
                {entry.admitted && <span className="seat-big">{entry.seat}{entry.vip && <small>VIP</small>}</span>}
                <p>{reason(entry)}</p>
                <Button autoFocus onClick={reset}>Next guest</Button>
              </div>
            )}
          </div>
        </div>
        {check.isError && <Notice tone="bad">{check.error.message} Scan again before you let anyone in.</Notice>}
        <form className="inline" onSubmit={submit}>
          <div className="field"><label htmlFor="code">Or type the code under the QR</label>
            <input id="code" className="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="CML-XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} /></div>
          <Button type="submit" kind="quiet" busy={check.isPending} disabled={!code.trim()}>Check</Button>
        </form>
        <div className="row">{camera && <Button kind="quiet" onClick={() => setCamera(false)}>Close camera</Button>}<PhotoScan onCode={scan} /></div>
      </section>
      <section className="card stack"><h2>Seats now</h2><SeatMap seats={seats} highlight={entry?.seat_id} small /><Legend staff />
        <h2>Latest scans</h2>
        <ul className="scans">
          {scans.map((s) => <li key={s.id}><span className={s.result === 'admitted' ? 'good' : 'bad'}>{scanWords[s.result]}</span><b>{s.seat}</b><time>{time(s.created_at)}</time></li>)}
          {!scans.length && <li className="muted">Nobody has been scanned yet.</li>}
        </ul></section>
    </div>
  )
}
