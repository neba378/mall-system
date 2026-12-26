import { useEffect, useRef, useState } from 'react'
import { Button, Notice, toast } from './ui'

async function readQR(source: CanvasImageSource, width: number, height: number) {
  const { default: jsQR } = await import('jsqr')
  const scale = Math.min(1, 900 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.drawImage(source, 0, 0, canvas.width, canvas.height)
  return jsQR(c.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data
}

/** The phone's back camera. It stays open between guests, and only looks for codes while `paused` is false. */
export function Camera({ onCode, paused }: { onCode: (code: string) => void; paused: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const [problem, setProblem] = useState('')
  const [track, setTrack] = useState<MediaStreamTrack | null>(null)
  const [torch, setTorch] = useState(false)
  const latest = useRef({ onCode, paused })
  latest.current = { onCode, paused }
  useEffect(() => {
    let stream: MediaStream | undefined
    let stopped = false
    let timer = 0
    let last = '', seen = 0
    const look = async () => {
      const v = video.current
      if (stopped) return
      if (v?.videoWidth && !latest.current.paused) {
        const code = await readQR(v, v.videoWidth, v.videoHeight).catch(() => undefined)
        if (stopped) return
        // A ticket that is still in front of the camera is not a second guest.
        if (code && !latest.current.paused && !(code === last && Date.now() - seen < 4000)) latest.current.onCode(code)
        if (code) { last = code; seen = Date.now() }
      }
      timer = window.setTimeout(look, 140)
    }
    // Browsers give pages the camera only on HTTPS or localhost.
    if (!navigator.mediaDevices) setProblem('The live camera needs a secure (https) address. Use a photo or type the code.')
    else {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }).then((s) => {
        stream = s
        if (stopped || !video.current) return s.getTracks().forEach((t) => t.stop())
        video.current.srcObject = s
        setTrack(s.getVideoTracks()[0])
        look()
      }, () => setProblem('We could not open the camera. Allow it in your browser, use a photo, or type the code.'))
    }
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [])
  const canLight = !!(track?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch
  const light = () => track!.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch), () => toast('This phone does not allow the light.'))
  if (problem) return <Notice tone="bad">{problem}</Notice>
  return (
    <div className="viewfinder"><video ref={video} autoPlay playsInline muted /><i aria-hidden />
      {canLight && <Button kind="quiet" className="light" aria-pressed={torch} onClick={light}>Light</Button>}</div>
  )
}

export function PhotoScan({ onCode }: { onCode: (code: string) => void }) {
  const read = async (file?: File) => {
    if (!file) return
    try {
      const image = await createImageBitmap(file)
      const code = await readQR(image, image.width, image.height)
      if (code) onCode(code)
      else toast(new Error('No QR code in that photo. Move closer and try again.'))
    } catch {
      toast(new Error('That file is not a photo we can read.'))
    }
  }
  return (
    <label className="button quiet">Use a photo
      <input className="hidden-input" type="file" accept="image/*" capture="environment" onChange={(e) => { read(e.target.files?.[0]); e.target.value = '' }} /></label>
  )
}
