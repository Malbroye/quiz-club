import React, { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  ArrowLeft, Check, CheckCircle2, ChevronRight, Clock3, Compass, Crosshair, Flag, Globe2,
  Layers, MapPin, Maximize2, RefreshCw, RotateCcw, Search, TimerReset, Trophy, Users, X,
} from 'lucide-react'
import {
  formatGeoDistance, geoDefaults, geoDurationOptions, geoMaps, geoMaxRoundPoints,
  geoPoolSize, geoTotalOptions, geoWinBonus,
} from '../shared/geo.js'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import { ReadyControl } from './ready.jsx'
import { SeenPill } from './account.jsx'
import { RulesCard } from './lobby-rules.jsx'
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

const MAP_STYLE_STORAGE_KEY = 'qc-geo-map-style'
const CURSOR_STYLE_STORAGE_KEY = 'qc-geo-cursor-style'

const TRANSPARENT_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

// Styles 100 % gratuits et vérifiés sans aucune clé API (zéro Carto/Mapbox/Stadia).
const GEO_MAP_STYLES = [
  {
    id: 'osm',
    label: 'Classique',
    swatch: '#34d399',
    layers: [
      { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', maxZoom: 19 },
    ],
  },
  {
    id: 'street',
    label: 'Moderne',
    swatch: '#60a5fa',
    layers: [
      { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', maxZoom: 19 },
    ],
  },
  {
    id: 'dark',
    label: 'Sombre',
    swatch: '#1e293b',
    tileFilter: 'dark',
    layers: [
      { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', maxZoom: 19 },
    ],
  },
  {
    id: 'satellite',
    label: 'Satellite',
    swatch: '#166534',
    layers: [
      { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', maxZoom: 19 },
      { url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', maxZoom: 19 },
      { url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', maxZoom: 19 },
    ],
  },
  {
    id: 'topo',
    label: 'Relief',
    swatch: '#d97706',
    layers: [
      { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', maxZoom: 19 },
    ],
  },
  {
    id: 'ign',
    label: 'IGN France',
    swatch: '#f43f5e',
    layers: [
      { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', maxZoom: 19 },
      {
        url: 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
        maxZoom: 18,
        errorTileUrl: TRANSPARENT_PIXEL,
      },
    ],
  },
]

function makeCrosshairCursor(color) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'><circle cx='18' cy='18' r='11' fill='none' stroke='%23000' stroke-width='4.2'/><circle cx='18' cy='18' r='11' fill='none' stroke='${color}' stroke-width='2.2'/><path d='M18 2v9M18 25v9M2 18h9M25 18h9' stroke='%23000' stroke-width='4.4' stroke-linecap='round'/><path d='M18 2v9M18 25v9M2 18h9M25 18h9' stroke='%23fff' stroke-width='2.4' stroke-linecap='round'/><circle cx='18' cy='18' r='3.2' fill='${color}' stroke='%23000' stroke-width='1.8'/></svg>`
  return `url("data:image/svg+xml,${svg}") 18 18, crosshair`
}

function makePinCursor(color) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'><path d='M18 3C11.9 3 7 7.9 7 14c0 7.9 11 19 11 19s11-11.1 11-19c0-6.1-4.9-11-11-11z' fill='${color}' stroke='%23000' stroke-width='3'/><path d='M18 4.5c-5.2 0-9.5 4.3-9.5 9.5 0 6.6 9.5 16.5 9.5 16.5s9.5-9.9 9.5-16.5c0-5.2-4.3-9.5-9.5-9.5z' fill='none' stroke='%23fff' stroke-width='1.4'/><circle cx='18' cy='14' r='4' fill='%23fff' stroke='%23000' stroke-width='1.8'/><circle cx='18' cy='33' r='2.2' fill='%23fff' stroke='%23000' stroke-width='1.5'/></svg>`
  return `url("data:image/svg+xml,${svg}") 18 33, crosshair`
}

const GEO_CURSOR_STYLES = [
  { id: 'red', label: 'Viseur rouge', swatch: '#ff2d55', cursor: makeCrosshairCursor('%23ff2d55') },
  { id: 'gold', label: 'Viseur jaune', swatch: '#facc15', cursor: makeCrosshairCursor('%23facc15') },
  { id: 'neon', label: 'Viseur cyan', swatch: '#00f0ff', cursor: makeCrosshairCursor('%2300f0ff') },
  { id: 'pin', label: 'Épingle', swatch: '#ef4444', cursor: makePinCursor('%23ef4444') },
]

function readStoredMapStyle() {
  try {
    const id = localStorage.getItem(MAP_STYLE_STORAGE_KEY)
    if (GEO_MAP_STYLES.some((s) => s.id === id)) return id
  } catch { /* ignore */ }
  return 'osm'
}

function readStoredCursorStyle() {
  try {
    const id = localStorage.getItem(CURSOR_STYLE_STORAGE_KEY)
    if (GEO_CURSOR_STYLES.some((s) => s.id === id)) return id
  } catch { /* ignore */ }
  return 'red'
}

function applyTileStyle(map, styleId, groupRef) {
  if (!map) return
  if (groupRef?.current) {
    groupRef.current.remove()
    groupRef.current = null
  }
  const style = GEO_MAP_STYLES.find((item) => item.id === styleId) ?? GEO_MAP_STYLES[0]
  const container = map.getContainer?.()
  if (container) {
    container.classList.toggle('is-dark-tiles', style.tileFilter === 'dark')
  }
  const group = L.layerGroup(
    style.layers.map((cfg) => L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom ?? 19,
      ...(cfg.errorTileUrl ? { errorTileUrl: cfg.errorTileUrl } : {}),
    }))
  ).addTo(map)
  if (groupRef) groupRef.current = group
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
    html: `<span class="geo-pin-needle"><svg viewBox="0 0 36 44" width="36" height="44" aria-hidden="true"><path d="M18 2C10.3 2 4 8.3 4 16c0 9.8 14 25 14 25s14-15.2 14-25c0-7.7-6.3-14-14-14z" fill="#ef4444" stroke="#0b0d11" stroke-width="3"/><path d="M18 4C11.4 4 6 9.4 6 16c0 8.3 12 22 12 22s12-13.7 12-22c0-6.6-5.4-12-12-12z" fill="none" stroke="#ffffff" stroke-width="1.8"/><circle cx="18" cy="16" r="5.2" fill="#ffffff" stroke="#0b0d11" stroke-width="2"/></svg><i class="geo-pin-tip-pulse"></i></span>`,
    iconSize: [36, 44],
    iconAnchor: [18, 41],
  })
}

const FRANCE_VIEW = { center: [46.62, 2.35], zoom: 6 }

function GeoPinMapModal({
  mapConfig,
  pin,
  locked,
  seconds,
  onPick,
  onValidate,
  onClose,
  viewStateRef,
  allowSearch = false,
  reconnecting = false,
}) {
  const hostRef = useRef(null)
  const mapRef = useRef(null)
  const tileGroupRef = useRef(null)
  const markerRef = useRef(null)
  const lockedRef = useRef(locked)
  const onPickRef = useRef(onPick)
  const searchInputRef = useRef(null)
  const [mapStyle, setMapStyle] = useState(readStoredMapStyle)
  const [cursorStyle, setCursorStyle] = useState(readStoredCursorStyle)
  const [styleMenuOpen, setStyleMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')

  lockedRef.current = locked
  onPickRef.current = onPick

  const activeCursor = (GEO_CURSOR_STYLES.find((c) => c.id === cursorStyle) ?? GEO_CURSOR_STYLES[0]).cursor

  function selectMapStyle(nextId) {
    setMapStyle(nextId)
    try { localStorage.setItem(MAP_STYLE_STORAGE_KEY, nextId) } catch { /* ignore */ }
  }

  function selectCursorStyle(nextId) {
    setCursorStyle(nextId)
    try { localStorage.setItem(CURSOR_STYLE_STORAGE_KEY, nextId) } catch { /* ignore */ }
  }

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    const el = hostRef.current
    if (!el) return

    L.DomEvent.disableScrollPropagation(el)
    L.DomEvent.disableClickPropagation(el)

    const saved = viewStateRef?.current
    const defaultView = mapConfig.id === 'fr'
      ? FRANCE_VIEW
      : { center: mapConfig.center, zoom: Math.max(3, mapConfig.zoom) }
    const initialCenter = saved?.center
      ?? (pin ? [pin.lat, pin.lng] : defaultView.center)
    const initialZoom = saved?.zoom
      ?? (pin ? (mapConfig.id === 'fr' ? 8 : 6) : defaultView.zoom)

    const map = L.map(el, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: true,
      scrollWheelZoom: true,
      wheelPxPerZoomLevel: 60,
      worldCopyJump: true,
      attributionControl: false,
    })
    applyTileStyle(map, mapStyle, tileGroupRef)

    const saveView = () => {
      if (!viewStateRef) return
      const c = map.getCenter()
      viewStateRef.current = { center: [c.lat, c.lng], zoom: map.getZoom() }
    }
    map.on('moveend', saveView)
    map.on('zoomend', saveView)

    map.on('click', (event) => {
      if (lockedRef.current) return
      const { lat, lng } = event.latlng.wrap()
      onPickRef.current({ lat, lng })
    })
    mapRef.current = map

    const rafId = requestAnimationFrame(() => map.invalidateSize({ animate: false }))
    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }))
    ro.observe(el)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      tileGroupRef.current = null
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapConfig.id])

  useEffect(() => {
    if (mapRef.current) applyTileStyle(mapRef.current, mapStyle, tileGroupRef)
  }, [mapStyle])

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
      const marker = L.marker([pin.lat, pin.lng], {
        icon: makePinIcon('self'),
        draggable: !locked,
      }).addTo(map)
      marker.on('dragend', () => {
        if (lockedRef.current) return
        const pos = marker.getLatLng().wrap()
        onPickRef.current({ lat: pos.lat, lng: pos.lng })
      })
      markerRef.current = marker
    }
  }, [pin, locked])

  function focusFrance() {
    mapRef.current?.setView(FRANCE_VIEW.center, FRANCE_VIEW.zoom, { animate: true })
  }

  function focusGlobal() {
    mapRef.current?.setView(mapConfig.center, Math.max(3, mapConfig.zoom), { animate: true })
  }

  function focusPin() {
    if (!pin || !mapRef.current) return
    mapRef.current.setView([pin.lat, pin.lng], Math.max(mapRef.current.getZoom(), 9), { animate: true })
  }

  async function searchPlace(event) {
    event.preventDefault()
    const q = query.trim()
    if (!q || searching || !mapRef.current) return
    setSearching(true)
    setSearchError('')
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
        mapRef.current.fitBounds([[box[0], box[2]], [box[1], box[3]]], { maxZoom: 13, padding: [24, 24] })
      } else {
        mapRef.current.setView([Number(hit.lat), Number(hit.lon)], 11)
      }
    } catch {
      setSearchError('Recherche indisponible')
    } finally {
      setSearching(false)
    }
  }

  return (
    <div
      className="geo-map-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Carte 2D · ${mapConfig.label}`}
      onWheel={(event) => event.stopPropagation()}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="geo-map-modal">
        <header className="geo-map-modal-head">
          <div className="geo-map-modal-title">
            <span className="geo-map-modal-badge"><MapPin size={15} aria-hidden="true" /> Carte 2D · {mapConfig.label}</span>
            <p className="geo-map-modal-sub">
              {locked
                ? 'Ta position est verrouillée pour cette manche.'
                : pin
                  ? 'Point posé — clique ailleurs ou glisse le marqueur pour ajuster.'
                  : 'Zoome avec la molette et clique pour placer ton marqueur.'}
            </p>
          </div>

          <div className="geo-map-modal-tools">
            <button type="button" className="geo-map-tool-btn" onClick={focusFrance} title="Centrer sur la carte de France">
              🇫🇷 France
            </button>
            {mapConfig.id !== 'fr' && (
              <button type="button" className="geo-map-tool-btn" onClick={focusGlobal} title="Revenir à la vue globale">
                <Globe2 size={13} aria-hidden="true" /> Monde
              </button>
            )}
            {pin && (
              <button type="button" className="geo-map-tool-btn is-accent" onClick={focusPin} title="Centrer sur mon marqueur">
                <MapPin size={13} aria-hidden="true" /> Mon point
              </button>
            )}

            {allowSearch && (
              <form className="geo-map-modal-search" onSubmit={searchPlace}>
                <Search size={13} aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  placeholder="Ville, département, pays…"
                  aria-label="Rechercher un lieu sur la carte"
                  onChange={(event) => { setQuery(event.target.value); setSearchError('') }}
                />
                <button type="submit" disabled={searching || !query.trim()}>{searching ? '…' : 'Aller'}</button>
              </form>
            )}

            <div className={'geo-hud-timer' + (seconds <= 10 ? ' urgent' : '')} role="timer" aria-label={`${seconds} secondes restantes`}>
              <Clock3 size={15} aria-hidden="true" />
              <strong>{seconds}s</strong>
            </div>

            <button type="button" className="geo-map-close-btn" onClick={onClose} aria-label="Fermer la carte et revenir à la vue 360°">
              <X size={16} aria-hidden="true" />
              <span>Vue 360°</span>
            </button>
          </div>
        </header>

        {searchError && <div className="geo-minimap-msg" role="status">{searchError}</div>}

        <div className="geo-map-stage-wrap" style={{ '--geo-map-cursor': activeCursor }}>
          <div ref={hostRef} className="geo-map-modal-canvas" />

          <div className="geo-style-dock">
            <div className="geo-style-pills" role="group" aria-label="Style de carte">
              {GEO_MAP_STYLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={'geo-style-pill' + (mapStyle === item.id ? ' is-active' : '')}
                  aria-pressed={mapStyle === item.id}
                  onClick={() => selectMapStyle(item.id)}
                >
                  <i style={{ background: item.swatch }} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            <div className="geo-cursor-picker-wrap">
              <button
                type="button"
                className={'geo-style-pill is-cursor-toggle' + (styleMenuOpen ? ' is-active' : '')}
                onClick={() => setStyleMenuOpen((open) => !open)}
                aria-expanded={styleMenuOpen}
                title="Changer le style du curseur"
              >
                <Crosshair size={13} aria-hidden="true" />
                <span>Viseur</span>
              </button>
              {styleMenuOpen && (
                <div className="geo-cursor-popover" role="group" aria-label="Style du curseur">
                  {GEO_CURSOR_STYLES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={'geo-cursor-option' + (cursorStyle === item.id ? ' is-active' : '')}
                      aria-pressed={cursorStyle === item.id}
                      onClick={() => { selectCursorStyle(item.id); setStyleMenuOpen(false) }}
                    >
                      <i style={{ background: item.swatch }} aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <footer className="geo-map-modal-foot">
          <span className="geo-map-modal-coords">
            {pin
              ? <>📍 Lat {pin.lat.toFixed(4)} · Lng {pin.lng.toFixed(4)}</>
              : 'Aucun marqueur posé pour l’instant'}
          </span>
          <div className="geo-map-modal-actions">
            <button type="button" className="button secondary" onClick={onClose}>
              <Compass size={16} /> Retourner explorer (360°)
            </button>
            {!locked && (
              <button
                type="button"
                className="button primary geo-modal-validate-btn"
                disabled={!pin || reconnecting}
                onClick={onValidate}
              >
                <CheckCircle2 size={18} /> Valider ma position
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  )
}

const REVEAL_OTHER_COLORS = ['#38bdf8', '#f43f5e', '#c084fc', '#fb923c', '#2dd4bf', '#f472b6', '#a3e635', '#60a5fa']

function escapeBadgeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))
}

function makeTargetRevealIcon(placeName) {
  const safeName = escapeBadgeHtml(placeName || 'Lieu exact')
  return L.divIcon({
    className: 'geo-leaflet-icon is-target-reveal',
    html: `
      <div class="geo-rmarker is-target">
        <div class="geo-rcallout is-target">
          <span class="geo-rcallout-tag">🏁 Lieu exact</span>
          <strong>${safeName}</strong>
        </div>
        <span class="geo-rpin-target">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
        </span>
      </div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  })
}

function makePlayerRevealIcon({ rank, name, avatar, points, distanceLabel, color, isSelf, isFocused, isDimmed }) {
  const safeName = escapeBadgeHtml(name || 'Joueur')
  const safeAvatar = escapeBadgeHtml(avatar || '📍')
  const safePts = escapeBadgeHtml(`+${num.format(points ?? 0)} pts`)
  const safeDist = escapeBadgeHtml(distanceLabel || '—')
  const cls = 'geo-rmarker' + (isSelf ? ' is-self' : '') + (isFocused ? ' is-focused' : '') + (isDimmed ? ' is-dimmed' : '')
  return L.divIcon({
    className: 'geo-leaflet-icon is-player-reveal',
    html: `
      <div class="${cls}" style="--p-color:${color}">
        <div class="geo-rcallout">
          <div class="geo-rcallout-top">
            <span class="geo-rcallout-rank">#${rank}</span>
            <span class="geo-rcallout-name">${safeAvatar} ${safeName}${isSelf ? ' <em>(toi)</em>' : ''}</span>
          </div>
          <div class="geo-rcallout-stats">
            <b>${safePts}</b>
            <span>· ${safeDist}</span>
          </div>
        </div>
        <span class="geo-rpin-needle">
          <svg viewBox="0 0 32 40" width="32" height="40" aria-hidden="true">
            <path d="M16 2C9.4 2 4 7.4 4 14c0 8.6 12 23 12 23s12-14.4 12-23c0-6.6-5.4-12-12-12z" fill="${color}" stroke="#090b10" stroke-width="3"/>
            <path d="M16 4C10.5 4 6 8.5 6 14c0 7.2 10 19.8 10 19.8S26 21.2 26 14c0-5.5-4.5-10-10-10z" fill="none" stroke="#ffffff" stroke-width="1.5"/>
            <circle cx="16" cy="14" r="4.5" fill="#090b10"/>
            <circle cx="16" cy="14" r="2.4" fill="#ffffff"/>
          </svg>
        </span>
      </div>`,
    iconSize: [32, 40],
    iconAnchor: [16, 37],
  })
}

function GeoRevealMap({ location, entries, focusedId, onSelectPlayer }) {
  const hostRef = useRef(null)
  const mapRef = useRef(null)
  const tileGroupRef = useRef(null)
  const overlayGroupRef = useRef(null)
  const [mapStyle, setMapStyle] = useState('dark')

  function selectStyle(nextId) {
    setMapStyle(nextId)
  }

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
    applyTileStyle(map, mapStyle, tileGroupRef)
    overlayGroupRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }))
    ro.observe(el)

    return () => {
      ro.disconnect()
      tileGroupRef.current = null
      overlayGroupRef.current = null
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.id, location?.lat, location?.lng])

  useEffect(() => {
    if (mapRef.current) applyTileStyle(mapRef.current, mapStyle, tileGroupRef)
  }, [mapStyle])

  // Dessine les lignes et marqueurs colorés de chaque joueur
  useEffect(() => {
    const map = mapRef.current
    const group = overlayGroupRef.current
    if (!map || !group || !location) return
    group.clearLayers()

    L.marker([location.lat, location.lng], {
      icon: makeTargetRevealIcon(location.name),
      zIndexOffset: 700,
    }).addTo(group)

    for (const entry of entries) {
      if (!entry.guess) continue
      const pt = [entry.guess.lat, entry.guess.lng]
      const isFocused = focusedId === entry.id
      const isDimmed = Boolean(focusedId && !isFocused)

      // Halo lumineux + contour sombre + ligne vive à la couleur unique du joueur
      L.polyline([pt, [location.lat, location.lng]], {
        color: entry.color,
        weight: isFocused || entry.isSelf ? 11 : 8.5,
        opacity: isDimmed ? 0.06 : 0.24,
      }).addTo(group)

      L.polyline([pt, [location.lat, location.lng]], {
        color: '#05070b',
        weight: isFocused || entry.isSelf ? 6.5 : 5.5,
        opacity: isDimmed ? 0.2 : 0.85,
      }).addTo(group)

      L.polyline([pt, [location.lat, location.lng]], {
        color: entry.color,
        weight: isFocused || entry.isSelf ? 4 : 3.4,
        opacity: isDimmed ? 0.34 : 1,
      }).addTo(group)

      const marker = L.marker(pt, {
        icon: makePlayerRevealIcon({
          rank: entry.rank,
          name: entry.name,
          avatar: entry.avatar,
          points: entry.points,
          distanceLabel: formatGeoDistance(entry.distanceKm),
          color: entry.color,
          isSelf: entry.isSelf,
          isFocused,
          isDimmed,
        }),
        zIndexOffset: isFocused ? 950 : entry.isSelf ? 600 : Math.max(100, 500 - entry.rank * 20),
      }).addTo(group)

      marker.on('click', () => {
        onSelectPlayer?.(focusedId === entry.id ? null : entry.id)
      })
    }
  }, [location, entries, focusedId, onSelectPlayer])

  // Cadrage automatique (vue globale ou zoom sur un joueur sélectionné)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !location) return
    const targetPt = [location.lat, location.lng]
    if (focusedId) {
      const targetEntry = entries.find((e) => e.id === focusedId && e.guess)
      if (targetEntry) {
        map.flyToBounds([targetPt, [targetEntry.guess.lat, targetEntry.guess.lng]], {
          paddingTopLeft: [90, 110],
          paddingBottomRight: [90, 140],
          maxZoom: 13,
          duration: 0.4,
        })
        return
      }
    }
    const bounds = [targetPt, ...entries.filter((e) => e.guess).map((e) => [e.guess.lat, e.guess.lng])]
    if (bounds.length > 1) {
      map.fitBounds(bounds, {
        paddingTopLeft: [85, 105],
        paddingBottomRight: [85, 145],
        maxZoom: 13,
      })
    } else {
      map.setView(targetPt, 11)
    }
  }, [location, entries, focusedId])

  return (
    <>
      <div ref={hostRef} className="geo-reveal-map" aria-label="Carte des résultats de la manche" />
      <div className="geo-reveal-map-tools">
        {focusedId && (
          <button type="button" className="geo-style-pill is-active" onClick={() => onSelectPlayer?.(null)}>
            🔍 Voir tous les joueurs
          </button>
        )}
        <div className="geo-style-pills" role="group" aria-label="Style de carte">
          {GEO_MAP_STYLES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={'geo-style-pill' + (mapStyle === item.id ? ' is-active' : '')}
              aria-pressed={mapStyle === item.id}
              onClick={() => selectStyle(item.id)}
            >
              <i style={{ background: item.swatch }} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  )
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
    applyTileStyle(map, 'dark', null)
    const palette = ['#facc15', ...REVEAL_OTHER_COLORS]
    const bounds = []

    for (const item of history) {
      const roundColor = palette[item.index % palette.length]
      const target = [item.location.lat, item.location.lng]
      bounds.push(target)
      L.marker(target, { icon: makePinIcon('target'), zIndexOffset: 300 })
        .bindTooltip(`#${item.index + 1} · ${item.location.name}`, { direction: 'top', offset: [0, -14] })
        .addTo(map)
      if (item.self?.guess) {
        const guess = [item.self.guess.lat, item.self.guess.lng]
        bounds.push(guess)
        L.polyline([guess, target], { color: roundColor, weight: 8, opacity: 0.22 }).addTo(map)
        L.polyline([guess, target], { color: '#05070b', weight: 5, opacity: 0.85 }).addTo(map)
        L.polyline([guess, target], { color: roundColor, weight: 3.2, opacity: 1 }).addTo(map)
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
  return <RulesCard icon={Compass} title="Où suis-je ?" subtitle="Explore la rue à 360°, repère les indices et place ton marqueur au plus près de la vraie position.">
    <ul className="lobby-rules-list">
      <li><strong>{total} manches</strong><span>{geo.duration} secondes par lieu · max {num.format(total * geoMaxRoundPoints)} pts.</span></li>
      <li><strong>Carte</strong><span>{geo.map.label} · {geo.available} lieux disponibles.</span></li>
      <li><strong>Précision</strong><span>Jusqu’à {num.format(geoMaxRoundPoints)} pts par manche (5 000 pts à moins de 50 m).</span></li>
      <li><strong>Bonus de victoire</strong><span>+{geoWinBonus} pts pour le vainqueur au classement Où suis-je ?.</span></li>
    </ul>
  </RulesCard>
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
  const [mapOpen, setMapOpen] = useState(false)
  const [resetNonce, setResetNonce] = useState(0)
  const [playersOpen, setPlayersOpen] = useState(false)
  const [rerolling, setRerolling] = useState(false)
  const autoSentRef = useRef(-1)
  const viewStateRef = useRef(null)

  useEffect(() => {
    setPin(geo.personal?.draft ?? null)
    setMapOpen(false)
    setResetNonce(0)
    setRerolling(false)
    autoSentRef.current = -1
    viewStateRef.current = null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo.index, location?.id])

  // Raccourci clavier Espace ou M (hors champ texte) pour ouvrir/fermer la carte 2D.
  useEffect(() => {
    function onKey(event) {
      if (event.defaultPrevented) return
      const tag = event.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) return
      if (event.code === 'Space' || event.key === 'm' || event.key === 'M') {
        event.preventDefault()
        setMapOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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
    setMapOpen(false)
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

  return <main className={'geo-fullscreen' + (mapOpen ? ' is-map-open' : '')} aria-label="Où suis-je ?">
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
      <button
        type="button"
        className={'geo-open-map-btn' + (pin ? ' has-pin' : '')}
        onClick={() => setMapOpen(true)}
      >
        <span className="geo-open-map-icon"><MapPin size={20} aria-hidden="true" /></span>
        <span className="geo-open-map-copy">
          <strong>
            {geo.personal?.locked
              ? 'Voir mon point sur la carte 2D'
              : pin
                ? 'Modifier mon marqueur (Carte 2D)'
                : 'Placer mon marqueur (Carte 2D)'}
          </strong>
          <small>
            {geo.personal?.locked
              ? 'Ouvrir la carte en grand'
              : pin
                ? 'Point posé · clique pour ajuster ou valider'
                : `Ouvre la carte ${geo.map.id === 'fr' ? 'de France ' : ''}en grand sans conflit 3D`}
          </small>
        </span>
        <Maximize2 size={16} className="geo-open-map-expand" aria-hidden="true" />
      </button>
    </div>

    {mapOpen && (
      <GeoPinMapModal
        mapConfig={geo.map}
        pin={pin}
        locked={locked}
        seconds={seconds}
        onPick={pickPin}
        onValidate={submit}
        onClose={() => setMapOpen(false)}
        viewStateRef={viewStateRef}
        allowSearch={Boolean(geo.allowSearch)}
        reconnecting={reconnecting}
      />
    )}
  </main>
}

export function GeoGuessReveal({ state, action, reconnecting, error }) {
  const geo = state.geo
  const location = geo.location
  const personal = geo.personal
  const last = geo.index + 1 >= geo.total
  const isHost = state.selfId === state.hostId
  const [focusedId, setFocusedId] = useState(null)

  useEffect(() => {
    setFocusedId(null)
  }, [geo?.index, location?.id])

  const entries = useMemo(() => {
    const byId = new Map((state.players ?? []).map((player) => [player.id, player]))
    const sorted = [...(geo?.results ?? [])].sort(
      (a, b) => b.points - a.points || (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
    )
    let colorIdx = 0
    return sorted.map((item, idx) => {
      const player = byId.get(item.id)
      const isSelf = item.id === state.selfId
      const color = isSelf ? '#facc15' : REVEAL_OTHER_COLORS[colorIdx++ % REVEAL_OTHER_COLORS.length]
      return {
        ...item,
        rank: idx + 1,
        player,
        isSelf,
        color,
        name: player?.name ?? 'Joueur',
        avatar: player?.avatar ?? '📍',
      }
    })
  }, [geo?.results, state.players, state.selfId])

  if (!location) return null

  const pts = personal?.points ?? 0
  const pct = Math.max(0, Math.min(100, Math.round((pts / geoMaxRoundPoints) * 100)))

  return <main className="geo-reveal-screen">
    <div className="geo-reveal-map-stage">
      <GeoRevealMap
        location={location}
        entries={entries}
        focusedId={focusedId}
        onSelectPlayer={setFocusedId}
      />
      <div className="geo-reveal-top-badge">
        <span className="geo-hud-pill">Manche {geo.index + 1}/{geo.total}</span>
        <span className="geo-reveal-place"><Flag size={14} aria-hidden="true" /> <strong>{location.name}</strong>{location.country ? ` · ${location.country}` : ''}</span>
      </div>

      {/* Résumé personnel compact en haut à droite pour ne pas masquer le centre de la carte */}
      <div className="geo-reveal-score-float" role="status" aria-label="Ton résultat sur cette manche">
        <div className="geo-reveal-stat">
          <span className="geo-reveal-label">Ton résultat</span>
          <strong>{personal?.distanceKm == null ? 'Aucun pin posé' : `À ${formatGeoDistance(personal.distanceKm)}`}</strong>
          <small>{personal?.distanceKm != null && personal.distanceKm <= 0.05 ? 'Score parfait (moins de 50 m) !' : `${location.name}${location.region ? `, ${location.region}` : ''}`}</small>
        </div>

        <div className="geo-reveal-progress-block">
          <div className="geo-reveal-points-head">
            <span className="geo-reveal-points">+{num.format(pts)} <small>pts</small></span>
            <span className="geo-reveal-max">/ {num.format(geoMaxRoundPoints)}</span>
          </div>
          <div className="geo-score-track" role="progressbar" aria-valuenow={pts} aria-valuemin={0} aria-valuemax={geoMaxRoundPoints}>
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
    </div>

    <section className="geo-reveal-bar">
      <div className="geo-reveal-players" aria-label="Résultats de la manche (clique sur un joueur pour zoomer sur son point)">
        {entries.map((entry) => {
          if (!entry.player) return null
          const isFocused = focusedId === entry.id
          return (
            <button
              type="button"
              key={entry.id}
              style={{ '--p-color': entry.color }}
              className={
                'geo-reveal-pchip'
                + (entry.isSelf ? ' self' : '')
                + (isFocused ? ' is-focused' : '')
                + (!entry.guess ? ' is-no-guess' : '')
              }
              disabled={!entry.guess}
              title={entry.guess ? 'Cliquer pour centrer la carte sur ce point' : 'Aucun point posé'}
              onClick={() => entry.guess && setFocusedId((cur) => (cur === entry.id ? null : entry.id))}
            >
              <span className="geo-reveal-prank">#{entry.rank}</span>
              <PlayerAvatar player={entry.player} />
              <div className="geo-reveal-pmeta">
                <strong>
                  <PlayerName player={entry.player} plain />
                  {entry.isSelf && <em className="geo-self-tag">toi</em>}
                </strong>
                <small>{entry.distanceKm == null ? 'Aucun point' : `À ${formatGeoDistance(entry.distanceKm)}`}</small>
              </div>
              <div className="geo-reveal-pscore">
                <b>+{num.format(entry.points)}</b>
                <small>pts</small>
              </div>
            </button>
          )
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

