import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Banknote, ChevronDown, CircleHelp, Disc3, Flame, Gamepad2, HeartHandshake, LogOut, Pencil, Plus, ShieldCheck, Sparkles, Target, Trophy, Type, UserRound, X, Zap } from 'lucide-react'
import { PlayerName } from './profile.jsx'
import { isCustomNameColor, nameColors } from '../shared/game.js'

const sessionKey = 'qc-account'
const number = new Intl.NumberFormat('fr-FR')
const responseSeconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// Total de questions rencontrées = bonnes + mauvaises + temps écoulé.
const totalQuestions = (stats) => (stats?.correct ?? 0) + (stats?.wrong ?? 0) + (stats?.timeouts ?? 0)
const accuracyPercent = (stats) => {
  const total = totalQuestions(stats)
  return total ? Math.round(((stats?.correct ?? 0) / total) * 100) : null
}

const cardDesignOptions = [
  { id: 'none', label: 'Aucun' },
  { id: 'gradient', label: 'Dégradé' },
  { id: 'glow', label: 'Halo' },
  { id: 'neon', label: 'Néon' },
  { id: 'gold', label: 'Or' },
  { id: 'glass', label: 'Verre' },
  { id: 'rainbow', label: 'Arc-en-ciel' },
  { id: 'stripes', label: 'Rayures' },
  { id: 'sunset', label: 'Coucher de soleil' },
  { id: 'ocean', label: 'Océan' },
  { id: 'fire', label: 'Feu' },
  { id: 'dashed', label: 'Pointillés' },
]

// Style du « cadre » du joueur dans le classement (pas juste le pseudo).
function cardFrame(player) {
  const design = player?.cardDesign
  if (!design || design === 'none') return undefined
  const color = /^#[0-9a-fA-F]{6}$/.test(player?.cardColor || '') ? player.cardColor : '#ffd200'
  const style = { borderColor: color }
  if (design === 'gradient') style.background = `linear-gradient(135deg, ${color}33, transparent 72%)`
  else if (design === 'glow') { style.background = 'var(--panel)'; style.boxShadow = `0 0 16px ${color}66, inset 0 0 14px ${color}1f` }
  else if (design === 'neon') { style.background = 'var(--panel)'; style.boxShadow = `0 0 6px ${color}, 0 0 20px ${color}99` }
  else if (design === 'gold') { style.borderColor = '#ffd200'; style.background = 'linear-gradient(135deg, #ffd20026, transparent 72%)'; style.boxShadow = '0 0 14px #ffd20055' }
  else if (design === 'glass') { style.background = `linear-gradient(135deg, ${color}22, #ffffff10)`; style.backdropFilter = 'blur(6px)' }
  else if (design === 'rainbow') { style.borderColor = '#ff8ac0'; style.background = 'linear-gradient(135deg, #ff5f6d40, #ffc37140, #47cf7340, #4facfe40, #a18cd140)'; style.boxShadow = '0 0 16px #a18cd155' }
  else if (design === 'stripes') style.background = `repeating-linear-gradient(45deg, ${color}30 0 10px, transparent 10px 20px)`
  else if (design === 'sunset') { style.background = 'linear-gradient(135deg, #ff7a0055, #ff2d9555)'; style.borderColor = '#ff5a8a'; style.boxShadow = '0 0 16px #ff2d9555' }
  else if (design === 'ocean') { style.background = 'linear-gradient(135deg, #00c6ff44, #0072ff44)'; style.borderColor = '#2aa9ff'; style.boxShadow = '0 0 16px #0072ff55' }
  else if (design === 'fire') { style.background = 'linear-gradient(135deg, #ff512f55, #f0981944)'; style.borderColor = '#ff7a2a'; style.boxShadow = '0 0 16px #ff512f55' }
  else if (design === 'dashed') { style.borderStyle = 'dashed'; style.borderWidth = '2px' }
  return style
}

function readSession() {
  try { return JSON.parse(localStorage.getItem(sessionKey)) ?? null } catch { return null }
}

let gisPromise
function loadGis() {
  if (window.google?.accounts) return Promise.resolve(window.google)
  if (gisPromise) return gisPromise
  gisPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => resolve(window.google)
    script.onerror = () => reject(new Error('Script Google indisponible.'))
    document.head.append(script)
  })
  return gisPromise
}

export function useAccount() {
  const [session, setSession] = useState(readSession)
  const [googleClientId, setGoogleClientId] = useState('')
  const [style, setStyleState] = useState(null)

  useEffect(() => {
    fetch('/api/config').then((response) => response.json()).then((config) => setGoogleClientId(config.googleClientId || '')).catch(() => {})
    fetch('/api/style').then((response) => response.json()).then((data) => setStyleState(data.style ?? null)).catch(() => {})
  }, [])

  const request = useCallback((path, options = {}) => {
    return fetch(path, {
      ...options,
      headers: {
        'content-type': 'application/json',
        ...(session?.token ? { authorization: 'Bearer ' + session.token } : {}),
      },
    }).then(async (response) => {
      const data = await response.json().catch(() => ({}))
      // Session expirée ou invalide (ex. redéploiement) : on se déconnecte proprement
      // au lieu d'afficher des erreurs 401/403 à répétition.
      if (response.status === 401 && session?.token) {
        localStorage.removeItem(sessionKey)
        setSession(null)
      }
      if (!response.ok || data.ok === false) throw new Error(data.error || 'Erreur serveur.')
      return data
    })
  }, [session?.token])

  const loginWithGoogle = useCallback(async (idToken) => {
    const data = await request('/api/auth/google', { method: 'POST', body: JSON.stringify({ idToken }) })
    const next = { token: data.token, player: data.player }
    localStorage.setItem(sessionKey, JSON.stringify(next))
    setSession(next)
    return next
  }, [request])

  const logout = useCallback(() => {
    localStorage.removeItem(sessionKey)
    setSession(null)
  }, [])

  const loadProfile = useCallback(async () => {
    if (!session?.token) return null
    const data = await request('/api/me')
    localStorage.setItem(sessionKey, JSON.stringify({ token: session.token, player: data.player }))
    setSession((current) => (current ? { token: current.token, player: data.player } : null))
    return data
  }, [request, session?.token])

  const updateProfile = useCallback(async (changes) => {
    const data = await request('/api/me', { method: 'POST', body: JSON.stringify(changes) })
    localStorage.setItem(sessionKey, JSON.stringify({ token: session.token, player: data.player }))
    setSession((current) => (current ? { token: current.token, player: data.player } : null))
    return data.player
  }, [request, session?.token])

  const loadLeaderboard = useCallback(() => request('/api/leaderboard'), [request])

  const loadAdminPlayers = useCallback(() => request('/api/admin/players'), [request])

  const setPlayerRole = useCallback((id, changes) => request('/api/admin/player', { method: 'POST', body: JSON.stringify({ id, ...changes }) }), [request])

  const setStyle = useCallback((next) => request('/api/style', { method: 'POST', body: JSON.stringify(next) }).then((data) => { setStyleState(data.style); return data.style }), [request])

  const loadRoles = useCallback(() => request('/api/roles'), [request])

  const setRoles = useCallback((roles) => request('/api/roles', { method: 'POST', body: JSON.stringify({ roles }) }).then((data) => data.roles), [request])

  const submitStats = useCallback((stats) => {
    if (!session?.token) return Promise.resolve(false)
    return request('/api/stats', { method: 'POST', body: JSON.stringify(stats) }).then(() => true).catch(() => false)
  }, [request, session?.token])

  return { session, googleClientId, style, loginWithGoogle, logout, loadProfile, updateProfile, loadLeaderboard, loadAdminPlayers, setPlayerRole, setStyle, loadRoles, setRoles, submitStats }
}

export function GoogleSignInButton({ clientId, onLogin }) {
  const ref = useRef(null)
  const callbackRef = useRef(onLogin)
  callbackRef.current = onLogin
  useEffect(() => {
    if (!clientId || !ref.current) return
    let cancelled = false
    loadGis().then((google) => {
      if (cancelled || !ref.current) return
      try {
        google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => { if (response?.credential) callbackRef.current(response.credential) },
        })
        google.accounts.id.renderButton(ref.current, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', width: 280 })
      } catch {
        /* Le bouton Google ne peut pas s'afficher ici. */
      }
    }).catch(() => {})
    return () => { cancelled = true }
  }, [clientId])
  return <div ref={ref} className="google-button" />
}

function AccountAvatar({ player, size = 'normal' }) {
  const image = player.photo || player.picture
  if (image) return <span className={'account-avatar ' + size}><img src={image} alt="" referrerPolicy="no-referrer" /></span>
  return <span className={'account-avatar ' + size}>{player.avatar ?? '👾'}</span>
}

export function RankedAvatar({ player, size = 'tiny' }) {
  return <span className="ranked-avatar">
    {player.badge && <span className="role-badge" aria-hidden="true">{player.badge}</span>}
    <AccountAvatar player={player} size={size} />
  </span>
}

function pillTextColor(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return undefined
  const [red, green, blue] = hex.slice(1).match(/../g).map((part) => {
    const channel = parseInt(part, 16) / 255
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4
  })
  return .2126 * red + .7152 * green + .0722 * blue > .5 ? '#0b0b0b' : '#ffffff'
}

export function RoleTitle({ player }) {
  if (!player.title) return null
  const color = player.color || undefined
  const style = {}
  if (color) {
    if (player.pillSolid) { style.background = color; style.color = pillTextColor(color); style.borderColor = color }
    else { style.color = color; style.borderColor = color }
  }
  if (player.pillFont === 'serif') style.fontFamily = "Georgia, 'Times New Roman', serif"
  else if (player.pillFont === 'mono') style.fontFamily = "ui-monospace, 'Cascadia Mono', Consolas, monospace"
  return <span className={'role-title' + (player.pillSolid ? ' solid' : '')} style={Object.keys(style).length ? style : undefined}>{player.title}</span>
}

export function AccountButton({ session, onOpen }) {
  if (!session) return <button className="header-help" onClick={onOpen}><UserRound size={17} /> <span>Connexion</span></button>
  return <button className="header-help account-chip" onClick={onOpen} aria-label="Mon compte et classement"><AccountAvatar player={session.player} size="tiny" /><span className="account-chip-name">{session.player.name}</span></button>
}

function Tooltip({ tip, children, inline = false }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const trigger = useRef(null)
  const bubble = useRef(null)
  const timer = useRef(null)
  const id = useId()
  function show() {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const rect = trigger.current?.getBoundingClientRect()
      if (!rect) return
      const below = rect.top < 120
      setPos({ top: below ? rect.bottom + 8 : rect.top - 8, left: rect.left + rect.width / 2, below })
      setOpen(true)
    }, 70)
  }
  function hide() {
    clearTimeout(timer.current)
    setOpen(false)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useLayoutEffect(() => {
    if (!open || !bubble.current || !pos) return
    const rect = bubble.current.getBoundingClientRect()
    const margin = 12
    const left = Math.max(margin + rect.width / 2, Math.min(pos.left, window.innerWidth - margin - rect.width / 2))
    if (left !== pos.left) setPos({ ...pos, left })
  }, [open, pos])
  return <span
    ref={trigger}
    className={'tooltip-trigger' + (inline ? ' inline' : '')}
    tabIndex={inline ? -1 : 0}
    aria-describedby={open ? id : undefined}
    onMouseEnter={show}
    onMouseLeave={hide}
    onFocus={show}
    onBlur={hide}
    onPointerDown={hide}
  >
    {children}
    {open && pos && <span ref={bubble} id={id} role="tooltip" className={'app-tooltip' + (pos.below ? ' below' : '')} style={{ top: pos.top, left: pos.left }}>{tip}</span>}
  </span>
}

function StatTile({ label, value, accent = false, hint }) {
  const tile = <div className={'stat-tile' + (accent ? ' accent' : '')}>
    <strong>{value}</strong><span>{label}</span>
    {hint && <span className="stat-tile-info" aria-hidden="true">?</span>}
  </div>
  return hint ? <Tooltip tip={hint}>{tile}</Tooltip> : tile
}

function modeCounts(stats) {
  const blind = stats?.blind_tests ?? 0
  const rent = stats?.rent_games ?? 0
  const personality = stats?.personality_games ?? 0
  const arcade = stats?.arcade_games ?? 0
  const games = stats?.games ?? 0
  const quiz = stats?.quiz_games ?? Math.max(0, games - blind - rent - personality - arcade)
  return { quiz, blind, rent, personality, arcade }
}

function modePoints(stats) {
  const total = stats?.total_points ?? 0
  const quiz = stats?.quiz_points ?? 0
  const blind = stats?.blind_points ?? 0
  const rent = stats?.rent_points ?? 0
  const personality = stats?.personality_points ?? 0
  const arcade = stats?.arcade_points ?? 0
  // Compatibilité avec les anciennes lignes : les points non détaillés vont au quiz.
  const detailed = quiz + blind + rent + personality + arcade
  return { global: total, quiz: detailed ? quiz : total, blind, rent, personality, arcade }
}

const modePointFilters = [
  { id: 'global', label: 'Général', filterLabel: 'Tout', field: 'total_points', hint: 'Somme des points de tous les modes.' },
  { id: 'quiz', label: 'Quiz', filterLabel: 'Quiz', field: 'quiz_points', hint: 'Points gagnés dans les quiz classiques, illustrés et adultes.' },
  { id: 'blind', label: 'Blind test', filterLabel: 'Blind tests', field: 'blind_points', hint: 'Points gagnés dans les Blind Tests Musicaux.' },
  { id: 'rent', label: 'Loyers', filterLabel: 'Loyers', field: 'rent_points', hint: 'Points gagnés dans Devine le Loyer, bonus de victoire inclus.' },
  { id: 'arcade', label: 'Arcade', filterLabel: 'Arcade', field: 'arcade_points', hint: 'Points gagnés dans Snake des potes.' },
]

const modeMeta = [
  { id: 'quiz', label: 'Quiz', Icon: CircleHelp, hint: 'Parties de quiz classique, illustré ou adulte.' },
  { id: 'blind', label: 'Blind test', Icon: Disc3, hint: 'Parties de Blind Test Musical.' },
  { id: 'rent', label: 'Loyers', Icon: Banknote, hint: 'Parties de Devine le Loyer, classique ou battle.' },
  { id: 'personality', label: 'Questionnaires', Icon: HeartHandshake, hint: 'Tests de personnalité terminés.' },
  { id: 'arcade', label: 'Arcade', Icon: Gamepad2, hint: 'Parties de Snake des potes terminées.' },
]

function ModeBars({ stats }) {
  const modes = modeCounts(stats)
  const max = Math.max(1, ...modeMeta.map(({ id }) => modes[id]))
  return <section className="lb-modes-card" aria-labelledby="lb-modes-title">
    <div className="lb-modes-head"><h3 id="lb-modes-title">Modes de jeu</h3><span>{number.format(stats.games)} parties</span></div>
    <ul>
      {modeMeta.map(({ id, label, Icon, hint }) => <li key={id}>
        <div className="lb-mode-line">
          <Tooltip tip={hint} inline>
            <span className="lb-mode-name" tabIndex={0}><Icon size={14} aria-hidden="true" /><span>{label}</span></span>
          </Tooltip>
          <b>{number.format(modes[id])}</b>
        </div>
        <span className="lb-mode-track" aria-hidden="true"><i style={{ width: `${(modes[id] / max) * 100}%` }} /></span>
      </li>)}
    </ul>
  </section>
}

function StatHighlight({ Icon, label, value, sub, hint, accent = false }) {
  return <Tooltip tip={hint}>
    <div className={'lb-highlight' + (accent ? ' accent' : '')}>
      <span className="lb-highlight-icon"><Icon size={16} aria-hidden="true" /></span>
      <span className="lb-highlight-label">{label}</span>
      <strong>{value}</strong>
      {sub && <small>{sub}</small>}
    </div>
  </Tooltip>
}

function StatsOverview({ stats }) {
  if (!stats) return null
  const total = totalQuestions(stats)
  const percent = accuracyPercent(stats)
  const points = modePoints(stats)
  const avg = stats.avgResponseMs != null ? `${responseSeconds.format(stats.avgResponseMs / 1000)} s` : '—'
  return <div className="lb-stats">
    <div className="lb-highlight-grid">
      <StatHighlight Icon={Trophy} label="Total de points" value={<>{number.format(stats.total_points)}<small> pts</small></>} sub="tous modes" hint="Somme des points de tous les modes de jeu." accent />
      <StatHighlight Icon={Target} label="Taux de réussite" value={percent != null ? percent + ' %' : '—'} sub={`${number.format(stats.correct ?? 0)} / ${number.format(total)} bonnes réponses`} hint="Bonnes réponses divisées par toutes les réponses de quiz et blind test (bonnes, mauvaises et temps écoulés)." />
      <StatHighlight Icon={Zap} label="Temps moyen" value={avg} sub={avg === '—' ? 'aucune réponse' : 'sur les bonnes réponses'} hint="Temps de réponse moyen sur les bonnes réponses." />
      <StatHighlight Icon={Flame} label="Meilleure série" value={number.format(stats.best_streak)} sub="bonnes réponses d’affilée" hint="Plus longue suite de bonnes réponses consécutives." />
    </div>
    <div className="lb-compact-grid">
      <StatTile label="Parties jouées" value={number.format(stats.games)} hint="Toutes les parties terminées, tous modes confondus." />
      <StatTile label="Mauvaises réponses" value={number.format(stats.wrong)} hint="Réponses fausses aux quiz et blind tests." />
      <StatTile label="Meilleur score" value={number.format(stats.best_score)} hint="Meilleur score réalisé sur une seule partie." />
    </div>
    <ModeBars stats={stats} />
    <div className="mode-points" aria-label="Points par mode">
      {modePointFilters.map(({ id, label, hint }) => <Tooltip key={id} tip={hint} inline>
        <span className="mode-point" tabIndex={0}><small>{label}</small><b>{number.format(points[id] ?? 0)}</b></span>
      </Tooltip>)}
    </div>
  </div>
}

function PlayerStatsGrid({ stats }) {
  return <StatsOverview stats={stats} />
}

function PlayerStatsModal({ player, onClose }) {
  useEffect(() => {
    function onKey(event) { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return <div className="stats-modal" role="dialog" aria-modal="true" aria-label={`Statistiques de ${player.name}`} onClick={onClose}>
    <div className="stats-modal-card lb-stats-modal" onClick={(event) => event.stopPropagation()}>
      <div className="stats-modal-head">
        <div className="lb-modal-profile">
          <RankedAvatar player={player} size="normal" />
          <div>
            <strong><PlayerName player={player} /><RoleTitle player={player} /></strong>
            <small>#{player.rank} · {number.format(player.total_points)} pts · {accuracyPercent(player) != null ? accuracyPercent(player) + ' % de réussite' : '—'}</small>
          </div>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Fermer"><X size={20} /></button>
      </div>
      <StatsOverview stats={player} />
    </div>
  </div>
}

function GlobalRankingList({ leaderboard, selfId, mode = 'global' }) {
  const [selected, setSelected] = useState(null)
  if (!leaderboard.length) return <p className="field-note">Aucun score enregistré pour l’instant.</p>
  const maxPoints = Math.max(1, ...leaderboard.map((row) => row.activePoints ?? row.total_points ?? 0))
  return <>
    <ol className="lb-ranking">
      {leaderboard.map((row) => {
        const modes = modeCounts(row)
        const total = totalQuestions(row)
        const percent = accuracyPercent(row)
        const active = row.activePoints ?? row.total_points ?? 0
        const self = Boolean(selfId && row.id === selfId)
        return <li
          key={row.id}
          className={'lb-rank-row' + (self ? ' self' : '') + (row.rank <= 3 ? ' top' : '')}
          role="button"
          tabIndex={0}
          onClick={() => setSelected(row)}
          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(row) } }}
          aria-label={`Voir les statistiques de ${row.name}`}
        >
          <span className={'lb-rank-badge' + (row.rank <= 3 ? ' top' : '')}>
            {row.rank <= 3 && <span className="lb-rank-medal" aria-hidden="true">{['🥇', '🥈', '🥉'][row.rank - 1]}</span>}
            <span>#{row.rank}</span>
          </span>
          <RankedAvatar player={row} />
          <div className="lb-rank-main">
            <div className="lb-rank-top">
              <strong>
                <PlayerName player={row} /><RoleTitle player={row} />
                {self && <small> (toi)</small>}
                {row.rank === 1 && <span className="lb-tag leader">Leader</span>}
                {self && <span className="lb-tag current">Actuel</span>}
              </strong>
              <span className="lb-rank-points">{row.rank === 1 && <Trophy size={15} aria-hidden="true" />}{number.format(active)} <small>pts</small></span>
            </div>
            <div className="lb-rank-meta">
              <span>{number.format(row.correct ?? 0)}/{number.format(total)} ({percent != null ? percent + ' %' : '—'})</span>
              <span>·</span>
              <span>{row.avgResponseMs != null ? responseSeconds.format(row.avgResponseMs / 1000) + ' s' : '—'}</span>
            </div>
            <span className="lb-rank-bar" aria-hidden="true"><i style={{ width: `${(active / maxPoints) * 100}%` }} /></span>
            <div className="lb-rank-modes" aria-label="Parties par mode">
              {modeMeta.filter(({ id }) => modes[id] > 0).map(({ id, label }) => <span key={id}>{label} <b>{number.format(modes[id])}</b></span>)}
              {!modeMeta.some(({ id }) => modes[id] > 0) && <span>Aucune partie</span>}
            </div>
          </div>
        </li>
      })}
    </ol>
    {selected && <PlayerStatsModal player={selected} onClose={() => setSelected(null)} />}
  </>
}

function BannerEditor({ account, player, onSaved }) {
  const empty = { nameColor: undefined, nameBackground: undefined, nameFont: 'default', nameBold: false, nameItalic: false, nameDecoration: 'none', nameAnimation: 'none', cardDesign: 'none', cardColor: undefined }
  const read = (source) => ({
    nameColor: source?.nameColor,
    nameBackground: source?.nameBackground,
    nameFont: source?.nameFont ?? 'default',
    nameBold: source?.nameBold === true,
    nameItalic: source?.nameItalic === true,
    nameDecoration: source?.nameDecoration ?? 'none',
    nameAnimation: source?.nameAnimation ?? 'none',
    cardDesign: source?.cardDesign ?? 'none',
    cardColor: source?.cardColor,
  })
  const [draft, setDraft] = useState(() => read(player))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => { setDraft(read(player)); setSaved(false) }, [player?.id, player?.nameColor, player?.nameBackground, player?.nameFont, player?.nameBold, player?.nameItalic, player?.nameDecoration, player?.nameAnimation, player?.cardDesign, player?.cardColor])

  const set = (changes) => { setDraft((current) => ({ ...current, ...changes })); setSaved(false) }
  const preview = { ...empty, ...(player ?? {}), ...draft, name: player?.name || 'Ton pseudo' }
  const customColor = isCustomNameColor(draft.nameColor)
  const pickerColor = customColor ? draft.nameColor : nameColors.find(({ id }) => id === draft.nameColor)?.hex ?? nameColors[0].hex

  async function save() {
    if (saving) return
    setSaving(true); setError('')
    try {
      await account.updateProfile({ banner: draft })
      setSaved(true)
      onSaved?.()
    } catch (problem) {
      setError(problem.message)
    } finally {
      setSaving(false)
    }
  }

  return <details className="banner-editor">
    <summary>
      <span className="profile-summary"><span>Ma bannière</span><PlayerName player={preview} /></span>
      <ChevronDown size={17} className="profile-chevron" />
    </summary>
    <div className="banner-editor-body">
      <div className="banner-live" style={cardFrame({ ...preview, ...draft })}>
        <RankedAvatar player={preview} />
        <div className="banner-live-name"><PlayerName player={preview} /></div>
        {(preview.role || preview.title) && <RoleTitle player={preview} />}
      </div>

      <section className="banner-section">
        <div className="banner-section-head"><h4>Cadre du classement</h4><p>Le gros cadre autour de ta carte et de ta ligne.</p></div>
        <div className="frame-gallery">
          {cardDesignOptions.map((option) => <button
            type="button"
            key={option.id}
            className={'frame-chip' + ((draft.cardDesign ?? 'none') === option.id ? ' active' : '')}
            onClick={() => set({ cardDesign: option.id })}
            aria-pressed={(draft.cardDesign ?? 'none') === option.id}
          >
            <span className="frame-chip-preview" style={cardFrame({ cardDesign: option.id, cardColor: draft.cardColor })} />
            <span className="frame-chip-label">{option.label}</span>
          </button>)}
        </div>
        <label className="banner-color-row"><span>Couleur du cadre</span><input type="color" value={/^#[0-9a-fA-F]{6}$/.test(draft.cardColor || '') ? draft.cardColor : '#ffd200'} onChange={(event) => set({ cardColor: event.target.value })} /></label>
      </section>

      <section className="banner-section">
        <div className="banner-section-head"><h4>Pseudo</h4><p>Couleurs, police et effets du texte.</p></div>
        <div className="name-colors">
          {nameColors.map(({ id, label, hex }) => <label className="name-color" key={id} title={label}>
            <input className="sr-only" type="radio" name="banner-color" value={id} checked={(draft.nameColor ?? 'default') === id} onChange={() => set({ nameColor: id })} />
            <span className="name-swatch" style={{ '--swatch': hex }} aria-hidden="true" />
            <span className="sr-only">{label}</span>
          </label>)}
          <label className="name-color name-color-custom" data-selected={customColor} title="Couleur personnalisée">
            <input className="sr-only" type="color" value={pickerColor} onChange={(event) => set({ nameColor: event.target.value })} />
            <span className="name-swatch" style={{ '--swatch': pickerColor }} aria-hidden="true" />
          </label>
        </div>
        <div className="banner-grid">
          <label className="field-label">Police<select value={draft.nameFont} onChange={(event) => set({ nameFont: event.target.value })}>
            <option value="default">Par défaut</option>
            <option value="serif">Serif</option>
            <option value="mono">Monospace</option>
          </select></label>
          <label className="field-label">Décoration<select value={draft.nameDecoration} onChange={(event) => set({ nameDecoration: event.target.value })}>
            <option value="none">Aucune</option>
            <option value="underline">Souligné</option>
            <option value="boxed">Encadré</option>
          </select></label>
          <label className="field-label">Animation<select value={draft.nameAnimation} onChange={(event) => set({ nameAnimation: event.target.value })}>
            <option value="none">Aucune</option>
            <option value="shimmer">Scintillement</option>
            <option value="pulse">Pulsation</option>
          </select></label>
        </div>
        <div className="name-style-toggles">
          <label className="name-style-toggle"><span><strong>Gras</strong></span><input type="checkbox" checked={draft.nameBold} onChange={(event) => set({ nameBold: event.target.checked })} /></label>
          <label className="name-style-toggle"><span><strong>Italique</strong></span><input type="checkbox" checked={draft.nameItalic} onChange={(event) => set({ nameItalic: event.target.checked })} /></label>
        </div>
        <label className="banner-color-row"><span>Fond du pseudo</span><input type="color" value={draft.nameBackground ?? '#ffd200'} onChange={(event) => set({ nameBackground: event.target.value })} /></label>
        <button className="button secondary small name-background-toggle" type="button" onClick={() => set({ nameBackground: draft.nameBackground ? undefined : '#ffd200' })}>
          {draft.nameBackground ? 'Retirer le fond' : 'Ajouter un fond'}
        </button>
      </section>

      {error && <p className="error-text" role="alert">{error}</p>}
      <button className="button primary w-full justify-center" type="button" onClick={save} disabled={saving}>{saving ? 'Enregistrement…' : saved ? 'Enregistré ✓' : 'Enregistrer ma bannière'}</button>
    </div>
  </details>
}

function LoginMenu({ account, onError }) {
  const { googleClientId, loginWithGoogle } = account
  return <div className="login-menu">
    <div className="login-hero">
      <span className="login-mark" aria-hidden="true"><Trophy size={24} /></span>
      <div>
        <h3>Rejoins la bande</h3>
        <p>Connecte-toi avec Google pour garder tes stats, ta bannière et ton rang — même après avoir fermé le site.</p>
      </div>
    </div>
    {googleClientId
      ? <div className="login-google"><GoogleSignInButton clientId={googleClientId} onLogin={(idToken) => loginWithGoogle(idToken).catch((problem) => onError?.(problem.message))} /></div>
      : <p className="field-note">La connexion Google n’est pas configurée sur ce serveur.</p>}
    <ul className="login-perks">
      <li><ShieldCheck size={15} /> Stats sauvegardées dans le classement</li>
      <li><Sparkles size={15} /> Bannière et cadre personnalisables</li>
      <li><Trophy size={15} /> Rôles, badges et titres</li>
    </ul>
  </div>
}

function EditableName({ account, player, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(player?.name ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { setValue(player?.name ?? ''); setEditing(false) }, [player?.id])

  async function save() {
    const name = value.trim().replace(/\s+/g, ' ').slice(0, 20)
    if (!name || name === player?.name) { setEditing(false); return }
    setSaving(true); setError('')
    try {
      await account.updateProfile({ name })
      setEditing(false)
      onSaved?.()
    } catch (problem) {
      setError(problem.message)
    } finally {
      setSaving(false)
    }
  }

  if (editing) return <span className="editable-name editing">
    <input
      className="editable-name-input"
      value={value}
      maxLength={20}
      autoFocus
      placeholder="Ton pseudo"
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') { event.preventDefault(); save() }
        if (event.key === 'Escape') { event.preventDefault(); setEditing(false) }
      }}
    />
    <button type="button" className="button primary small" onClick={save} disabled={saving}>{saving ? '…' : 'OK'}</button>
    <button type="button" className="button secondary small" onClick={() => setEditing(false)} disabled={saving}>Annuler</button>
    {error && <span className="error-text editable-name-error">{error}</span>}
  </span>

  return <span className="editable-name">
    <PlayerName player={player} />
    <button type="button" className="icon-button edit-name-button" aria-label="Modifier mon pseudo" title="Modifier mon pseudo" onClick={() => { setValue(player?.name ?? ''); setEditing(true) }}>
      <Pencil size={14} />
    </button>
  </span>
}

export function AccountPanel({ account }) {
  const { session, googleClientId, loginWithGoogle, logout, loadProfile, updateProfile, loadLeaderboard } = account
  const [profile, setProfile] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    loadLeaderboard()
      .then((data) => { if (!cancelled) setLeaderboard(data.players ?? []) })
      .catch((problem) => { if (!cancelled) setError(problem.message) })
    if (session) {
      loadProfile()
        .then((data) => { if (!cancelled && data) setProfile(data) })
        .catch(() => {})
    }
    return () => { cancelled = true }
  }, [session?.token, loadLeaderboard, loadProfile, session])

  const stats = profile?.stats
  const isGuest = !session

  return <div className="account-panel">
    <section className="account-head">
      {session ? <>
        <RankedAvatar player={session.player} size="normal" />
        <div className="account-identity">
          <strong><EditableName account={account} player={session.player} onSaved={() => {
            loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
            loadLeaderboard().then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
          }} /><RoleTitle player={session.player} /></strong>
          {session.player.email && <small>{session.player.email}</small>}
        </div>
        <button className="button secondary small" onClick={logout}><LogOut size={15} /> Déconnexion</button>
      </> : <>
        <div className="account-identity">
          <strong>Joueur invité</strong>
          <small>Connecte-toi pour sauvegarder ton pseudo et tes statistiques.</small>
        </div>
      </>}
    </section>

    {isGuest ? (
      <LoginMenu account={account} onError={setError} />
    ) : (
      <section className="account-profile">
        <PlayerStatsGrid stats={stats} />
        {profile && <p className="account-rank">Classement : <strong>#{profile.rank}</strong> sur {number.format(profile.totalPlayers)} joueur{profile.totalPlayers > 1 ? 's' : ''}.</p>}
        <BannerEditor account={account} player={profile?.player ?? session.player} onSaved={() => {
          loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
          loadLeaderboard().then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
        }} />
      </section>
    )}

    {error && <p className="error-text" role="alert">{error}</p>}

    <section className="account-board">
      <div className="section-head"><h2>Classement</h2><Trophy size={20} /></div>
      <GlobalRankingList leaderboard={leaderboard} selfId={session?.player?.id} />
    </section>
    {session?.player?.role === 'admin' && <AdminPanel account={account} />}
  </div>
}

function AdminPanel({ account }) {
  const { loadAdminPlayers, setPlayerRole, loadRoles } = account
  const [players, setPlayers] = useState([])
  const [roles, setRolesList] = useState([])
  const [error, setError] = useState('')
  const [drafts, setDrafts] = useState({})

  useEffect(() => {
    let cancelled = false
    loadAdminPlayers().then((data) => { if (!cancelled) setPlayers(data.players ?? []) }).catch((problem) => { if (!cancelled) setError(problem.message) })
    loadRoles().then((data) => { if (!cancelled) setRolesList(data.roles ?? []) }).catch(() => {})
    return () => { cancelled = true }
  }, [loadAdminPlayers, loadRoles])

  async function save(id, player) {
    const role = drafts[id]?.role !== undefined ? drafts[id].role : player.role
    setError('')
    try {
      const updated = await setPlayerRole(id, { role: role ?? null })
      setPlayers((list) => list.map((item) => (item.id === id ? updated : item)))
      setDrafts((current) => { const next = { ...current }; delete next[id]; return next })
    } catch (problem) {
      setError(problem.message)
    }
  }

  return <section className="admin-panel">
    <div className="section-head"><h2>Administration · Rôles</h2><ShieldCheck size={20} /></div>
    <p className="field-note">Attribue un rôle à n’importe quel compte Google.</p>
    {error && <p className="error-text" role="alert">{error}</p>}
    {players.length === 0 ? <p className="field-note">Aucun compte enregistré.</p> : <ul className="admin-list">
      {players.map((player) => {
        const value = drafts[player.id]?.role !== undefined ? drafts[player.id].role : (player.role ?? '')
        return <li key={player.id}>
          <RankedAvatar player={player} />
          <div className="admin-player">
            <strong>{player.name}<RoleTitle player={player} /></strong>
            <small>{player.email}</small>
            <div className="admin-controls">
              <select value={value} onChange={(event) => setDrafts((current) => ({ ...current, [player.id]: { ...current[player.id], role: event.target.value || null } }))}>
                <option value="">Aucun rôle</option>
                {roles.map((role) => <option key={role.id} value={role.id}>{role.badge} {role.label}</option>)}
              </select>
              <button className="button primary small" onClick={() => save(player.id, player)}>OK</button>
            </div>
          </div>
        </li>
      })}
    </ul>}
  </section>
}

function NameStylePanel({ account }) {
  const style = account.style ?? {}
  const [error, setError] = useState('')

  function apply(changes) {
    setError('')
    account.setStyle({ ...style, ...changes }).catch((problem) => setError(problem.message))
  }

  return <section className="admin-panel name-style-panel">
    <div className="section-head"><h2>Bannière des rôles</h2><Type size={20} /></div>
    <p className="field-note">Appliquée uniquement aux pseudos des comptes avec un rôle (admin, bêta testeur…). Les comptes classiques gardent un pseudo simple.</p>
    <div className="name-style-controls">
      <label className="field-label">Police<select value={style.font ?? 'default'} onChange={(event) => apply({ font: event.target.value })}>
        <option value="default">Par défaut</option>
        <option value="serif">Serif</option>
        <option value="mono">Monospace</option>
      </select></label>
      <label className="field-label">Effet<select value={style.decoration ?? 'none'} onChange={(event) => apply({ decoration: event.target.value })}>
        <option value="none">Aucun</option>
        <option value="underline">Souligné</option>
        <option value="boxed">Encadré</option>
      </select></label>
      <label className="field-label">Animation<select value={style.animation ?? 'none'} onChange={(event) => apply({ animation: event.target.value })}>
        <option value="none">Aucune</option>
        <option value="shimmer">Scintillement</option>
        <option value="pulse">Pulsation</option>
      </select></label>
    </div>
    <div className="name-style-toggles">
      <label className="name-style-toggle">
        <span><strong>Gras</strong><small>Met le pseudo en gras.</small></span>
        <input type="checkbox" checked={style.bold === true} onChange={(event) => apply({ bold: event.target.checked })} />
      </label>
      <label className="name-style-toggle">
        <span><strong>Italique</strong><small>Penche le pseudo.</small></span>
        <input type="checkbox" checked={style.italic === true} onChange={(event) => apply({ italic: event.target.checked })} />
      </label>
    </div>
    {error && <p className="error-text" role="alert">{error}</p>}
  </section>
}

export function RolesDesigner({ account }) {
  const { loadRoles, setRoles } = account
  const [roles, setRolesState] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    loadRoles().then((data) => setRolesState(data.roles ?? [])).catch((problem) => setError(problem.message))
  }, [loadRoles])

  function edit(id, changes) {
    setRolesState((list) => list.map((role) => (role.id === id ? { ...role, ...changes } : role)))
  }

  function createRole() {
    setRolesState((list) => [...list, { id: 'role-' + Math.random().toString(36).slice(2, 8), label: 'Nouveau rôle', badge: '⭐', title: 'Nouveau rôle', color: '#ffffff', font: 'default', solid: false }])
  }

  function removeRole(id) {
    setRolesState((list) => list.filter((role) => role.id !== id))
  }

  async function save() {
    setSaving(true)
    setError('')
    try {
      setRolesState(await setRoles(roles))
    } catch (problem) {
      setError(problem.message)
    } finally {
      setSaving(false)
    }
  }

  return <div className="roles-designer">
    <p className="field-note">Personnalise chaque rôle : emoji (optionnel), titre, couleur, police et style de pilule. L’aperçu se met à jour en direct.</p>
    <div className="roles-designer-grid">
      {roles.map((role) => <RoleEditor key={role.id} role={role} canRemove={role.id !== 'admin'} onChange={(changes) => edit(role.id, changes)} onRemove={() => removeRole(role.id)} />)}
    </div>
    <button className="button secondary w-full justify-center" onClick={createRole}><Plus size={17} /> Créer un rôle</button>
    {error && <p className="error-text" role="alert">{error}</p>}
    <button className="button primary w-full justify-center" onClick={save} disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer les rôles'}</button>
  </div>
}

function RoleEditor({ role, canRemove, onChange, onRemove }) {
  return <div className="role-editor">
    <div className="role-editor-head">
      <div className="role-editor-preview">
        <RankedAvatar player={{ ...role, avatar: '👤' }} size="normal" />
        <div className="role-editor-preview-name">
          <PlayerName player={{ name: role.label, role: role.id, title: role.title }} />
          <RoleTitle player={{ ...role, pillFont: role.font, pillSolid: role.solid }} />
        </div>
      </div>
      {canRemove && <button className="icon-button role-remove" type="button" aria-label={`Supprimer le rôle ${role.label}`} title="Supprimer" onClick={onRemove}><X size={16} /></button>}
    </div>
    <div className="role-editor-fields">
      <label className="field-label">Emoji<input value={role.badge ?? ''} onChange={(event) => onChange({ badge: event.target.value })} maxLength={8} placeholder="(aucun)" /></label>
      <label className="field-label">Titre<input value={role.title ?? ''} onChange={(event) => onChange({ title: event.target.value, label: event.target.value })} maxLength={32} placeholder="Admin" /></label>
      <label className="field-label">Couleur<input type="color" value={/^#[0-9a-fA-F]{6}$/.test(role.color) ? role.color : '#ffffff'} onChange={(event) => onChange({ color: event.target.value })} /></label>
      <label className="field-label">Police pilule<select value={role.font ?? 'default'} onChange={(event) => onChange({ font: event.target.value })}>
        <option value="default">Par défaut</option>
        <option value="serif">Serif</option>
        <option value="mono">Monospace</option>
      </select></label>
    </div>
    <label className="name-style-toggle role-editor-solid"><span><strong>Pilule pleine</strong><small>Fond rempli avec la couleur du rôle.</small></span><input type="checkbox" checked={role.solid === true} onChange={(event) => onChange({ solid: event.target.checked })} /></label>
    <p className="field-note">Laisse l’emoji vide pour ne pas afficher d’icône.</p>
  </div>
}

export function LeaderboardPage({ account, onClose }) {
  const { session, googleClientId, loginWithGoogle, logout, loadProfile, loadLeaderboard } = account
  const [profile, setProfile] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [mode, setMode] = useState('global')
  const [error, setError] = useState('')
  const [backend, setBackend] = useState(null)

  useEffect(() => {
    let alive = true
    fetch('/api/config').then((response) => response.json()).then((data) => {
      if (!alive) return
      setBackend(data)
      console.info('[Debug classement] Backend comptes :', data)
    }).catch(() => { if (alive) setBackend({ comptes: 'inconnu' }) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let cancelled = false
    loadLeaderboard().then((data) => { if (!cancelled) setLeaderboard(data.players ?? []) }).catch((problem) => { if (!cancelled) setError(problem.message) })
    if (session) loadProfile().then((data) => { if (!cancelled && data) setProfile(data) }).catch(() => {})
    return () => { cancelled = true }
  }, [session?.token, loadLeaderboard, loadProfile])

  const totalGames = leaderboard.reduce((sum, row) => sum + (row.games ?? 0), 0)
  const modeTotals = leaderboard.reduce((sum, row) => {
    const modes = modeCounts(row)
    for (const key of Object.keys(sum)) sum[key] += modes[key]
    return sum
  }, { quiz: 0, blind: 0, rent: 0, personality: 0, arcade: 0 })
  const filter = modePointFilters.find((item) => item.id === mode) ?? modePointFilters[0]
  const ranked = leaderboard
    .map((row) => ({ ...row, activePoints: Number(row[filter.field] ?? 0) }))
    .sort((a, b) => b.activePoints - a.activePoints || b.correct - a.correct || a.name.localeCompare(b.name, 'fr'))
    .map((row, index) => ({ ...row, rank: index + 1 }))
  const activeTotal = ranked.reduce((sum, row) => sum + row.activePoints, 0)
  const playedModes = modeMeta.filter(({ id }) => modeTotals[id] > 0).map(({ label }) => label)
  const modesLabel = playedModes.length ? playedModes.join(', ') : 'Quiz, Blind test, Loyers, Arcade'
  const me = profile?.player ?? session?.player

  return <main className="page-width-wide game-page leaderboard-page lb-page">
    <header className="lb-page-head">
      <div className="lb-page-intro">
        <p className="lb-eyebrow">Classement général · La Bande de Quiz
          {backend && <span className={'lb-db-pill ' + (backend.comptes === 'supabase' ? 'ok' : backend.comptes === 'sqlite' ? 'warn' : '')}>
            <i aria-hidden="true" />{backend.comptes === 'supabase' ? 'Supabase (persistant)' : backend.comptes === 'sqlite' ? 'SQLite local' : 'Statut inconnu'}
          </span>}
        </p>
        <h1 className="display lb-title"><Trophy size={30} aria-hidden="true" /> La Bande de Quiz</h1>
        <p className="lb-sub">{number.format(leaderboard.length)} joueur{leaderboard.length > 1 ? 's' : ''} · {number.format(totalGames)} partie{totalGames > 1 ? 's' : ''} jouée{totalGames > 1 ? 's' : ''} · {modesLabel}</p>
      </div>
      <button className="button secondary" onClick={onClose}><ArrowLeft size={17} /> Retour au jeu</button>
    </header>

    <div className="lb-grid">
      <section className="panel lb-me-card">
        <div className="lb-card-head">
          <h2>Mon classement & statistiques</h2>
          {session && <button type="button" className="lb-logout" onClick={logout} title="Déconnexion" aria-label="Déconnexion"><LogOut size={15} /></button>}
        </div>
        {session ? <>
          <div className="lb-profile">
            <RankedAvatar player={me} size="normal" />
            <div className="lb-profile-info">
              <strong><EditableName account={account} player={me} onSaved={() => {
                loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
                loadLeaderboard().then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
              }} /><RoleTitle player={me} /></strong>
              <span>#{profile?.rank ?? '—'} <small>sur {number.format(profile?.totalPlayers ?? 0)} joueur{(profile?.totalPlayers ?? 0) > 1 ? 's' : ''}</small></span>
            </div>
            <div className="lb-profile-points"><Trophy size={19} aria-hidden="true" /><strong>{number.format(profile?.stats?.total_points ?? 0)}</strong><small>pts</small></div>
          </div>
          <details className="lb-banner-edit">
            <summary><span>Bannière : {me?.name ?? 'joueur'}</span><ChevronDown size={15} aria-hidden="true" /></summary>
            <BannerEditor account={account} player={me} onSaved={() => {
              loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
              loadLeaderboard().then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
            }} />
          </details>
          {profile ? <StatsOverview stats={profile.stats} /> : <p className="field-note">Chargement…</p>}
        </> : <div className="lb-login"><LoginMenu account={account} onError={setError} /></div>}
        {error && <p className="error-text" role="alert">{error}</p>}
      </section>

      <section className="panel lb-global-card">
        <div className="lb-global-head">
          <h2><Trophy size={20} aria-hidden="true" /> Tous les joueurs</h2>
          <div className="lb-filters" role="group" aria-label="Filtrer les points par mode">
            {modePointFilters.map(({ id, label, filterLabel, hint }) => <Tooltip key={id} tip={hint} inline>
              <button type="button" className="lb-filter" aria-pressed={mode === id} onClick={() => setMode(id)}>{filterLabel ?? label}</button>
            </Tooltip>)}
          </div>
        </div>
        <p className="lb-filter-summary">{filter.filterLabel ?? filter.label} · <b>{number.format(activeTotal)}</b> points · <span>Clique sur un joueur pour ses stats</span></p>
        <GlobalRankingList leaderboard={ranked} selfId={session?.player?.id} mode={mode} />
      </section>
    </div>
  </main>
}
