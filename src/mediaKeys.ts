import { useEffect, useRef } from 'react'

// Pause and resume from media keys, headphones or a lock screen. Browsers only route those to a page that is playing
// a media element, and WebAudio doesn't count, so a silent loop plays alongside the soundscape. It is only used while
// the session's sound is on: a media element can stop music from another app, which a muted session must never do.

interface Controls {
  /** Whether the session's sound is on. */
  on: boolean
  paused: boolean
  label: string
  onPlay: () => void
  onPause: () => void
}

const RATE = 8000
/** Chrome ignores media shorter than about five seconds. */
const SECONDS = 10

/** A silent mono 8-bit WAV. */
export function silentWav(): ArrayBuffer {
  const size = RATE * SECONDS
  const buf = new ArrayBuffer(44 + size)
  const v = new DataView(buf)
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + size, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, RATE, true)
  v.setUint32(28, RATE, true)
  v.setUint16(32, 1, true)
  v.setUint16(34, 8, true)
  text(36, 'data')
  v.setUint32(40, size, true)
  new Uint8Array(buf, 44).fill(128) // the midpoint is silence in 8-bit audio
  return buf
}

let silentUrl: string | undefined

/** `onPlay` and `onPause` must be stable, or the loop restarts on every render. */
export function useMediaKeys({ on, paused, label, onPlay, onPause }: Controls) {
  const loop = useRef<HTMLAudioElement>(undefined)
  useEffect(() => {
    const ms = navigator.mediaSession
    if (!on || !ms) return
    // Made once and kept: releasing it while an element is still loading it logs an error.
    silentUrl ??= URL.createObjectURL(new Blob([silentWav()], { type: 'audio/wav' }))
    const el = new Audio(silentUrl)
    el.loop = true
    loop.current = el
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler)
      } catch {
        // This browser doesn't know the action.
      }
    }
    set('play', () => {
      onPlay()
      play(el)
    })
    set('pause', onPause)
    // After a reload nothing may play until the page is touched, so try again then.
    const retry = () => ms.playbackState === 'playing' && el.paused && play(el)
    window.addEventListener('pointerdown', retry)
    window.addEventListener('keydown', retry)
    return () => {
      window.removeEventListener('pointerdown', retry)
      window.removeEventListener('keydown', retry)
      set('play', null)
      set('pause', null)
      ms.playbackState = 'none'
      ms.metadata = null
      el.pause()
      loop.current = undefined
    }
  }, [on, onPlay, onPause])

  useEffect(() => {
    const ms = navigator.mediaSession
    if (!on || !ms || !loop.current) return
    ms.playbackState = paused ? 'paused' : 'playing'
    if (paused) loop.current.pause()
    else play(loop.current)
  }, [on, paused, onPlay, onPause])

  useEffect(() => {
    if (on && navigator.mediaSession && typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({ title: label, artist: 'Small Hours' })
    }
  }, [on, label])
}

const play = (el: HTMLAudioElement) => void el.play()?.catch(() => {})
