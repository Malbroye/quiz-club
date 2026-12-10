// Synthétiseur Web Audio léger pour les bruits d'interface et d'événements de jeu.
// Aucun fichier audio externe requis : latence nulle et bande passante zéro.

let audioCtx = null
let enabled = true
let lastHoverAt = 0

function context() {
  if (!enabled || typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return null
    audioCtx = new Ctx()
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

function tone(freq, duration, { type = 'sine', gain = 0.08, endFreq = freq, delay = 0 } = {}) {
  const ctx = context()
  if (!ctx) return
  const t = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const vol = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration)
  }
  vol.gain.setValueAtTime(0.0001, t)
  vol.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.012, duration * 0.35))
  vol.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  osc.connect(vol)
  vol.connect(ctx.destination)
  osc.start(t)
  osc.stop(t + duration + 0.02)
}

export function setSfxEnabled(value) {
  enabled = value !== false
}

export function playHover() {
  const now = performance.now()
  if (now - lastHoverAt < 55) return
  lastHoverAt = now
  tone(640, 0.032, { type: 'sine', gain: 0.022, endFreq: 760 })
}

export function playClick() {
  tone(420, 0.045, { type: 'triangle', gain: 0.055, endFreq: 250 })
}

export function playCorrect() {
  tone(523.25, 0.11, { type: 'triangle', gain: 0.075 })
  tone(659.25, 0.14, { type: 'triangle', gain: 0.075, delay: 0.065 })
  tone(783.99, 0.2, { type: 'sine', gain: 0.065, delay: 0.13 })
}

export function playWrong() {
  tone(220, 0.14, { type: 'sawtooth', gain: 0.045, endFreq: 165 })
  tone(160, 0.18, { type: 'triangle', gain: 0.055, endFreq: 115, delay: 0.09 })
}

export function playStart() {
  tone(440, 0.09, { type: 'triangle', gain: 0.06 })
  tone(554.37, 0.09, { type: 'triangle', gain: 0.06, delay: 0.07 })
  tone(659.25, 0.16, { type: 'triangle', gain: 0.07, delay: 0.14 })
}

export function playWin() {
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((freq, i) => {
    tone(freq, i === notes.length - 1 ? 0.32 : 0.11, { type: 'triangle', gain: 0.075, delay: i * 0.08 })
  })
}

export function playBoom() {
  const ctx = context()
  if (!ctx) return
  tone(140, 0.38, { type: 'sawtooth', gain: 0.12, endFreq: 32 })
  const len = Math.floor(ctx.sampleRate * 0.28)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / len)
  }
  const noise = ctx.createBufferSource()
  noise.buffer = buf
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(900, ctx.currentTime)
  filter.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.28)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.14, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28)
  noise.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  noise.start()
}

export function installUiSfx() {
  if (typeof document === 'undefined') return () => {}
  const interactiveSelector = 'button:not(:disabled), [role="button"], .home-game-card, .mode-picker-card, .creator-pill, .theme-pill'
  const onPointerOver = (event) => {
    const target = event.target?.closest?.(interactiveSelector)
    if (!target || target.contains(event.relatedTarget)) return
    playHover()
  }
  const onClick = (event) => {
    const target = event.target?.closest?.(interactiveSelector)
    if (!target) return
    playClick()
  }
  document.addEventListener('pointerover', onPointerOver, true)
  document.addEventListener('click', onClick, true)
  return () => {
    document.removeEventListener('pointerover', onPointerOver, true)
    document.removeEventListener('click', onClick, true)
  }
}

