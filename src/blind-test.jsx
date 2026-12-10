import { useEffect, useRef, useState } from 'react'
import { Disc3, Pause, Play, Volume2, VolumeX } from 'lucide-react'

// ——— Lecteur YouTube IFrame API, chargé une seule fois ———
let ytApi = null
function loadYouTubeApi() {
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

// Lecteur masqué : aucune miniature, aucun titre, aucune image ne transite par le DOM.
// Le titre/l'artiste ne sont jamais placés dans title/alt/data-* pendant l'écoute.
// En cas d'indisponibilité (onError), on bascule sur les `alternates` du même morceau,
// puis la manche se conclut sans point : la partie continue.
// Mode « clip » : joue clipSeconds secondes à partir d'une position aléatoire du morceau (rejouable).
export function BlindPlayer({ media, clip = false, clipSeconds = 2, midStart = false }) {
  const { youtubeId, startTime = 0, alternates = [], clipRatio } = media ?? {}
  const ratio = typeof clipRatio === 'number' && Number.isFinite(clipRatio) ? clipRatio : 0.35
  const hostRef = useRef(null)
  const playerRef = useRef(null)
  const queueRef = useRef([])
  const indexRef = useRef(0)
  const volumeRef = useRef(80)
  const clipStartRef = useRef(0)
  const loopStartRef = useRef(startTime)
  const clipTimerRef = useRef(null)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolume] = useState(80)
  const [muted, setMuted] = useState(false)
  const [failed, setFailed] = useState(false)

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
    let cancelled = false
    setReady(false)
    setPlaying(false)
    setFailed(false)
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

    // attend la durée, utilise la position partagée par la salle, joue un court extrait
    const startClip = (player, tries = 0) => {
      if (cancelled) return
      const duration = player.getDuration?.() || 0
      if (duration > clipSeconds + 5) {
        const earliest = Math.min(10, duration - clipSeconds - 5)
        const latest = Math.max(earliest, duration - clipSeconds - 5)
        clipStartRef.current = Math.floor(earliest + ratio * Math.max(1, latest - earliest))
        playSnippet(player, volumeRef.current)
      } else if (duration > 0) {
        clipStartRef.current = 0
        playSnippet(player, volumeRef.current)
      } else if (tries < 20) {
        setTimeout(() => startClip(player, tries + 1), 150)
      } else {
        clipStartRef.current = 15 + Math.floor(ratio * 45)
        playSnippet(player, volumeRef.current)
      }
    }

    // mode « au milieu » : démarre vers 30 % du morceau pour éviter les intros
    const startMid = (player, tries = 0) => {
      if (cancelled) return
      const duration = player.getDuration?.() || 0
      if (duration > 30) {
        loopStartRef.current = startTime + Math.floor(duration * 0.3)
        player.seekTo(loopStartRef.current, true)
        player.playVideo()
      } else if (duration > 0) {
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
              event.target.setVolume(volumeRef.current)
              try { event.target.setPlaybackQuality?.('tiny') } catch { /* noop */ }
              if (clip) startClip(event.target)
              else if (midStart) startMid(event.target)
              else { loopStartRef.current = startTime; event.target.playVideo() }
            },
            onStateChange: (event) => {
              if (cancelled) return
              if (event.data === YT.PlayerState.BUFFERING || event.data === YT.PlayerState.PLAYING) {
                try { event.target.setPlaybackQuality?.('tiny') } catch { /* noop */ }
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
      try { host.replaceChildren() } catch { /* noop */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [youtubeId])

  function toggle() {
    const player = playerRef.current
    if (!player) return
    if (playing) {
      clearInterval(clipTimerRef.current)
      player.pauseVideo()
    } else if (clip) {
      playSnippet(player, muted ? 0 : volumeRef.current)
    } else {
      player.setVolume(muted ? 0 : volumeRef.current)
      player.playVideo()
    }
  }

  function changeVolume(value) {
    const next = Number(value)
    volumeRef.current = next
    setVolume(next)
    setMuted(false)
    playerRef.current?.setVolume(next)
  }

  function toggleMute() {
    const next = !muted
    setMuted(next)
    playerRef.current?.setVolume(next ? 0 : volumeRef.current)
  }

  return (
    <div className="blind-player">
      <div className="blind-player-host" aria-hidden="true" ref={hostRef} />
      <div className={'blind-visual' + (playing ? ' is-playing' : '')}>
        <Disc3 size={54} className="blind-disc" aria-hidden="true" />
        <span className="blind-eq" aria-hidden="true"><i /><i /><i /><i /><i /></span>
        {clip && <span className="blind-clip-tag">Extrait en boucle · {clipSeconds} s</span>}
      </div>
      <div className="blind-controls">
        <button type="button" className="blind-button" onClick={toggle} disabled={!ready} aria-label={playing ? 'Mettre en pause' : clip ? 'Lire l’extrait en boucle' : 'Écouter'} title={playing ? 'Pause' : clip ? 'Boucle' : 'Play'}>
          {playing ? <Pause size={20} /> : <Play size={20} fill="currentColor" />}
        </button>
        <button type="button" className="blind-button" onClick={toggleMute} disabled={!ready} aria-label={muted ? 'Réactiver le son' : 'Couper le son'} title={muted ? 'Son coupé' : 'Son'}>
          {muted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
        <input className="blind-volume" type="range" min="0" max="100" step="1" value={muted ? 0 : volume} onChange={(event) => changeVolume(event.target.value)} aria-label="Volume" />
      </div>
      {failed && <p className="field-note blind-failed" role="status">Musique indisponible, la manche se conclut…</p>}
      {!ready && !failed && <p className="field-note" role="status">Chargement de la musique…</p>}
    </div>
  )
}

// Révélation : miniature YouTube + titre + artiste (affichée uniquement en phase de correction).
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
