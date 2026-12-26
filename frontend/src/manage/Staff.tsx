import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api, ApiError, useSession, type Role, type User } from '../api'
import { jobs } from '../format'
import { Button, Dialog, Field, Loading, Notice, Problem, Select, toast } from '../ui'

const work: Role[] = ['reception', 'door', 'manager']
const about: Partial<Record<Role, string>> = { reception: 'Sells seats, takes cash, gives refunds', door: 'Scans tickets', manager: 'Everything' }

export function Staff() {
  const { user } = useSession()
  const client = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [resetting, setResetting] = useState<User | null>(null)
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['manage', 'staff'], queryFn: () => api<User[]>('/manage/staff') })
  const change = useMutation({
    mutationFn: (u: User) => api('/manage/staff/' + u.id, 'PUT', { role: u.role, active: u.active }),
    onError: toast, onSuccess: () => toast('Saved.'), onSettled: () => client.invalidateQueries({ queryKey: ['manage', 'staff'] }),
  })
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  return (
    <div className="stack">
      <div className="head"><h1>Staff</h1><Button onClick={() => setAdding(true)}>Add a person</Button></div>
      <ul className="found">
        {data.map((u) => (
          <li key={u.id} className={'card' + (u.active ? '' : ' off')}>
            <div><h3>{u.name}{u.id === user!.id && ' (you)'}</h3><p className="muted">{u.email}{u.phone && `, ${u.phone}`}</p></div>
            {u.id === user!.id ? <span>{jobs[u.role]}</span> : (
              <><select aria-label={'Job of ' + u.name} value={u.role} disabled={change.isPending} onChange={(e) => change.mutate({ ...u, role: e.target.value as Role })}>{work.map((r) => <option key={r} value={r}>{jobs[r]}</option>)}</select>
                <div className="row"><Button kind="quiet" onClick={() => setResetting(u)}>New password</Button>
                  <Button kind={u.active ? 'danger' : 'quiet'} disabled={change.isPending} onClick={() => change.mutate({ ...u, active: !u.active })}>{u.active ? 'Switch off' : 'Switch on'}</Button></div></>)}
          </li>
        ))}
      </ul>
      {adding && <Add onClose={() => setAdding(false)} />}
      {resetting && <Reset person={resetting} onClose={() => setResetting(null)} />}
    </div>
  )
}

function Add({ onClose }: { onClose: () => void }) {
  const client = useQueryClient()
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', role: 'reception' })
  const save = useMutation({
    mutationFn: () => api('/manage/staff', 'POST', form),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['manage', 'staff'] }); toast(`${form.name} can sign in now.`); onClose() },
  })
  const fields = save.error instanceof ApiError ? save.error.fields : {}
  const field = (name: keyof typeof form) => ({ name, value: form[name], error: fields[name], autoComplete: 'off', onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }) })
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }
  return (
    <Dialog title="Add a person" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <h2>Add a person</h2>
        <Field label="Name" required {...field('name')} /><Field label="Email" type="email" required {...field('email')} /><Field label="Phone (optional)" type="tel" {...field('phone')} />
        <Select label="Job" {...field('role')}>{work.map((r) => <option key={r} value={r}>{jobs[r]}: {about[r]}</option>)}</Select>
        <Field label="First password" required minLength={8} hint="Tell them, and ask them to change it under their name." {...field('password')} />
        {save.error && !Object.keys(fields).length && <Notice tone="bad">{save.error.message}</Notice>}
        <div className="row"><Button type="submit" busy={save.isPending}>Add</Button><Button kind="quiet" onClick={onClose}>Close</Button></div>
      </form>
    </Dialog>
  )
}

function Reset({ person, onClose }: { person: User; onClose: () => void }) {
  const [password, setPassword] = useState('')
  const save = useMutation({ mutationFn: () => api(`/manage/staff/${person.id}/password`, 'POST', { password }), onSuccess: () => { toast('The new password works now.'); onClose() } })
  return (
    <Dialog title="New password" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <h2>New password for {person.name}</h2><p className="muted">They are signed out on every device.</p>
        <Field label="New password" name="reset" required minLength={8} autoComplete="off" value={password} error={save.error?.message} onChange={(e) => setPassword(e.target.value)} />
        <div className="row"><Button type="submit" busy={save.isPending}>Save</Button><Button kind="quiet" onClick={onClose}>Close</Button></div>
      </form>
    </Dialog>
  )
}
