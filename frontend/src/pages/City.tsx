import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button, Loading, Logo } from '../ui'

const World = lazy(() => import('../world/World'))

function can3D() {
  try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false }
}

class Fallback extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Flat /> : this.props.children }
}

const Flat = ({ enter }: { enter?: () => void }) => (
  <main className="state"><Logo /><h1>{enter ? 'The 3D cinema moves a lot' : 'The 3D cinema does not run on this device'}</h1><p>You can book the same movies and seats on the ordinary pages.</p>
    <div className="row"><Link className="button" to="/">See what is on</Link>{enter && <Button kind="quiet" onClick={enter}>Enter in 3D</Button>}</div></main>
)

/** The same cinema as a place to walk through. It is loaded only for visitors who come here. */
export function City() {
  const [calm, setCalm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [able] = useState(can3D)
  if (!able) return <Flat />
  if (calm) return <Flat enter={() => setCalm(false)} />
  return <Fallback><Suspense fallback={<div className="world-loading"><Logo /><Loading label="Calling your taxi" /></div>}><World /></Suspense></Fallback>
}
