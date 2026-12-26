import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { create } from 'zustand'
import { ApiError } from './api'
import { picture } from './art'

export function Logo() {
  return (
    <span className="logo"><img src="/logo.svg" alt="" width="26" height="26" /><span>CENTURY <b>MALL</b></span></span>
  )
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; kind?: 'primary' | 'quiet' | 'danger' }

export function Button({ busy, kind = 'primary', children, disabled, className = '', ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} className={`button ${kind} ${className}`} disabled={disabled || busy} aria-busy={busy}>
      {busy && <span className="spinner" aria-hidden />}{children}
    </button>
  )
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }

export function Field({ label, error, hint, id, ...rest }: FieldProps) {
  const key = id ?? 'field-' + rest.name
  const note = error ?? hint
  return (
    <div className="field">
      <label htmlFor={key}>{label}</label>
      <input id={key} {...rest} aria-invalid={!!error} aria-describedby={note ? key + '-note' : undefined} />
      {note && <small id={key + '-note'} className={error ? 'error' : ''}>{note}</small>}
    </div>
  )
}

export function Poster({ movie, className = '', children }: { movie: Parameters<typeof picture>[0]; className?: string; children?: ReactNode }) {
  return <div className={'poster ' + className} style={{ backgroundImage: `url(${picture(movie)})` }}>{children}</div>
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return <div className="state" role="status"><span className="reel-spinner" aria-hidden /><p>{label}…</p></div>
}

export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="state" role="alert">
      <h2>{error instanceof ApiError && error.status === 404 ? 'Not found' : 'That did not work'}</h2>
      <p>{error instanceof Error ? error.message : 'Please try again.'}</p>
      {retry && <Button kind="quiet" onClick={retry}>Try again</Button>}
    </div>
  )
}

export const Notice = ({ tone, children }: { tone: 'bad' | 'good'; children: ReactNode }) => (
  <div className={'notice ' + tone} role={tone === 'bad' ? 'alert' : 'status'}>{children}</div>
)

export function Meter({ value, of, label }: { value: number; of: number; label: string }) {
  return (
    <div className="meter" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={of}>
      <span style={{ width: `${of ? Math.min(100, (value / of) * 100) : 0}%` }} />
    </div>
  )
}

/** A dialog the browser itself keeps focus inside, and closes with Escape. */
export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => e.target === ref.current && onClose()}>
      <div className="dialog-body">{children}</div>
    </dialog>
  )
}

/** Asks before something that cannot be undone. */
export function ConfirmButton({ label, question, confirm, onConfirm, busy }: {
  label: string; question: string; confirm: string; onConfirm: () => void; busy?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button kind="danger" busy={busy} onClick={() => setOpen(true)}>{label}</Button>
      {open && (
        <Dialog title={label} onClose={() => setOpen(false)}>
          <h2>{label}?</h2>
          <p>{question}</p>
          <div className="row">
            <Button kind="danger" onClick={() => { setOpen(false); onConfirm() }}>{confirm}</Button>
            <Button kind="quiet" onClick={() => setOpen(false)}>Go back</Button>
          </div>
        </Dialog>
      )}
    </>
  )
}

export function Select({ label, error, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string }) {
  const key = 'field-' + rest.name
  return (
    <div className="field"><label htmlFor={key}>{label}</label><select id={key} {...rest} aria-invalid={!!error}>{children}</select>
      {error && <small className="error">{error}</small>}</div>
  )
}

const useToasts = create<{ text: string; bad: boolean; key: number } | { text: '' ; bad: false; key: 0 }>(() => ({ text: '', bad: false, key: 0 }))
let timer = 0
export function toast(message: string | Error) {
  clearTimeout(timer)
  useToasts.setState({ text: typeof message === 'string' ? message : message.message, bad: message instanceof Error, key: Date.now() })
  timer = window.setTimeout(() => useToasts.setState({ text: '', bad: false, key: 0 }), 5000)
}
export function Toasts() {
  const { text, bad } = useToasts()
  return <div className={`toast ${text ? 'show' : ''} ${bad ? 'bad' : ''}`} role="status">{text}</div>
}
