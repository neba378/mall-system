import { useState, type FormEvent } from 'react'
import { ApiError, useSession, useSignIn, type User } from './api'
import { jobs } from './format'
import { Button, Field, Notice } from './ui'

/** Used on the sign-in page and in the middle of a booking. */
export function AuthForm({ start = 'login', onDone }: { start?: 'login' | 'register'; onDone?: (user: User) => void }) {
  const [mode, setMode] = useState(start)
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' })
  const [show, setShow] = useState(false)
  const { examples } = useSession()
  const signIn = useSignIn(mode)
  const error = signIn.error instanceof ApiError ? signIn.error : null

  const input = (name: keyof typeof form) => ({
    name, value: form[name], required: true, error: error?.fields[name],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }),
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    signIn.mutate(mode === 'login' ? { email: form.email, password: form.password } : form, { onSuccess: onDone })
  }
  const change = (next: typeof mode) => { setMode(next); signIn.reset() }

  return (
    <div className="auth">
      <div className="tabs" role="group" aria-label="Sign in or register">
        <button type="button" aria-pressed={mode === 'login'} onClick={() => change('login')}>Sign in</button>
        <button type="button" aria-pressed={mode === 'register'} onClick={() => change('register')}>Create account</button>
      </div>
      <form className="stack" onSubmit={submit}>
        {mode === 'register' && (
          <>
            <Field label="Full name" autoComplete="name" maxLength={80} {...input('name')} />
            <Field label="Phone" type="tel" autoComplete="tel" placeholder="0911 234 567" {...input('phone')} />
          </>
        )}
        <Field label="Email" type="email" autoComplete="email" {...input('email')} />
        <div className="password">
          <Field label="Password" type={show ? 'text' : 'password'} minLength={mode === 'register' ? 8 : undefined}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            hint={mode === 'register' ? 'At least 8 characters' : undefined} {...input('password')} />
          <button type="button" onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
        </div>
        {error && !Object.keys(error.fields).length && <Notice tone="bad">{error.message}</Notice>}
        <Button type="submit" busy={signIn.isPending} className="wide">{mode === 'login' ? 'Sign in' : 'Create account'}</Button>
      </form>
      {examples && mode === 'login' && (
        <div className="examples">
          <small>Try it with an example account</small>
          <div>
            {(['customer', 'reception', 'door', 'manager'] as const).map((role) => (
              <button type="button" key={role} disabled={signIn.isPending}
                onClick={() => signIn.mutate({ email: role + '@centurymall.test', password: 'century-demo' }, { onSuccess: onDone })}>{jobs[role]}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
