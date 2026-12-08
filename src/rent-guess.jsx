import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, Banknote, Building2, Check, ChevronLeft, ChevronRight, Clock3,
  ExternalLink, HeartPulse, MapPin, Ruler, ShieldCheck, Skull, Swords,
  TimerReset, Trophy,
} from 'lucide-react'
import {
  formatRent, formatRooms, formatSurface, rentBattleHp, rentDurationOptions, rentGuessRange,
  rentMaxPoints, rentPoolSize, rentRevealDuration, rentTotalOptions, rentWinBonus,
} from '../shared/rents.js'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import './rent-guess.css'

const rate = new Intl.NumberFormat('fr-FR')

function mediaSrc(file) {
  if (!file) return ''
  const served = file.startsWith('quiz-assets/') ? file : 'media/' + file
  return location.protocol === 'file:' ? './' + served : '/' + served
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

function rentVerdict(error) {
  if (error == null) return { tone: 'timeout', label: 'Pas de réponse', icon: Clock3 }
  if (error <= 0.05) return { tone: 'perfect', label: 'Loyer quasi exact !', icon: Check }
  if (error <= 0.10) return { tone: 'correct', label: 'Très proche !', icon: Check }
  if (error <= 0.25) return { tone: 'close', label: 'Pas mal du tout', icon: Building2 }
  return { tone: 'wrong', label: 'À côté du loyer', icon: Banknote }
}

function healthLevel(percentValue) {
  if (percentValue > 55) return 'high'
  if (percentValue > 22) return 'mid'
  return 'low'
}

function RentGallery({ listing }) {
  const photos = listing.photos ?? []
  const [index, setIndex] = useState(0)
  const photo = photos[index]
  useEffect(() => setIndex(0), [listing.id])
  if (!photo) return <div className="media-unavailable">Photo indisponible.</div>
  function move(step) {
    setIndex((current) => (current + step + photos.length) % photos.length)
  }
  return <div className="rent-gallery">
    <div className="rent-gallery-main">
      <img key={photo} src={mediaSrc(photo)} alt="Photo du logement à louer" />
      {photos.length > 1 && <>
        <button type="button" className="rent-gallery-arrow prev" onClick={() => move(-1)} aria-label="Photo précédente"><ChevronLeft size={22} /></button>
        <button type="button" className="rent-gallery-arrow next" onClick={() => move(1)} aria-label="Photo suivante"><ChevronRight size={22} /></button>
        <span className="rent-gallery-count">{index + 1} / {photos.length}</span>
      </>}
    </div>
    {photos.length > 1 && <div className="rent-gallery-thumbs">
      {photos.map((item, itemIndex) => <button key={item} type="button" className={itemIndex === index ? 'active' : ''} onClick={() => setIndex(itemIndex)} aria-label={`Voir la photo ${itemIndex + 1}`}>
        <img src={mediaSrc(item)} alt="" loading="lazy" />
      </button>)}
    </div>}
  </div>
}

function RentMap({ listing, revealed }) {
  return <div className="rent-map">
    <div className="rent-map-frame">
      <iframe
        className="rent-map-overview"
        src={mapEmbed(listing, revealed ? 16 : 5)}
        title={revealed ? 'Localisation exacte du logement' : 'Localisation du logement à louer'}
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
      />
      {!revealed && <iframe
        className="rent-map-detail"
        src={mapEmbed(listing, 16)}
        title="Vue rue au survol"
        aria-hidden="true"
        tabIndex={-1}
        referrerPolicy="no-referrer-when-downgrade"
      />}
      <span className="rent-map-zoom" aria-hidden="true">{revealed ? 'Vue rue' : 'Vue France · survol : vue rue'}</span>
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
  return <section className="panel rent-intro">
    <span className="rent-intro-icon">{rents.battle ? <Swords size={26} /> : <Banknote size={26} />}</span>
    <h2 className="display">{rents.battle ? 'Battle des loyers' : 'Devine le Loyer'}</h2>
    <p>Des photos, une localisation et une seule question : combien coûte ce logement par mois ?</p>
    <ul className="rent-intro-list">
      <li><strong>{total} manches</strong><span>{rents.duration} secondes par estimation.</span></li>
      {rents.battle
        ? <li><strong>Battle royale</strong><span>{rents.hpMax} PV. Le plus proche ne perd rien, les autres perdent leur écart en PV ({rents.maxDamage} max par manche).</span></li>
        : <li><strong>Précision + rapidité</strong><span>Jusqu’à {rentMaxPoints + 200} points : l’écart au loyer réel compte le plus.</span></li>}
      <li><strong>Bonus de victoire</strong><span>+{rentWinBonus} points pour le gagnant, ajoutés au classement Loyers.</span></li>
      <li><strong>{rents.available} annonce{rents.available > 1 ? 's' : ''}</strong><span>{rents.market.label} · photos et carte Google Maps.</span></li>
    </ul>
    <p className="field-note">Annonces importées avec Scrapling depuis les données publiques de rentguessr (SeLoger). Les loyers affichés sont ceux des annonces d’origine.</p>
  </section>
}

export function RentGuessSetup({ total, setTotal, duration, setDuration, available, markets = [], market, setMarket, battle, setBattle, grouped = false }) {
  function changeMarket(id) {
    const count = rentPoolSize(id)
    setMarket(id)
    if (count && total > count) setTotal([...rentTotalOptions].reverse().find((option) => option <= count) ?? 3)
  }
  return <>
    <p>{battle
      ? 'Mode Battle : chaque joueur démarre avec 100 PV. Le plus proche du loyer réel ne perd rien, les autres perdent leur écart en PV. Dernier survivant, ou meilleure réserve de PV à la fin.'
      : 'Une annonce, des photos, une carte : estime le loyer mensuel au plus près. Plus tu t’approches, plus tu marques de points.'}</p>
    <fieldset className="rent-mode-field">
      <legend className="field-label">Mode de jeu</legend>
      <div className="setting-themes">
        <button type="button" className="setting-option" aria-pressed={!battle} onClick={() => setBattle(false)}>
          <Trophy size={17} /><span className="theme-option-label">Classique<small>Points de précision</small></span>
        </button>
        <button type="button" className="setting-option" aria-pressed={battle} onClick={() => setBattle(true)}>
          <Swords size={17} /><span className="theme-option-label">Battle<small>{rentBattleHp} PV · le plus proche protège sa vie</small></span>
        </button>
      </div>
    </fieldset>
    <div className="settings-fields">
      {markets.length > 1 && <label className="field-label">Pays
        <select value={market} onChange={(event) => changeMarket(event.target.value)}>
          {markets.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>}
      <label className="field-label">Manches
        <select value={total} onChange={(event) => setTotal(Number(event.target.value))}>
          {rentTotalOptions.map((count) => <option key={count} value={count} disabled={count > available}>{count} annonces</option>)}
        </select>
      </label>
      <label className="field-label">Temps par manche
        <select value={duration} onChange={(event) => setDuration(Number(event.target.value))}>
          {rentDurationOptions.map((seconds) => <option key={seconds} value={seconds}>{seconds} secondes</option>)}
        </select>
      </label>
    </div>
    {available === 0
      ? <p className="error-text" role="alert">Aucune annonce importée. Lance <code>npm run rents:scrape</code> puis recharge la page.</p>
      : <p className="field-note">{available} annonce{available > 1 ? 's' : ''} disponible{available > 1 ? 's' : ''}. {grouped ? 'Chaque joueur du groupe estime le loyer.' : 'Tu joues contre Pixel, Mochi et Glitch.'}</p>}
    <p className="field-note">Source : <a href="https://www.rentguessr.fun/game" target="_blank" rel="noreferrer">rentguessr</a> · photos SeLoger.</p>
  </>
}

export function RentGuessRound({ state, action, clockOffset, reconnecting, error }) {
  const rents = state.rents
  const listing = rents.listing
  const range = rentGuessRange(rents.market.id)
  const [guess, setGuess] = useState(range.default)
  const { seconds, ratio } = useRentClock(rents.deadline, rents.openedAt, clockOffset)
  const locked = rents.personal?.locked || seconds <= 0
  const eliminated = Boolean(rents.battle && rents.personal?.eliminated)
  const heading = useRef(null)
  const self = state.players.find((player) => player.id === state.selfId)
  const answered = rents.battle ? rents.alive : state.players.length

  useEffect(() => {
    setGuess(range.default)
    heading.current?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rents.index])

  if (!listing) return null

  function submit(event) {
    event.preventDefault()
    if (locked || reconnecting || eliminated) return
    action({ type: 'rent-answer', round: rents.index, value: guess })
  }

  function nudge(step) {
    setGuess((current) => Math.max(range.min, Math.min(range.max, current + step)))
  }

  return <main className="page-width-wide rent-page">
    <div className="rent-heading">
      <div>
        <p className="eyebrow">Manche {rents.index + 1} / {rents.total} · {rents.market.label}{rents.battle && ' · Battle'}</p>
        <h1 className="display">{rents.battle ? 'Battle des loyers' : 'Devine le Loyer'}</h1>
      </div>
      <div className="clock rent-clock" role="timer" aria-label={seconds + ' secondes restantes'}>
        <svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" className="clock-track" /><circle cx="40" cy="40" r="34" className={seconds <= 5 ? 'clock-fill urgent' : 'clock-fill'} pathLength="100" strokeDasharray={ratio * 100 + ' 100'} /></svg>
        <span aria-hidden="true">{seconds}<small>sec</small></span>
      </div>
    </div>

    <div className="rent-layout">
      <section className="panel rent-main" aria-labelledby="rent-guess-title">
        <div className="rent-stage">
          <RentGallery listing={listing} />
          <RentMap listing={listing} revealed={false} />
        </div>
        <div className="rent-listing-head">
          <div>
            <RentFacts listing={listing} />
            <p className="field-note rent-credit">Annonce {listing.sourceName ?? 'SeLoger'} · loyer mensuel hors charges.</p>
          </div>
          <span className="rent-market-badge">{rents.market.currency}</span>
        </div>

        {eliminated
          ? <div className="rent-eliminated" role="status">
              <Skull size={22} aria-hidden="true" />
              <div><strong>Tu es éliminé</strong><span>Les autres joueurs continuent. Tu peux suivre la manche en spectateur.</span></div>
            </div>
          : <form className="rent-form" onSubmit={submit}>
              <div className="rent-form-value">
                <span className="field-label" id="rent-guess-title">Ton estimation</span>
                <strong>{formatRent(guess, rents.market.id)}</strong>
              </div>
              <div className="rent-form-controls">
                <div className="rent-slider-row">
                  <button type="button" className="rent-step" onClick={() => nudge(-100)} disabled={locked || reconnecting} aria-label="Baisser de 100">−100</button>
                  <input
                    className="rent-slider"
                    type="range"
                    min={range.min}
                    max={range.max}
                    step={range.step}
                    value={guess}
                    disabled={locked || reconnecting}
                    aria-label="Loyer estimé"
                    onChange={(event) => setGuess(Number(event.target.value))}
                  />
                  <button type="button" className="rent-step" onClick={() => nudge(100)} disabled={locked || reconnecting} aria-label="Monter de 100">+100</button>
                </div>
                <div className="rent-manual-row">
                  <label className="field-label" htmlFor="rent-manual">Montant précis</label>
                  <input
                    id="rent-manual"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={range.max * 3}
                    step={10}
                    value={guess}
                    disabled={locked || reconnecting}
                    onChange={(event) => setGuess(Math.max(0, Number(event.target.value)))}
                  />
                  <span>{rents.market.currency}</span>
                </div>
              </div>
              <button className="button primary rent-submit" type="submit" disabled={locked || reconnecting}>
                {rents.personal?.locked ? <><Check size={19} /> Estimation envoyée</> : <><Banknote size={19} /> Valider mon loyer</>}
              </button>
              <p className="rent-status" role="status">
                {rents.personal?.locked ? 'En attente des autres joueurs…' : seconds > 0 ? 'Déplace le curseur puis valide.' : 'Temps écoulé.'}
                <span>{rents.answered} / {answered} ont répondu</span>
              </p>
            </form>}
        {error && <p className="error-text" role="alert">{error}</p>}
      </section>

      <aside className="rent-side">
        {rents.battle
          ? <HealthBars rents={rents} players={state.players} selfId={state.selfId} />
          : <RentMiniRanking ranking={state.ranking} selfId={state.selfId} />}
        <section className="panel rent-tip">
          <h2 className="field-label">Comment estimer ?</h2>
          <p>Compare la surface, le nombre de pièces et le quartier visible sur la carte. {self?.bot ? '' : `Tu as ${seconds} s.`}</p>
          <p className="field-note">{rents.battle ? 'Le joueur le plus proche garde tous ses PV. Les autres perdent leur écart en PV.' : 'Le loyer réel est révélé après ta validation.'}</p>
        </section>
      </aside>
    </div>
  </main>
}

export function RentGuessReveal({ state, action, clockOffset, reconnecting, error }) {
  const rents = state.rents
  const listing = rents.listing
  const personal = rents.personal
  const ranking = state.ranking ?? []
  const last = rents.index + 1 >= rents.total || rents.battleOver
  const { seconds } = useRentClock(rents.nextAt, rents.nextAt - rentRevealDuration, clockOffset)
  const verdict = rentVerdict(personal?.error)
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
          <RentGallery listing={listing} />
          <RentMap listing={listing} revealed />
        </div>
        <div className="rent-listing-head">
          <RentFacts listing={listing} />
          <span className="rent-market-badge">{rents.market.currency}</span>
        </div>

        <section className="rent-answer-hero" aria-labelledby="rent-answer-title">
          <div className="rent-answer-real">
            <span className="eyebrow" id="rent-answer-title">Le loyer réel</span>
            <strong>{formatRent(listing.rent, rents.market.id)}</strong>
            <span className="rent-answer-unit">par mois</span>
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
        <div className="rent-reveal-next">
          {state.local
            ? <button className="button primary w-full justify-center" onClick={() => action({ type: 'next', round: rents.index })} disabled={reconnecting}>
                {last ? 'Voir le classement' : 'Manche suivante'} <ChevronRight size={21} />
              </button>
            : <p className="field-note" role="status">{seconds > 0 ? `Manche suivante dans ${seconds} s…` : 'Manche suivante…'}</p>}
        </div>
      </section>

      <aside className="rent-side">
        {rents.battle
          ? <HealthBars rents={rents} players={state.players} selfId={state.selfId} showDamage />
          : <RentMiniRanking ranking={ranking} selfId={state.selfId} />}
      </aside>
    </div>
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
  return <main className="page-width game-page rent-page rent-final-page">
    <div className="game-heading">
      <p className="eyebrow">Devine le Loyer · {rents.market.label}{rents.battle && ' · Battle'}</p>
      <h1 className="display">{winner ? `${winner.name} ${rents.battle ? 'remporte la battle' : 'remporte la mise'} !` : 'Fin de la partie'}</h1>
      <p className="field-note rent-final-bonus">Le gagnant marque <strong>+{rentWinBonus} points</strong> de plus au classement Loyers.</p>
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
            <div className="panel stat"><MapPin size={24} /><span>Annonces jouées<strong>{rents.total} · {rents.available} disponibles</strong></span></div>
          </div>
          <section className="panel ranking-panel"><div className="section-head"><h2 className="display">Classement final</h2><Trophy size={23} /></div>
            <ol className="leaderboard">{ranking.map((player) => <li key={player.id} className={player.id === state.selfId ? 'self' : ''}>
              <span className="rank-number">{player.place}</span><PlayerAvatar player={player} /><strong><PlayerName player={player} plain /></strong>
              <span className="rank-score">{rate.format(player.score)} <small>pts</small></span>
            </li>)}</ol>
          </section>
        </>}
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="flex flex-wrap justify-center gap-3 mt-6">
      {state.selfId === state.hostId && <button className="button primary" onClick={() => action({ type: 'rematch' })}><TimerReset size={20} /> Rejouer</button>}
      <button className="button secondary" onClick={leave}><ArrowLeft size={19} /> Accueil</button>
    </div>
  </main>
}
