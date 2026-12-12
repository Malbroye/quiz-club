import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, Banknote, Building2, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock3,
  ExternalLink, HeartPulse, LocateFixed, MapPin, Maximize2, Minimize2, Minus, Pencil, Plus, Ruler, ShieldCheck,
  Skull, Swords, TimerReset, Trophy, Users,
} from 'lucide-react'
import {
  formatRent, formatRooms, formatSurface, rentBattleHp, rentDurationOptions, rentGuessRange,
  rentMaxPoints, rentPoolSize, rentRevealDuration, rentTotalOptions, rentWinBonus,
} from '../shared/rents.js'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import { ReadyControl } from './ready.jsx'
import { SeenPill } from './account.jsx'
import { assetUrl } from './app-env.js'
import { RulesCard } from './lobby-rules.jsx'
import './rent-guess.css'

const rate = new Intl.NumberFormat('fr-FR')

function mediaSrc(file) {
  if (!file) return ''
  if (/^https?:\/\//i.test(file)) return file
  const served = file.startsWith('quiz-assets/') ? file : 'media/' + file
  // Les photos d'annonces ne sont pas dans media-optimized : on garde l'original.
  if (served.startsWith('media/rents/')) return assetUrl(served)
  if (served.startsWith('media/')) return assetUrl('media-optimized/' + served.slice('media/'.length))
  return assetUrl(served)
}

function mapEmbed({ latitude, longitude }, zoom = 16) {
  return `https://maps.google.com/maps?q=${latitude},${longitude}&z=${zoom}&hl=fr&output=embed`
}

function mapLink({ latitude, longitude }) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
}

function percent(value) {
  if (value == null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 }).format(value)
}

function useRentClock(deadline, openedAt, clockOffset) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(interval)
  }, [deadline])
  const remaining = Math.max(0, deadline - now - (clockOffset?.current ?? 0))
  const total = Math.max(1, deadline - openedAt)
  return { seconds: Math.ceil(remaining / 1000), ratio: Math.min(1, remaining / total), remaining }
}

function rentVerdict(error, items = false) {
  if (error == null) return { tone: 'timeout', label: 'Pas de réponse', icon: Clock3 }
  if (error === 0) return { tone: 'perfect', label: items ? 'Prix exact !' : 'Loyer exact !', icon: Check }
  if (error <= 0.05) return { tone: 'perfect', label: items ? 'Prix quasi exact !' : 'Loyer quasi exact !', icon: Check }
  if (error <= 0.10) return { tone: 'correct', label: 'Très proche !', icon: Check }
  if (error <= 0.25) return { tone: 'close', label: 'Pas mal du tout', icon: Building2 }
  return { tone: 'wrong', label: items ? 'À côté du prix' : 'À côté du loyer', icon: Banknote }
}

function healthLevel(percentValue) {
  if (percentValue > 55) return 'high'
  if (percentValue > 22) return 'mid'
  return 'low'
}

function RentGallery({ listing, caption, items = false }) {
  const photos = listing.photos ?? []
  const [index, setIndex] = useState(0)
  const [fit, setFit] = useState('cover')
  const photo = photos[index]
  useEffect(() => {
    setIndex(0)
    setFit('cover')
  }, [listing.id])
  if (!photo) return <div className="media-unavailable">Photo indisponible.</div>
  function move(step) {
    setIndex((current) => (current + step + photos.length) % photos.length)
  }
  return <div className="rent-gallery">
    <div className="rent-gallery-main" data-fit={fit}>
      <img key={photo} src={mediaSrc(photo)} alt={items ? `Photo de ${listing.title || 'l’objet'}` : 'Photo du logement à louer'} />
      <button
        type="button"
        className="rent-gallery-fit"
        onClick={() => setFit((current) => (current === 'contain' ? 'cover' : 'contain'))}
        aria-label={fit === 'contain' ? 'Zoomer / remplir le cadre' : 'Dézoomer / voir l’image entière'}
        title={fit === 'contain' ? 'Remplir le cadre' : 'Voir l’image entière'}
      >
        {fit === 'contain' ? <Maximize2 size={15} /> : <Minimize2 size={15} />}
        <span>{fit === 'contain' ? 'Zoomer' : 'Dézoomer'}</span>
      </button>
      {photos.length > 1 && <>
        <button type="button" className="rent-gallery-arrow prev" onClick={() => move(-1)} aria-label="Photo précédente"><ChevronLeft size={20} /></button>
        <button type="button" className="rent-gallery-arrow next" onClick={() => move(1)} aria-label="Photo suivante"><ChevronRight size={20} /></button>
        <div className="rent-gallery-thumbs" role="group" aria-label="Miniatures des photos">
          {photos.map((item, itemIndex) => <button key={item} type="button" className={itemIndex === index ? 'active' : ''} onClick={() => setIndex(itemIndex)} aria-label={`Voir la photo ${itemIndex + 1}`}>
            <img src={mediaSrc(item)} alt="" loading="lazy" />
          </button>)}
        </div>
        <span className="rent-gallery-count">{index + 1} / {photos.length}</span>
      </>}
    </div>
    {caption && <p className="rent-media-caption">{caption}</p>}
  </div>
}

const tileSize = 256
const mapMinZoom = 4.6
const mapMaxZoom = 18

function lngToWorldX(lng, zoom) {
  return ((lng + 180) / 360) * tileSize * (2 ** zoom)
}

function latToWorldY(lat, zoom) {
  const clamped = Math.max(-85, Math.min(85, lat))
  const rad = (clamped * Math.PI) / 180
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * tileSize * (2 ** zoom)
}

function worldXToLng(x, zoom) {
  return (x / (tileSize * (2 ** zoom))) * 360 - 180
}

function worldYToLat(y, zoom) {
  const n = Math.PI - (2 * Math.PI * y) / (tileSize * (2 ** zoom))
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))
}

function initialMapCamera(listing, revealed) {
  const lat = Number(listing?.latitude) || 46.6
  const lng = Number(listing?.longitude) || 2.4
  if (revealed) return { lat, lng, zoom: 15.5 }
  if (listing?.market === 'fr') {
    // Dézoomé sur la France au départ, légèrement orienté vers le bien.
    return { lat: lat * 0.28 + 46.7 * 0.72, lng: lng * 0.28 + 2.35 * 0.72, zoom: 5.4 }
  }
  return { lat, lng, zoom: 5.5 }
}

function zoomLevelLabel(zoom) {
  if (zoom < 7.5) return 'Vue France · Molette pour zoomer'
  if (zoom < 10.5) return 'Vue région'
  if (zoom < 13.5) return 'Vue ville'
  if (zoom < 15.5) return 'Vue quartier'
  return 'Vue rue'
}

function RentMap({ listing, revealed }) {
  // Pas de carte pour les objets du Juste Prix.
  if (listing?.market === 'items') return null
  const lat = Number(listing?.latitude) || 46.6
  const lng = Number(listing?.longitude) || 2.4
  const frameRef = useRef(null)
  const dragRef = useRef(null)
  const [size, setSize] = useState({ w: 560, h: 400 })
  const [cam, setCam] = useState(() => initialMapCamera(listing, revealed))
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    setCam(initialMapCamera(listing, revealed))
  }, [listing?.id, revealed, lat, lng])

  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) setSize({ w: rect.width, h: rect.height })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Zoom direct à la molette au survol de la carte (sans Ctrl).
  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    function onWheel(event) {
      event.preventDefault()
      const rect = el.getBoundingClientRect()
      const mx = event.clientX - rect.left - rect.width / 2
      const my = event.clientY - rect.top - rect.height / 2
      const delta = -Math.sign(event.deltaY) * 0.8
      if (!delta) return
      setCam((current) => {
        const nextZoom = Math.max(mapMinZoom, Math.min(mapMaxZoom, current.zoom + delta))
        if (nextZoom === current.zoom) return current
        const cx = lngToWorldX(current.lng, current.zoom)
        const cy = latToWorldY(current.lat, current.zoom)
        const cursorLng = worldXToLng(cx + mx, current.zoom)
        const cursorLat = worldYToLat(cy + my, current.zoom)
        const nextCx = lngToWorldX(cursorLng, nextZoom) - mx
        const nextCy = latToWorldY(cursorLat, nextZoom) - my
        return {
          lat: Math.max(-80, Math.min(80, worldYToLat(nextCy, nextZoom))),
          lng: worldXToLng(nextCx, nextZoom),
          zoom: nextZoom,
        }
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  function zoomBy(step) {
    setCam((current) => ({
      ...current,
      zoom: Math.max(mapMinZoom, Math.min(mapMaxZoom, current.zoom + step)),
    }))
  }

  function recenter() {
    setCam((current) => {
      const targetZoom = current.zoom < 12 ? 14.2 : initialMapCamera(listing, false).zoom
      const base = targetZoom < 8 ? initialMapCamera(listing, false) : { lat, lng, zoom: targetZoom }
      return base
    })
  }

  function onPointerDown(event) {
    if (event.button !== 0 || event.target.closest('button')) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { x: event.clientX, y: event.clientY, cam }
    setDragging(true)
  }

  function onPointerMove(event) {
    const start = dragRef.current
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    const cx = lngToWorldX(start.cam.lng, start.cam.zoom) - dx
    const cy = latToWorldY(start.cam.lat, start.cam.zoom) - dy
    setCam({
      lat: Math.max(-80, Math.min(80, worldYToLat(cy, start.cam.zoom))),
      lng: worldXToLng(cx, start.cam.zoom),
      zoom: start.cam.zoom,
    })
  }

  function onPointerUp(event) {
    if (!dragRef.current) return
    dragRef.current = null
    setDragging(false)
    try { event.currentTarget.releasePointerCapture(event.pointerId) } catch { /* ignore */ }
  }

  const z = Math.max(4, Math.min(18, Math.round(cam.zoom)))
  const scale = 2 ** (cam.zoom - z)
  const n = 2 ** z
  const centerX = lngToWorldX(cam.lng, z)
  const centerY = latToWorldY(cam.lat, z)
  const halfW = size.w / (2 * scale)
  const halfH = size.h / (2 * scale)
  const minTx = Math.floor((centerX - halfW) / tileSize)
  const maxTx = Math.floor((centerX + halfW) / tileSize)
  const minTy = Math.max(0, Math.floor((centerY - halfH) / tileSize))
  const maxTy = Math.min(n - 1, Math.floor((centerY + halfH) / tileSize))

  const tiles = []
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const wrappedX = ((tx % n) + n) % n
      const left = size.w / 2 + (tx * tileSize - centerX) * scale
      const top = size.h / 2 + (ty * tileSize - centerY) * scale
      tiles.push({
        key: `${z}-${tx}-${ty}`,
        src: `https://tile.openstreetmap.org/${z}/${wrappedX}/${ty}.png`,
        left,
        top,
        dim: Math.ceil(tileSize * scale) + 1,
      })
    }
  }

  const pinX = size.w / 2 + (lngToWorldX(lng, z) - centerX) * scale
  const pinY = size.h / 2 + (latToWorldY(lat, z) - centerY) * scale

  return <div className="rent-map">
    <div
      ref={frameRef}
      className={'rent-map-frame rent-slippy-map' + (dragging ? ' is-dragging' : '')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => zoomBy(1.4)}
      role="application"
      aria-label="Carte interactive du logement (molette pour zoomer, glisser pour déplacer)"
    >
      <div className="rent-map-tiles" aria-hidden="true">
        {tiles.map((tile) => <img
          key={tile.key}
          src={tile.src}
          alt=""
          draggable={false}
          decoding="async"
          style={{ left: `${tile.left}px`, top: `${tile.top}px`, width: `${tile.dim}px`, height: `${tile.dim}px` }}
        />)}
      </div>

      <div className="rent-map-pin" style={{ left: `${pinX}px`, top: `${pinY}px` }} aria-hidden="true">
        <span className="rent-map-pin-pulse" />
        <span className="rent-map-pin-dot" />
      </div>

      <span className="rent-map-badge" aria-hidden="true">{zoomLevelLabel(cam.zoom)}</span>

      <div className="rent-map-controls" role="group" aria-label="Contrôles de la carte">
        <button type="button" onClick={() => zoomBy(1.2)} aria-label="Zoomer" title="Zoomer"><Plus size={15} /></button>
        <button type="button" onClick={() => zoomBy(-1.2)} aria-label="Dézoomer" title="Dézoomer"><Minus size={15} /></button>
        <button type="button" onClick={recenter} aria-label="Recentrer sur le logement" title={cam.zoom < 12 ? 'Zoomer sur le bien' : 'Vue France'}><LocateFixed size={15} /></button>
      </div>
    </div>
    <a className="rent-map-link" href={mapLink(listing)} target="_blank" rel="noreferrer">
      <MapPin size={14} /> Ouvrir dans Google Maps <ExternalLink size={12} />
    </a>
  </div>
}

function locationLabel(listing) {
  const parts = []
  const departmentIsCity = listing.department && listing.department === listing.city
  const cityCode = listing.postcode || (departmentIsCity ? listing.departmentCode : null)
  if (listing.city) parts.push(`${listing.city}${cityCode ? ` (${cityCode})` : ''}`)
  if (listing.department && !departmentIsCity) parts.push(`${listing.department}${listing.departmentCode ? ` (${listing.departmentCode})` : ''}`)
  if (listing.region) parts.push(listing.region)
  if (!parts.length && listing.country) parts.push(listing.country)
  return parts.join(' · ')
}

function RentFacts({ listing }) {
  // Juste Prix : un objet ou un véhicule, pas d'adresse ni de surface.
  if (listing.name) {
    return <ul className="rent-facts">
      <li><Banknote size={17} aria-hidden="true" /><span><strong>{listing.name}</strong></span></li>
    </ul>
  }
  const place = locationLabel(listing)
  return <ul className="rent-facts">
    <li><Building2 size={17} aria-hidden="true" /><span><strong>{formatRooms(listing.rooms)}</strong></span></li>
    <li><Ruler size={17} aria-hidden="true" /><span><strong>{formatSurface(listing.surface, listing.market)}</strong></span></li>
    <li><MapPin size={17} aria-hidden="true" /><span>{place ? <>Localisation : <strong>{place}</strong></> : 'Localisation sur la carte'}</span></li>
  </ul>
}

function RentMiniRanking({ ranking, selfId }) {
  if (!ranking?.length) return null
  return <section className="panel rent-rank" aria-labelledby="rent-rank-title">
    <h2 id="rent-rank-title"><Trophy size={18} aria-hidden="true" /> Classement</h2>
    <ol>
      {ranking.map((player) => <li key={player.id} className={player.id === selfId ? 'self' : ''}>
        <span className="rent-rank-place">{player.place}</span>
        <PlayerAvatar player={player} />
        <strong><PlayerName player={player} plain />{player.id === selfId && <small> (toi)</small>}</strong>
        <span>{rate.format(player.score)} <small>pts</small></span>
      </li>)}
    </ol>
  </section>
}

function HealthBars({ rents, players, selfId, showDamage = false }) {
  const byId = new Map(players.map((player) => [player.id, player]))
  const results = new Map((rents.results ?? []).map((result) => [result.id, result]))
  return <section className="panel rent-health" aria-labelledby="rent-health-title">
    <div className="rent-health-head">
      <h2 id="rent-health-title"><HeartPulse size={18} aria-hidden="true" /> Barre de vie</h2>
      <span>{rents.alive} / {rents.standings.length} en vie</span>
    </div>
    <ol>
      {rents.standings.map((standing) => {
        const player = byId.get(standing.id)
        if (!player) return null
        const percentValue = Math.max(0, Math.min(100, (standing.hp / rents.hpMax) * 100))
        const result = results.get(standing.id)
        const winner = standing.id === rents.winnerId
        return <li key={standing.id} className={[
          standing.id === selfId ? 'self' : '',
          standing.eliminated ? 'out' : '',
          winner ? 'winner' : '',
        ].filter(Boolean).join(' ')}>
          <PlayerAvatar player={player} />
          <div className="rent-health-main">
            <div className="rent-health-label">
              <strong><PlayerName player={player} plain />{standing.wins > 0 && <span className="rent-health-wins" title={`${standing.wins} manche(s) gagnée(s)`}>★{standing.wins}</span>}</strong>
              <span>{standing.eliminated ? 'Éliminé' : `${standing.hp} / ${rents.hpMax} PV`}</span>
            </div>
            <span className="rent-health-track"><i style={{ width: percentValue + '%' }} data-level={healthLevel(percentValue)} /></span>
            {showDamage && result && !standing.eliminated && <span className="rent-health-damage" data-safe={winner || result.damage === 0}>
              {winner ? <><ShieldCheck size={12} /> Plus proche · protégé</> : result.damage > 0 ? `−${result.damage} PV` : 'Aucun dégât'}
            </span>}
            {showDamage && standing.eliminated && <span className="rent-health-damage" data-safe={false}><Skull size={12} /> Éliminé</span>}
          </div>
        </li>
      })}
    </ol>
  </section>
}

function RentAnswersTable({ rents, players, selfId }) {
  const byId = new Map(players.map((player) => [player.id, player]))
  const items = rents.market?.id === 'items'
  const rows = (rents.results ?? []).map((result) => {
    const player = byId.get(result.id)
    return player ? { ...result, player } : null
  }).filter(Boolean).sort((a, b) => (a.error ?? Infinity) - (b.error ?? Infinity))
  return <section className="panel rent-answers-panel">
    <div className="section-head"><h2 className="display">Toutes les réponses</h2><span>{rows.length} joueur{rows.length > 1 ? 's' : ''}</span></div>
    <div className="rent-answers-scroll">
      <table className="rent-answers">
        <thead>
          <tr>
            <th>#</th>
            <th>Joueur</th>
            <th>Réponse</th>
            <th>Écart</th>
            {items && <th>Propositions</th>}
            <th>{rents.battle ? 'PV' : 'Points'}</th>
          </tr>
        </thead>
        <tbody>{rows.map((result, index) => <tr key={result.id} className={[
          result.id === selfId ? 'self' : '',
          result.id === rents.winnerId ? 'winner' : '',
          result.eliminated ? 'out' : '',
        ].filter(Boolean).join(' ')}>
          <td className="rent-answers-rank">{index + 1}</td>
          <td><span className="rent-answers-player"><PlayerAvatar player={result.player} /><span><PlayerName player={result.player} plain />{result.id === selfId && <small> (toi)</small>}{result.id === rents.winnerId && <span className="rent-health-wins" title="Le plus proche"><ShieldCheck size={12} /></span>}</span></span></td>
          <td className="rent-answers-value">{result.guess == null ? '—' : formatRent(result.guess, rents.market.id)}</td>
          <td className="rent-answers-gap">{result.error == null ? '—' : percent(result.error)}</td>
          {items && <td className="rent-answers-probes">{(result.probes ?? 0) === 0 ? 'Direct (0)' : `${result.probes}×`}</td>}
          <td className="rent-answers-score">{rents.battle
            ? (result.eliminated ? 'Éliminé' : result.id === rents.winnerId ? 'Protégé' : result.damage > 0 ? `−${result.damage} PV` : '0 PV')
            : `${result.points ? '+' : ''}${rate.format(result.points)} pts`}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>
}

export function RentGuessIntro({ state }) {
  const rents = state.rents
  const total = Math.min(rents.total, rents.available)
  const items = rents.market?.id === 'items'
  return <RulesCard icon={rents.battle ? Swords : Banknote} title={rents.battle ? 'Battle des loyers' : items ? 'Le Juste Prix' : 'Devine le Loyer'} subtitle={items
    ? 'Une photo, un objet ou un véhicule : écris ton prix, le jeu te répond « c’est plus » ou « c’est moins », affine, puis valide.'
    : 'Des photos, une localisation et une seule question : combien coûte ce logement par mois ?'}>
    <ul className="lobby-rules-list">
      <li><strong>{total} manches</strong><span>{rents.duration} secondes par estimation.</span></li>
      {rents.battle
        ? <li><strong>Battle royale</strong><span>{rents.hpMax} PV. Le plus proche ne perd rien, les autres perdent leur écart en PV ({rents.maxDamage} max par manche).</span></li>
        : <li><strong>Précision + rapidité</strong><span>Jusqu’à {rentMaxPoints + 200} points : l’écart au prix réel compte le plus.</span></li>}
      <li><strong>Bonus de victoire</strong><span>+{rentWinBonus} points pour le gagnant, ajoutés au classement {items ? 'Juste Prix' : 'Loyers'}.</span></li>
      <li><strong>{rents.available} article{rents.available > 1 ? 's' : ''}</strong><span>{rents.market.label} · {items ? 'photos libres et prix indicatifs' : 'photos et carte Google Maps'}.</span></li>
    </ul>
    <p className="field-note">{items
      ? 'Prix indicatifs du marché français (2025-2026). La source de chaque photo est indiquée à la correction.'
      : 'Annonces importées avec Scrapling depuis les données publiques de rentguessr (SeLoger). Les loyers affichés sont ceux des annonces d’origine.'}</p>
  </RulesCard>
}

export function RentGuessSetup({ total, setTotal, duration, setDuration, available, markets = [], market, setMarket, battle, setBattle }) {
  function changeMarket(id) {
    const count = rentPoolSize(id)
    setMarket(id)
    if (count && total > count) setTotal([...rentTotalOptions].reverse().find((option) => option <= count) ?? 3)
  }
  return <div className="creator-fields">
    <div className="creator-field">
      <span className="creator-label">Mode de jeu</span>
      <div className="creator-pair">
        <button type="button" className="creator-choice" aria-pressed={!battle} onClick={() => setBattle(false)}>
          <Trophy size={16} />
          <span><strong>Classique</strong><small>Points de précision</small></span>
        </button>
        <button type="button" className="creator-choice" aria-pressed={battle} onClick={() => setBattle(true)}>
          <Swords size={16} />
          <span><strong>Battle</strong><small>{rentBattleHp} PV · survivant</small></span>
        </button>
      </div>
    </div>

    <div className="creator-inline-grid">
      <div className="creator-field">
        <span className="creator-label">Manches</span>
        <div className="creator-pills">
          {rentTotalOptions.map((count) => <button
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
          {rentDurationOptions.map((seconds) => <button
            key={seconds}
            type="button"
            className="creator-pill"
            aria-pressed={duration === seconds}
            onClick={() => setDuration(seconds)}
          >{seconds} s</button>)}
        </div>
      </div>
    </div>

    {markets.length > 1 && <div className="creator-field">
      <span className="creator-label">Marché</span>
      <div className="creator-pills">
        {markets.map((item) => <button
          key={item.id}
          type="button"
          className="creator-pill"
          aria-pressed={market === item.id}
          onClick={() => changeMarket(item.id)}
        >{item.label}</button>)}
      </div>
    </div>}

    {available === 0 && <p className="error-text" role="alert">Aucune annonce importée. Lance <code>npm run rents:scrape</code> puis recharge la page.</p>}
  </div>
}

function parsePriceInput(text) {
  const normalized = String(text ?? '').trim().replace(/\s+/g, '').replace(',', '.')
  if (!normalized || !/^\d+(?:\.\d{0,2})?$/.test(normalized)) return NaN
  const value = Number(normalized)
  return Number.isFinite(value) && value >= 0 && value <= 9_999_999 ? Math.round(value * 100) / 100 : NaN
}

function JustePrixDock({ rents, action, locked, reconnecting, guess, setGuess }) {
  const attempts = rents.personal?.attempts ?? []
  const [popup, setPopup] = useState(null)
  const [rawInput, setRawInput] = useState(() => (guess ? String(guess) : ''))
  const seenCount = useRef(attempts.length)
  useEffect(() => {
    setRawInput(guess ? String(guess) : '')
  }, [rents.index])
  useEffect(() => {
    if (attempts.length > seenCount.current) {
      const last = attempts[attempts.length - 1]
      setPopup({ ...last, key: attempts.length })
      seenCount.current = attempts.length
      const timer = setTimeout(() => setPopup(null), 2000)
      return () => clearTimeout(timer)
    }
    seenCount.current = attempts.length
    return undefined
  }, [attempts.length])
  const handleInput = (event) => {
    const cleaned = event.target.value.replace(/[^\d.,]/g, '')
    setRawInput(cleaned)
    const parsed = parsePriceInput(cleaned)
    if (Number.isFinite(parsed)) setGuess(parsed)
  }
  const propose = () => {
    if (locked || reconnecting) return
    const value = parsePriceInput(rawInput)
    if (!Number.isFinite(value)) return
    action({ type: 'rent-guess', round: rents.index, value })
  }
  const validate = () => {
    if (locked || reconnecting) return
    const value = parsePriceInput(rawInput)
    if (!Number.isFinite(value)) return
    action({ type: 'rent-answer', round: rents.index, value })
  }
  const hintText = (hint) => hint === 'exact' ? 'EXACT !' : hint === 'plus' ? 'C’EST PLUS !' : 'C’EST MOINS !'
  return <div className="rent-dock juste-prix-dock">
    {popup && <div key={popup.key} className={'juste-prix-popup ' + popup.hint} role="status" aria-live="assertive">
      <strong>{hintText(popup.hint)}</strong>
      <small>{formatRent(popup.value, rents.market.id)}</small>
    </div>}
    <div className="juste-prix-row">
      <label className="juste-prix-field">
        <span>Ton prix</span>
        <div className="juste-prix-input">
          <input
            type="text"
            inputMode="decimal"
            placeholder="0,00"
            value={rawInput}
            disabled={locked || reconnecting}
            onChange={handleInput}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); validate() } }}
          />
          <span>€</span>
        </div>
      </label>
      <button type="button" className="button secondary" onClick={propose} disabled={locked || reconnecting}>Proposer (−15 %)</button>
      <button type="button" className="button primary" onClick={validate} disabled={locked || reconnecting}>{attempts.length === 0 ? 'Valider directement' : 'Valider ce prix'}</button>
    </div>
    {attempts.length > 0 && <ol className="juste-prix-attempts" aria-label="Tes propositions">
      {attempts.slice(-6).map((attempt, index) => <li key={index} className={attempt.hint}>
        <span>{formatRent(attempt.value, rents.market.id)}</span>
        <strong>{attempt.hint === 'exact' ? 'Exact' : attempt.hint === 'plus' ? 'Plus' : 'Moins'}</strong>
      </li>)}
      <li className="count">{attempts.length} proposition{attempts.length > 1 ? 's' : ''}</li>
    </ol>}
    <p className="field-note">{locked
      ? 'Prix validé, on attend les autres joueurs…'
      : 'Valide directement pour 100 % des points, ou utilise « Proposer » pour savoir si c’est plus ou moins (−15 % de points par proposition).'}</p>
  </div>
}

export function RentGuessRound({ state, action, clockOffset, reconnecting, error, seenQuestions, markQuestionSeen }) {
  const rents = state.rents
  const listing = rents.listing
  const items = rents.market?.id === 'items'
  const range = rentGuessRange(rents.market.id, listing)
  // Le Juste Prix utilise un curseur logarithmique sur une plage universelle :
  // aucune fourchette de prix n'est révélée, les petits prix restent précis.
  const logScale = range.log === true
  const LOG_STEPS = 10000
  const toSlider = (value) => logScale
    ? Math.round((Math.log1p(Math.max(0, value)) / Math.log1p(range.max)) * LOG_STEPS)
    : Math.min(range.max, Math.max(range.min, value))
  const fromSlider = (position) => {
    if (!logScale) return Number(position)
    const raw = Math.expm1((position / LOG_STEPS) * Math.log1p(range.max))
    // Centimes conservés pour les petits prix (baguette, croissant…), entiers au-delà.
    return raw < 100 ? Math.round(raw * 100) / 100 : Math.round(raw)
  }
  const [guess, setGuess] = useState(range.default)
  const [editing, setEditing] = useState(false)
  const [recentVote, setRecentVote] = useState('')
  const { seconds } = useRentClock(rents.deadline, rents.openedAt, clockOffset)
  const locked = rents.personal?.locked || seconds <= 0
  const eliminated = Boolean(rents.battle && rents.personal?.eliminated)
  const answered = rents.battle ? rents.alive : state.players.length
  const manualRef = useRef(null)
  const prevAnsweredRef = useRef(new Set())

  useEffect(() => {
    setGuess(range.default)
    setEditing(false)
    setRecentVote('')
    prevAnsweredRef.current = new Set()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rents.index])

  useEffect(() => {
    if (editing) manualRef.current?.select()
  }, [editing])

  const answeredIdsKey = (rents.answeredIds ?? []).join(',')
  useEffect(() => {
    const currentIds = rents.answeredIds ?? []
    const newlyVoted = currentIds.filter((id) => !prevAnsweredRef.current.has(id))
    prevAnsweredRef.current = new Set(currentIds)
    if (!newlyVoted.length) return
    const lastId = newlyVoted[newlyVoted.length - 1]
    const who = state.players.find((player) => player.id === lastId)
    if (!who) return
    setRecentVote(`${who.name} a voté`)
    const timer = setTimeout(() => setRecentVote(''), 2600)
    return () => clearTimeout(timer)
  }, [answeredIdsKey, rents.answeredIds, state.players])

  if (!listing) return null

  const sliderPercent = logScale
    ? Math.max(0, Math.min(100, (toSlider(guess) / LOG_STEPS) * 100))
    : Math.max(0, Math.min(100, ((Math.min(range.max, Math.max(range.min, guess)) - range.min) / Math.max(1, range.max - range.min)) * 100))
  const byId = new Map(state.players.map((player) => [player.id, player]))
  const answeredSet = new Set(rents.answeredIds ?? [])
  if (rents.personal?.locked && state.selfId) answeredSet.add(state.selfId)

  // Classement temps réel avec statut de vote en direct pour chaque joueur.
  const livePlayers = rents.battle
    ? (rents.standings ?? []).map((standing, index) => {
        const player = byId.get(standing.id)
        if (!player) return null
        return {
          ...player,
          place: index + 1,
          hp: standing.hp,
          eliminated: standing.eliminated,
          voted: answeredSet.has(standing.id),
        }
      }).filter(Boolean)
    : (state.ranking?.length ? state.ranking : state.players.map((player, index) => ({ ...player, place: index + 1 }))).map((player, index) => ({
        ...player,
        place: player.place ?? index + 1,
        voted: answeredSet.has(player.id),
      }))

  function submit(event) {
    event.preventDefault()
    if (locked || reconnecting || eliminated) return
    setEditing(false)
    action({ type: 'rent-answer', round: rents.index, value: guess })
  }

  function nudge(step) {
    setGuess((current) => Math.max(range.min, Math.min(range.max, Math.round((current + step) * 100) / 100)))
  }

  const nudgeBy = logScale
    ? Math.max(1, Math.round(guess * 0.1))
    : Math.max(range.step, Math.round((range.max - range.min) / 10 / (range.step || 1)) * (range.step || 1) || 1)
  const nudgeLabel = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(nudgeBy)

  return <main className="page-width-wide rent-page rent-round-page">
    <header className="rent-topbar">
      <div className="rent-title-row">
        <h1 className="display">{rents.battle ? 'Battle des loyers' : items ? 'Le Juste Prix' : 'Devine le Loyer'}</h1>
        <span className="rent-round-pill">
          Manche {rents.index + 1}/{rents.total} · {rents.market.label}{rents.battle ? ' · Battle' : ''}
        </span>
        <SeenPill id={listing?.id ? `${items ? 'price' : 'rent'}:${listing.id}` : null} seenQuestions={seenQuestions} markQuestionSeen={markQuestionSeen} />
      </div>
      <div className="rent-topbar-widgets">
        {recentVote && <span className="rent-vote-toast" role="status"><Check size={13} aria-hidden="true" /> {recentVote}</span>}
        <div className={'rent-timer-pill' + (seconds <= 5 ? ' urgent' : '')} role="timer" aria-label={seconds + ' secondes restantes'}>
          <Clock3 size={15} aria-hidden="true" />
          <strong>{seconds}s</strong>
        </div>
      </div>
    </header>

    <section className="rent-board-grid" aria-label="Photos, carte de France et classement en direct">
      <div className="rent-col-photos">
        <RentGallery listing={listing} items={items} />
        <div className="rent-photo-meta">
          <RentFacts listing={listing} />
          <p className="rent-media-caption">{items ? `Photo : ${listing.sourceName ?? 'Wikimedia Commons'} · Prix constaté` : `Annonce ${listing.sourceName ?? 'SeLoger'} · Loyer mensuel hors charges`}</p>
        </div>
      </div>

      {!items && <div className="rent-col-map">
        <RentMap listing={listing} revealed={false} />
      </div>}

      <aside className="rent-col-rank" aria-label="Classement en temps réel et votes">
        <div className="rent-live-panel">
          <div className="rent-live-panel-head">
            <h2><Trophy size={15} aria-hidden="true" /> Classement</h2>
            <span className="rent-live-counter">
              <Users size={12} aria-hidden="true" />
              <b>{rents.answered}</b>/{answered} ont voté
            </span>
          </div>
          <ol className="rent-live-list">
            {livePlayers.map((player) => {
              const pct = rents.battle ? Math.max(0, Math.min(100, (player.hp / rents.hpMax) * 100)) : 0
              return <li
                key={player.id}
                className={[
                  player.id === state.selfId ? 'self' : '',
                  player.voted ? 'is-voted' : '',
                  player.eliminated ? 'is-out' : '',
                ].filter(Boolean).join(' ')}
              >
                <span className={'rent-live-rank' + (player.place <= 3 ? ` rank-${player.place}` : '')}>#{player.place}</span>
                <PlayerAvatar player={player} />
                <div className="rent-live-info">
                  <strong><PlayerName player={player} plain /></strong>
                  {rents.battle
                    ? <div className="rent-live-hp">
                        <span className="rent-health-track"><i style={{ width: pct + '%' }} data-level={healthLevel(pct)} /></span>
                        <small>{player.eliminated ? 'KO' : `${player.hp} PV`}</small>
                      </div>
                    : <span className="rent-live-score">{rate.format(player.score ?? 0)} pts</span>}
                </div>
                <span className={'rent-vote-pill' + (player.eliminated ? ' is-out' : player.voted ? ' is-voted' : '')}>
                  {player.eliminated ? 'KO' : player.voted ? <><Check size={11} /> A voté</> : 'En cours…'}
                </span>
              </li>
            })}
          </ol>
        </div>
      </aside>
    </section>

    {error && <p className="error-text rent-round-error" role="alert">{error}</p>}

    {eliminated
      ? <div className="rent-dock rent-dock-eliminated" role="status">
          <Skull size={20} aria-hidden="true" />
          <div><strong>Tu es éliminé</strong><span>Les autres joueurs continuent. Tu peux suivre la manche en spectateur.</span></div>
        </div>
      : items
        ? <JustePrixDock rents={rents} action={action} locked={locked} reconnecting={reconnecting} guess={guess} setGuess={setGuess} />
        : <form className="rent-form rent-dock" onSubmit={submit}>
          <div className="rent-dock-readout">
            <span className="rent-dock-label" id="rent-guess-title">Estimation</span>
            {editing && !locked ? <div className="rent-inline-edit">
              <input
                ref={manualRef}
                id="rent-manual"
                type="number"
                inputMode="numeric"
                min={0}
                max={range.max}
                step={logScale ? 1 : 10}
                value={guess}
                disabled={locked || reconnecting}
                aria-label="Montant précis"
                onChange={(event) => setGuess(Math.max(0, Number(event.target.value)))}
                onBlur={() => setEditing(false)}
                onKeyDown={(event) => { if (event.key === 'Escape') setEditing(false) }}
              />
              <span>{rents.market.currency}</span>
            </div> : <button
              type="button"
              className="rent-value-btn"
              disabled={locked || reconnecting}
              onClick={() => setEditing(true)}
              title="Cliquer pour saisir un montant précis"
            >
              <strong>{formatRent(guess, rents.market.id)}</strong>
              {!locked && <Pencil size={13} aria-hidden="true" />}
            </button>}
          </div>

          <div className="rent-dock-gauge">
            <button type="button" className="rent-step" onClick={() => nudge(-nudgeBy)} disabled={locked || reconnecting} aria-label={'Baisser de ' + nudgeLabel}>−{nudgeLabel}</button>
            <div className="rent-slider-box">
              <div className="rent-slider-track">
                <span className="rent-slider-fill" style={{ width: `${sliderPercent}%` }} aria-hidden="true" />
                <input
                  className="rent-slider"
                  type="range"
                  min={logScale ? 0 : range.min}
                  max={logScale ? LOG_STEPS : range.max}
                  step={logScale ? 1 : range.step}
                  value={logScale ? toSlider(guess) : Math.min(range.max, Math.max(range.min, guess))}
                  disabled={locked || reconnecting}
                  aria-label={items ? 'Prix estimé' : 'Loyer estimé'}
                  onChange={(event) => setGuess(logScale ? fromSlider(Number(event.target.value)) : Number(event.target.value))}
                />
              </div>
              <div className="rent-slider-bounds" aria-hidden="true">
                <span>{formatRent(range.min, rents.market.id)}</span>
                <span className="rent-slider-tip">{rents.personal?.locked ? 'En attente des autres…' : 'Glisse ou clique sur le prix'}</span>
                <span>{formatRent(range.max, rents.market.id)}</span>
              </div>
            </div>
            <button type="button" className="rent-step" onClick={() => nudge(nudgeBy)} disabled={locked || reconnecting} aria-label={'Monter de ' + nudgeLabel}>+{nudgeLabel}</button>
          </div>

          <button className={'button primary rent-submit' + (rents.personal?.locked ? ' is-locked' : '')} type="submit" disabled={locked || reconnecting}>
            {rents.personal?.locked ? <><Check size={17} /> Validé</> : <><CheckCircle2 size={17} /> Valider</>}
          </button>
        </form>}
  </main>
}

export function RentGuessReveal({ state, action, reconnecting, error }) {
  const rents = state.rents
  const listing = rents.listing
  const personal = rents.personal
  const ranking = state.ranking ?? []
  const items = rents.market?.id === 'items'
  const last = rents.index + 1 >= rents.total || rents.battleOver
  const isHost = state.selfId === state.hostId
  const verdict = rentVerdict(personal?.error, items)
  const VerdictIcon = verdict.icon
  const winner = state.players.find((player) => player.id === rents.winnerId)
  if (!listing) return null

  return <main className="page-width-wide rent-page rent-reveal-page" data-verdict={verdict.tone}>
    <header className="rent-reveal-head">
      <span className="rent-verdict-icon">{rents.battle && rents.winnerId === state.selfId ? <ShieldCheck size={30} aria-hidden="true" /> : <VerdictIcon size={30} aria-hidden="true" />}</span>
      <div>
        <p className="eyebrow">Manche {rents.index + 1} / {rents.total} · {rents.market.label}{rents.battle && ' · Battle'}</p>
        <h1 className="display">{rents.battle && winner ? `${winner.name} est le plus proche !` : verdict.label}</h1>
      </div>
    </header>

    <div className="rent-layout">
      <section className="panel rent-main">
        <div className="rent-stage">
          <RentGallery listing={listing} items={items} />
          <RentMap listing={listing} revealed />
        </div>
        <div className="rent-listing-head">
          <RentFacts listing={listing} />
          <span className="rent-market-badge">{rents.market.currency}</span>
        </div>
        {items && listing.note && <p className="field-note">{listing.note}</p>}

        <section className="rent-answer-hero" aria-labelledby="rent-answer-title">
          <div className="rent-answer-real">
            <span className="eyebrow" id="rent-answer-title">{items ? 'Le vrai prix' : 'Le loyer réel'}</span>
            <strong>{formatRent(listing.rent, rents.market.id)}</strong>
            <span className="rent-answer-unit">{items ? '' : 'par mois'}</span>
          </div>
          <div className="rent-answer-you">
            <span className="eyebrow">Ta réponse</span>
            <strong>{personal?.guess == null ? '—' : formatRent(personal.guess, rents.market.id)}</strong>
            <span className="rent-answer-gap">{personal?.guess == null ? 'Aucune estimation' : `${percent(personal.error)} d’écart`}</span>
          </div>
          <div className="rent-answer-score" data-tone={rents.battle ? (rents.winnerId === state.selfId ? 'safe' : 'damage') : 'points'}>
            {rents.battle
              ? <>
                  <span className="eyebrow">{rents.winnerId === state.selfId ? 'Protégé' : 'Dégâts'}</span>
                  <strong>{rents.winnerId === state.selfId ? '0 PV' : `−${personal?.damage ?? 0} PV`}</strong>
                  <span>+{rate.format(personal?.points ?? 0)} pts · {personal?.hp ?? rents.hpMax} PV restants</span>
                </>
              : <>
                  <span className="eyebrow">Points</span>
                  <strong>+{rate.format(personal?.points ?? 0)} pts</strong>
                  <span>{rate.format(personal?.accuracyPoints ?? 0)} précision · {rate.format(personal?.speedPoints ?? 0)} rapidité</span>
                </>}
          </div>
        </section>

        <RentAnswersTable rents={rents} players={state.players} selfId={state.selfId} />

        {error && <p className="error-text" role="alert">{error}</p>}
      </section>

      <aside className="rent-side">
        {rents.battle
          ? <HealthBars rents={rents} players={state.players} selfId={state.selfId} showDamage />
          : <RentMiniRanking ranking={ranking} selfId={state.selfId} />}
      </aside>
    </div>

    {(state.ready || isHost) && <div className="rent-reveal-fab" role="region" aria-label="Passer à la manche suivante">
      {!state.local && state.ready && <ReadyControl
        key={state.ready.key}
        ready={state.ready}
        action={action}
        reconnecting={reconnecting}
        note={last ? 'classement dès que tout le monde est prêt' : 'manche suivante dès que tout le monde est prêt'}
      />}
      {isHost && <button
        type="button"
        className={`button ${state.local ? 'primary' : 'outlined'} rent-next-fab`}
        onClick={() => action({ type: 'next', round: rents.index })}
        disabled={reconnecting}
      >
        {last ? 'Voir le classement' : 'Suivant'} <ChevronRight size={19} />
      </button>}
    </div>}
  </main>
}

export function RentGuessResults({ state, action, leave, error }) {
  const rents = state.rents
  const players = new Map(state.players.map((player) => [player.id, player]))
  const battleRows = rents.battle
    ? rents.standings.map((standing, index) => {
        const player = players.get(standing.id)
        return player ? { ...standing, player, place: index + 1 } : null
      }).filter(Boolean)
    : null
  const ranking = state.ranking ?? []
  const first = battleRows?.length ? battleRows[0] : ranking[0]
  const winner = battleRows?.length ? first.player : first
  const mostPrecise = [...ranking].filter((player) => player.correctCount > 0).sort((a, b) => b.correctCount - a.correctCount || (a.bestError ?? Infinity) - (b.bestError ?? Infinity))[0]
  const self = ranking.find((player) => player.id === state.selfId)
  const items = rents.market?.id === 'items'
  return <main className="page-width game-page rent-page rent-final-page">
    <div className="game-heading">
      <p className="eyebrow">{items ? 'Le Juste Prix' : `Devine le Loyer · ${rents.market.label}`}{rents.battle && ' · Battle'}</p>
      <h1 className="display">{winner ? `${winner.name} ${rents.battle ? 'remporte la battle' : 'remporte la mise'} !` : 'Fin de la partie'}</h1>
      <p className="field-note rent-final-bonus">Le gagnant marque <strong>+{rentWinBonus} points</strong> de plus au classement {items ? 'Juste Prix' : 'Loyers'}.</p>
    </div>
    {rents.battle && battleRows
      ? <section className="panel ranking-panel"><div className="section-head"><h2 className="display">Dernier classement</h2><HeartPulse size={23} /></div>
          <ol className="rent-final-health">{battleRows.map((row) => {
            const percentValue = Math.max(0, Math.min(100, (row.hp / rents.hpMax) * 100))
            return <li key={row.id} className={row.id === state.selfId ? 'self' : ''}>
              <span className="rank-number">{row.place}</span>
              <PlayerAvatar player={row.player} />
              <div className="rent-final-player">
                <strong><PlayerName player={row.player} plain />{row.wins > 0 && <span className="rent-health-wins">★{row.wins}</span>}</strong>
                <span className="rent-health-track"><i style={{ width: percentValue + '%' }} data-level={healthLevel(percentValue)} /></span>
              </div>
              <span className="rent-final-hp" data-out={row.eliminated}>{row.eliminated ? 'Éliminé' : `${row.hp} PV`}</span>
            </li>
          })}</ol>
        </section>
      : <>
          <section className="panel podium-panel" aria-label="Podium final">
            <div className="podium">
              {ranking.slice(0, 3).map((player) => <div className={'podium-player place-' + player.place} key={player.id}>
                <div className="podium-person">{player.place === 1 && <Trophy size={24} />}<PlayerAvatar player={player} /><strong><PlayerName player={player} plain /></strong><small>{rate.format(player.score)} pts</small></div>
                <div className="podium-step display">{player.place}</div>
              </div>)}
            </div>
          </section>
          <div className="final-stats">
            <div className="panel stat"><Banknote size={24} /><span>Meilleure estimation<strong>{mostPrecise ? <>{mostPrecise.correctCount} dans la cible · <PlayerName player={mostPrecise} plain /></> : 'Aucune estimation dans les 10 %'}</strong></span></div>
            <div className="panel stat"><Trophy size={24} /><span>Ton résultat<strong>{self?.score ? rate.format(self.score) + ' pts' : '0 pt'}</strong></span></div>
            <div className="panel stat"><MapPin size={24} /><span>{items ? 'Objets joués' : 'Annonces jouées'}<strong>{rents.total} · {rents.available} disponibles</strong></span></div>
          </div>
          <section className="panel ranking-panel"><div className="section-head"><h2 className="display">Classement final</h2><Trophy size={23} /></div>
            <ol className="leaderboard">{ranking.map((player) => <li key={player.id} className={player.id === state.selfId ? 'self' : ''}>
              <span className="rank-number">{player.place}</span><PlayerAvatar player={player} /><strong><PlayerName player={player} plain />{rents.market?.id === 'items' && <small className="rent-probes-tag"> · {(player.totalProbes ?? 0)} prop.</small>}</strong>
              <span className="rank-score">{rate.format(player.score)} <small>pts</small></span>
            </li>)}</ol>
          </section>
        </>}
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="flex flex-wrap justify-center gap-3 mt-6">
      {state.selfId === state.hostId && <button className="button primary" onClick={() => action({ type: 'rematch' })}><TimerReset size={20} /> Rejouer</button>}
      <button className="button secondary" onClick={leave}><ArrowLeft size={19} /> {!state.local && state.selfId === state.hostId ? 'Menu du groupe' : 'Accueil'}</button>
    </div>
  </main>
}
