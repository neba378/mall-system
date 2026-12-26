import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { api, ApiError, useSession } from '../api'
import { AuthForm } from '../AuthForm'
import { homeFor, jobs } from '../format'
import { Button, Field, toast } from '../ui'

export function SignIn() {
  const { user } = useSession()
  const { state } = useLocation()
  if (user) return <Navigate to={state?.from ?? homeFor[user.role]} replace />
  return <section className="card narrow"><h1>Welcome</h1><p className="muted">Book seats, or sign in to work.</p><AuthForm /></section>
}

export function Account() {
  const { user } = useSession()
  const empty = { current: '', password: '' }
  const [form, setForm] = useState(empty)
  const save = useMutation({
    mutationFn: () => api('/auth/password', 'POST', form),
    onSuccess: () => { setForm(empty); toast('Your password is changed. Other devices are signed out.') },
  })
  const fields = save.error instanceof ApiError ? save.error.fields : {}
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }
  return (
    <section className="card narrow">
      <h1>{user!.name}</h1><p className="muted">{user!.email}<br />{user!.phone}<br />{jobs[user!.role]} account</p>
      <form className="stack" onSubmit={submit}>
        <h2>Change your password</h2>
        <Field label="Current password" name="current" type="password" autoComplete="current-password" required value={form.current} error={fields.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required hint="At least 8 characters" value={form.password} error={fields.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        {save.isError && !Object.keys(fields).length && <p className="error">{save.error.message}</p>}
        <Button type="submit" busy={save.isPending}>Change password</Button>
      </form>
    </section>
  )
}
