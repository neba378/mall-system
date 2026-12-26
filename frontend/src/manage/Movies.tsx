import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, type Art, type Movie, type MovieInput } from '../api'
import { artworks, drawn } from '../art'
import { length } from '../format'
import { Button, Dialog, Field, Loading, Notice, Poster, Problem, Select, toast } from '../ui'

export const useAllMovies = () => useQuery({ queryKey: ['manage', 'movies'], queryFn: () => api<Movie[]>('/manage/movies') })

export function Movies() {
  const { data, error, isPending, refetch } = useAllMovies()
  const [editing, setEditing] = useState<Movie | 'new' | null>(null)
  if (isPending) return <Loading />
  if (error) return <Problem error={error} retry={refetch} />
  return (
    <div className="stack">
      <div className="head"><h1>Movies</h1><Button onClick={() => setEditing('new')}>Add a movie</Button></div>
      <ul className="shelf manage">
        {data.map((m) => <li key={m.id} className={m.active ? '' : 'off'}><button type="button" onClick={() => setEditing(m)}><Poster movie={m}>{!m.active && <span className="tag">Hidden</span>}</Poster><b>{m.title}</b><small className="muted">{m.genre}, {length(m.minutes)}</small></button></li>)}
      </ul>
      {editing && <Editor movie={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

/** Phones make pictures of 5 MB and more; a poster needs far less. */
async function shrink(file: File) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 1000 / image.width, 1500 / image.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((yes, no) => canvas.toBlob((b) => (b ? yes(b) : no(new Error('This picture could not be read.'))), 'image/jpeg', 0.86))
}

function Editor({ movie, onClose }: { movie: Movie | null; onClose: () => void }) {
  const client = useQueryClient()
  const [form, setForm] = useState<MovieInput>(movie ?? { title: '', synopsis: '', genre: '', minutes: 120, age: 'All', language: 'Amharic', art: 'reel', active: true })
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null)
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])
  const save = useMutation({
    mutationFn: async () => {
      const { title, synopsis, genre, minutes, age, language, art, active } = form
      const { id } = await api<{ id: number }>('/manage/movies' + (movie ? '/' + movie.id : ''), movie ? 'PUT' : 'POST', { title, synopsis, genre, minutes, age, language, art, active })
      if (photo) await api(`/manage/movies/${id}/poster`, 'PUT', photo.blob)
    },
    onSuccess: () => { toast('Saved.'); onClose() },
    onSettled: () => { client.invalidateQueries({ queryKey: ['manage'] }); client.invalidateQueries({ queryKey: ['movies'] }) },
  })
  const fields = save.error instanceof ApiError ? save.error.fields : {}
  const field = (name: 'title' | 'genre' | 'age' | 'language') => ({ name, value: form[name], error: fields[name], required: true, maxLength: 100, onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }) })
  const choose = async (file?: File) => {
    if (!file) return
    try {
      const blob = await shrink(file)
      setPhoto({ blob, url: URL.createObjectURL(blob) })
    } catch { toast(new Error('That file is not a picture we can read.')) }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }
  return (
    <Dialog title={movie ? 'Edit movie' : 'New movie'} onClose={onClose}>
      <form className="editor" onSubmit={submit}>
        <div className="stack">
          {photo ? <div className="poster" style={{ backgroundImage: `url(${photo.url})` }} /> : <Poster movie={{ art: form.art, poster: movie?.poster ?? 0, id: movie?.id }} />}
          <label className="button quiet">{movie?.poster || photo ? 'Change poster' : 'Upload poster'}<input className="hidden-input" type="file" accept="image/*" onChange={(e) => choose(e.target.files?.[0])} /></label>
          {!photo && !movie?.poster && <fieldset className="arts"><legend>Or use a drawn one</legend>
            {(Object.keys(artworks) as Art[]).map((a) => <button key={a} type="button" aria-label={artworks[a]} aria-pressed={form.art === a} style={{ backgroundImage: `url(${drawn(a)})` }} onClick={() => setForm({ ...form, art: a })} />)}</fieldset>}
        </div>
        <div className="stack">
          <h2>{movie ? 'Edit movie' : 'New movie'}</h2>
          <Field label="Title" {...field('title')} />
          <div className="pair"><Field label="Genre" {...field('genre')} /><Field label="Language" {...field('language')} /></div>
          <div className="pair"><Field label="Length in minutes" name="minutes" type="number" min={1} max={600} required value={form.minutes || ''} error={fields.minutes} onChange={(e) => setForm({ ...form, minutes: Number(e.target.value) })} />
            <Select label="Age" name="age" value={form.age} error={fields.age} onChange={(e) => setForm({ ...form, age: e.target.value })}>{[...new Set(['All', '7+', '12+', '14+', '16+', '18+', form.age])].map((a) => <option key={a}>{a}</option>)}</Select></div>
          <div className="field"><label htmlFor="synopsis">What it is about</label><textarea id="synopsis" rows={4} maxLength={2000} value={form.synopsis} onChange={(e) => setForm({ ...form, synopsis: e.target.value })} /></div>
          <label className="check"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />Show it on the website and sell tickets</label>
          {save.error && !Object.keys(fields).length && <Notice tone="bad">{save.error.message}</Notice>}
          <div className="row"><Button type="submit" busy={save.isPending}>Save</Button><Button kind="quiet" onClick={onClose}>Close</Button></div>
        </div>
      </form>
    </Dialog>
  )
}
