import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Banknote, ChevronLeft, ChevronRight, CircleHelp, Disc3, Flame, Gamepad2, HeartHandshake, LogOut, Pencil, Plus, ShieldCheck, Sparkles, Target, Trash2, Trophy, Type, Upload, UserRound, X, Zap } from 'lucide-react'
import { PlayerBadges, PlayerName, preparePhoto, photoFormats } from './profile.jsx'
import { avatars, isCustomNameColor, nameColors, profileBadgePalette } from '../shared/game.js'
import { themeOptions, blindGenres } from '../shared/questions.js'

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
function withAlpha(hex, alpha) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return `rgba(255, 210, 0, ${alpha})`
  const [red, green, blue] = hex.slice(1).match(/../g).map((part) => Number.parseInt(part, 16))
  return `rgba(${red}, ${green}, ${blue}, ${Math.min(1, Math.max(0, alpha))})`
}

function cardFrame(player) {
  const design = player?.cardDesign
  if (!design || design === 'none') return undefined
  const color = /^#[0-9a-fA-F]{6}$/.test(player?.cardColor || '') ? player.cardColor : '#ffd200'
  const secondary = /^#[0-9a-fA-F]{6}$/.test(player?.cardSecondary || '') ? player.cardSecondary : color
  const intensity = Number.isFinite(Number(player?.cardIntensity)) ? Math.min(1, Math.max(0, Number(player.cardIntensity) / 100)) : 1
  const borderWidth = Number.isFinite(Number(player?.cardBorderWidth)) ? Math.min(4, Math.max(0, Number(player.cardBorderWidth))) : 1
  const radius = Number.isFinite(Number(player?.cardRadius)) ? Math.min(28, Math.max(0, Number(player.cardRadius))) : 12
  const style = { borderWidth: `${borderWidth}px`, borderRadius: `${radius}px` }
  if (borderWidth > 0) style.borderColor = color
  else style.borderColor = 'transparent'
  if (design === 'gradient') style.background = `linear-gradient(135deg, ${withAlpha(color, .24 * intensity)}, ${withAlpha(secondary, .06 * intensity)} 72%)`
  else if (design === 'glow') { style.background = 'var(--panel)'; style.boxShadow = `0 0 18px ${withAlpha(color, .42 * intensity)}, inset 0 0 14px ${withAlpha(color, .12 * intensity)}` }
  else if (design === 'neon') { style.background = 'var(--panel)'; style.boxShadow = `0 0 6px ${withAlpha(color, .85 * intensity)}, 0 0 22px ${withAlpha(color, .55 * intensity)}` }
  else if (design === 'gold') { style.borderColor = '#ffd200'; style.background = `linear-gradient(135deg, ${withAlpha('#ffd200', .2 * intensity)}, transparent 72%)`; style.boxShadow = `0 0 16px ${withAlpha('#ffd200', .38 * intensity)}` }
  else if (design === 'glass') { style.background = `linear-gradient(135deg, ${withAlpha(color, .24 * intensity)}, ${withAlpha(secondary, .08 * intensity)})`; style.backdropFilter = 'blur(6px)' }
  else if (design === 'rainbow') { style.borderColor = '#ff8ac0'; style.background = 'linear-gradient(135deg, #ff5f6d40, #ffc37140, #47cf7340, #4facfe40, #a18cd140)'; style.boxShadow = `0 0 18px ${withAlpha('#a18cd1', .42 * intensity)}` }
  else if (design === 'stripes') style.background = `repeating-linear-gradient(45deg, ${withAlpha(color, .2 * intensity)} 0 10px, transparent 10px 20px)`
  else if (design === 'sunset') { style.background = `linear-gradient(135deg, ${withAlpha('#ff7a00', .4 * intensity)}, ${withAlpha('#ff2d95', .4 * intensity)})`; style.borderColor = '#ff5a8a'; style.boxShadow = `0 0 18px ${withAlpha('#ff2d95', .38 * intensity)}` }
  else if (design === 'ocean') { style.background = `linear-gradient(135deg, ${withAlpha('#00c6ff', .3 * intensity)}, ${withAlpha('#0072ff', .3 * intensity)})`; style.borderColor = '#2aa9ff'; style.boxShadow = `0 0 18px ${withAlpha('#0072ff', .38 * intensity)}` }
  else if (design === 'fire') { style.background = `linear-gradient(135deg, ${withAlpha('#ff512f', .4 * intensity)}, ${withAlpha('#f09819', .32 * intensity)})`; style.borderColor = '#ff7a2a'; style.boxShadow = `0 0 18px ${withAlpha('#ff512f', .38 * intensity)}` }
  else if (design === 'dashed') { style.borderStyle = 'dashed'; style.borderWidth = `${Math.max(1, borderWidth)}px` }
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
      cache: 'no-store',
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
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('qc-profile-updated'))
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

export function RankedAvatar({ player, size = 'tiny', showAvatar = true }) {
  return <span className="ranked-avatar">
    {player.showRoleBadge !== false && player.badge && <span className="role-badge" aria-hidden="true">{player.badge}</span>}
    {showAvatar && <AccountAvatar player={player} size={size} />}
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
  if (!player.title || player.showRoleTitle === false) return null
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
  if (!session) return <button className="header-help" onClick={onOpen} aria-label="Connexion"><UserRound size={17} /> <span>Connexion</span></button>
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

function modeWins(stats) {
  return {
    quiz: stats?.quiz_wins ?? 0,
    blind: stats?.blind_wins ?? 0,
    rent: stats?.rent_wins ?? 0,
    personality: stats?.personality_wins ?? 0,
    arcade: stats?.arcade_wins ?? 0,
  }
}

function totalWins(stats) {
  if (Number.isFinite(Number(stats?.wins))) return Number(stats.wins)
  return Object.values(modeWins(stats)).reduce((sum, value) => sum + value, 0)
}

const themeLabels = new Map(themeOptions.map(({ id, name }) => [id, name]))
const genreLabels = new Map(blindGenres.map(({ id, name }) => [id, name]))
const radarTransitionMs = 420

function readBreakdown(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value) } catch { return {} }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

function breakdownRows(stats, kind) {
  const data = readBreakdown(kind === 'theme' ? stats?.quiz_theme_stats : stats?.blind_genre_stats)
  const labels = kind === 'theme' ? themeLabels : genreLabels
  return Object.entries(data).map(([id, entry]) => {
    const games = Math.max(0, Math.floor(Number(entry?.games) || 0))
    const wins = Math.max(0, Math.min(games, Math.floor(Number(entry?.wins) || 0)))
    return { id, label: labels.get(id) ?? id, games, wins, rate: games ? Math.round((wins / games) * 100) : 0 }
  }).filter((row) => row.games > 0).sort((a, b) => b.wins - a.wins || b.rate - a.rate || b.games - a.games)
}

function topBreakdown(stats, kind) {
  return breakdownRows(stats, kind).find((row) => row.wins > 0) ?? null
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
  const wins = modeWins(stats)
  const victories = totalWins(stats)
  const max = Math.max(1, ...modeMeta.map(({ id }) => modes[id]))
  return <section className="lb-modes-card" aria-labelledby="lb-modes-title">
    <div className="lb-modes-head"><h3 id="lb-modes-title">Modes de jeu</h3><span>{number.format(stats.games)} parties · {number.format(victories)} victoire{victories > 1 ? 's' : ''}</span></div>
    <ul>
      {modeMeta.map(({ id, label, Icon, hint }) => <li key={id}>
        <div className="lb-mode-line">
          <Tooltip tip={hint} inline>
            <span className="lb-mode-name" tabIndex={0}><Icon size={14} aria-hidden="true" /><span>{label}</span></span>
          </Tooltip>
          <span className="lb-mode-score"><b>{number.format(modes[id])}</b>{wins[id] > 0 && <span className="lb-mode-wins">🏆 {number.format(wins[id])}</span>}</span>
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

function BreakdownCard({ title, rows, emptyText }) {
  if (!rows.length) return <section className="lb-breakdown-card">
    <h3>{title}</h3>
    <p className="field-note">{emptyText}</p>
  </section>
  const top = rows.find((row) => row.wins > 0)
  return <details className="lb-breakdown-card">
    <summary>
      <span>{title}</span>
      <b>{top ? `${top.label} · ${number.format(top.wins)} 🏆` : `${rows.length} catégorie${rows.length > 1 ? 's' : ''}`}</b>
    </summary>
    <ul>
      {rows.map((row) => <li key={row.id}>
        <span className="lb-breakdown-name" title={row.label}>{row.label}</span>
        <span className="lb-breakdown-score"><b>{number.format(row.wins)}</b> victoire{row.wins > 1 ? 's' : ''} · {number.format(row.games)} partie{row.games > 1 ? 's' : ''}</span>
        <span className="lb-breakdown-rate">{row.rate} %</span>
      </li>)}
    </ul>
  </details>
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
      <StatTile label="Victoires" value={number.format(totalWins(stats))} hint="Parties où tu termines premier, tous modes confondus." />
      <StatTile label="Mauvaises réponses" value={number.format(stats.wrong)} hint="Réponses fausses aux quiz et blind tests." />
      <StatTile label="Meilleur score" value={number.format(stats.best_score)} hint="Meilleur score réalisé sur une seule partie." />
    </div>
    <ModeBars stats={stats} />
    <div className="lb-breakdown-grid">
      <BreakdownCard title="Quiz par thème" rows={breakdownRows(stats, 'theme')} emptyText="Joue un quiz en sélectionnant un ou plusieurs thèmes pour voir ton détail." />
      <BreakdownCard title="Blind test par style" rows={breakdownRows(stats, 'blind')} emptyText="Joue un blind test en sélectionnant un style musical pour voir ton détail." />
    </div>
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
        const wins = modeWins(row)
        const victories = totalWins(row)
        const topTheme = topBreakdown(row, 'theme')
        const topGenre = topBreakdown(row, 'blind')
        const total = totalQuestions(row)
        const percent = accuracyPercent(row)
        const active = row.activePoints ?? row.total_points ?? 0
        const self = Boolean(selfId && row.id === selfId)
        const photo = row.photoPreview ?? row.photo
        return <li
          key={row.id}
          className={'lb-rank-row' + (self ? ' self' : '') + (row.rank <= 3 ? ' top' : '')}
          style={cardFrame(row)}
          role="button"
          tabIndex={0}
          onClick={() => setSelected(row)}
          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(row) } }}
          aria-label={`Voir les statistiques de ${row.name}`}
        >
          {photo && <span className="lb-rank-photo" aria-hidden="true"><img src={photo} alt="" /></span>}
          <span className={'lb-rank-badge' + (row.rank <= 3 ? ' top' : '')}>
            {row.rank <= 3 && row.showRankMedal !== false && <span className="lb-rank-medal" aria-hidden="true">{['🥇', '🥈', '🥉'][row.rank - 1]}</span>}
            <span>#{row.rank}</span>
          </span>
          <RankedAvatar player={row} showAvatar={!photo} />
          <div className="lb-rank-main">
            <div className="lb-rank-top">
              <strong>
                <PlayerName player={row} /><RoleTitle player={row} /><PlayerBadges player={row} />
                {self && <small> (toi)</small>}
                {row.rank === 1 && row.showLeaderTag !== false && <span className="lb-tag leader">Leader</span>}
                {self && row.showCurrentTag !== false && <span className="lb-tag current">Actuel</span>}
              </strong>
              <span className="lb-rank-points">{row.rank === 1 && <Trophy size={15} aria-hidden="true" />}{number.format(active)} <small>pts</small></span>
            </div>
            <div className="lb-rank-meta">
              <span>{number.format(row.correct ?? 0)}/{number.format(total)} ({percent != null ? percent + ' %' : '—'})</span>
              <span>·</span>
              <span>{row.avgResponseMs != null ? responseSeconds.format(row.avgResponseMs / 1000) + ' s' : '—'}</span>
            </div>
            <span className="lb-rank-bar" aria-hidden="true"><i style={{ width: `${(active / maxPoints) * 100}%` }} /></span>
            {row.showModeBadges !== false && <div className="lb-rank-modes" aria-label="Parties par mode">
              {modeMeta.filter(({ id }) => modes[id] > 0 && (!row.modeBadges?.length || row.modeBadges.includes(id))).map(({ id, label }) => <span key={id}>{label} <b>{number.format(modes[id])}</b></span>)}
              {!modeMeta.some(({ id }) => modes[id] > 0 && (!row.modeBadges?.length || row.modeBadges.includes(id))) && <span>Aucune partie</span>}
            </div>}
            {victories > 0 && <div className="lb-rank-wins" aria-label="Victoires">
              <span className="lb-wins-total"><Trophy size={11} aria-hidden="true" /> {number.format(victories)} victoire{victories > 1 ? 's' : ''}</span>
              {modeMeta.filter(({ id }) => wins[id] > 0).map(({ id, label }) => <span key={id}>{label} <b>{number.format(wins[id])}</b></span>)}
            </div>}
            {(topTheme || topGenre) && <div className="lb-rank-specialties">
              {topTheme && <span>Quiz · {topTheme.label} <b>{number.format(topTheme.wins)}</b></span>}
              {topGenre && <span>Blind · {topGenre.label} <b>{number.format(topGenre.wins)}</b></span>}
            </div>}
          </div>
        </li>
      })}
    </ol>
    {selected && <PlayerStatsModal player={selected} onClose={() => setSelected(null)} />}
  </>
}

function bestBreakdown(players, kind) {
  let best = null
  for (const player of players) {
    for (const row of breakdownRows(player, kind)) {
      if (row.wins < 1) continue
      const score = row.wins * 1000 + row.rate * 10 + Math.min(row.games, 10)
      if (!best || score > best.score) best = { player, row, score }
    }
  }
  return best
}

function nameColorFor(player) {
  if (isCustomNameColor(player?.nameColor)) return player.nameColor
  return nameColors.find(({ id }) => id === player?.nameColor)?.hex ?? 'var(--gold)'
}

function LeaderboardHighlights({ players }) {
  const [position, setPosition] = useState(1)
  const [offset, setOffset] = useState(0)
  const [animate, setAnimate] = useState(true)
  const [dragging, setDragging] = useState(false)
  const drag = useRef(null)
  const busy = useRef(false)
  const resetTimer = useRef(null)

  useEffect(() => {
    if (animate || dragging) return
    const frame = requestAnimationFrame(() => setAnimate(true))
    return () => cancelAnimationFrame(frame)
  }, [animate, dragging, position])

  useEffect(() => () => clearTimeout(resetTimer.current), [])

  if (!players.length) return null
  const bestWinsPlayer = [...players].sort((a, b) => totalWins(b) - totalWins(a))[0]
  const bestAccuracyPlayer = players.filter((player) => totalQuestions(player) >= 10)
    .sort((a, b) => (accuracyPercent(b) ?? 0) - (accuracyPercent(a) ?? 0))[0]
  const mostGamesPlayer = [...players].sort((a, b) => (b.games ?? 0) - (a.games ?? 0))[0]
  const bestTheme = bestBreakdown(players, 'theme')
  const bestGenre = bestBreakdown(players, 'blind')
  const name = (player) => <strong className="lb-radar-name" style={{ color: nameColorFor(player) }}>{player.name}</strong>
  const items = []
  if (bestWinsPlayer && totalWins(bestWinsPlayer) > 0) items.push({
    key: 'wins',
    content: <>{name(bestWinsPlayer)} mène avec <b>{number.format(totalWins(bestWinsPlayer))} victoire{totalWins(bestWinsPlayer) > 1 ? 's' : ''}</b>.</>,
  })
  if (bestTheme) items.push({
    key: 'theme',
    content: <>{name(bestTheme.player)} est le meilleur en quiz sur <b>{bestTheme.row.label}</b> ({number.format(bestTheme.row.wins)} victoire{bestTheme.row.wins > 1 ? 's' : ''}).</>,
  })
  if (bestGenre) items.push({
    key: 'genre',
    content: <>{name(bestGenre.player)} est le meilleur en blind test sur <b>{bestGenre.row.label}</b> ({number.format(bestGenre.row.wins)} victoire{bestGenre.row.wins > 1 ? 's' : ''}).</>,
  })
  if (bestAccuracyPlayer && (accuracyPercent(bestAccuracyPlayer) ?? 0) > 0) items.push({
    key: 'accuracy',
    content: <>{name(bestAccuracyPlayer)} a le meilleur taux de réussite (<b>{accuracyPercent(bestAccuracyPlayer)} %</b>).</>,
  })
  if (mostGamesPlayer && (mostGamesPlayer.games ?? 0) > 0) items.push({
    key: 'games',
    content: <>{name(mostGamesPlayer)} a joué le plus de parties (<b>{number.format(mostGamesPlayer.games)}</b>).</>,
  })
  if (!items.length) return null

  const n = items.length
  const active = ((position - 1) % n + n) % n
  const slides = n > 1
    ? [
        { ...items[n - 1], renderKey: `clone-before-${items[n - 1].key}` },
        ...items.map((item) => ({ ...item, renderKey: item.key })),
        { ...items[0], renderKey: `clone-after-${items[0].key}` },
      ]
    : items.map((item) => ({ ...item, renderKey: item.key }))

  function startMove(nextPosition) {
    if (busy.current) return
    busy.current = true
    clearTimeout(resetTimer.current)
    setAnimate(true)
    setOffset(0)
    setPosition(nextPosition)
    const wrapTarget = nextPosition === n + 1 ? 1 : nextPosition === 0 ? n : null
    resetTimer.current = setTimeout(() => {
      if (wrapTarget !== null) {
        setAnimate(false)
        setPosition(wrapTarget)
        resetTimer.current = setTimeout(() => {
          setAnimate(true)
          busy.current = false
        }, 50)
      } else {
        busy.current = false
      }
    }, radarTransitionMs + 30)
  }
  function move(delta) {
    if (n < 2 || busy.current) return
    let base = position
    if (base <= 0) base = n
    else if (base >= n + 1) base = 1
    startMove(base + delta)
  }
  function goTo(index) {
    if (n < 1 || busy.current) return
    startMove(index + 1)
  }
  function onPointerDown(event) {
    if (n < 2 || busy.current) return
    if (event.pointerType === 'mouse') event.preventDefault()
    drag.current = { x: event.clientX, y: event.clientY, started: event.pointerType === 'mouse', pointerId: event.pointerId }
    if (drag.current.started) {
      setDragging(true)
      setAnimate(false)
      try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* ignore */ }
    }
  }
  function onPointerMove(event) {
    const current = drag.current
    if (!current) return
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    if (!current.started) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      if (Math.abs(dy) > Math.abs(dx)) { drag.current = null; return }
      current.started = true
      setDragging(true)
      setAnimate(false)
      try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* ignore */ }
    }
    if (event.cancelable) event.preventDefault()
    const width = event.currentTarget.clientWidth || 1
    setOffset(Math.max(-width, Math.min(width, dx)))
  }
  function finishDrag(event) {
    const current = drag.current
    drag.current = null
    if (!current?.started) {
      setDragging(false)
      if (!animate) setAnimate(true)
      return
    }
    const dx = event.clientX - current.x
    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    } catch { /* ignore */ }
    setDragging(false)
    setAnimate(true)
    setOffset(0)
    if (dx <= -36) move(1)
    else if (dx >= 36) move(-1)
  }
  function cancelDrag() {
    drag.current = null
    setDragging(false)
    setAnimate(true)
    setOffset(0)
  }

  const trackStyle = {
    transform: `translate3d(calc(${-position * 100}% + ${offset}px), 0, 0)`,
    transition: animate ? `transform ${radarTransitionMs}ms cubic-bezier(.2, .85, .25, 1)` : 'none',
  }

  return <section className="panel lb-highlights" aria-labelledby="lb-highlights-title">
    <div className="lb-highlights-head">
      <h2 id="lb-highlights-title">Le radar de la bande</h2>
      <div className="lb-highlights-meta"><span className="lb-radar-count">{active + 1} / {n}</span><Sparkles size={18} aria-hidden="true" /></div>
    </div>
    <div className="lb-radar-wrap">
      {n > 1 && <button type="button" className="lb-radar-arrow prev" onClick={() => move(-1)} aria-label="Statistique précédente" title="Statistique précédente"><ChevronLeft size={22} aria-hidden="true" /></button>}
      <div
        className={'lb-radar-viewport' + (dragging ? ' dragging' : '')}
        tabIndex={0}
        role="region"
        aria-label="Statistiques de la bande, glisse pour en voir d’autres"
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') { event.preventDefault(); move(1) }
          else if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1) }
        }}
      >
        <div className="lb-radar-track" style={trackStyle}>
          {slides.map((item) => <div className="lb-radar-slide" key={item.renderKey}>{item.content}</div>)}
        </div>
      </div>
      {n > 1 && <button type="button" className="lb-radar-arrow next" onClick={() => move(1)} aria-label="Statistique suivante" title="Statistique suivante"><ChevronRight size={22} aria-hidden="true" /></button>}
    </div>
    <div className="lb-radar-dots">
      {items.map((item, index) => <button
        type="button"
        key={item.key}
        className={index === active ? 'active' : ''}
        aria-label={`Statistique ${index + 1}`}
        aria-pressed={index === active}
        onClick={() => goTo(index)}
      />)}
    </div>
  </section>
}

const bannerDefaults = {
  nameColor: undefined,
  nameBackground: undefined,
  nameBackground2: undefined,
  nameBorderColor: undefined,
  nameFont: 'default',
  nameBold: false,
  nameItalic: false,
  nameUppercase: false,
  nameDecoration: 'none',
  nameAnimation: 'none',
  nameSize: 1,
  nameSpacing: 0,
  namePaddingX: 6,
  namePaddingY: 2,
  nameMarginX: 0,
  nameMarginY: 0,
  nameRadius: 999,
  nameBorderWidth: 0,
  nameShadow: 0,
  nameBackdrop: 'none',
  cardDesign: 'none',
  cardColor: undefined,
  cardSecondary: undefined,
  cardIntensity: 100,
  cardBorderWidth: 1,
  cardRadius: 12,
  showRoleBadge: true,
  showRoleTitle: true,
  showRankMedal: true,
  showLeaderTag: true,
  showCurrentTag: true,
  showModeBadges: true,
  badges: [],
  modeBadges: [],
}

function readProfileDraft(source) {
  const style = source ?? {}
  return {
    ...bannerDefaults,
    name: style.name ?? '',
    avatar: style.avatar ?? avatars[0],
    photo: style.photo,
    photoPreview: style.photoPreview,
    nameColor: style.nameColor,
    nameBackground: style.nameBackground,
    nameBackground2: style.nameBackground2,
    nameBorderColor: style.nameBorderColor,
    nameFont: style.nameFont ?? bannerDefaults.nameFont,
    nameBold: style.nameBold === true,
    nameItalic: style.nameItalic === true,
    nameUppercase: style.nameUppercase === true,
    nameDecoration: style.nameDecoration ?? bannerDefaults.nameDecoration,
    nameAnimation: style.nameAnimation ?? bannerDefaults.nameAnimation,
    nameSize: style.nameSize ?? bannerDefaults.nameSize,
    nameSpacing: style.nameSpacing ?? bannerDefaults.nameSpacing,
    namePaddingX: style.namePaddingX ?? bannerDefaults.namePaddingX,
    namePaddingY: style.namePaddingY ?? bannerDefaults.namePaddingY,
    nameMarginX: style.nameMarginX ?? bannerDefaults.nameMarginX,
    nameMarginY: style.nameMarginY ?? bannerDefaults.nameMarginY,
    nameRadius: style.nameRadius ?? bannerDefaults.nameRadius,
    nameBorderWidth: style.nameBorderWidth ?? bannerDefaults.nameBorderWidth,
    nameShadow: style.nameShadow ?? bannerDefaults.nameShadow,
    nameBackdrop: style.nameBackdrop ?? (style.nameBackground ? 'solid' : bannerDefaults.nameBackdrop),
    cardDesign: style.cardDesign ?? bannerDefaults.cardDesign,
    cardColor: style.cardColor,
    cardSecondary: style.cardSecondary,
    cardIntensity: style.cardIntensity ?? bannerDefaults.cardIntensity,
    cardBorderWidth: style.cardBorderWidth ?? bannerDefaults.cardBorderWidth,
    cardRadius: style.cardRadius ?? bannerDefaults.cardRadius,
    showRoleBadge: style.showRoleBadge !== false,
    showRoleTitle: style.showRoleTitle !== false,
    showRankMedal: style.showRankMedal !== false,
    showLeaderTag: style.showLeaderTag !== false,
    showCurrentTag: style.showCurrentTag !== false,
    showModeBadges: style.showModeBadges !== false,
    badges: Array.isArray(style.badges) ? [...style.badges] : [],
    modeBadges: Array.isArray(style.modeBadges) ? [...style.modeBadges] : [],
  }
}

function RangeControl({ label, value, min, max, step = 1, suffix = '', display, onChange }) {
  return <label className="range-control">
    <span><strong>{label}</strong><b>{display ?? `${value}${suffix}`}</b></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
  </label>
}

function ToggleRow({ label, hint, checked, onChange }) {
  return <label className="name-style-toggle">
    <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
  </label>
}

export function ProfileEditor({ account, player, onSaved, onClose, className = '' }) {
  const empty = bannerDefaults
  const photoInput = useId()
  const colorGroup = useId()
  const [draft, setDraft] = useState(() => readProfileDraft(player))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [customBadge, setCustomBadge] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const dirty = useRef(false)
  const loadedId = useRef(player?.id)

  useEffect(() => {
    if (loadedId.current === player?.id && dirty.current) return
    setDraft(readProfileDraft(player))
    setSaved(false)
    setError('')
    dirty.current = false
    loadedId.current = player?.id
  }, [player])

  const change = (changes) => {
    dirty.current = true
    setDraft((current) => ({ ...current, ...changes }))
    setSaved(false)
  }
  const preview = { ...empty, ...(player ?? {}), ...draft, name: draft.name.trim() || 'Ton pseudo' }
  const customColor = isCustomNameColor(draft.nameColor)
  const pickerColor = customColor ? draft.nameColor : nameColors.find(({ id }) => id === draft.nameColor)?.hex ?? nameColors[0].hex
  const background = isCustomNameColor(draft.nameBackground) ? draft.nameBackground : '#ffd200'
  const background2 = isCustomNameColor(draft.nameBackground2) ? draft.nameBackground2 : '#ff7ac0'
  const cardColor = isCustomNameColor(draft.cardColor) ? draft.cardColor : '#ffd200'
  const cardSecondary = isCustomNameColor(draft.cardSecondary) ? draft.cardSecondary : '#ff7ac0'
  const selectedBadges = Array.isArray(draft.badges) ? draft.badges : []
  const selectedModes = Array.isArray(draft.modeBadges) ? draft.modeBadges : []
  const previewPhoto = draft.photoPreview ?? draft.photo

  async function pickPhoto(event) {
    const file = event.currentTarget.files[0]
    event.currentTarget.value = ''
    if (!file) return
    setError('')
    setPhotoBusy(true)
    try {
      change(await preparePhoto(file))
    } catch (problem) {
      setError(problem instanceof DOMException ? 'Impossible de lire cette image.' : problem.message)
    } finally {
      setPhotoBusy(false)
    }
  }

  function toggleBadge(badge) {
    const exists = selectedBadges.includes(badge)
    if (!exists && selectedBadges.length >= 4) return
    change({ badges: exists ? selectedBadges.filter((item) => item !== badge) : [...selectedBadges, badge] })
  }

  function addCustomBadge() {
    const badge = customBadge.trim().slice(0, 16)
    if (!badge || selectedBadges.includes(badge)) return
    if (selectedBadges.length >= 4) { setError('Tu peux afficher 4 badges maximum.'); return }
    setError('')
    change({ badges: [...selectedBadges, badge] })
    setCustomBadge('')
  }

  function toggleMode(mode) {
    change({ modeBadges: selectedModes.includes(mode) ? selectedModes.filter((item) => item !== mode) : [...selectedModes, mode] })
  }

  function reset() {
    setDraft(readProfileDraft(player))
    dirty.current = false
    setSaved(false)
    setError('')
  }

  async function save() {
    if (saving) return
    const name = draft.name.trim().replace(/\s+/g, ' ').slice(0, 20)
    if (!name) { setError('Choisis un pseudo.'); return }
    setSaving(true); setError('')
    try {
      const { name: _name, avatar, photo, ...banner } = draft
      await account.updateProfile({ name, avatar, photo: photo ?? null, banner })
      dirty.current = false
      setSaved(true)
      onSaved?.()
    } catch (problem) {
      setError(problem.message)
    } finally {
      setSaving(false)
    }
  }

  return <section className={'banner-editor profile-editor' + (className ? ' ' + className : '')}>
    <div className="profile-editor-head">
      <div className="profile-editor-title"><Sparkles size={18} aria-hidden="true" /><div><h3>Modifier mon profil</h3><p>Crée ta carte, ta pillule de pseudo et tes badges.</p></div></div>
      <div className="profile-editor-actions">
        <div className="editor-mode-switch" role="group" aria-label="Niveau de personnalisation">
          <button type="button" className={!advanced ? 'active' : ''} aria-pressed={!advanced} onClick={() => setAdvanced(false)}>Simple</button>
          <button type="button" className={advanced ? 'active' : ''} aria-pressed={advanced} onClick={() => setAdvanced(true)}>Avancé</button>
        </div>
        <button className="button secondary small" type="button" onClick={reset} disabled={saving}>Réinitialiser</button>
        <button className="button primary small" type="button" onClick={save} disabled={saving}>{saving ? 'Enregistrement…' : saved ? 'Enregistré ✓' : 'Enregistrer'}</button>
        {onClose && <button className="icon-button profile-editor-close" type="button" aria-label="Fermer l’éditeur" title="Fermer" onClick={onClose}><X size={17} /></button>}
      </div>
    </div>

    <div className="banner-live profile-live" style={cardFrame(draft)}>
      {previewPhoto && <span className="lb-rank-photo profile-live-photo" aria-hidden="true"><img src={previewPhoto} alt="" /></span>}
      <RankedAvatar player={preview} size="normal" showAvatar={!previewPhoto} />
      <div className="profile-live-content">
        <div className="banner-live-name">
          <PlayerName player={preview} />
          <RoleTitle player={preview} />
          <PlayerBadges player={draft} />
        </div>
        <div className="profile-live-meta">
          {cardDesignOptions.find((option) => option.id === draft.cardDesign)?.label ?? 'Aucun cadre'}
          <span>·</span>
          {draft.nameBackdrop === 'none' ? 'Pseudo simple' : `Fond ${draft.nameBackdrop === 'solid' ? 'plein' : draft.nameBackdrop === 'gradient' ? 'dégradé' : 'verre'}`}
          {selectedModes.length > 0 && <><span>·</span>{selectedModes.map((mode) => modeMeta.find((item) => item.id === mode)?.label).filter(Boolean).join(', ')}</>}
        </div>
        <div className="profile-live-badges">
          <span className="lb-rank-modes">{selectedModes.length ? selectedModes.map((mode) => <span key={mode}>{modeMeta.find((item) => item.id === mode)?.label}</span>) : <span>Aperçu des badges de modes</span>}</span>
        </div>
      </div>
    </div>

    <div className="profile-editor-grid">
      <section className="banner-section profile-editor-card">
        <div className="banner-section-head"><h4><UserRound size={14} aria-hidden="true" /> Identité</h4><p>Ton pseudo, ton avatar et ta photo.</p></div>
        <label className="field-label">Pseudo<input value={draft.name} maxLength={20} placeholder="Ton pseudo" onChange={(event) => change({ name: event.target.value })} /></label>
        <fieldset disabled={photoBusy}>
          <div className="avatar-picker">
            {avatars.map((avatar) => <button type="button" aria-label={avatar} aria-pressed={!draft.photo && draft.avatar === avatar} key={avatar} onClick={() => { setError(''); change({ avatar, photo: undefined, photoPreview: undefined }) }}>{avatar}</button>)}
          </div>
          <div className="photo-picker">
            <input className="sr-only" type="file" id={photoInput} accept={photoFormats.join(',')} onChange={pickPhoto} />
            <label htmlFor={photoInput} className="button secondary small"><Upload size={15} /> {draft.photo ? 'Changer la photo' : 'Importer une photo'}</label>
            {draft.photo && <button className="button secondary small" type="button" onClick={() => change({ photo: undefined, photoPreview: undefined })}><Trash2 size={14} /> Retirer</button>}
          </div>
          {draft.photo && !draft.photoPreview && <p className="field-note">Réimporte ta photo originale pour une version haute qualité dans le classement.</p>}
          {photoBusy && <p className="field-note" role="status">Préparation de la photo…</p>}
        </fieldset>
      </section>

      <section className="banner-section profile-editor-card">
        <div className="banner-section-head"><h4><Sparkles size={14} aria-hidden="true" /> Bannière & cadre</h4><p>Le cadre autour de ta carte dans le classement.</p></div>
        <div className="frame-gallery">
          {cardDesignOptions.map((option) => <button
            type="button"
            key={option.id}
            className={'frame-chip' + ((draft.cardDesign ?? 'none') === option.id ? ' active' : '')}
            onClick={() => change({ cardDesign: option.id })}
            aria-pressed={(draft.cardDesign ?? 'none') === option.id}
          >
            <span className="frame-chip-preview" style={cardFrame({ ...draft, cardDesign: option.id })} />
            <span className="frame-chip-label">{option.label}</span>
          </button>)}
        </div>
        <div className="color-grid">
          <label className="banner-color-row"><span>Couleur principale</span><input type="color" value={cardColor} onChange={(event) => change({ cardColor: event.target.value })} /></label>
          {advanced && <label className="banner-color-row"><span>Couleur secondaire</span><input type="color" value={cardSecondary} onChange={(event) => change({ cardSecondary: event.target.value })} /></label>}
        </div>
        {advanced && <div className="range-grid">
          <RangeControl label="Intensité" value={draft.cardIntensity} min={0} max={100} suffix=" %" onChange={(value) => change({ cardIntensity: value })} />
          <RangeControl label="Épaisseur du bord" value={draft.cardBorderWidth} min={0} max={4} suffix=" px" onChange={(value) => change({ cardBorderWidth: value })} />
          <RangeControl label="Arrondi du cadre" value={draft.cardRadius} min={0} max={28} suffix=" px" onChange={(value) => change({ cardRadius: value })} />
        </div>}
      </section>

      <section className="banner-section profile-editor-card">
        <div className="banner-section-head"><h4><Type size={14} aria-hidden="true" /> Pillule du pseudo</h4><p>Couleur, fond, marges, padding, bordure et effets.</p></div>
        <div className="name-colors">
          {nameColors.map(({ id, label, hex }) => <label className="name-color" key={id} title={label}>
            <input className="sr-only" type="radio" name={colorGroup} value={id} checked={(draft.nameColor ?? 'default') === id} onChange={() => change({ nameColor: id })} />
            <span className="name-swatch" style={{ '--swatch': hex }} aria-hidden="true" />
            <span className="sr-only">{label}</span>
          </label>)}
          <label className="name-color name-color-custom" data-selected={customColor} title="Couleur personnalisée">
            <input className="sr-only" type="color" value={pickerColor} onChange={(event) => change({ nameColor: event.target.value })} />
            <span className="name-swatch" style={{ '--swatch': pickerColor }} aria-hidden="true" />
          </label>
        </div>
        <div className="banner-segment" role="group" aria-label="Fond du pseudo">
          {[['none', 'Aucun'], ['solid', 'Plein'], ['gradient', 'Dégradé'], ['glass', 'Verre']].map(([id, label]) => <button type="button" key={id} className={draft.nameBackdrop === id ? 'active' : ''} aria-pressed={draft.nameBackdrop === id} onClick={() => change({ nameBackdrop: id, nameBackground: draft.nameBackground ?? background, nameBackground2: draft.nameBackground2 ?? background2 })}>{label}</button>)}
        </div>
        {draft.nameBackdrop !== 'none' && <div className="color-grid">
          <label className="banner-color-row"><span>Fond 1</span><input type="color" value={background} onChange={(event) => change({ nameBackground: event.target.value })} /></label>
          {advanced && <label className="banner-color-row"><span>Fond 2</span><input type="color" value={background2} onChange={(event) => change({ nameBackground2: event.target.value })} /></label>}
          {advanced && <label className="banner-color-row"><span>Bordure</span><input type="color" value={isCustomNameColor(draft.nameBorderColor) ? draft.nameBorderColor : background} onChange={(event) => change({ nameBorderColor: event.target.value })} /></label>}
        </div>}
        {advanced && <div className="banner-grid">
          <label className="field-label">Police<select value={draft.nameFont} onChange={(event) => change({ nameFont: event.target.value })}>
            <option value="default">Par défaut</option>
            <option value="serif">Serif</option>
            <option value="mono">Monospace</option>
          </select></label>
          <label className="field-label">Décoration<select value={draft.nameDecoration} onChange={(event) => change({ nameDecoration: event.target.value })}>
            <option value="none">Aucune</option>
            <option value="underline">Souligné</option>
            <option value="boxed">Encadré</option>
          </select></label>
          <label className="field-label">Animation<select value={draft.nameAnimation} onChange={(event) => change({ nameAnimation: event.target.value })}>
            <option value="none">Aucune</option>
            <option value="shimmer">Scintillement</option>
            <option value="pulse">Pulsation</option>
          </select></label>
        </div>}
        {advanced && <div className="name-style-toggles">
          <ToggleRow label="Gras" hint="Pseudo plus épais." checked={draft.nameBold} onChange={(value) => change({ nameBold: value })} />
          <ToggleRow label="Italique" hint="Pseudo penché." checked={draft.nameItalic} onChange={(value) => change({ nameItalic: value })} />
          <ToggleRow label="Majuscules" hint="Tout en capitales." checked={draft.nameUppercase} onChange={(value) => change({ nameUppercase: value })} />
        </div>}
        <div className="range-grid">
          <RangeControl label="Marge horizontale" value={draft.nameMarginX} min={0} max={24} suffix=" px" onChange={(value) => change({ nameMarginX: value })} />
          <RangeControl label="Marge verticale" value={draft.nameMarginY} min={0} max={24} suffix=" px" onChange={(value) => change({ nameMarginY: value })} />
          <RangeControl label="Padding horizontal" value={draft.namePaddingX} min={0} max={24} suffix=" px" onChange={(value) => change({ namePaddingX: value })} />
          <RangeControl label="Padding vertical" value={draft.namePaddingY} min={0} max={16} suffix=" px" onChange={(value) => change({ namePaddingY: value })} />
          <RangeControl label="Arrondi" value={Math.min(48, draft.nameRadius)} min={0} max={48} display={draft.nameRadius >= 48 ? 'Pilule' : `${draft.nameRadius} px`} onChange={(value) => change({ nameRadius: value })} />
        </div>
        {advanced && <div className="range-grid">
          <RangeControl label="Taille" value={draft.nameSize} min={0.8} max={2} step={0.05} display={`${draft.nameSize}×`} onChange={(value) => change({ nameSize: value })} />
          <RangeControl label="Espacement" value={draft.nameSpacing} min={-1} max={4} step={0.1} suffix=" px" onChange={(value) => change({ nameSpacing: value })} />
          <RangeControl label="Bordure" value={draft.nameBorderWidth} min={0} max={4} suffix=" px" onChange={(value) => change({ nameBorderWidth: value })} />
          <RangeControl label="Halo" value={draft.nameShadow} min={0} max={20} suffix=" px" onChange={(value) => change({ nameShadow: value })} />
        </div>}
        <div className="banner-quick-row">
          <button type="button" className="button secondary small" onClick={() => change({ nameRadius: 999, namePaddingX: 8, namePaddingY: 2, nameBackdrop: draft.nameBackdrop === 'none' ? 'solid' : draft.nameBackdrop, nameBackground: draft.nameBackground ?? background })}>Pillule</button>
          <button type="button" className="button secondary small" onClick={() => change({ nameRadius: 6 })}>Arrondi doux</button>
          <button type="button" className="button secondary small" onClick={() => change({ nameRadius: 0 })}>Carré</button>
        </div>
      </section>

      <section className="banner-section profile-editor-card profile-editor-wide">
        <div className="banner-section-head"><h4><Trophy size={14} aria-hidden="true" /> Badges</h4><p>Choisis les badges visibles sur ta carte et dans le classement.</p></div>
        <div className="name-style-toggles badge-toggles">
          <ToggleRow label="Emoji du rôle" hint="L'icône au-dessus de ton avatar." checked={draft.showRoleBadge} onChange={(value) => change({ showRoleBadge: value })} />
          <ToggleRow label="Étiquette du rôle" hint="La pillule avec le nom de ton rôle." checked={draft.showRoleTitle} onChange={(value) => change({ showRoleTitle: value })} />
          <ToggleRow label="Médaille de rang" hint="🥇 🥈 🥉 dans le classement." checked={draft.showRankMedal} onChange={(value) => change({ showRankMedal: value })} />
          <ToggleRow label="Badge Leader" hint="Le tag du premier du classement." checked={draft.showLeaderTag} onChange={(value) => change({ showLeaderTag: value })} />
          <ToggleRow label="Badge Actuel" hint="Le tag sur ta propre ligne." checked={draft.showCurrentTag} onChange={(value) => change({ showCurrentTag: value })} />
          <ToggleRow label="Badges de modes" hint="Le détail des parties par mode." checked={draft.showModeBadges} onChange={(value) => change({ showModeBadges: value })} />
        </div>
        {advanced && <>
          <div className="banner-section-head"><h4>Modes affichés</h4><p>Aucun mode sélectionné = tous les modes joués.</p></div>
          <div className="mode-choice-row">
            <button type="button" className={'mode-choice' + (!selectedModes.length ? ' active' : '')} onClick={() => change({ modeBadges: [] })}>Tous</button>
            {modeMeta.map(({ id, label, Icon }) => <button type="button" key={id} className={'mode-choice' + (selectedModes.includes(id) ? ' active' : '')} aria-pressed={selectedModes.includes(id)} onClick={() => toggleMode(id)}><Icon size={14} aria-hidden="true" />{label}</button>)}
          </div>
        </>}
        <div className="banner-section-head"><h4>Badges personnels</h4><p>4 badges maximum, affichés à côté de ton pseudo.</p></div>
        <div className="badge-palette">
          {profileBadgePalette.map((badge) => <button type="button" key={badge} className={'badge-choice' + (selectedBadges.includes(badge) ? ' active' : '')} aria-pressed={selectedBadges.includes(badge)} onClick={() => toggleBadge(badge)}>{badge}</button>)}
        </div>
        <div className="badge-custom-row">
          <input value={customBadge} maxLength={16} placeholder="Autre emoji ou badge" aria-label="Badge personnalisé" onChange={(event) => setCustomBadge(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustomBadge() } }} />
          <button type="button" className="button secondary small" onClick={addCustomBadge} disabled={!customBadge.trim() || selectedBadges.length >= 4}>Ajouter</button>
          {selectedBadges.length > 0 && <button type="button" className="button secondary small" onClick={() => change({ badges: [] })}>Tout retirer</button>}
        </div>
        {selectedBadges.length > 0 && <div className="badge-selected"><span>Affichés :</span>{selectedBadges.map((badge) => <button type="button" key={badge} className="badge-selected-chip" onClick={() => toggleBadge(badge)} title="Retirer ce badge">{badge} <X size={11} /></button>)}</div>}
      </section>
    </div>

    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="profile-editor-footer">
      <p className="field-note">Les changements sont visibles par tout le monde après enregistrement.</p>
      <button className="button primary" type="button" onClick={save} disabled={saving}>{saving ? 'Enregistrement…' : saved ? 'Enregistré ✓' : 'Enregistrer mon profil'}</button>
    </div>
  </section>
}

export function LoginMenu({ account, onError }) {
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
      <>
        <ProfileEditor account={account} player={profile?.player ?? session.player} onSaved={() => {
          loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
          loadLeaderboard().then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
        }} />
        <section className="account-profile">
          <PlayerStatsGrid stats={stats} />
          {profile && <p className="account-rank">Classement : <strong>#{profile.rank}</strong> sur {number.format(profile.totalPlayers)} joueur{profile.totalPlayers > 1 ? 's' : ''}.</p>}
        </section>
      </>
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
  const [editorOpen, setEditorOpen] = useState(false)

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

  useEffect(() => {
    if (!session) return
    function refreshProfileData() {
      loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
      loadLeaderboard().then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
    }
    window.addEventListener('qc-profile-updated', refreshProfileData)
    return () => window.removeEventListener('qc-profile-updated', refreshProfileData)
  }, [session?.token, loadProfile, loadLeaderboard])

  useEffect(() => {
    if (!editorOpen) return
    function onKey(event) { if (event.key === 'Escape') setEditorOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editorOpen])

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
  const mePhoto = me?.photoPreview ?? me?.photo

  return <main className="page-width-wide game-page leaderboard-page lb-page">
    <header className="lb-page-head">
      <div className="lb-page-intro">
        <p className="lb-eyebrow">Classement général · La Bande de Quiz
          {backend && <span className={'lb-db-pill ' + (backend.comptes === 'supabase' ? 'ok' : backend.comptes === 'sqlite' ? 'warn' : '')}>
            <i aria-hidden="true" />{backend.comptes === 'supabase' ? 'classement fonctionel' : backend.comptes === 'sqlite' ? 'SQLite local' : 'Statut inconnu'}
          </span>}
        </p>
        <h1 className="display lb-title"><Trophy size={30} aria-hidden="true" /> La Bande de Quiz</h1>
        <p className="lb-sub">{number.format(leaderboard.length)} joueur{leaderboard.length > 1 ? 's' : ''} · {number.format(totalGames)} partie{totalGames > 1 ? 's' : ''} jouée{totalGames > 1 ? 's' : ''} · {modesLabel}</p>
      </div>
      <button className="button secondary" onClick={onClose}><ArrowLeft size={17} /> Retour au jeu</button>
    </header>

    <LeaderboardHighlights players={leaderboard} />

    <div className="lb-grid">
      <section className="panel lb-me-card">
        <div className="lb-card-head">
          <h2>Mon classement & statistiques</h2>
          {session && <button type="button" className="lb-logout" onClick={logout} title="Déconnexion" aria-label="Déconnexion"><LogOut size={15} /></button>}
        </div>
        {session ? <>
          <div className="lb-profile" style={cardFrame(me)}>
            {mePhoto && <span className="lb-rank-photo lb-profile-photo" aria-hidden="true"><img src={mePhoto} alt="" /></span>}
            <RankedAvatar player={me} size="normal" showAvatar={!mePhoto} />
            <div className="lb-profile-info">
              <strong><EditableName account={account} player={me} onSaved={() => {
                loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
                loadLeaderboard().then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
              }} /><RoleTitle player={me} /></strong>
              <span>#{profile?.rank ?? '—'} <small>sur {number.format(profile?.totalPlayers ?? 0)} joueur{(profile?.totalPlayers ?? 0) > 1 ? 's' : ''}</small></span>
            </div>
            <div className="lb-profile-points"><Trophy size={19} aria-hidden="true" /><strong>{number.format(profile?.stats?.total_points ?? 0)}</strong><small>pts</small></div>
          </div>
          <button className="button secondary small lb-edit-profile" type="button" onClick={() => setEditorOpen(true)}><Pencil size={14} aria-hidden="true" /> Modifier mon profil</button>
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
    {editorOpen && <div className="stats-modal" role="dialog" aria-modal="true" aria-label="Modifier mon profil" onClick={() => setEditorOpen(false)}>
      <div className="stats-modal-card profile-editor-modal" onClick={(event) => event.stopPropagation()}>
        <ProfileEditor account={account} player={me} onClose={() => setEditorOpen(false)} onSaved={() => {
          loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
          loadLeaderboard().then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
        }} />
      </div>
    </div>}
  </main>
}
