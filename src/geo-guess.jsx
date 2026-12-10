import React, { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  ArrowLeft, Check, CheckCircle2, ChevronRight, Clock3, Compass, Flag, Globe2,
  MapPin, Maximize2, Minimize2, RefreshCw, RotateCcw, Search, TimerReset, Trophy, Users, X,
} from 'lucide-react'
import {
  formatGeoDistance, geoDefaults, geoDurationOptions, geoMaps, geoMaxRoundPoints,
  geoPoolSize, geoTotalOptions, geoWinBonus,
} from '../shared/geo.js'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import { ReadyControl } from './ready.jsx'
import { SeenPill } from './account.jsx'
import './geo-guess.css'

const num = new Intl.NumberFormat('fr-FR')

function useGeoClock(deadline, openedAt, clockOffset) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 120)
    return () => clearInterval(id)
  }, [deadline])
  const remaining = Math.max(0, deadline - now - (clockOffset?.current ?? 0))
  const total = Math.max(1, deadline - openedAt)
  return { seconds: Math.ceil(remaining / 1000), ratio: Math.min(1, remaining / total) }
}

// Résout le fournisseur de vue 360° à partir de location.panoIdOrUrl :
// - mapillary:<imageKey> ou URL Mapillary → Mapillary Embed (gratuit)
// - pannellum:<url> ou URL image (.jpg/.webp/.png) → lecteur Pannellum 360° (gratuit)
// - streetview:<lat>,<lng>,<heading> (défaut) → Street View interactif 360° sans clé API
function resolvePanoramaSource(location) {
  const raw = String(location?.panoIdOrUrl || '').trim()
  if (raw.startsWith('mapillary:')) {
    const key = raw.slice('mapillary:'.length).trim()
    return {
      provider: 'mapillary',
      src: `https://www.mapillary.com/embed?image_key=${encodeURIComponent(key)}&style=photo`,
    }
  }
  if (/^https?:\/\/(www\.)?mapillary\.com\//i.test(raw)) {
    return { provider: 'mapillary', src: raw }
  }
  if (raw.startsWith('pannellum:')) {
    const url = raw.slice('pannellum:'.length).trim()
    return {
      provider: 'pannellum',
      src: `https://cdn.pannellum.org/2.5/pannellum.htm#panorama=${encodeURIComponent(url)}&autoLoad=true&compass=true`,
    }
  }
  if (/^https?:\/\/.+\.(jpe?g|png|webp)(\?.*)?$/i.test(raw)) {
    return {
      provider: 'pannellum',
      src: `https://cdn.pannellum.org/2.5/pannellum.htm#panorama=${encodeURIComponent(raw)}&autoLoad=true&compass=true`,
    }
  }
  let lat = Number(location?.lat) || 48.85562
  let lng = Number(location?.lng) || 2.28812
  let heading = Number(location?.heading) || 0
  if (raw.startsWith('streetview:')) {
    const parts = raw.slice('streetview:'.length).split(',').map(Number)
    if (Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      lat = parts[0]
      lng = parts[1]
      if (Number.isFinite(parts[2])) heading = parts[2]
    }
  }
  return {
    provider: 'streetview',
    src: `https://maps.google.com/maps?layer=c&cbll=${lat},${lng}&cbp=12,${heading},0,0,0&hl=fr&output=svembed`,
  }
}

function GeoPanoramaViewer({ location, resetNonce }) {
  const source = useMemo(() => resolvePanoramaSource(location), [location?.id, location?.panoIdOrUrl, location?.lat, location?.lng, location?.heading])
  return <div className={`geo-pano-stage is-${source.provider}`}>
    <iframe
      key={`${location?.id}-${resetNonce}`}
      className="geo-pano-frame"
      src={source.src}
      title="Vue 360° du lieu à deviner"
      allow="accelerometer; gyroscope; fullscreen"
      referrerPolicy="no-referrer-when-downgrade"
    />
  </div>
}

function makePinIcon(kind = 'self', label = '') {
  if (kind === 'target') {
    return L.divIcon({
      className: 'geo-leaflet-icon is-target',
      html: `<span class="geo-pin-target"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg></span>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    })
  }
  if (kind === 'other') {
    const safe = String(label || '?').replace(/[<>&"]/g, '').slice(0, 12)
    return L.divIcon({
      className: 'geo-leaflet-icon is-other',
      html: `<span class="geo-pin-other">${safe}</span>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    })
  }
  return L.divIcon({
    className: 'geo-leaflet-icon is-self',
    html: `<span class="geo-pin-self"><i></i></span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

function addOsmTiles(map) {
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap',
  }).addTo(map)
}

function GeoMiniMap({ mapConfig, pin, locked, onPick, allowSearch = false }) {
  const hostRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const lockedRef = useRef(locked)
  const onPickRef = useRef(onPick)
  const searchInputRef = useRef(null)
  const [compact, setCompact] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')

  lockedRef.current = locked
  onPickRef.current = onPick

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    const map = L.map(el, {
      center: mapConfig.center,
      zoom: mapConfig.zoom,
      zoomControl: true,
      scrollWheelZoom: true,
      worldCopyJump: true,
      attributionControl: false,
    })
    addOsmTiles(map)
    map.on('click', (event) => {
      if (lockedRef.current) return
      const { lat, lng } = event.latlng.wrap()
      onPickRef.current({ lat, lng })
    })
    mapRef.current = map

    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }))
    ro.observe(el)

    return () => {
      ro.disconnect()
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapConfig.id])

  // Recentre la mini-carte à chaque nouvelle manche.
  useEffect(() => {
    if (!pin && mapRef.current) {
      mapRef.current.setView(mapConfig.center, mapConfig.zoom, { animate: false })
      setSearchError('')
    }
  }, [pin, mapConfig.center, mapConfig.zoom])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!pin) {
      if (markerRef.current) {
        markerRef.current.remove()
        markerRef.current = null
      }
      return
    }
    if (markerRef.current) {
      markerRef.current.setLatLng([pin.lat, pin.lng])
    } else {
      markerRef.current = L.marker([pin.lat, pin.lng], { icon: makePinIcon('self') }).addTo(map)
    }
  }, [pin])

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus()
  }, [searchOpen])

  async function searchPlace(event) {
    event.preventDefault()
    const q = query.trim()
    if (!q || searching || !mapRef.current) return
    setSearching(true)
    setSearchError('')
    setPinnedOpen(true)
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=fr&q=${encodeURIComponent(q)}`
      const response = await fetch(url)
      if (!response.ok) throw new Error('Erreur réseau')
      const rows = await response.json()
      const hit = rows?.[0]
      if (!hit) {
        setSearchError('Lieu introuvable')
        return
      }
      const box = hit.boundingbox?.map(Number)
      if (box?.length === 4 && box.every(Number.isFinite)) {
        mapRef.current.fitBounds([[box[0], box[2]], [box[1], box[3]]], { maxZoom: 12, padding: [18, 18] })
      } else {
        mapRef.current.setView([Number(hit.lat), Number(hit.lon)], 10)
      }
    } catch {
      setSearchError('Recherche indisponible')
    } finally {
      setSearching(false)
    }
  }

  return <div className={'geo-minimap' + (compact && !(allowSearch && searchOpen) ? ' is-compact' : '') + (pin ? ' has-pin' : '')}>
    <div className="geo-minimap-bar">
      {allowSearch && searchOpen ? <form className="geo-minimap-search" onSubmit={searchPlace}>
        <Search size={12} aria-hidden="true" />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          placeholder="Pays, ville, région…"
          aria-label="Rechercher un pays ou une ville sur la carte"
          onChange={(event) => { setQuery(event.target.value); setSearchError('') }}
          onKeyDown={(event) => { if (event.key === 'Escape') setSearchOpen(false) }}
        />
        <button type="submit" className="geo-minimap-go" disabled={searching || !query.trim()}>{searching ? '…' : 'Aller'}</button>
        <button type="button" className="geo-minimap-toggle" aria-label="Fermer la recherche" onClick={() => { setSearchOpen(false); setSearchError('') }}><X size={13} /></button>
      </form> : <>
        <span><MapPin size={12} aria-hidden="true" /> {pin ? 'Position placée' : 'Clique sur la carte'}</span>
        <div className="geo-minimap-actions">
          {allowSearch && <button
            type="button"
            className="geo-minimap-search-btn"
            aria-label="Rechercher un lieu sur la carte"
            title="Chercher un pays ou une ville"
            onClick={() => { setSearchOpen(true); setCompact(false) }}
          >
            <Search size={12} /> <span>Chercher</span>
          </button>}
          <button
            type="button"
            className="geo-minimap-toggle"
            aria-label={compact ? 'Agrandir la carte' : 'Réduire la carte'}
            title={compact ? 'Agrandir la carte' : 'Réduire la carte'}
            onClick={() => setCompact((v) => !v)}
          >
            {compact ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
          </button>
        </div>
      </>}
    </div>
    {searchError && <div className="geo-minimap-msg" role="status">{searchError}</div>}
    <div ref={hostRef} className="geo-minimap-canvas" />
  </div>
}

function GeoRevealMap({ location, results, players, selfId }) {
  const hostRef = useRef(null)

  useEffect(() => {
    const el = hostRef.current
    if (!el || !location) return
    const map = L.map(el, {
      center: [location.lat, location.lng],
      zoom: 5,
      zoomControl: true,
      scrollWheelZoom: true,
      worldCopyJump: true,
      attributionControl: false,
    })
    addOsmTiles(map)

    const byId = new Map((players ?? []).map((player) => [player.id, player]))
    const bounds = [[location.lat, location.lng]]

    // Drapeau de la vraie position
    L.marker([location.lat, location.lng], { icon: makePinIcon('target'), zIndexOffset: 500 })
      .bindTooltip(`${location.name}${location.country ? ` · ${location.country}` : ''}`, { direction: 'top', offset: [0, -14] })
      .addTo(map)

    const accent = getComputedStyle(document.documentElement).getPropertyValue('--gold').trim() || '#facc15'

    for (const item of results ?? []) {
      if (!item.guess) continue
      const isSelf = item.id === selfId
      const player = byId.get(item.id)
      const pt = [item.guess.lat, item.guess.lng]
      bounds.push(pt)

      // Ligne pointillée jaune (pour soi) ou discrète (pour les autres joueurs)
      L.polyline([pt, [location.lat, location.lng]], {
        color: isSelf ? accent : '#94a3b8',
        weight: isSelf ? 3.5 : 2,
        opacity: isSelf ? 0.95 : 0.55,
        dashArray: '8 8',
      }).addTo(map)

      L.marker(pt, {
        icon: makePinIcon(isSelf ? 'self' : 'other', player?.avatar || player?.name?.slice(0, 2) || '?'),
        zIndexOffset: isSelf ? 400 : 100,
      })
        .bindTooltip(`${player?.name ?? 'Joueur'} · ${formatGeoDistance(item.distanceKm)} (+${num.format(item.points)} pts)`, { direction: 'top', offset: [0, -12] })
        .addTo(map)
    }

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [54, 54], maxZoom: 13 })
    } else {
      map.setView([location.lat, location.lng], 12)
    }

    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }))
    ro.observe(el)

    return () => {
      ro.disconnect()
      map.remove()
    }
  }, [location, results, players, selfId])

  return <div ref={hostRef} className="geo-reveal-map" aria-label="Carte des résultats de la manche" />
}

function GeoRecapMap({ history }) {
  const hostRef = useRef(null)

  useEffect(() => {
    const el = hostRef.current
    if (!el || !history?.length) return
    const map = L.map(el, {
      center: [32, 8],
      zoom: 2,
      zoomControl: true,
      scrollWheelZoom: true,
      worldCopyJump: true,
      attributionControl: false,
    })
    addOsmTiles(map)
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--gold').trim() || '#facc15'
    const bounds = []

    for (const item of history) {
      const target = [item.location.lat, item.location.lng]
      bounds.push(target)
      L.marker(target, { icon: makePinIcon('target'), zIndexOffset: 300 })
        .bindTooltip(`#${item.index + 1} · ${item.location.name}`, { direction: 'top', offset: [0, -14] })
        .addTo(map)
      if (item.self?.guess) {
        const guess = [item.self.guess.lat, item.self.guess.lng]
        bounds.push(guess)
        L.polyline([guess, target], { color: accent, weight: 2.5, opacity: 0.9, dashArray: '7 7' }).addTo(map)
        L.marker(guess, { icon: makePinIcon('self'), zIndexOffset: 200 })
          .bindTooltip(`Manche ${item.index + 1} · ${formatGeoDistance(item.self.distanceKm)} (+${num.format(item.self.points)} pts)`, { direction: 'top', offset: [0, -12] })
          .addTo(map)
      }
    }

    if (bounds.length > 1) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 })
    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }))
    ro.observe(el)
    return () => { ro.disconnect(); map.remove() }
  }, [history])

  return <div ref={hostRef} className="geo-recap-map" aria-label="Carte récapitulative de toutes les manches" />
}

export function GeoGuessIntro({ state }) {
  const geo = state.geo
  const total = Math.min(geo.total, geo.available)
  return <section className="panel rent-intro">
    <span className="rent-intro-icon"><Compass size={26} /></span>
    <h2 className="display">Où suis-je ?</h2>
    <p>Explore la rue à 360°, repère les indices et place ton marqueur au plus près de la vraie position.</p>
    <ul className="rent-intro-list">
      <li><strong>{total} manches</strong><span>{geo.duration} secondes par lieu · max {num.format(total * geoMaxRoundPoints)} pts.</span></li>
      <li><strong>Carte</strong><span>{geo.map.label} · {geo.available} lieux disponibles.</span></li>
      <li><strong>Précision</strong><span>Jusqu’à {num.format(geoMaxRoundPoints)} pts par manche (5 000 pts à moins de 50 m).</span></li>
      <li><strong>Bonus de victoire</strong><span>+{geoWinBonus} pts pour le vainqueur au classement Où suis-je ?.</span></li>
    </ul>
  </section>
}

export function GeoGuessSetup({ total, setTotal, duration, setDuration, map, setMap, allowSearch, setAllowSearch }) {
  function changeMap(nextId) {
    const count = geoPoolSize(nextId)
    setMap(nextId)
    if (count && total > count) setTotal([...geoTotalOptions].reverse().find((opt) => opt <= count) ?? 3)
  }
  const available = geoPoolSize(map)
  return <div className="creator-fields">
    <div className="creator-field">
      <span className="creator-label">Zone de jeu</span>
      <div className="creator-pills">
        {geoMaps.map((item) => <button
          key={item.id}
          type="button"
          className="creator-pill"
          aria-pressed={map === item.id}
          onClick={() => changeMap(item.id)}
        >{item.label}</button>)}
      </div>
    </div>
    <div className="creator-inline-grid">
      <div className="creator-field">
        <span className="creator-label">Manches</span>
        <div className="creator-pills">
          {geoTotalOptions.map((count) => <button
            key={count}
            type="button"
            className="creator-pill"
            aria-pressed={total === count}
            disabled={count > available}
            onClick={() => setTotal(count)}
          >{count}</button>)}
        </div>
      </div>
      <div className="creator-field">
        <span className="creator-label">Chrono</span>
        <div className="creator-pills">
          {geoDurationOptions.map((sec) => <button
            key={sec}
            type="button"
            className="creator-pill"
            aria-pressed={duration === sec}
            onClick={() => setDuration(sec)}
          >{sec} s</button>)}
        </div>
      </div>
    </div>
    <div className="creator-field">
      <span className="creator-label">Recherche texte sur la carte</span>
      <div className="creator-pills">
        <button
          type="button"
          className="creator-pill"
          aria-pressed={!allowSearch}
          onClick={() => setAllowSearch(false)}
        >Désactivée</button>
        <button
          type="button"
          className="creator-pill"
          aria-pressed={allowSearch}
          onClick={() => setAllowSearch(true)}
        >Autorisée (aide)</button>
      </div>
    </div>
  </div>
}

export function GeoGuessRound({ state, action, clockOffset, reconnecting, error, seenQuestions, markQuestionSeen }) {
  const geo = state.geo
  const location = geo.location
  const { seconds } = useGeoClock(geo.deadline, geo.openedAt, clockOffset)
  const locked = geo.personal?.locked || seconds <= 0
  const [pin, setPin] = useState(null)
  const [resetNonce, setResetNonce] = useState(0)
  const [playersOpen, setPlayersOpen] = useState(false)
  const [rerolling, setRerolling] = useState(false)
  const autoSentRef = useRef(-1)

  useEffect(() => {
    setPin(geo.personal?.draft ?? null)
    setResetNonce(0)
    setRerolling(false)
    autoSentRef.current = -1
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo.index, location?.id])

  // Auto-validation de secours si le chrono atteint 0 avec un pin posé.
  useEffect(() => {
    if (seconds > 0 || geo.personal?.locked || !pin || autoSentRef.current === geo.index) return
    autoSentRef.current = geo.index
    action({ type: 'geo-answer', round: geo.index, lat: pin.lat, lng: pin.lng }).catch(() => {})
  }, [seconds, geo.personal?.locked, geo.index, pin, action])

  if (!location) return null

  const answeredSet = new Set(geo.answeredIds ?? [])
  if (geo.personal?.locked && state.selfId) answeredSet.add(state.selfId)
  const totalPlayers = state.players.length

  function pickPin(coords) {
    if (locked || reconnecting) return
    setPin(coords)
    // Enregistre le brouillon côté serveur pour auto-valider à l'expiration du chrono.
    action({ type: 'geo-pin', round: geo.index, lat: coords.lat, lng: coords.lng }).catch(() => {})
  }

  function submit() {
    if (!pin || locked || reconnecting) return
    action({ type: 'geo-answer', round: geo.index, lat: pin.lat, lng: pin.lng })
  }

  async function rerollLocation() {
    if (rerolling || locked || reconnecting) return
    setRerolling(true)
    try {
      await action({ type: 'geo-reroll', round: geo.index })
    } finally {
      setRerolling(false)
    }
  }

  return <main className="geo-fullscreen" aria-label="Où suis-je ?">
    <GeoPanoramaViewer location={location} resetNonce={resetNonce} />

    <header className="geo-hud-top">
      <div className="geo-hud-left">
        <span className="geo-hud-brand"><Compass size={16} aria-hidden="true" /> Où suis-je ?</span>
        <span className="geo-hud-pill">Manche {geo.index + 1}/{geo.total}</span>
        <span className="geo-hud-pill is-subtle">{geo.map.label}</span>
        <SeenPill id={location?.id ? `geo:${location.id}` : null} seenQuestions={seenQuestions} markQuestionSeen={markQuestionSeen} />
      </div>

      <div className="geo-hud-right">
        <div className="geo-votes-wrap">
          <button
            type="button"
            className={'geo-hud-pill geo-votes-btn' + (playersOpen ? ' active' : '')}
            onClick={() => setPlayersOpen((v) => !v)}
            aria-expanded={playersOpen}
          >
            <Users size={14} aria-hidden="true" />
            <span><b>{geo.answered}</b>/{totalPlayers} ont répondu</span>
          </button>
          {playersOpen && <div className="geo-votes-popover" role="dialog" aria-label="Joueurs ayant validé">
            <ul>
              {state.players.map((player) => {
                const voted = answeredSet.has(player.id)
                return <li key={player.id} className={voted ? 'is-voted' : ''}>
                  <PlayerAvatar player={player} />
                  <strong><PlayerName player={player} plain /></strong>
                  <span className={'geo-vote-tag' + (voted ? ' is-voted' : '')}>
                    {voted ? <><Check size={11} /> Validé</> : 'En cours…'}
                  </span>
                </li>
              })}
            </ul>
          </div>}
        </div>
        <div className={'geo-hud-timer' + (seconds <= 10 ? ' urgent' : '')} role="timer" aria-label={`${seconds} secondes restantes`}>
          <Clock3 size={15} aria-hidden="true" />
          <strong>{seconds}s</strong>
        </div>
      </div>
    </header>

    {error && <p className="geo-hud-error" role="alert">{error}</p>}

    <div className="geo-left-actions">
      <button
        type="button"
        className="geo-reset-btn"
        onClick={() => setResetNonce((n) => n + 1)}
        title="Revenir au point de départ"
        aria-label="Revenir au point de départ"
      >
        <RotateCcw size={15} aria-hidden="true" />
        <span>Point de départ</span>
      </button>
      {(state.local || state.self?.isHost) && !locked && (
        <button
          type="button"
          className="geo-reset-btn is-reroll"
          disabled={rerolling || reconnecting}
          onClick={rerollLocation}
          title="Image Street View indisponible ? Charger un autre lieu"
          aria-label="Changer de lieu"
        >
          <RefreshCw size={15} className={rerolling ? 'spin' : undefined} aria-hidden="true" />
          <span>{rerolling ? 'Chargement…' : 'Changer de lieu'}</span>
        </button>
      )}
    </div>

    <div className="geo-corner-dock">
      {(pin || geo.personal?.locked) && (
        <button
          type="button"
          className={'button primary geo-validate-btn' + (geo.personal?.locked ? ' is-locked' : '')}
          disabled={!pin || locked || reconnecting}
          onClick={submit}
        >
          {geo.personal?.locked
            ? <><Check size={18} /> Position validée · En attente…</>
            : <><CheckCircle2 size={18} /> Valider ma position</>}
        </button>
      )}
      <GeoMiniMap mapConfig={geo.map} pin={pin} locked={locked} onPick={pickPin} allowSearch={Boolean(geo.allowSearch)} />
    </div>
  </main>
}

export function GeoGuessReveal({ state, action, reconnecting, error }) {
  const geo = state.geo
  const location = geo.location
  const personal = geo.personal
  const last = geo.index + 1 >= geo.total
  const isHost = state.selfId === state.hostId
  const byId = new Map(state.players.map((player) => [player.id, player]))

  if (!location) return null

  const pts = personal?.points ?? 0
  const pct = Math.max(0, Math.min(100, Math.round((pts / geoMaxRoundPoints) * 100)))
  const ordered = [...(geo.results ?? [])].sort((a, b) => b.points - a.points || (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity))

  return <main className="geo-reveal-screen">
    <div className="geo-reveal-map-stage">
      <GeoRevealMap location={location} results={geo.results} players={state.players} selfId={state.selfId} />
      <div className="geo-reveal-top-badge">
        <span className="geo-hud-pill">Manche {geo.index + 1}/{geo.total}</span>
        <span className="geo-reveal-place"><Flag size={14} aria-hidden="true" /> <strong>{location.name}</strong>{location.country ? ` · ${location.country}` : ''}</span>
      </div>

      {/* Score d'éloignement centré en bas de la carte */}
      <div className="geo-reveal-score-float" role="status" aria-label="Ton résultat sur cette manche">
        <div className="geo-reveal-stat">
          <span className="geo-reveal-label">Ton écart</span>
          <strong>{personal?.distanceKm == null ? 'Aucun pin posé' : `À ${formatGeoDistance(personal.distanceKm)}`}</strong>
          <small>{personal?.distanceKm != null && personal.distanceKm <= 0.05 ? 'Score parfait (moins de 50 m) !' : `${location.name}${location.region ? `, ${location.region}` : ''}`}</small>
        </div>

        <div className="geo-reveal-progress-block">
          <div className="geo-reveal-points-head">
            <span className="geo-reveal-points">+{num.format(pts)} <small>pts</small></span>
            <span className="geo-reveal-max">/ {num.format(geoMaxRoundPoints)} pts</span>
          </div>
          <div className="geo-score-track" role="progressbar" aria-valuenow={pts} aria-valuemin={0} aria-valuemax={geoMaxRoundPoints}>
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
    </div>

    <section className="geo-reveal-bar">
      <div className="geo-reveal-players" aria-label="Résultats de la manche">
        {ordered.map((item, idx) => {
          const player = byId.get(item.id)
          if (!player) return null
          return <div key={item.id} className={'geo-reveal-pchip' + (item.id === state.selfId ? ' self' : '')}>
            <span className="geo-reveal-prank">#{idx + 1}</span>
            <PlayerAvatar player={player} />
            <div className="geo-reveal-pmeta">
              <strong><PlayerName player={player} plain /></strong>
              <small>{item.distanceKm == null ? '—' : formatGeoDistance(item.distanceKm)}</small>
            </div>
            <b>+{num.format(item.points)}</b>
          </div>
        })}
      </div>

      {error && <p className="error-text" role="alert">{error}</p>}
    </section>

    {(state.ready || isHost) && <div className="rent-reveal-fab" role="region" aria-label="Passer à la manche suivante">
      {!state.local && state.ready && <ReadyControl
        key={state.ready.key}
        ready={state.ready}
        action={action}
        reconnecting={reconnecting}
        note={last ? 'résultats dès que tout le monde est prêt' : 'manche suivante dès que tout le monde est prêt'}
      />}
      {isHost && <button
        type="button"
        className={`button ${state.local ? 'primary' : 'outlined'} rent-next-fab`}
        onClick={() => action({ type: 'next', round: geo.index })}
        disabled={reconnecting}
      >
        {last ? 'Voir le récapitulatif' : 'Manche suivante'} <ChevronRight size={19} />
      </button>}
    </div>}
  </main>
}

export function GeoGuessResults({ state, action, leave, error }) {
  const geo = state.geo
  const ranking = state.ranking ?? []
  const history = geo.history ?? []
  const self = ranking.find((player) => player.id === state.selfId)
  const winner = ranking[0]
  const maxTotal = geo.total * geoMaxRoundPoints
  const totalScore = self?.score ?? 0
  const totalPct = Math.max(0, Math.min(100, Math.round((totalScore / Math.max(1, maxTotal)) * 100)))

  return <main className="page-width-wide game-page geo-final-page">
    <div className="geo-final-head">
      <div>
        <p className="eyebrow">Où suis-je ? · {geo.map.label}</p>
        <h1 className="display">{winner ? `${winner.name} remporte l’exploration !` : 'Fin de la partie'}</h1>
      </div>
      <div className="geo-final-total">
        <span>Ton score total</span>
        <strong>{num.format(totalScore)} <small>/ {num.format(maxTotal)} pts</small></strong>
        <div className="geo-score-track"><span style={{ width: `${totalPct}%` }} /></div>
      </div>
    </div>

    <div className="geo-final-grid">
      <section className="panel geo-final-map-card">
        <GeoRecapMap history={history} />
        <ol className="geo-history-list">
          {history.map((item) => <li key={item.index}>
            <span className="geo-history-num">#{item.index + 1}</span>
            <div className="geo-history-place">
              <strong>{item.location.name}</strong>
              <small>{item.location.country}</small>
            </div>
            <span className="geo-history-dist">{item.self?.distanceKm == null ? '—' : formatGeoDistance(item.self.distanceKm)}</span>
            <span className="geo-history-pts">+{num.format(item.self?.points ?? 0)} pts</span>
          </li>)}
        </ol>
      </section>

      <aside className="panel geo-final-rank-card">
        <div className="section-head"><h2 className="display">Classement final</h2><Trophy size={20} /></div>
        <p className="field-note">Le vainqueur gagne +{geoWinBonus} pts bonus au classement Où suis-je ?.</p>
        <ol className="leaderboard">
          {ranking.map((player) => <li key={player.id} className={player.id === state.selfId ? 'self' : ''}>
            <span className="rank-number">{player.place}</span>
            <PlayerAvatar player={player} />
            <strong><PlayerName player={player} plain /></strong>
            <span className="rank-score">{num.format(player.score)} <small>pts</small></span>
          </li>)}
        </ol>
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="geo-final-actions">
          {state.selfId === state.hostId && <button type="button" className="button primary" onClick={() => action({ type: 'rematch' })}><TimerReset size={18} /> Rejouer</button>}
          <button type="button" className="button secondary" onClick={leave}><ArrowLeft size={18} /> {!state.local && state.selfId === state.hostId ? 'Menu du groupe' : 'Accueil'}</button>
        </div>
      </aside>
    </div>
  </main>
}

