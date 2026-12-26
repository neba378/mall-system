import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, type FormEvent } from 'react'
import { api, ApiError, type Hall, type Seat } from '../api'
import { plural } from '../format'
import { rowNames, SeatMap } from '../SeatMap'
import { Button, Dialog, Field, Loading, Notice, Problem, toast } from '../ui'

export const useHalls = () => useQuery({ queryKey: ['manage', 'halls'], queryFn: () => api<Hall[]>('/manage/halls') })

export function Halls() {
  const { data, error, isPending, refetch } = useHalls()
  const [open, setOpen] = useState(false)
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  return (
    <div className="stack">
      <div className="head"><h1>Halls</h1><Button onClick={() => setOpen(true)}>Add a hall</Button></div>
      <ul className="halls">{data.map((h) => <li key={h.id} className="card stack"><Name hall={h} /><SeatMap seats={h.seats} small /></li>)}</ul>
      {open && <NewHall onClose={() => setOpen(false)} />}
    </div>
  )
}

function Name({ hall }: { hall: Hall }) {
  const client = useQueryClient()
  const [name, setName] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: () => api('/manage/halls/' + hall.id, 'PUT', { name }),
    onSuccess: () => { setName(null); client.invalidateQueries() }, onError: toast,
  })
  if (name === null) return <div className="head"><div><h2>{hall.name}</h2><small className="muted">{plural(hall.seats.length, 'seat')}, {hall.seats.filter((s) => s.vip).length} VIP</small></div><button type="button" className="link" onClick={() => setName(hall.name)}>Rename</button></div>
  return <form className="inline" onSubmit={(e) => { e.preventDefault(); save.mutate() }}><Field label="Name" name={'hall' + hall.id} value={name} required maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} /><Button type="submit" busy={save.isPending}>Save</Button></form>
}

function NewHall({ onClose }: { onClose: () => void }) {
  const client = useQueryClient()
  const [form, setForm] = useState({ name: '', rows: '8', per_row: '12', vip_rows: '1', aisles: '3, 9' })
  const n = (v: string) => Math.max(0, Math.floor(Number(v) || 0))
  const aisles = useMemo(() => [...new Set(form.aisles.split(/[ ,]+/).filter(Boolean).map(Number))], [form.aisles])
  const seats = useMemo(() => {
    const out: Seat[] = []
    const rows = Math.min(24, n(form.rows)), per = Math.min(30, n(form.per_row))
    for (let y = 0; y < rows; y++) for (let k = 1, x = 0; k <= per; k++, x++) {
      out.push({ id: out.length + 1, row: rowNames[y], number: k, x, y, vip: y >= rows - n(form.vip_rows) })
      if (aisles.includes(k)) x++
    }
    return out
  }, [form, aisles])
  const save = useMutation({
    mutationFn: () => api('/manage/halls', 'POST', { name: form.name, rows: n(form.rows), per_row: n(form.per_row), vip_rows: n(form.vip_rows), aisles }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['manage'] }); toast('The hall is ready.'); onClose() },
  })
  const fields = save.error instanceof ApiError ? save.error.fields : {}
  const field = (name: keyof typeof form) => ({ name, value: form[name], error: fields[name], onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }) })
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }
  return (
    <Dialog title="New hall" onClose={onClose}>
      <form className="editor even" onSubmit={submit}>
        <div className="stack"><h2>New hall</h2>
          <Field label="Name" required maxLength={60} {...field('name')} />
          <div className="pair"><Field label="Rows" type="number" min={1} max={24} required {...field('rows')} /><Field label="Seats in a row" type="number" min={1} max={30} required {...field('per_row')} /></div>
          <div className="pair"><Field label="VIP rows at the back" type="number" min={0} max={24} {...field('vip_rows')} /><Field label="Walkway after seat" hint="For example 3, 9" {...field('aisles')} /></div>
          <p className="muted">The seats cannot be changed later, because tickets point to them.</p>
          {save.error && !Object.keys(fields).length && <Notice tone="bad">{save.error.message}</Notice>}
          <div className="row"><Button type="submit" busy={save.isPending}>Create hall</Button><Button kind="quiet" onClick={onClose}>Close</Button></div></div>
        <div className="stack"><h2>{plural(seats.length, 'seat')}</h2>{seats.length > 0 && <SeatMap seats={seats} small />}</div>
      </form>
    </Dialog>
  )
}
