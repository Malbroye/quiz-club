import { useCallback, useEffect, useRef, useState } from 'react'
import { Disc3, FastForward, Pause, Play, Rewind, Volume2, VolumeX } from 'lucide-react'

// ——— Lecteur YouTube IFrame API, chargé une seule fois ———
let ytApi = null
export function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (ytApi) return ytApi
  ytApi = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady
    const tag = document.createElement('script')
    const timer = setTimeout(() => {
      window.onYouTubeIframeAPIReady = previous
      ytApi = null
      reject(new Error('Lecteur YouTube indisponible.'))
    }, 9000)
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer)
      window.onYouTubeIframeAPIReady = previous
      resolve(window.YT)
    }
    tag.onerror = () => {
      clearTimeout(timer)
      window.onYouTubeIframeAPIReady = previous
      ytApi = null
      reject(new Error('Lecteur YouTube indisponible.'))
    }
    tag.src = 'https://www.youtube.com/iframe_api'
    document.head.append(tag)
  })
  return ytApi
}

const volumeStorageKey = 'qc-blind-volume'
const mutedStorageKey = 'qc-blind-muted'

export function readStoredVolume() {
  try {
    const raw = localStorage.getItem(volumeStorageKey)
    if (raw !== null) {
      const parsed = Number(raw)
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) return Math.round(parsed)
    }
  } catch { /* noop */ }
  return 100
}

export function readStoredMuted() {
  try { return localStorage.getItem(mutedStorageKey) === '1' } catch { return false }
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const s = Math.floor(seconds)
  const mins = Math.floor(s / 60)
  const secs = s % 60
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`
}

// Moteur audio persistant : reste monté entre 'question' et 'reveal' pour
// que la musique continue sans coupure pendant l'attente des joueurs prêts.
export function useBlindAudio({ active = false, media, clip = false, clipSeconds = 2, midStart = false, reveal = false, blindControl = null }) {
  const { youtubeId, startTime = 0, alternates = [], clipRatio } = media ?? {}
  const ratio = typeof clipRatio === 'number' && Number.isFinite(clipRatio) ? clipRatio : 0.35
  const hostRef = useRef(null)
  const playerRef = useRef(null)
  const queueRef = useRef([])
  const indexRef = useRef(0)
  const [volume, setVolume] = useState(readStoredVolume)
  const [muted, setMuted] = useState(readStoredMuted)
  const volumeRef = useRef(volume)
  const mutedRef = useRef(muted)
  const clipStartRef = useRef(0)
  const loopStartRef = useRef(startTime)
  const clipTimerRef = useRef(null)
  const lastControlSeqRef = useRef(0)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)

  function playSnippet(player, vol) {
    clearInterval(clipTimerRef.current)
    player.setVolume(vol)
    player.seekTo(clipStartRef.current, true)
    player.playVideo()
    clipTimerRef.current = setInterval(() => {
      try { player.seekTo(clipStartRef.current, true) } catch { /* noop */ }
    }, clipSeconds * 1000)
  }

  useEffect(() => {
    if (!active || !youtubeId) {
      clearInterval(clipTimerRef.current)
      try { playerRef.current?.destroy() } catch { /* noop */ }
      playerRef.current = null
      if (hostRef.current) {
        try { hostRef.current.replaceChildren() } catch { /* noop */ }
      }
      setReady(false)
      setPlaying(false)
      setFailed(false)
      setCurrentTime(0)
      setDuration(0)
      lastControlSeqRef.current = 0
      return
    }

    let cancelled = false
    setReady(false)
    setPlaying(false)
    setFailed(false)
    setCurrentTime(0)
    setDuration(0)
    lastControlSeqRef.current = 0
    queueRef.current = [youtubeId, ...(alternates ?? [])].filter(Boolean)
    indexRef.current = 0
    clipStartRef.current = 0
    loopStartRef.current = startTime
    clearInterval(clipTimerRef.current)

    const loadNext = (player) => {
      const id = queueRef.current[indexRef.current]
      if (!id) {
        setFailed(true)
        return
      }
      player.loadVideoById({ videoId: id, startSeconds: clip ? 0 : startTime, suggestedQuality: 'tiny' })
      try { player.setPlaybackQuality?.('tiny') } catch { /* noop */ }
    }

    const startClip = (player, tries = 0) => {
      if (cancelled) return
      const dur = player.getDuration?.() || 0
      if (dur > clipSeconds + 5) {
        const earliest = Math.min(10, dur - clipSeconds - 5)
        const latest = Math.max(earliest, dur - clipSeconds - 5)
        clipStartRef.current = Math.floor(earliest + ratio * Math.max(1, latest - earliest))
        playSnippet(player, mutedRef.current ? 0 : volumeRef.current)
      } else if (dur > 0) {
        clipStartRef.current = 0
        playSnippet(player, mutedRef.current ? 0 : volumeRef.current)
      } else if (tries < 20) {
        setTimeout(() => startClip(player, tries + 1), 150)
      } else {
        clipStartRef.current = 15 + Math.floor(ratio * 45)
        playSnippet(player, mutedRef.current ? 0 : volumeRef.current)
      }
    }

    const startMid = (player, tries = 0) => {
      if (cancelled) return
      const dur = player.getDuration?.() || 0
      if (dur > 30) {
        loopStartRef.current = startTime + Math.floor(dur * 0.3)
        player.seekTo(loopStartRef.current, true)
        player.playVideo()
      } else if (dur > 0) {
        loopStartRef.current = startTime
        player.playVideo()
      } else if (tries < 20) {
        setTimeout(() => startMid(player, tries + 1), 150)
      } else {
        loopStartRef.current = startTime + 30
        player.seekTo(loopStartRef.current, true)
        player.playVideo()
      }
    }

    const host = hostRef.current
    if (!host) return
    const mount = document.createElement('div')
    host.appendChild(mount)

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return
        playerRef.current = new YT.Player(mount, {
          width: '256',
          height: '144',
          videoId: youtubeId,
          playerVars: {
            autoplay: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3,
            modestbranding: 1, playsinline: 1, rel: 0,
            start: clip ? 0 : startTime,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return
              setReady(true)
              event.target.setVolume(mutedRef.current ? 0 : volumeRef.current)
              try { event.target.setPlaybackQuality?.('tiny') } catch { /* noop */ }
              if (clip) startClip(event.target)
              else if (midStart) startMid(event.target)
              else { loopStartRef.current = startTime; event.target.playVideo() }
            },
            onStateChange: (event) => {
              if (cancelled) return
              if (event.data === YT.PlayerState.BUFFERING || event.data === YT.PlayerState.PLAYING) {
                try { event.target.setPlaybackQuality?.('tiny') } catch { /* noop */ }
                const dur = event.target.getDuration?.() || 0
                if (dur > 0) setDuration(dur)
              }
              setPlaying(event.data === YT.PlayerState.PLAYING)
              if (event.data === YT.PlayerState.ENDED && !clip) event.target.seekTo(loopStartRef.current, true)
            },
            onError: (event) => {
              if (cancelled) return
              indexRef.current += 1
              if (indexRef.current >= queueRef.current.length) {
                setFailed(true)
                setPlaying(false)
                return
              }
              loadNext(event.target)
              if (clip) startClip(event.target)
              else if (midStart) startMid(event.target)
              else { loopStartRef.current = startTime; event.target.playVideo() }
            },
          },
        })
      })
      .catch(() => { if (!cancelled) setFailed(true) })

    return () => {
      cancelled = true
      clearInterval(clipTimerRef.current)
      try { playerRef.current?.destroy() } catch { /* noop */ }
      playerRef.current = null
      try { host.replaceChildren() } catch { /* noop */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, youtubeId])

  // En phase révélation, on lève la boucle d'extrait court pour laisser couler le morceau.
  useEffect(() => {
    if (reveal) clearInterval(clipTimerRef.current)
  }, [reveal])

  // Met à jour la barre de progression pendant la lecture.
  useEffect(() => {
    if (!active || !ready) return
    const tick = () => {
      const p = playerRef.current
      if (!p) return
      const cur = p.getCurrentTime?.()
      const dur = p.getDuration?.()
      if (Number.isFinite(cur)) setCurrentTime(cur)
      if (Number.isFinite(dur) && dur > 0) setDuration(dur)
    }
    tick()
    const timer = setInterval(tick, 350)
    return () => clearInterval(timer)
  }, [active, ready, playing])

  // Synchronise les commandes de l'hôte en phase révélation (play/pause/avance/recul).
  useEffect(() => {
    if (!reveal || !blindControl?.seq || blindControl.seq === lastControlSeqRef.current) return
    lastControlSeqRef.current = blindControl.seq
    const p = playerRef.current
    if (!p) return
    if (blindControl.command === 'pause') {
      if (Number.isFinite(blindControl.time)) {
        p.seekTo?.(blindControl.time, true)
        setCurrentTime(blindControl.time)
      }
      p.pauseVideo?.()
    } else if (blindControl.command === 'play') {
      if (Number.isFinite(blindControl.time)) {
        p.seekTo?.(blindControl.time, true)
        setCurrentTime(blindControl.time)
      }
      p.setVolume?.(mutedRef.current ? 0 : volumeRef.current)
      p.playVideo?.()
    } else if (blindControl.command === 'seek' && Number.isFinite(blindControl.time)) {
      const dur = p.getDuration?.() || duration || 9999
      const target = Math.max(0, Math.min(dur, blindControl.time))
      p.seekTo?.(target, true)
      setCurrentTime(target)
    } else if (blindControl.command === 'delta' && Number.isFinite(blindControl.delta)) {
      const cur = p.getCurrentTime?.() ?? currentTime
      const dur = p.getDuration?.() || duration || 9999
      const target = Math.max(0, Math.min(dur, cur + blindControl.delta))
      p.seekTo?.(target, true)
      setCurrentTime(target)
    }
  }, [reveal, blindControl, currentTime, duration])

  const toggle = useCallback(() => {
    const player = playerRef.current
    if (!player) return
    if (playing) {
      clearInterval(clipTimerRef.current)
      player.pauseVideo()
    } else if (clip && !reveal) {
      playSnippet(player, mutedRef.current ? 0 : volumeRef.current)
    } else {
      player.setVolume(mutedRef.current ? 0 : volumeRef.current)
      player.playVideo()
    }
  }, [playing, clip, reveal])

  const changeVolume = useCallback((value) => {
    const next = Math.max(0, Math.min(100, Math.round(Number(value))))
    volumeRef.current = next
    mutedRef.current = false
    setVolume(next)
    setMuted(false)
    try {
      localStorage.setItem(volumeStorageKey, String(next))
      localStorage.setItem(mutedStorageKey, '0')
    } catch { /* noop */ }
    playerRef.current?.setVolume(next)
  }, [])

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current
    mutedRef.current = next
    setMuted(next)
    try { localStorage.setItem(mutedStorageKey, next ? '1' : '0') } catch { /* noop */ }
    playerRef.current?.setVolume(next ? 0 : volumeRef.current)
  }, [])

  const seekTo = useCallback((time) => {
    const player = playerRef.current
    if (!player) return
    const dur = player.getDuration?.() || duration || 9999
    const target = Math.max(0, Math.min(dur, Number(time) || 0))
    player.seekTo?.(target, true)
    setCurrentTime(target)
  }, [duration])

  const skipBy = useCallback((delta) => {
    const player = playerRef.current
    if (!player) return
    const cur = player.getCurrentTime?.() ?? currentTime
    seekTo(cur + delta)
  }, [currentTime, seekTo])

  return {
    hostElement: <div className="blind-player-host" aria-hidden="true" ref={hostRef} />,
    ready,
    playing,
    failed,
    volume,
    muted,
    currentTime,
    duration,
    toggle,
    changeVolume,
    toggleMute,
    seekTo,
    skipBy,
  }
}

export function BlindPlayer({ audio, clip = false, clipSeconds = 2, reveal = false, isHost = true, onHostControl = null }) {
  if (!audio) return null
  const { ready, playing, failed, volume, muted, currentTime, duration, toggle, changeVolume, toggleMute, seekTo, skipBy } = audio
  const displayVol = muted ? 0 : volume
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0

  function handlePlayPause() {
    if (reveal && onHostControl) {
      if (!isHost) return
      onHostControl({ command: playing ? 'pause' : 'play', time: Math.floor(currentTime) })
      return
    }
    toggle()
  }

  function handleSkip(delta) {
    if (!reveal) return
    const target = Math.max(0, Math.min(duration || 9999, Math.floor(currentTime + delta)))
    if (onHostControl) {
      if (!isHost) return
      onHostControl({ command: 'seek', time: target })
      return
    }
    seekTo(target)
  }

  function handleSeek(nextTime) {
    if (!reveal) return
    if (onHostControl) {
      if (!isHost) return
      onHostControl({ command: 'seek', time: nextTime })
      return
    }
    seekTo(nextTime)
  }

  return (
    <div className={'blind-player' + (playing ? ' is-playing' : '') + (reveal ? ' is-reveal' : '')}>
      <div className={'blind-visual' + (playing ? ' is-playing' : '')}>
        <div className="blind-disc-wrap" aria-hidden="true">
          <Disc3 size={44} className="blind-disc" />
        </div>
        <div className="blind-visual-meta">
          <span className="blind-status-line" role="status">
            {failed ? 'Musique indisponible…' : !ready ? 'Chargement de l’extrait…' : playing ? 'Lecture en cours' : 'En pause'}
          </span>
          <span className="blind-eq" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></span>
        </div>
        {clip && !reveal && <span className="blind-clip-tag">Extrait · {clipSeconds} s</span>}
        {reveal && !isHost && <span className="blind-clip-tag">Contrôle hôte</span>}
      </div>

      {reveal && duration > 0 && <div className="blind-seek-row">
        <span className="blind-time">{formatTime(currentTime)}</span>
        <input
          className="blind-seek"
          type="range"
          min="0"
          max={Math.max(1, Math.floor(duration))}
          step="1"
          value={Math.min(Math.floor(duration), Math.floor(currentTime))}
          disabled={!ready || !isHost}
          style={{ '--seek': `${progressPct}%` }}
          onChange={(event) => handleSeek(Number(event.target.value))}
          aria-label="Position dans le morceau"
        />
        <span className="blind-time">{formatTime(duration)}</span>
      </div>}

      <div className="blind-controls">
        {reveal && (
          <button type="button" className="blind-button" onClick={() => handleSkip(-10)} disabled={!ready || !isHost} aria-label="Reculer de 10 secondes" title="-10 s">
            <Rewind size={16} />
          </button>
        )}
        <button
          type="button"
          className="blind-button blind-play-btn"
          onClick={handlePlayPause}
          disabled={!ready || (reveal && !isHost)}
          aria-label={playing ? 'Mettre en pause' : clip && !reveal ? 'Lire l’extrait en boucle' : 'Écouter'}
          title={playing ? 'Pause' : clip && !reveal ? 'Boucle' : 'Play'}
        >
          {playing ? <Pause size={18} /> : <Play size={18} fill="currentColor" />}
        </button>
        {reveal && (
          <button type="button" className="blind-button" onClick={() => handleSkip(10)} disabled={!ready || !isHost} aria-label="Avancer de 10 secondes" title="+10 s">
            <FastForward size={16} />
          </button>
        )}
        <div className="blind-volume-wrap">
          <button type="button" className="blind-button blind-mute-btn" onClick={toggleMute} disabled={!ready} aria-label={muted ? 'Réactiver le son' : 'Couper le son'} title={muted ? 'Son coupé' : 'Son'}>
            {muted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <input
            className="blind-volume"
            type="range"
            min="0"
            max="100"
            step="1"
            value={displayVol}
            style={{ '--vol': `${displayVol}%` }}
            onChange={(event) => changeVolume(event.target.value)}
            aria-label="Volume"
          />
          <span className="blind-volume-pct">{displayVol} %</span>
        </div>
      </div>
      {failed && <p className="field-note blind-failed" role="status">Musique indisponible, la manche se conclut…</p>}
    </div>
  )
}

// Révélation : miniature YouTube + titre + artiste.
export function BlindReveal({ media, blind }) {
  if (!blind) return null
  const thumb = media?.youtubeId ? `https://i.ytimg.com/vi/${media.youtubeId}/mqdefault.jpg` : null
  const watch = media?.youtubeId ? `https://www.youtube.com/watch?v=${media.youtubeId}` : null
  return (
    <figure className="blind-reveal">
      {thumb && <img src={thumb} alt="" referrerPolicy="no-referrer" loading="lazy" />}
      <figcaption>
        <strong>{blind.title}</strong>
        <span>{blind.artist}</span>
        {watch && <a href={watch} target="_blank" rel="noreferrer">Ouvrir sur YouTube</a>}
      </figcaption>
    </figure>
  )
}
