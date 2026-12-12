import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Award, Banknote, BarChart3, Bomb, Building2, Check, ChevronLeft, ChevronRight, CircleHelp, Compass, Crown, Disc3, Eye, Flame, Gamepad2, HeartHandshake, Image as ImageIcon, LayoutGrid, LogOut, MessageSquareQuote, Palette, Pencil, PenLine, Plus, RotateCcw, ShieldCheck, Sparkles, Target, Trash2, TrendingUp, Trophy, Type, Upload, UserRound, Users, X, Zap } from 'lucide-react'
import { DonorLinkBadge, PlayerName, RoleTitle, preparePhoto, photoFormats } from './profile.jsx'
import { avatars, defaultBannerLayout, isCustomNameColor, nameColors } from '../shared/game.js'
import { themeOptions, blindGenres } from '../shared/questions.js'
import { Backdrop } from './backdrop.jsx'
import { apiUrl, IS_ONLINE } from './app-env.js'
import { BannerCanvas, CardPhotoBackdrop, PodiumCollectorCard, playerPhotoUrl, readPhotoListY, readPhotoY } from './banner.jsx'

const sessionKey = 'qc-account'
const seenQuestionsKey = 'qc-seen-questions-v1'

function readLocalSeenQuestions() {
  try {
    const raw = JSON.parse(localStorage.getItem(seenQuestionsKey) || '{}')
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  } catch { return {} }
}
const number = new Intl.NumberFormat('fr-FR')
const responseSeconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// Total de questions rencontrées = bonnes + mauvaises + temps écoulé.
const totalQuestions = (stats) => (stats?.correct ?? 0) + (stats?.wrong ?? 0) + (stats?.timeouts ?? 0)
const accuracyPercent = (stats) => {
  const total = totalQuestions(stats)
  return total ? Math.round(((stats?.correct ?? 0) / total) * 100) : null
}

const cardDesignOptions = [
  { id: 'none', label: 'Minimal', customColor: false, dualColor: false },
  { id: 'gradient', label: 'Aurore', customColor: true, dualColor: true },
  { id: 'glass', label: 'Verre', customColor: true, dualColor: true },
  { id: 'neon', label: 'Néon', customColor: true, dualColor: false },
  { id: 'gold', label: 'Or', customColor: false, dualColor: false },
  { id: 'sunset', label: 'Sunset', customColor: false, dualColor: false },
  { id: 'ocean', label: 'Océan', customColor: false, dualColor: false },
  { id: 'fire', label: 'Braise', customColor: false, dualColor: false },
]

const vibrantSwatches = [
  { hex: '#ffcf00', label: 'Or' },
  { hex: '#38bdf8', label: 'Cyan' },
  { hex: '#8b5cf6', label: 'Violet' },
  { hex: '#ec4899', label: 'Rose' },
  { hex: '#10b981', label: 'Émeraude' },
  { hex: '#f97316', label: 'Orange' },
  { hex: '#ef4444', label: 'Rouge' },
  { hex: '#111318', label: 'Noir' },
]

const pillBackdropOptions = [
  { id: 'none', label: 'Aucune' },
  { id: 'solid', label: 'Pleine' },
  { id: 'gradient', label: 'Dégradé' },
  { id: 'glass', label: 'Verre' },
]

const pillRadiusOptions = [
  { value: 999, label: 'Pilule' },
  { value: 10, label: 'Arrondi' },
  { value: 4, label: 'Carré' },
]

// Style visuel du cadre et du fond de carte (aussi compatible avec photo plein cadre).
function withAlpha(hex, alpha) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return `rgba(255, 207, 0, ${alpha})`
  const [red, green, blue] = hex.slice(1).match(/../g).map((part) => Number.parseInt(part, 16))
  return `rgba(${red}, ${green}, ${blue}, ${Math.min(1, Math.max(0, alpha))})`
}

function cardFrame(player) {
  const design = player?.cardDesign
  const borderWidth = Number.isFinite(Number(player?.cardBorderWidth)) ? Math.min(4, Math.max(1, Number(player.cardBorderWidth))) : 1
  if (!design || design === 'none') {
    return borderWidth > 1 ? { borderWidth: `${borderWidth}px` } : undefined
  }
  const color = /^#[0-9a-fA-F]{6}$/.test(player?.cardColor || '') ? player.cardColor : '#ffcf00'
  const secondary = /^#[0-9a-fA-F]{6}$/.test(player?.cardSecondary || '') ? player.cardSecondary : null
  const intensity = Number.isFinite(Number(player?.cardIntensity)) ? Math.min(1, Math.max(0.2, Number(player.cardIntensity) / 100)) : 0.85
  const style = { borderWidth: `${borderWidth}px` }

  if (design === 'gradient') {
    const endColor = secondary ? withAlpha(secondary, .22 * intensity) : withAlpha(color, .07 * intensity)
    style.background = `linear-gradient(125deg, ${withAlpha(color, .34 * intensity)} 0%, ${endColor} 52%, var(--panel) 100%)`
    style.borderColor = withAlpha(color, .52)
    style.boxShadow = `inset 0 1px 0 ${withAlpha(color, .28)}`
    style['--card-tint'] = `linear-gradient(125deg, ${withAlpha(color, .30 * intensity)}, ${secondary ? withAlpha(secondary, .24 * intensity) : 'transparent'} 70%)`
  } else if (design === 'glass') {
    const endColor = secondary ? withAlpha(secondary, .20 * intensity) : 'rgba(255, 255, 255, .03)'
    style.background = `linear-gradient(155deg, rgba(255, 255, 255, .10) 0%, ${withAlpha(color, .22 * intensity)} 52%, ${endColor} 100%), var(--panel)`
    style.borderColor = withAlpha(color, .44)
    style.boxShadow = `inset 0 1px 0 rgba(255, 255, 255, .18), 0 10px 28px rgba(0, 0, 0, .32)`
    style['--card-tint'] = `linear-gradient(155deg, ${withAlpha(color, .22 * intensity)}, ${secondary ? withAlpha(secondary, .16 * intensity) : 'rgba(255,255,255,.04)'})`
  } else if (design === 'neon') {
    style.background = `radial-gradient(115% 110% at 0% 0%, ${withAlpha(color, .28 * intensity)}, transparent 62%), var(--panel-dark)`
    style.borderColor = withAlpha(color, .92)
    style.boxShadow = `0 0 0 1px ${withAlpha(color, .28)}, 0 0 ${Math.round(26 * intensity)}px ${withAlpha(color, .36 * intensity)}, inset 0 0 20px ${withAlpha(color, .14 * intensity)}`
    style['--card-tint'] = `radial-gradient(110% 100% at 0% 0%, ${withAlpha(color, .28 * intensity)}, transparent 68%)`
  } else if (design === 'gold') {
    style.background = `linear-gradient(125deg, rgba(255, 207, 0, ${(.30 * intensity).toFixed(2)}) 0%, rgba(245, 158, 11, ${(.12 * intensity).toFixed(2)}) 50%, rgba(20, 22, 25, .96) 100%)`
    style.borderColor = 'rgba(255, 207, 0, .58)'
    style.boxShadow = `inset 0 1px 0 rgba(255, 232, 133, .34), 0 10px 26px rgba(255, 207, 0, ${(.14 * intensity).toFixed(2)})`
    style['--card-tint'] = `linear-gradient(125deg, rgba(255, 207, 0, ${(.26 * intensity).toFixed(2)}), rgba(245, 158, 11, ${(.12 * intensity).toFixed(2)}) 65%, transparent)`
  } else if (design === 'sunset') {
    style.background = `linear-gradient(125deg, rgba(251, 146, 60, ${(.34 * intensity).toFixed(2)}) 0%, rgba(236, 72, 153, ${(.28 * intensity).toFixed(2)}) 56%, rgba(20, 22, 25, .95) 100%)`
    style.borderColor = 'rgba(244, 114, 182, .52)'
    style.boxShadow = 'inset 0 1px 0 rgba(253, 186, 116, .26)'
    style['--card-tint'] = `linear-gradient(125deg, rgba(251, 146, 60, ${(.30 * intensity).toFixed(2)}), rgba(236, 72, 153, ${(.24 * intensity).toFixed(2)}))`
  } else if (design === 'ocean') {
    style.background = `linear-gradient(125deg, rgba(6, 182, 212, ${(.32 * intensity).toFixed(2)}) 0%, rgba(59, 130, 246, ${(.24 * intensity).toFixed(2)}) 56%, rgba(20, 22, 25, .95) 100%)`
    style.borderColor = 'rgba(56, 189, 248, .52)'
    style.boxShadow = 'inset 0 1px 0 rgba(125, 211, 252, .24)'
    style['--card-tint'] = `linear-gradient(125deg, rgba(6, 182, 212, ${(.28 * intensity).toFixed(2)}), rgba(59, 130, 246, ${(.22 * intensity).toFixed(2)}))`
  } else if (design === 'fire') {
    style.background = `linear-gradient(125deg, rgba(239, 68, 68, ${(.34 * intensity).toFixed(2)}) 0%, rgba(245, 158, 11, ${(.24 * intensity).toFixed(2)}) 56%, rgba(20, 22, 25, .95) 100%)`
    style.borderColor = 'rgba(251, 146, 60, .54)'
    style.boxShadow = 'inset 0 1px 0 rgba(253, 186, 116, .24)'
    style['--card-tint'] = `linear-gradient(125deg, rgba(239, 68, 68, ${(.30 * intensity).toFixed(2)}), rgba(245, 158, 11, ${(.22 * intensity).toFixed(2)}))`
  } else if (design === 'glow') {
    style.background = `radial-gradient(120% 100% at 15% 0%, ${withAlpha(color, .22 * intensity)}, transparent 65%), var(--panel)`
    style.borderColor = withAlpha(color, .48)
    style.boxShadow = `0 0 20px ${withAlpha(color, .26 * intensity)}`
  } else if (design === 'rainbow') {
    style.background = 'linear-gradient(125deg, rgba(244, 114, 182, .24), rgba(251, 191, 36, .18), rgba(52, 211, 153, .18), rgba(56, 189, 248, .24)), var(--panel)'
    style.borderColor = 'rgba(196, 181, 253, .5)'
  } else if (design === 'stripes') {
    style.background = `repeating-linear-gradient(135deg, ${withAlpha(color, .15 * intensity)} 0 8px, transparent 8px 18px), var(--panel)`
    style.borderColor = withAlpha(color, .42)
  } else if (design === 'dashed') {
    style.borderStyle = 'dashed'
    style.borderColor = withAlpha(color, .62)
  }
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

export function SeenPill({ id, seenQuestions, markQuestionSeen, className = '' }) {
  const snapshot = useRef({ id: null, count: 0 })
  if (id && snapshot.current.id !== id) {
    snapshot.current = { id, count: Number(seenQuestions?.[id]) || 0 }
  }
  useEffect(() => {
    if (id) markQuestionSeen?.(id)
  }, [id])
  if (!id) return null
  const seenBefore = snapshot.current.count
  return <div
    className={`question-seen-pill ${seenBefore > 0 ? 'is-seen' : 'is-new'}${className ? ' ' + className : ''}`}
    title={seenBefore > 0 ? `Tu as déjà eu cette question ${seenBefore} fois` : 'Première fois que tu vois cette question'}
  >
    {seenBefore > 0
      ? <><RotateCcw size={13} aria-hidden="true" /> <span>{seenBefore > 1 ? `Déjà vue (${seenBefore}×)` : 'Déjà vue'}</span></>
      : <><Sparkles size={13} aria-hidden="true" /> <span>Première fois</span></>}
  </div>
}

export function useAccount() {
  const [session, setSession] = useState(readSession)
  const [googleClientId, setGoogleClientId] = useState('')
  const [style, setStyleState] = useState(null)
  const [seenQuestions, setSeenQuestions] = useState(readLocalSeenQuestions)

  useEffect(() => {
    if (!IS_ONLINE) return
    fetch(apiUrl('/api/config')).then((response) => response.json()).then((config) => setGoogleClientId(config.googleClientId || '')).catch(() => {})
    fetch(apiUrl('/api/style')).then((response) => response.json()).then((data) => setStyleState(data.style ?? null)).catch(() => {})
  }, [])

  const request = useCallback((path, options = {}) => {
    return fetch(apiUrl(path), {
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

  const loadLeaderboard = useCallback((scope = 'multi') => request(`/api/leaderboard?scope=${scope === 'solo' ? 'solo' : 'multi'}`), [request])

  const loadDonors = useCallback(() => request('/api/donors'), [request])

  const loadAdminPlayers = useCallback(() => request('/api/admin/players'), [request])

  const setPlayerRole = useCallback((id, changes) => request('/api/admin/player', { method: 'POST', body: JSON.stringify({ id, ...changes }) }), [request])
  const setPlayerDonationTotal = useCallback((playerId, amount) => request('/api/admin/player/donation', { method: 'POST', body: JSON.stringify({ playerId, amount }) }), [request])

  const createFakePlayer = useCallback((data) => request('/api/admin/player/fake', { method: 'POST', body: JSON.stringify(data) }), [request])

  const deletePlayer = useCallback((id) => request(`/api/admin/player/${encodeURIComponent(id)}`, { method: 'DELETE' }), [request])

  const loadAdminDonors = useCallback(() => request('/api/admin/donors'), [request])

  const saveDonation = useCallback((data) => request('/api/admin/donors', { method: 'POST', body: JSON.stringify(data) }), [request])

  const removeDonation = useCallback((id) => request(`/api/admin/donors/${encodeURIComponent(id)}`, { method: 'DELETE' }), [request])
  const loadDonorLinks = useCallback(() => request('/api/admin/donor-links'), [request])
  const reviewDonorLink = useCallback((id, action) => request(`/api/admin/donor-links/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify({ action }) }), [request])

  const setStyle = useCallback((next) => request('/api/style', { method: 'POST', body: JSON.stringify(next) }).then((data) => { setStyleState(data.style); return data.style }), [request])

  const loadRoles = useCallback(() => request('/api/roles'), [request])

  const setRoles = useCallback((roles) => request('/api/roles', { method: 'POST', body: JSON.stringify({ roles }) }).then((data) => data.roles), [request])

  const submitStats = useCallback((stats) => {
    if (!session?.token) return Promise.resolve(false)
    return request('/api/stats', { method: 'POST', body: JSON.stringify(stats) }).then(() => true).catch(() => false)
  }, [request, session?.token])

  useEffect(() => {
    if (!session?.token) return
    let cancelled = false
    request('/api/seen-questions').then((data) => {
      if (cancelled || !data?.seen) return
      setSeenQuestions((local) => {
        const merged = { ...local }
        for (const [id, count] of Object.entries(data.seen)) {
          merged[id] = Math.max(Number(merged[id]) || 0, Number(count) || 0)
        }
        try { localStorage.setItem(seenQuestionsKey, JSON.stringify(merged)) } catch { /* noop */ }
        return merged
      })
    }).catch(() => {})
    return () => { cancelled = true }
  }, [request, session?.token])

  const markQuestionSeen = useCallback((id) => {
    if (typeof id !== 'string' || !id) return
    setSeenQuestions((current) => {
      const next = { ...current, [id]: (Number(current[id]) || 0) + 1 }
      try { localStorage.setItem(seenQuestionsKey, JSON.stringify(next)) } catch { /* noop */ }
      return next
    })
    if (session?.token) {
      request('/api/seen-questions', { method: 'POST', body: JSON.stringify({ ids: [id] }) }).catch(() => {})
    }
  }, [request, session?.token])

  return { session, googleClientId, style, seenQuestions, markQuestionSeen, request, loginWithGoogle, logout, loadProfile, updateProfile, loadLeaderboard, loadDonors, loadAdminPlayers, setPlayerRole, setPlayerDonationTotal, createFakePlayer, deletePlayer, loadAdminDonors, saveDonation, removeDonation, loadDonorLinks, reviewDonorLink, setStyle, loadRoles, setRoles, submitStats }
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

export function AccountButton({ session, onOpen, status }) {
  if (!session) return <button className="header-help account-login-btn" onClick={onOpen} aria-label="Connexion"><UserRound size={17} /> <span>Connexion</span></button>
  return <button className="header-help account-chip" onClick={onOpen} aria-label="Mon compte et classement">
    <AccountAvatar player={session.player} size="tiny" />
    <span className="account-chip-meta">
      <span className="account-chip-name">{session.player.name}</span>
      {status && <span className="account-chip-status" data-tone={status.tone}><i aria-hidden="true" />{status.label}</span>}
    </span>
  </button>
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
  const bac = stats?.bac_games ?? 0
  const bomb = stats?.bomb_games ?? 0
  const fill = stats?.fill_games ?? 0
  const intrus = stats?.intrus_games ?? 0
  const pixel = stats?.pixel_games ?? 0
  const logos = stats?.logos_games ?? 0
  const price = stats?.price_games ?? 0
  const rent = stats?.rent_games ?? 0
  const geo = stats?.geo_games ?? 0
  const personality = stats?.personality_games ?? 0
  const arcade = stats?.arcade_games ?? 0
  const games = stats?.games ?? 0
  const quiz = stats?.quiz_games ?? Math.max(0, games - blind - bac - bomb - fill - intrus - pixel - logos - price - rent - geo - personality - arcade)
  return { quiz, blind, bac, bomb, fill, intrus, pixel, logos, price, rent, geo, personality, arcade }
}

function modeWins(stats) {
  return {
    quiz: stats?.quiz_wins ?? 0,
    blind: stats?.blind_wins ?? 0,
    bac: stats?.bac_wins ?? 0,
    bomb: stats?.bomb_wins ?? 0,
    fill: stats?.fill_wins ?? 0,
    intrus: stats?.intrus_wins ?? 0,
    pixel: stats?.pixel_wins ?? 0,
    logos: stats?.logos_wins ?? 0,
    price: stats?.price_wins ?? 0,
    rent: stats?.rent_wins ?? 0,
    geo: stats?.geo_wins ?? 0,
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
  const bac = stats?.bac_points ?? 0
  const bomb = stats?.bomb_points ?? 0
  const fill = stats?.fill_points ?? 0
  const intrus = stats?.intrus_points ?? 0
  const pixel = stats?.pixel_points ?? 0
  const logos = stats?.logos_points ?? 0
  const price = stats?.price_points ?? 0
  const rent = stats?.rent_points ?? 0
  const geo = stats?.geo_points ?? 0
  const personality = stats?.personality_points ?? 0
  const arcade = stats?.arcade_points ?? 0
  // Compatibilité avec les anciennes lignes : les points non détaillés vont au quiz.
  const detailed = quiz + blind + bac + bomb + fill + intrus + pixel + logos + price + rent + geo + personality + arcade
  return { global: total, quiz: detailed ? quiz : total, blind, bac, bomb, fill, intrus, pixel, logos, price, rent, geo, personality, arcade }
}

const modePointFilters = [
  { id: 'global', label: 'Général', filterLabel: 'Tout', field: 'total_points', hint: 'Somme des points de tous les modes.' },
  { id: 'quiz', label: 'Quiz', filterLabel: 'Quiz', field: 'quiz_points', hint: 'Points gagnés dans les quiz classiques, illustrés et adultes.' },
  { id: 'blind', label: 'Blind test', filterLabel: 'Blind tests', field: 'blind_points', hint: 'Points gagnés dans les Blind Tests Musicaux.' },
  { id: 'bac', label: 'Petit Bac', filterLabel: 'Petit Bac', field: 'bac_points', hint: 'Points gagnés au Petit Bac.' },
  { id: 'bomb', label: 'La Bombe', filterLabel: 'La Bombe', field: 'bomb_points', hint: 'Points gagnés à La Bombe / Mot Rapide.' },
  { id: 'fill', label: 'Texte à Trous', filterLabel: 'Texte à Trous', field: 'fill_points', hint: 'Points gagnés à Complète la Phrase.' },
  { id: 'intrus', label: 'L’Intrus', filterLabel: 'L’Intrus', field: 'intrus_points', hint: 'Points gagnés dans L’Intrus.' },
  { id: 'pixel', label: 'Pixel', filterLabel: 'Pixel', field: 'pixel_points', hint: 'Points gagnés dans le mode Pixel.' },
  { id: 'logos', label: 'Logos', filterLabel: 'Logos', field: 'logos_points', hint: 'Points gagnés dans Devine le Logo.' },
  { id: 'price', label: 'Juste Prix', filterLabel: 'Juste Prix', field: 'price_points', hint: 'Points gagnés dans Le Juste Prix, bonus de victoire inclus.' },
  { id: 'rent', label: 'Loyers', filterLabel: 'Loyers', field: 'rent_points', hint: 'Points gagnés dans Devine le Loyer, bonus de victoire inclus.' },
  { id: 'geo', label: 'Où suis-je ?', filterLabel: 'Où suis-je ?', field: 'geo_points', hint: 'Points gagnés dans Où suis-je ? (GeoGuessr), bonus de victoire inclus.' },
  { id: 'arcade', label: 'Arcade', filterLabel: 'Arcade', field: 'arcade_points', hint: 'Points gagnés dans Snake des potes.' },
]

const modeMeta = [
  { id: 'quiz', label: 'Quiz', Icon: CircleHelp, hint: 'Parties de quiz classique, illustré ou adulte.' },
  { id: 'blind', label: 'Blind test', Icon: Disc3, hint: 'Parties de Blind Test Musical.' },
  { id: 'bac', label: 'Petit Bac', Icon: PenLine, hint: 'Parties de Petit Bac terminées.' },
  { id: 'bomb', label: 'La Bombe', Icon: Bomb, hint: 'Parties de La Bombe terminées.' },
  { id: 'fill', label: 'Texte à Trous', Icon: MessageSquareQuote, hint: 'Parties de Complète la Phrase terminées.' },
  { id: 'intrus', label: 'L’Intrus', Icon: Eye, hint: 'Parties de L’Intrus terminées.' },
  { id: 'pixel', label: 'Pixel', Icon: LayoutGrid, hint: 'Parties du mode Pixel terminées.' },
  { id: 'logos', label: 'Logos & Marques', Icon: Award, hint: 'Parties de Devine le Logo terminées.' },
  { id: 'price', label: 'Le Juste Prix', Icon: Banknote, hint: 'Parties de Le Juste Prix terminées.' },
  { id: 'rent', label: 'Loyers', Icon: Building2, hint: 'Parties de Devine le Loyer, classique ou battle.' },
  { id: 'geo', label: 'Où suis-je ?', Icon: Compass, hint: 'Parties de Où suis-je ? (exploration 360°).' },
  { id: 'personality', label: 'Questionnaires', Icon: HeartHandshake, hint: 'Tests de personnalité terminés.' },
  { id: 'arcade', label: 'Arcade', Icon: Gamepad2, hint: 'Parties de Snake des potes terminées.' },
]

function ModeBars({ stats }) {
  const modes = modeCounts(stats)
  const wins = modeWins(stats)
  const victories = totalWins(stats)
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
  return <Backdrop onClose={onClose} label={`Statistiques de ${player.name}`} cardClassName="lb-stats-modal">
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
      {player.donor && <div className="stats-donor">
        <span className="stats-donor-icon" aria-hidden="true">{player.donor.tier === 'top' ? '💎' : '💖'}</span>
        <div className="stats-donor-text">
          <strong>{player.donor.tier === 'top' ? 'Top donateur' : 'Donateur'}</strong>
          <small>{number.format(player.donor.amount)} € versés{player.donor.since ? ` · depuis le ${new Date(player.donor.since).toLocaleDateString('fr-FR')}` : ''}</small>
          <DonorLinkBadge player={player} />
        </div>
      </div>}
      <StatsOverview stats={player} />
  </Backdrop>
}

function PlayerAvatarTile({ player, size = 'md' }) {
  const photo = player?.photoPreview ?? player?.photo ?? player?.picture
  const showRoleBadge = player?.showRoleBadge !== false && Boolean(player?.badge)
  return <span className={`lb-player-avatar size-${size}`}>
    {photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : <span className="lb-player-emoji">{player?.avatar ?? '👾'}</span>}
    {showRoleBadge && <span className="lb-avatar-badge" aria-hidden="true">{player.badge}</span>}
  </span>
}

function playerRowMeta(row, mode) {
  const parts = []
  const percent = accuracyPercent(row)
  const modes = modeCounts(row)
  const wins = modeWins(row)
  const victories = mode === 'global' ? totalWins(row) : (wins[mode] ?? 0)
  const games = mode === 'global' ? (row.games ?? 0) : (modes[mode] ?? 0)
  if (percent != null && (mode === 'global' || mode === 'quiz' || mode === 'blind')) parts.push(`${percent} %`)
  if (games > 0) parts.push(`${number.format(games)} partie${games > 1 ? 's' : ''}`)
  if (victories > 0) parts.push(`${number.format(victories)} 🏆`)
  if (!parts.length) return 'Nouveau joueur'
  return parts.join(' · ')
}

function playerWinStats(row, mode = 'global') {
  const modes = modeCounts(row)
  const winsByMode = modeWins(row)
  const wins = mode === 'global' ? totalWins(row) : (winsByMode[mode] ?? 0)
  const games = mode === 'global' ? (row?.games ?? 0) : (modes[mode] ?? 0)
  const winRate = games > 0 ? Math.round((wins / games) * 100) : 0
  return { wins, games, winRate }
}

function PodiumCard({ row, self, mode, onSelect }) {
  const active = row.activePoints ?? row.total_points ?? 0
  const { wins, winRate } = playerWinStats(row, mode)
  return <PodiumCollectorCard
    player={row}
    rank={row.rank}
    points={active}
    winRate={winRate}
    wins={wins}
    self={self}
    style={cardFrame(row)}
    onClick={() => onSelect(row)}
  />
}

function RecordWidget({ players }) {
  const [index, setIndex] = useState(0)

  if (!players.length) return null

  const bestWinsPlayer = [...players].sort((a, b) => totalWins(b) - totalWins(a))[0]
  const bestAccuracyPlayer = players.filter((player) => totalQuestions(player) >= 10)
    .sort((a, b) => (accuracyPercent(b) ?? 0) - (accuracyPercent(a) ?? 0))[0]
  const mostGamesPlayer = [...players].sort((a, b) => (b.games ?? 0) - (a.games ?? 0))[0]
  const bestTheme = bestBreakdown(players, 'theme')
  const bestGenre = bestBreakdown(players, 'blind')

  const items = []
  if (bestGenre) items.push({
    key: 'genre',
    content: <><b>{bestGenre.player.name}</b> est le meilleur en <b>{bestGenre.row.label}</b> ({number.format(bestGenre.row.wins)} victoire{bestGenre.row.wins > 1 ? 's' : ''})</>,
  })
  if (bestTheme) items.push({
    key: 'theme',
    content: <><b>{bestTheme.player.name}</b> domine le quiz en <b>{bestTheme.row.label}</b> ({number.format(bestTheme.row.wins)} victoire{bestTheme.row.wins > 1 ? 's' : ''})</>,
  })
  if (bestWinsPlayer && totalWins(bestWinsPlayer) > 0) items.push({
    key: 'wins',
    content: <><b>{bestWinsPlayer.name}</b> mène avec <b>{number.format(totalWins(bestWinsPlayer))} victoire{totalWins(bestWinsPlayer) > 1 ? 's' : ''}</b></>,
  })
  if (bestAccuracyPlayer && (accuracyPercent(bestAccuracyPlayer) ?? 0) > 0) items.push({
    key: 'accuracy',
    content: <><b>{bestAccuracyPlayer.name}</b> affiche la meilleure précision (<b>{accuracyPercent(bestAccuracyPlayer)} %</b>)</>,
  })
  if (mostGamesPlayer && (mostGamesPlayer.games ?? 0) > 0) items.push({
    key: 'games',
    content: <><b>{mostGamesPlayer.name}</b> a disputé le plus de parties (<b>{number.format(mostGamesPlayer.games)}</b>)</>,
  })
  if (!items.length) return null

  const active = items[index % items.length]

  return <section className="lb-record-card" aria-label="Record de la bande">
    <div className="lb-record-head">
      <h2>Record de la bande</h2>
      {items.length > 1 && <div className="lb-record-controls">
        <button type="button" className="lb-record-icon-btn" onClick={() => setIndex((i) => (i - 1 + items.length) % items.length)} aria-label="Record précédent"><ChevronLeft size={14} /></button>
        <button type="button" className="lb-record-icon-btn" onClick={() => setIndex((i) => (i + 1) % items.length)} aria-label="Record suivant"><ChevronRight size={14} /></button>
      </div>}
    </div>
    <div className="lb-record-box">
      <span className="lb-record-flame" aria-hidden="true"><Flame size={16} /></span>
      <p><span className="lb-record-prefix">À la une : </span>{active.content}</p>
    </div>
  </section>
}

function GlobalRankingList({ leaderboard, selfId, mode = 'global', showPodium = true }) {
  const [selected, setSelected] = useState(null)
  if (!leaderboard.length) return <p className="field-note">Aucun score enregistré pour l’instant.</p>

  const usePodium = showPodium && leaderboard.length >= 3
  const topThree = usePodium ? leaderboard.slice(0, 3) : []
  const rest = usePodium ? leaderboard.slice(3) : leaderboard
  // Ordre visuel du podium sur desktop : 2e · 1er (surélevé) · 3e
  const podiumOrder = usePodium ? [topThree[1], topThree[0], topThree[2]] : []

  return <>
    {usePodium && <div className="lb-podium" aria-label="Podium">
      {podiumOrder.map((row) => <PodiumCard
        key={row.id}
        row={row}
        self={Boolean(selfId && row.id === selfId)}
        mode={mode}
        onSelect={setSelected}
      />)}
    </div>}

    {rest.length > 0 && <ol className="lb-list">
      {rest.map((row) => {
        const active = row.activePoints ?? row.total_points ?? 0
        const self = Boolean(selfId && row.id === selfId)
        const photo = playerPhotoUrl(row)
        const showRoleBadge = row.showRoleBadge !== false && Boolean(row.badge)
        return <li key={row.id}>
          <button
            type="button"
            className={'lb-row' + (self ? ' self' : '') + (photo ? ' has-photo' : '') + (row.photoMode === 'side' ? ' photo-side' : '') + (row.rank <= 3 ? ` is-top rank-${row.rank}` : '')}
            style={cardFrame(row)}
            onClick={() => setSelected(row)}
            aria-label={`Voir les statistiques de ${row.name}`}
          >
            <CardPhotoBackdrop player={row} variant="row" />
            <span className={'lb-row-rank' + (row.rank <= 3 ? ` rank-${row.rank}` : '')}>
              {row.rank === 1 && <Crown size={12} aria-hidden="true" />}
              #{row.rank}
            </span>
            {!photo && <PlayerAvatarTile player={row} size="md" />}
            <div className="lb-row-info">
              <div className="lb-row-name">
                <PlayerName player={row} />
                <RoleTitle player={row} />
              </div>
              <span className="lb-row-meta">{playerRowMeta(row, mode)}</span>
            </div>
            <div className="lb-row-right">
              <span className="lb-row-score is-pill">
                {row.rank === 1 && <Trophy size={14} aria-hidden="true" />}
                <strong>{number.format(active)}</strong>
                <small>pts</small>
              </span>
              <ChevronRight size={15} className="lb-row-arrow" aria-hidden="true" />
            </div>
          </button>
        </li>
      })}
    </ol>}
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

  return <section className="lb-ticker" aria-label="Faits marquants de la bande">
    <span className="lb-ticker-icon" aria-hidden="true"><Sparkles size={15} /></span>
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
        {slides.map((item) => <div className="lb-ticker-slide" key={item.renderKey}>{item.content}</div>)}
      </div>
    </div>
    {n > 1 && <div className="lb-ticker-nav">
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
      <div className="lb-ticker-arrows">
        <button type="button" className="lb-ticker-btn" onClick={() => move(-1)} aria-label="Statistique précédente"><ChevronLeft size={15} aria-hidden="true" /></button>
        <button type="button" className="lb-ticker-btn" onClick={() => move(1)} aria-label="Statistique suivante"><ChevronRight size={15} aria-hidden="true" /></button>
      </div>
    </div>}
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
  layout: defaultBannerLayout,
  photoMode: 'full',
  photoY: 24,
  photoListY: 24,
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
    roles: Array.isArray(style.roles) ? [...style.roles] : [],
    modeBadges: Array.isArray(style.modeBadges) ? [...style.modeBadges] : [],
    donorMessage: style.donorMessage ?? '',
    layout: style.layout && typeof style.layout === 'object' ? { ...defaultBannerLayout, ...style.layout } : defaultBannerLayout,
    photoMode: style.photoMode === 'side' ? 'side' : 'full',
    photoY: readPhotoY(style),
    photoListY: readPhotoListY(style),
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

function ColorSwatchRow({ label, value, presets = vibrantSwatches, onChange, hint }) {
  const normalized = (value || '').toLowerCase()
  const isCustom = Boolean(normalized) && !presets.some((item) => item.hex.toLowerCase() === normalized)
  const pickerHex = /^#[0-9a-f]{6}$/i.test(value || '') ? value : presets[0].hex
  return <div className="pe-control-row">
    <div className="pe-control-label">
      <span>{label}</span>
      {hint && <small>{hint}</small>}
    </div>
    <div className="pe-swatches">
      {presets.map(({ hex, label: swatchLabel }) => <button
        type="button"
        key={hex}
        className={'pe-swatch-btn' + (normalized === hex.toLowerCase() ? ' active' : '')}
        style={{ '--swatch': hex }}
        title={swatchLabel}
        aria-label={swatchLabel}
        aria-pressed={normalized === hex.toLowerCase()}
        onClick={() => onChange(hex)}
      />)}
      <label className="pe-swatch-wrap is-custom" data-selected={isCustom} title="Couleur personnalisée">
        <input className="sr-only" type="color" value={pickerHex} onChange={(event) => onChange(event.target.value)} />
        <span className="pe-swatch" style={{ '--swatch': pickerHex }} aria-hidden="true"><Plus size={11} /></span>
      </label>
    </div>
  </div>
}

export function ProfileEditor({ account, player, rank = 1, stats, onSaved, onClose, className = '' }) {
  const empty = bannerDefaults
  const photoInput = useId()
  const colorGroup = useId()
  const [draft, setDraft] = useState(() => readProfileDraft(player))
  const [tab, setTab] = useState('pill')
  const [previewMode, setPreviewMode] = useState('podium')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const dirty = useRef(false)
  const justSaved = useRef(false)
  const loadedId = useRef(player?.id)

  useEffect(() => {
    if (loadedId.current === player?.id && dirty.current) return
    setDraft(readProfileDraft(player))
    if (justSaved.current) {
      justSaved.current = false
    } else {
      setSaved(false)
    }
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
  const pillBackdrop = draft.nameBackdrop ?? (draft.nameBackground ? 'solid' : 'none')
  const hasPillBg = pillBackdrop !== 'none'
  const pillBg1 = isCustomNameColor(draft.nameBackground) ? draft.nameBackground : '#ffcf00'
  const pillBg2 = isCustomNameColor(draft.nameBackground2) ? draft.nameBackground2 : '#ec4899'
  const pillBorderColor = isCustomNameColor(draft.nameBorderColor) ? draft.nameBorderColor : pillBg1
  const cardColor = isCustomNameColor(draft.cardColor) ? draft.cardColor : '#ffcf00'
  const cardSecondary = isCustomNameColor(draft.cardSecondary) ? draft.cardSecondary : '#8b5cf6'
  const activeDesign = draft.cardDesign ?? 'none'
  const activeDesignMeta = cardDesignOptions.find((item) => item.id === activeDesign)
  const supportsCardColor = activeDesignMeta ? activeDesignMeta.customColor : activeDesign !== 'none' && activeDesign !== 'rainbow'
  const supportsDualCardColor = activeDesignMeta?.dualColor === true
  const previewPhoto = playerPhotoUrl(preview)

  const previewPoints = stats?.total_points ?? player?.total_points ?? 1250
  const previewWinStats = playerWinStats({ ...player, ...stats }, 'global')
  const previewMeta = stats ? playerRowMeta({ ...player, ...stats }, 'global') : '78 % · 14 parties · 4 🏆'

  function selectPillBackdrop(nextBackdrop) {
    if (nextBackdrop === 'none') {
      change({ nameBackdrop: 'none', nameBackground: undefined, nameBackground2: undefined })
      return
    }
    const patch = {
      nameBackdrop: nextBackdrop,
      nameBackground: isCustomNameColor(draft.nameBackground) ? draft.nameBackground : '#ffcf00',
      namePaddingX: draft.namePaddingX && draft.namePaddingX >= 8 ? draft.namePaddingX : 11,
      namePaddingY: draft.namePaddingY && draft.namePaddingY >= 3 ? draft.namePaddingY : 3,
    }
    if ((nextBackdrop === 'gradient' || nextBackdrop === 'glass') && !isCustomNameColor(draft.nameBackground2)) {
      patch.nameBackground2 = '#ec4899'
    }
    change(patch)
  }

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
      const photoY = Number.isFinite(Number(draft.photoY)) ? Math.min(100, Math.max(0, Number(draft.photoY))) : 24
      const photoListY = Number.isFinite(Number(draft.photoListY)) ? Math.min(100, Math.max(0, Number(draft.photoListY))) : 24
      const nextLayout = {
        ...defaultBannerLayout,
        ...(banner.layout && typeof banner.layout === 'object' ? banner.layout : {}),
        photo: { x: photoListY, y: photoY, s: 2 },
      }
      justSaved.current = true
      await account.updateProfile({
        name,
        avatar,
        photo: photo ?? null,
        banner: { ...banner, photoY, photoListY, layout: nextLayout },
      })
      dirty.current = false
      setSaved(true)
      onSaved?.()
    } catch (problem) {
      justSaved.current = false
      setError(problem.message)
    } finally {
      setSaving(false)
    }
  }

  return <section className={'pe-shell profile-editor' + (className ? ' ' + className : '')}>
    <header className="pe-head">
      <div className="pe-title">
        <span className="pe-title-icon" aria-hidden="true"><Palette size={17} /></span>
        <div>
          <h3>Personnaliser ma carte</h3>
          <p>Image en grand, pilule du pseudo et style du cadre en direct.</p>
        </div>
      </div>
      {onClose && <button className="icon-button profile-editor-close" type="button" aria-label="Fermer l’éditeur" title="Fermer" onClick={onClose}><X size={17} /></button>}
    </header>

    <div className="pe-preview-stage">
      <div className="pe-preview-bar">
        <span className="pe-preview-label">Aperçu en direct</span>
        <div className="pe-preview-switch" role="group" aria-label="Format de l'aperçu">
          <button type="button" className={previewMode === 'row' ? 'active' : ''} onClick={() => setPreviewMode('row')}>Liste</button>
          <button type="button" className={previewMode === 'podium' ? 'active' : ''} onClick={() => setPreviewMode('podium')}>Podium</button>
        </div>
      </div>
      <div className={'pe-preview-frame' + (previewMode === 'podium' ? ' is-podium' : '')}>
        <BannerCanvas player={preview} rank={rank} points={previewPoints} winRate={previewWinStats.winRate} wins={previewWinStats.wins} meta={previewMeta} style={cardFrame(draft)} variant={previewMode} />
      </div>
      {previewPhoto && <div className="pe-photo-pos-bar">
        <span className="pe-photo-pos-label">Hauteur image ({previewMode === 'podium' ? 'Podium' : 'Liste'})</span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          aria-label={`Hauteur de l'image en mode ${previewMode === 'podium' ? 'Podium' : 'Liste'}`}
          value={previewMode === 'podium' ? (draft.photoY ?? 24) : (draft.photoListY ?? 24)}
          onChange={(event) => {
            const val = Number(event.target.value)
            change(previewMode === 'podium' ? { photoY: val } : { photoListY: val })
          }}
        />
        <span className="pe-photo-pos-val">{Math.round(previewMode === 'podium' ? (draft.photoY ?? 24) : (draft.photoListY ?? 24))} %</span>
      </div>}
    </div>

    <div className="pe-tabs" role="tablist" aria-label="Options de personnalisation">
      <button type="button" role="tab" aria-selected={tab === 'pill'} onClick={() => setTab('pill')}><Type size={14} /> Pilule & pseudo</button>
      <button type="button" role="tab" aria-selected={tab === 'identity'} onClick={() => setTab('identity')}><ImageIcon size={14} /> Photo & profil</button>
      <button type="button" role="tab" aria-selected={tab === 'frame'} onClick={() => setTab('frame')}><Sparkles size={14} /> Cadre & fond</button>
    </div>

    <div className="pe-tab-body">
      {tab === 'pill' && <div className="pe-section">
        <div className="pe-control-row">
          <div className="pe-control-label"><span>Couleur du texte</span></div>
          <div className="pe-swatches" role="radiogroup" aria-label="Couleur du pseudo">
            {nameColors.map(({ id, label, hex }) => <label className="pe-swatch-wrap" key={id} title={label}>
              <input className="sr-only" type="radio" name={colorGroup} value={id} checked={(draft.nameColor ?? 'default') === id} onChange={() => change({ nameColor: id })} />
              <span className="pe-swatch" style={{ '--swatch': hex }} aria-hidden="true" />
              <span className="sr-only">{label}</span>
            </label>)}
            <label className="pe-swatch-wrap is-custom" data-selected={customColor} title="Couleur personnalisée">
              <input className="sr-only" type="color" value={pickerColor} onChange={(event) => change({ nameColor: event.target.value })} />
              <span className="pe-swatch" style={{ '--swatch': pickerColor }} aria-hidden="true"><Plus size={11} /></span>
            </label>
          </div>
        </div>

        <div className="pe-control-row">
          <div className="pe-control-label"><span>Pilule du pseudo</span></div>
          <div className="pe-segment" role="group" aria-label="Fond de la pilule">
            {pillBackdropOptions.map((opt) => <button
              key={opt.id}
              type="button"
              className={pillBackdrop === opt.id ? 'active' : ''}
              aria-pressed={pillBackdrop === opt.id}
              onClick={() => selectPillBackdrop(opt.id)}
            >{opt.label}</button>)}
          </div>
        </div>

        {hasPillBg && <>
          <ColorSwatchRow
            label={pillBackdrop === 'gradient' || pillBackdrop === 'glass' ? 'Couleur 1' : 'Couleur de fond'}
            value={pillBg1}
            onChange={(hex) => change({ nameBackground: hex, nameBackdrop: pillBackdrop })}
          />
          {(pillBackdrop === 'gradient' || pillBackdrop === 'glass') && <ColorSwatchRow
            label="Couleur 2"
            value={pillBg2}
            onChange={(hex) => change({ nameBackground2: hex, nameBackdrop: pillBackdrop })}
          />}

          <div className="pe-control-grid">
            <div className="pe-control-stack">
              <span className="pe-mini-label">Forme</span>
              <div className="pe-segment">
                {pillRadiusOptions.map((opt) => <button
                  key={opt.value}
                  type="button"
                  className={(draft.nameRadius ?? 999) === opt.value ? 'active' : ''}
                  onClick={() => change({ nameRadius: opt.value })}
                >{opt.label}</button>)}
              </div>
            </div>
            <div className="pe-control-stack">
              <span className="pe-mini-label">Contour</span>
              <div className="pe-segment">
                {[{ value: 0, label: 'Sans' }, { value: 1, label: 'Fin' }, { value: 2, label: 'Épais' }].map((opt) => <button
                  key={opt.value}
                  type="button"
                  className={(draft.nameBorderWidth ?? 0) === opt.value ? 'active' : ''}
                  onClick={() => change({ nameBorderWidth: opt.value })}
                >{opt.label}</button>)}
              </div>
            </div>
            <div className="pe-control-stack">
              <span className="pe-mini-label">Lueur</span>
              <div className="pe-segment">
                {[{ value: 0, label: 'Off' }, { value: 10, label: 'Douce' }, { value: 18, label: 'Forte' }].map((opt) => <button
                  key={opt.value}
                  type="button"
                  className={(draft.nameShadow ?? 0) === opt.value ? 'active' : ''}
                  onClick={() => change({ nameShadow: opt.value })}
                >{opt.label}</button>)}
              </div>
            </div>
          </div>

          {(draft.nameBorderWidth ?? 0) > 0 && <ColorSwatchRow
            label="Couleur du contour"
            value={pillBorderColor}
            onChange={(hex) => change({ nameBorderColor: hex })}
          />}
        </>}

        <div className="pe-divider" />

        <div className="pe-control-grid two-col">
          <div className="pe-control-stack">
            <span className="pe-mini-label">Police</span>
            <div className="pe-segment">
              {[{ id: 'default', label: 'Sans' }, { id: 'serif', label: 'Serif' }, { id: 'mono', label: 'Mono' }].map((opt) => <button
                key={opt.id}
                type="button"
                className={(draft.nameFont ?? 'default') === opt.id ? 'active' : ''}
                onClick={() => change({ nameFont: opt.id })}
              >{opt.label}</button>)}
            </div>
          </div>
          <div className="pe-control-stack">
            <span className="pe-mini-label">Style</span>
            <div className="pe-toggle-pills">
              <button type="button" className={draft.nameBold ? 'active' : ''} aria-pressed={draft.nameBold} onClick={() => change({ nameBold: !draft.nameBold })}><b>Gras</b></button>
              <button type="button" className={draft.nameItalic ? 'active' : ''} aria-pressed={draft.nameItalic} onClick={() => change({ nameItalic: !draft.nameItalic })}><i>Italique</i></button>
              <button type="button" className={draft.nameUppercase ? 'active' : ''} aria-pressed={draft.nameUppercase} onClick={() => change({ nameUppercase: !draft.nameUppercase })}>MAJ</button>
            </div>
          </div>
        </div>

        <div className="pe-control-row">
          <div className="pe-control-label"><span>Animation</span></div>
          <div className="pe-segment">
            {[{ id: 'none', label: 'Aucune' }, { id: 'shimmer', label: 'Reflet' }, { id: 'pulse', label: 'Pulse' }].map((opt) => <button
              key={opt.id}
              type="button"
              className={(draft.nameAnimation ?? 'none') === opt.id ? 'active' : ''}
              onClick={() => change({ nameAnimation: opt.id })}
            >{opt.label}</button>)}
          </div>
        </div>
      </div>}

      {tab === 'identity' && <div className="pe-section">
        <div className="pe-identity-row">
          <div className="pe-name-field">
            <label className="pe-mini-label" htmlFor={`${photoInput}-name`}>Pseudo</label>
            <input id={`${photoInput}-name`} value={draft.name} maxLength={20} placeholder="Ton pseudo" onChange={(event) => change({ name: event.target.value })} />
          </div>
          <div className="pe-photo-actions">
            <input className="sr-only" type="file" id={photoInput} accept={photoFormats.join(',')} onChange={pickPhoto} disabled={photoBusy} />
            <label htmlFor={photoInput} className="button primary small">
              <Upload size={14} /> {photoBusy ? 'Envoi…' : draft.photo ? 'Changer photo' : 'Importer photo'}
            </label>
            {draft.photo && <button className="icon-button pe-remove-photo" type="button" aria-label="Retirer la photo" title="Retirer la photo" onClick={() => change({ photo: undefined, photoPreview: undefined })} disabled={photoBusy}><Trash2 size={14} /></button>}
          </div>
        </div>

        {previewPhoto && <>
          <div className="pe-control-row">
            <div className="pe-control-label">
              <span>Affichage en mode liste</span>
              <small>Comment ta photo remplit ta ligne du classement</small>
            </div>
            <div className="pe-segment" role="group" aria-label="Affichage de l'image">
              <button type="button" className={(draft.photoMode ?? 'full') === 'full' ? 'active' : ''} onClick={() => change({ photoMode: 'full' })}>Plein cadre</button>
              <button type="button" className={draft.photoMode === 'side' ? 'active' : ''} onClick={() => change({ photoMode: 'side' })}>Fondu gauche</button>
            </div>
          </div>
          <div className="pe-control-grid two-col">
            <RangeControl
              label="Hauteur Podium"
              value={Math.round(draft.photoY ?? 24)}
              min={0}
              max={100}
              suffix=" %"
              onChange={(value) => { setPreviewMode('podium'); change({ photoY: value }) }}
            />
            <RangeControl
              label="Hauteur Liste"
              value={Math.round(draft.photoListY ?? 24)}
              min={0}
              max={100}
              suffix=" %"
              onChange={(value) => { setPreviewMode('row'); change({ photoListY: value }) }}
            />
          </div>
        </>}

        <div className="pe-control-stack">
          <span className="pe-mini-label">Ou choisir un avatar emoji</span>
          <div className="pe-avatars" role="group" aria-label="Choisir un avatar">
            {avatars.map((avatar) => <button
              type="button"
              key={avatar}
              className="pe-avatar-btn"
              aria-label={avatar}
              aria-pressed={!draft.photo && draft.avatar === avatar}
              disabled={photoBusy}
              onClick={() => { setError(''); change({ avatar, photo: undefined, photoPreview: undefined }) }}
            >{avatar}</button>)}
          </div>
        </div>
      </div>}

      {tab === 'frame' && <div className="pe-section">
        <div className="pe-control-stack">
          <span className="pe-mini-label">Thème du cadre & du fond</span>
          <div className="pe-themes">
            {cardDesignOptions.map((option) => <button
              type="button"
              key={option.id}
              className={'pe-theme-card' + (activeDesign === option.id ? ' active' : '')}
              onClick={() => change({ cardDesign: option.id })}
              aria-pressed={activeDesign === option.id}
            >
              <span className="pe-theme-swatch" style={cardFrame({ ...draft, cardDesign: option.id })} />
              <span className="pe-theme-label">{option.label}</span>
            </button>)}
          </div>
        </div>

        {supportsCardColor && <ColorSwatchRow
          label={supportsDualCardColor ? 'Couleur principale' : 'Couleur du cadre'}
          value={cardColor}
          onChange={(hex) => change({ cardColor: hex })}
        />}
        {supportsDualCardColor && <ColorSwatchRow
          label="Couleur secondaire"
          value={cardSecondary}
          onChange={(hex) => change({ cardSecondary: hex })}
        />}

        <div className="pe-control-grid two-col">
          <div className="pe-control-stack">
            <span className="pe-mini-label">Épaisseur du contour</span>
            <div className="pe-segment">
              {[{ value: 1, label: 'Fin' }, { value: 2, label: 'Moyen' }, { value: 3, label: 'Épais' }].map((opt) => <button
                key={opt.value}
                type="button"
                className={(draft.cardBorderWidth ?? 1) === opt.value ? 'active' : ''}
                onClick={() => change({ cardBorderWidth: opt.value })}
              >{opt.label}</button>)}
            </div>
          </div>
          {activeDesign !== 'none' && <div className="pe-control-stack">
            <span className="pe-mini-label">Intensité du fond</span>
            <div className="pe-segment">
              {[{ value: 50, label: 'Subtil' }, { value: 80, label: 'Normal' }, { value: 100, label: 'Intense' }].map((opt) => <button
                key={opt.value}
                type="button"
                className={(draft.cardIntensity ?? 100) === opt.value ? 'active' : ''}
                onClick={() => change({ cardIntensity: opt.value })}
              >{opt.label}</button>)}
            </div>
          </div>}
        </div>
      </div>}
    </div>

    {error && <p className="error-text" role="alert">{error}</p>}
    <footer className="pe-footer">
      <button className="button secondary small" type="button" onClick={reset} disabled={saving}><RotateCcw size={13} /> Réinitialiser</button>
      <button className="button primary small" type="button" onClick={save} disabled={saving}>
        {saved ? <><Check size={14} /> Enregistré</> : saving ? 'Enregistrement…' : 'Enregistrer'}
      </button>
    </footer>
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
      <li><Trophy size={15} /> Rôles et titres</li>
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
  const { session, logout, loadProfile, loadLeaderboard } = account
  const [profile, setProfile] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [scope, setScope] = useState('multi')
  const [tab, setTab] = useState('style')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    loadLeaderboard(scope)
      .then((data) => { if (!cancelled) setLeaderboard(data.players ?? []) })
      .catch((problem) => { if (!cancelled) setError(problem.message) })
    if (session) {
      loadProfile()
        .then((data) => { if (!cancelled && data) setProfile(data) })
        .catch(() => {})
    }
    return () => { cancelled = true }
  }, [session?.token, scope, loadLeaderboard, loadProfile, session])

  const stats = scope === 'solo' ? (profile?.soloStats ?? null) : profile?.stats
  const activeRank = scope === 'solo' ? (profile?.soloRank ?? profile?.rank) : profile?.rank
  const isGuest = !session

  const refresh = () => {
    loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
    loadLeaderboard(scope).then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
  }

  const scopeToggle = <div className="lb-scope-switch is-compact" role="group" aria-label="Type de statistiques">
    <button type="button" className="lb-scope-btn" aria-pressed={scope === 'multi'} onClick={() => setScope('multi')}><Users size={13} aria-hidden="true" /> Multijoueur</button>
    <button type="button" className="lb-scope-btn" aria-pressed={scope === 'solo'} onClick={() => setScope('solo')}><UserRound size={13} aria-hidden="true" /> Solo</button>
  </div>

  return <div className="account-panel">
    <section className="account-head">
      {session ? <>
        <PlayerAvatarTile player={profile?.player ?? session.player} size="sm" />
        <div className="account-identity">
          <strong><EditableName account={account} player={profile?.player ?? session.player} onSaved={refresh} /><RoleTitle player={session.player} /></strong>
          {session.player.email && <small>{session.player.email}</small>}
          {(profile?.player ?? session.player)?.donor && <small className="account-donor">{(profile?.player ?? session.player).donor.tier === 'top' ? '💎 Top donateur' : '💖 Donateur'} · {number.format((profile?.player ?? session.player).donor.amount)} € versés</small>}
          <DonorLinkBadge player={profile?.player ?? session.player} />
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
      <>
        <LoginMenu account={account} onError={setError} />
        <section className="account-board">
          <div className="section-head"><h2>Classement</h2>{scopeToggle}</div>
          <GlobalRankingList leaderboard={leaderboard} selfId={null} showPodium={false} />
        </section>
      </>
    ) : (
      <>
        <div className="account-tabs" role="tablist" aria-label="Sections du compte">
          <button type="button" role="tab" aria-selected={tab === 'style'} onClick={() => setTab('style')}><Palette size={14} /> Ma carte</button>
          <button type="button" role="tab" aria-selected={tab === 'stats'} onClick={() => setTab('stats')}><BarChart3 size={14} /> Mes stats</button>
          <button type="button" role="tab" aria-selected={tab === 'board'} onClick={() => setTab('board')}><Trophy size={14} /> Classement</button>
        </div>

        {tab === 'style' && <ProfileEditor account={account} player={profile?.player ?? session.player} rank={profile?.rank ?? 1} stats={profile?.stats} onSaved={refresh} />}
        {tab === 'stats' && <section className="account-profile">
          <div className="account-scope-bar">{scopeToggle}</div>
          <PlayerStatsGrid stats={stats} />
          {profile && <p className="account-rank">Classement ({scope === 'solo' ? 'Solo' : 'Multijoueur'}) : <strong>#{activeRank}</strong> sur {number.format(profile.totalPlayers)} joueur{profile.totalPlayers > 1 ? 's' : ''}.</p>}
        </section>}
        {tab === 'board' && <section className="account-board is-flat">
          <div className="account-scope-bar">{scopeToggle}</div>
          <GlobalRankingList leaderboard={leaderboard} selfId={session?.player?.id} showPodium={false} />
        </section>}
      </>
    )}

    {error && <p className="error-text" role="alert">{error}</p>}
    {session?.player?.role === 'admin' && <AdminPanel account={account} />}
  </div>
}

export function AdminPanel({ account }) {
  const { session, loadAdminPlayers, setPlayerRole, setPlayerDonationTotal, createFakePlayer, deletePlayer, loadRoles } = account
  const [players, setPlayers] = useState([])
  const [roles, setRolesList] = useState([])
  const [error, setError] = useState('')
  const [drafts, setDrafts] = useState({})
  const [donationDrafts, setDonationDrafts] = useState({})
  const [confirmDelete, setConfirmDelete] = useState('')
  const [busyId, setBusyId] = useState('')
  const [showFakeForm, setShowFakeForm] = useState(false)
  const [creatingFake, setCreatingFake] = useState(false)
  const [fakeForm, setFakeForm] = useState({
    name: '', avatar: '', role: '', mode: 'quiz',
    totalPoints: '4500', games: '8', wins: '3', correct: '32', wrong: '12', bestStreak: '7',
  })

  useEffect(() => {
    let cancelled = false
    loadAdminPlayers().then((data) => { if (!cancelled) setPlayers(data.players ?? []) }).catch((problem) => { if (!cancelled) setError(problem.message) })
    loadRoles().then((data) => { if (!cancelled) setRolesList(data.roles ?? []) }).catch(() => {})
    return () => { cancelled = true }
  }, [loadAdminPlayers, loadRoles])

  function selectedRoles(player) {
    if (drafts[player.id]?.roles !== undefined) return drafts[player.id].roles
    if (Array.isArray(player.roles) && player.roles.length) return player.roles
    return player.role ? [player.role] : []
  }

  function toggleRole(player, roleId) {
    const current = selectedRoles(player)
    const next = current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId]
    setDrafts((draftState) => ({ ...draftState, [player.id]: { roles: next } }))
  }

  async function save(id, player) {
    setError('')
    try {
      const roles = selectedRoles(player)
      const data = await setPlayerRole(id, { roles })
      const updatedPlayer = data?.player ?? data
      setPlayers((list) => list.map((item) => (item.id === id ? { ...item, ...updatedPlayer } : item)))
      setDrafts((current) => { const next = { ...current }; delete next[id]; return next })
    } catch (problem) {
      setError(problem.message)
    }
  }

  async function saveDonationTotal(player) {
    const raw = donationDrafts[player.id] !== undefined ? donationDrafts[player.id] : (player.donor?.amount ?? 0)
    setError('')
    try {
      await setPlayerDonationTotal(player.id, Number(raw) || 0)
      const data = await loadAdminPlayers()
      setPlayers(data.players ?? [])
      setDonationDrafts((current) => { const next = { ...current }; delete next[player.id]; return next })
    } catch (problem) {
      setError(problem.message)
    }
  }

  async function handleCreateFake(random = false, event) {
    if (event) event.preventDefault()
    if (creatingFake) return
    setCreatingFake(true)
    setError('')
    try {
      const payload = random
        ? { random: true, role: fakeForm.role || null }
        : {
            random: false,
            name: fakeForm.name,
            avatar: fakeForm.avatar || undefined,
            role: fakeForm.role || null,
            mode: fakeForm.mode,
            totalPoints: Number(fakeForm.totalPoints) || 0,
            games: Number(fakeForm.games) || 1,
            wins: Number(fakeForm.wins) || 0,
            correct: Number(fakeForm.correct) || 0,
            wrong: Number(fakeForm.wrong) || 0,
            bestStreak: Number(fakeForm.bestStreak) || 0,
          }
      const data = await createFakePlayer(payload)
      if (data.player) setPlayers((list) => [...list, data.player])
      if (!random) setFakeForm((current) => ({ ...current, name: '' }))
    } catch (problem) {
      setError(problem.message)
    } finally {
      setCreatingFake(false)
    }
  }

  async function handleDelete(id) {
    if (busyId) return
    setBusyId(id)
    setError('')
    try {
      await deletePlayer(id)
      setPlayers((list) => list.filter((item) => item.id !== id))
      setConfirmDelete('')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusyId('')
    }
  }

  return <section className="admin-panel">
    <div className="section-head"><h2>Administration · Joueurs &amp; rôles</h2><ShieldCheck size={20} /></div>
    <p className="field-note">Coche <strong>plusieurs rôles</strong> par compte (les pastilles s’affichent côte à côte à côté du pseudo). Crée des comptes fake pour tester le classement ou supprime un compte. Les pastilles 💖/💎 des donateurs restent attribuées depuis la page <a href="/malbroye">/malbroye</a>.</p>
    <div className="admin-fake-bar">
      <button type="button" className="button secondary small" onClick={() => handleCreateFake(true)} disabled={creatingFake}>
        <Sparkles size={14} /> {creatingFake ? 'Création…' : 'Générer un faux joueur'}
      </button>
      <button type="button" className="button secondary small" onClick={() => setShowFakeForm((value) => !value)}>
        <Plus size={14} /> {showFakeForm ? 'Masquer le formulaire' : 'Compte fake personnalisé'}
      </button>
    </div>
    {showFakeForm && <form className="admin-fake-form" onSubmit={(event) => handleCreateFake(false, event)}>
      <div className="admin-fake-grid">
        <label className="field-label">Pseudo<input value={fakeForm.name} maxLength={20} placeholder="Aléatoire si vide" onChange={(event) => setFakeForm((f) => ({ ...f, name: event.target.value }))} /></label>
        <label className="field-label">Avatar<select value={fakeForm.avatar} onChange={(event) => setFakeForm((f) => ({ ...f, avatar: event.target.value }))}>
          <option value="">Aléatoire</option>
          {avatars.map((emoji) => <option key={emoji} value={emoji}>{emoji}</option>)}
        </select></label>
        <label className="field-label">Rôle<select value={fakeForm.role} onChange={(event) => setFakeForm((f) => ({ ...f, role: event.target.value }))}>
          <option value="">Aucun rôle</option>
          {roles.map((role) => <option key={role.id} value={role.id}>{role.badge} {role.label}</option>)}
        </select></label>
        <label className="field-label">Mode<select value={fakeForm.mode} onChange={(event) => setFakeForm((f) => ({ ...f, mode: event.target.value }))}>
          {modeMeta.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label className="field-label">Points<input type="number" min="0" value={fakeForm.totalPoints} onChange={(event) => setFakeForm((f) => ({ ...f, totalPoints: event.target.value }))} /></label>
        <label className="field-label">Parties<input type="number" min="1" value={fakeForm.games} onChange={(event) => setFakeForm((f) => ({ ...f, games: event.target.value }))} /></label>
        <label className="field-label">Victoires<input type="number" min="0" value={fakeForm.wins} onChange={(event) => setFakeForm((f) => ({ ...f, wins: event.target.value }))} /></label>
        <label className="field-label">Bonnes rép.<input type="number" min="0" value={fakeForm.correct} onChange={(event) => setFakeForm((f) => ({ ...f, correct: event.target.value }))} /></label>
        <label className="field-label">Mauvaises<input type="number" min="0" value={fakeForm.wrong} onChange={(event) => setFakeForm((f) => ({ ...f, wrong: event.target.value }))} /></label>
        <label className="field-label">Meilleure série<input type="number" min="0" value={fakeForm.bestStreak} onChange={(event) => setFakeForm((f) => ({ ...f, bestStreak: event.target.value }))} /></label>
      </div>
      <button type="submit" className="button primary small" disabled={creatingFake}>
        <Plus size={14} /> {creatingFake ? 'Création…' : 'Créer ce compte fake'}
      </button>
    </form>}
    {error && <p className="error-text" role="alert">{error}</p>}
    {players.length === 0 ? <p className="field-note">Aucun compte enregistré.</p> : <ul className="admin-list">
      {players.map((player) => {
        const isSelf = session?.player?.id === player.id
        const isFake = !player.email || String(player.id).startsWith('fake-')
        return <li key={player.id}>
          <RankedAvatar player={player} />
          <div className="admin-player">
            <strong>{player.name}<RoleTitle player={player} /></strong>
            <small>{isFake ? 'Compte fake' : player.email} · {number.format(player.total_points ?? 0)} pts · {number.format(player.games ?? 0)} parties</small>
            {player.donor && <small className="donor-tag">{player.donor.tier === 'top' ? '💎 Top donateur' : '💖 Donateur'} · {number.format(player.donor.amount)} € cumulés</small>}
            <div className="admin-controls">
              <div className="admin-role-checks">
                {roles.map((role) => {
                  const checked = selectedRoles(player).includes(role.id)
                  return <label key={role.id} className={'admin-role-check' + (checked ? ' is-on' : '')}>
                    <input type="checkbox" checked={checked} onChange={() => toggleRole(player, role.id)} />
                    <span>{role.badge} {role.label}</span>
                  </label>
                })}
              </div>
              <button className="button primary small" onClick={() => save(player.id, player)}>OK</button>
              {!isSelf && (confirmDelete === player.id ? <>
                <button type="button" className="button primary small admin-delete-confirm" onClick={() => handleDelete(player.id)} disabled={busyId === player.id}>
                  {busyId === player.id ? '…' : 'Confirmer'}
                </button>
                <button type="button" className="button secondary small" onClick={() => setConfirmDelete('')} disabled={busyId === player.id}>Annuler</button>
              </> : <button type="button" className="button secondary small admin-delete-btn" aria-label={`Supprimer ${player.name}`} title="Supprimer du classement" onClick={() => setConfirmDelete(player.id)}>
                <Trash2 size={14} />
              </button>)}
            </div>
            {!isFake && <div className="admin-donation-row">
              <span className="admin-donation-label">💰 Don (€)</span>
              <input
                className="admin-badge-input"
                type="number"
                min="0"
                step="0.5"
                value={donationDrafts[player.id] !== undefined ? donationDrafts[player.id] : (player.donor?.amount ?? '')}
                placeholder="0"
                title="Montant total donné. Remplace les dons existants de ce joueur."
                onChange={(event) => setDonationDrafts((current) => ({ ...current, [player.id]: event.target.value }))}
              />
              <button type="button" className="button secondary small" onClick={() => saveDonationTotal(player)}>Définir</button>
              {player.donor && <span className="admin-donation-current">compte comme {player.donor.tier === 'top' ? '💎 Top donateur' : '💖 Donateur'}</span>}
            </div>}
          </div>
        </li>
      })}
    </ul>}
  </section>
}

export function DonationAdmin({ account, players: providedPlayers, heading = true }) {
  const { loadAdminDonors, saveDonation, removeDonation, loadAdminPlayers, request, setPlayerRole, loadRoles } = account
  const [donations, setDonations] = useState([])
  const [ranking, setRanking] = useState([])
  const [players, setPlayers] = useState(providedPlayers ?? [])
  const [roles, setRoles] = useState([])
  const [roleDrafts, setRoleDrafts] = useState({})
  const [roleBusyId, setRoleBusyId] = useState('')
  const [donorMessageDrafts, setDonorMessageDrafts] = useState({})
  const [donorMessageBusyId, setDonorMessageBusyId] = useState('')
  const [form, setForm] = useState({ email: '', amount: '10', date: today(), playerId: '' })
  const [edits, setEdits] = useState({})
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [testBusy, setTestBusy] = useState(false)
  const [testNotice, setTestNotice] = useState('')

  useEffect(() => {
    if (providedPlayers) setPlayers(providedPlayers)
  }, [providedPlayers])

  useEffect(() => {
    if (providedPlayers) return
    let cancelled = false
    loadAdminPlayers()
      .then((data) => { if (!cancelled) setPlayers(data.players ?? []) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [providedPlayers, loadAdminPlayers])

  useEffect(() => {
    let cancelled = false
    loadAdminDonors()
      .then((data) => { if (!cancelled) apply(data) })
      .catch((problem) => { if (!cancelled) setError(problem.message) })
    return () => { cancelled = true }
  }, [loadAdminDonors])

  useEffect(() => {
    let cancelled = false
    loadRoles().then((data) => { if (!cancelled) setRoles(data.roles ?? []) }).catch(() => {})
    return () => { cancelled = true }
  }, [loadRoles])

  function apply(data) {
    setDonations(data?.donations ?? [])
    setRanking(data?.ranking ?? [])
    setEdits({})
  }

  const email = form.email.trim().toLowerCase()
  const matched = email ? players.find((player) => player.email && player.email.toLowerCase() === email) : null

  async function handleAdd(event) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const data = await saveDonation({
        email: form.email,
        amount: Number(form.amount),
        date: form.date,
        playerId: form.playerId || matched?.id || null,
      })
      apply(data)
      setForm({ email: '', amount: '10', date: today(), playerId: '' })
    } catch (problem) {
      setError(problem.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleUpdate(donation) {
    if (busyId) return
    const draft = edits[donation.id] ?? {}
    setBusyId(donation.id)
    setError('')
    try {
      const data = await saveDonation({
        id: donation.id,
        email: donation.email,
        amount: Number(draft.amount ?? donation.amount),
        date: donation.date,
        playerId: draft.playerId !== undefined ? (draft.playerId || null) : (donation.playerId ?? null),
        handled: donation.handled === true,
      })
      apply(data)
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusyId('')
    }
  }

  async function handleToggleHandled(donation) {
    if (busyId) return
    setBusyId(donation.id)
    setError('')
    try {
      const data = await saveDonation({
        id: donation.id,
        email: donation.email,
        amount: donation.amount,
        date: donation.date,
        playerId: donation.playerId ?? null,
        handled: !donation.handled,
      })
      apply(data)
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusyId('')
    }
  }

  async function handleRemove(id) {
    if (busyId) return
    setBusyId(id)
    setError('')
    try {
      apply(await removeDonation(id))
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusyId('')
    }
  }

  async function handleTestEmail() {
    if (testBusy) return
    setTestBusy(true)
    setTestNotice('')
    try {
      const amount = Number(form.amount) || 10
      const data = await request('/api/admin/test-donation', { method: 'POST', body: JSON.stringify({ amount }) })
      const to = (data.sentTo ?? []).join(', ') || 'ton email admin'
      const pseudo = account.session?.player?.name ? ` avec le pseudo « ${account.session.player.name} »` : ''
      setTestNotice(`✅ Email de test envoyé à ${to}${pseudo}. Vérifie ta boîte mail.`)
    } catch (problem) {
      setTestNotice('❌ ' + (problem.message || 'Envoi impossible.'))
    } finally {
      setTestBusy(false)
    }
  }

  function donorRoles(player) {
    if (roleDrafts[player.id] !== undefined) return roleDrafts[player.id]
    if (Array.isArray(player.roles) && player.roles.length) return player.roles
    return player.role ? [player.role] : []
  }

  function toggleDonorRole(player, roleId) {
    const current = donorRoles(player)
    const next = current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId]
    setRoleDrafts((draftState) => ({ ...draftState, [player.id]: next }))
  }

  async function saveDonorRole(playerId) {
    if (roleBusyId) return
    const player = players.find((item) => item.id === playerId)
    const roles = player ? donorRoles(player) : []
    setRoleBusyId(playerId)
    setError('')
    try {
      const updated = await setPlayerRole(playerId, { roles })
      const updatedPlayer = updated?.player ?? updated
      setPlayers((list) => list.map((item) => (item.id === playerId ? { ...item, ...updatedPlayer } : item)))
      setRoleDrafts((current) => { const next = { ...current }; delete next[playerId]; return next })
    } catch (problem) {
      setError(problem.message)
    } finally {
      setRoleBusyId('')
    }
  }

  async function saveDonorMessage(playerId) {
    if (donorMessageBusyId) return
    const player = players.find((item) => item.id === playerId)
    const raw = donorMessageDrafts[playerId] !== undefined ? donorMessageDrafts[playerId] : (player?.donorMessage ?? '')
    const donorMessage = String(raw).trim().slice(0, 80)
    setDonorMessageBusyId(playerId)
    setError('')
    try {
      const updated = await setPlayerRole(playerId, { donorMessage })
      const updatedPlayer = updated?.player ?? updated
      setPlayers((list) => list.map((item) => (item.id === playerId ? { ...item, ...updatedPlayer, donorMessage } : item)))
      setDonorMessageDrafts((current) => { const next = { ...current }; delete next[playerId]; return next })
    } catch (problem) {
      setError(problem.message)
    } finally {
      setDonorMessageBusyId('')
    }
  }

  const newDonations = donations.filter((donation) => !donation.handled)
  const handledDonations = donations.filter((donation) => donation.handled)

  function renderDonation(donation) {
    const draft = edits[donation.id] ?? {}
    const amount = draft.amount !== undefined ? draft.amount : donation.amount
    const selectedPlayer = draft.playerId !== undefined ? draft.playerId : (donation.playerId ?? '')
    const donorPlayer = donation.player ? (players.find((player) => player.id === donation.player.id) ?? donation.player) : null
    return <li key={donation.id} className={donation.handled ? 'is-handled' : 'is-new'}>
      <RankedAvatar player={donation.player ?? { avatar: '❓', name: donation.email }} />
      <div className="donor-main">
        <div className="donor-title-line">
          <strong>{donation.player ? donation.player.name : 'Compte non trouvé'}</strong>
          <span className={'donor-status ' + (donation.handled ? 'is-done' : 'is-todo')}>{donation.handled ? '✅ Traité' : '🆕 Nouveau'}</span>
        </div>
        <small>{donation.email} · {number.format(donation.amount)} € · ajouté le {new Date(donation.addedAt).toLocaleDateString('fr-FR')}{donation.date ? ` · don du ${donation.date}` : ''}</small>
        {donation.player?.email && <small>Compte Google : {donation.player.email}</small>}
        <div className="donor-row-controls">
          <label className="donor-inline-field">Montant<input type="number" min="1" step="0.01" value={amount} onChange={(event) => setEdits((current) => ({ ...current, [donation.id]: { ...current[donation.id], amount: event.target.value } }))} /></label>
          <label className="donor-inline-field">Compte<select value={selectedPlayer} onChange={(event) => setEdits((current) => ({ ...current, [donation.id]: { ...current[donation.id], playerId: event.target.value } }))}>
            <option value="">Aucun compte lié</option>
            {players.filter((player) => player.email || player.id === donation.playerId).map((player) => <option key={player.id} value={player.id}>{player.name}{player.email ? ` · ${player.email}` : ''}</option>)}
          </select></label>
          <button type="button" className="button primary small" onClick={() => handleUpdate(donation)} disabled={busyId === donation.id}>{busyId === donation.id ? '…' : 'Enregistrer'}</button>
          <button type="button" className="button secondary small" onClick={() => handleToggleHandled(donation)} disabled={busyId === donation.id}>{donation.handled ? '↩️ Remettre à traiter' : '✅ Marquer traité'}</button>
          <button type="button" className="button secondary small admin-delete-btn" aria-label={`Supprimer le don de ${donation.email}`} title="Supprimer ce don" onClick={() => handleRemove(donation.id)} disabled={busyId === donation.id}><Trash2 size={14} /></button>
        </div>
        {donorPlayer && <div className="donor-perk-row">
          <div className="admin-role-checks">
            {roles.map((role) => {
              const checked = donorRoles(donorPlayer).includes(role.id)
              return <label key={role.id} className={'admin-role-check' + (checked ? ' is-on' : '')}>
                <input type="checkbox" checked={checked} onChange={() => toggleDonorRole(donorPlayer, role.id)} />
                <span>{role.badge} {role.label}</span>
              </label>
            })}
          </div>
          <button type="button" className="button primary small" onClick={() => saveDonorRole(donorPlayer.id)} disabled={roleBusyId === donorPlayer.id}>{roleBusyId === donorPlayer.id ? '…' : 'Appliquer les rôles'}</button>
          <div className="donor-message-edit">
            <input
              className="admin-badge-input"
              value={donorMessageDrafts[donorPlayer.id] !== undefined ? donorMessageDrafts[donorPlayer.id] : (donorPlayer.donorMessage ?? '')}
              placeholder="Message sur la bannière (top donateurs)"
              maxLength={80}
              onChange={(event) => setDonorMessageDrafts((current) => ({ ...current, [donorPlayer.id]: event.target.value }))}
            />
            <button type="button" className="button secondary small" onClick={() => saveDonorMessage(donorPlayer.id)} disabled={donorMessageBusyId === donorPlayer.id}>{donorMessageBusyId === donorPlayer.id ? '…' : 'Message'}</button>
          </div>
          <label className="donor-perk-locked" title="Réservé aux dons de 20 € et plus — disponible prochainement">
            <input type="checkbox" disabled />
            <span>🎨 Bannière poussée <small>20 € · à venir</small></span>
          </label>
        </div>}
      </div>
    </li>
  }

  return <section className="donor-admin">
    {heading && <div className="section-head"><h2>Dons &amp; donateurs</h2><HeartHandshake size={20} /></div>}
    <p className="field-note">Ajoute ici les dons reçus par email PayPal. L’email permet de retrouver le compte Google ; s’il est différent, choisis le compte à la main. Dès 5 € : badge 💖. Dès 10 € : classement des donateurs, dans l’ordre où tu les ajoutes.</p>
    <div className="donor-test-bar">
      <div className="donor-test-text">
        <strong>🧪 Tester l’email de don</strong>
        <small>Envoie un email d’exemple à ton adresse admin, avec ton pseudo et le design final. Aucun paiement réel.</small>
      </div>
      <button type="button" className="button secondary small" onClick={handleTestEmail} disabled={testBusy}>{testBusy ? 'Envoi…' : 'Envoyer l’email test'}</button>
    </div>
    {testNotice && <p className={'field-note ' + (testNotice.startsWith('✅') ? 'donor-match' : 'donor-warn')}>{testNotice}</p>}
    <form className="donor-form" onSubmit={handleAdd}>
      <label className="field-label">Email PayPal<input type="email" required value={form.email} placeholder="expéditeur PayPal" onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} /></label>
      <label className="field-label">Montant (€)<input type="number" min="1" step="0.01" required value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} /></label>
      <label className="field-label">Date du don<input type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} /></label>
      <label className="field-label">Compte Google<select value={form.playerId} onChange={(event) => setForm((current) => ({ ...current, playerId: event.target.value }))}>
        <option value="">Détection auto</option>
        {players.filter((player) => player.email).map((player) => <option key={player.id} value={player.id}>{player.name} · {player.email}</option>)}
      </select></label>
      <button type="submit" className="button primary small" disabled={saving}><Plus size={14} /> {saving ? 'Ajout…' : 'Ajouter le don'}</button>
    </form>
    {email && (matched
      ? <p className="field-note donor-match">Compte Google trouvé : {matched.avatar} <strong>{matched.name}</strong> ({matched.email}).</p>
      : <p className="field-note donor-warn">Aucun compte Google avec cet email. Choisis le compte dans la liste, ou laisse vide pour l’ajouter plus tard.</p>)}
    {error && <p className="error-text" role="alert">{error}</p>}
    {ranking.length > 0 && <div className="donor-ranking-box">
      <h3>Classement des donateurs (10 € et +)</h3>
      <ol className="donor-ranking">
        {ranking.map((row) => <li key={row.id}>
          <span className="donor-rank">#{row.rank}</span>
          <span className="donor-rank-name">{row.avatar} <strong>{row.name}</strong></span>
          <em>{number.format(row.amount)} €</em>
        </li>)}
      </ol>
    </div>}
    {donations.length === 0 ? <p className="field-note">Aucun don enregistré.</p> : <>
      <div className="donor-section-head"><h3>🆕 Nouveaux dons <span>{newDonations.length}</span></h3><small>À prendre en compte : ajoute le badge, le rôle, puis clique « Marquer traité ».</small></div>
      {newDonations.length === 0 ? <p className="field-note donor-empty">Rien de neuf à traiter. 🎉</p> : <ul className="donor-list">{newDonations.map(renderDonation)}</ul>}
      <div className="donor-section-head"><h3>✅ Dons déjà gérés <span>{handledDonations.length}</span></h3></div>
      {handledDonations.length === 0 ? <p className="field-note donor-empty">Aucun don encore marqué comme traité.</p> : <ul className="donor-list">{handledDonations.map(renderDonation)}</ul>}
    </>}
  </section>
}

export function DonorLinksAdmin({ account }) {
  const { loadDonorLinks, reviewDonorLink } = account
  const [links, setLinks] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await loadDonorLinks()
      setLinks(data.links ?? [])
    } catch (problem) {
      setError(problem.message)
    } finally {
      setLoading(false)
    }
  }, [loadDonorLinks])

  useEffect(() => { load() }, [load])

  async function review(link, action) {
    if (busyId) return
    setBusyId(link.id)
    setError('')
    try {
      const data = await reviewDonorLink(link.id, action)
      setLinks(data.links ?? [])
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusyId('')
    }
  }

  const pending = links.filter((link) => link.status === 'pending')
  const others = links.filter((link) => link.status !== 'pending')

  return <section className="link-admin">
    <div className="section-head"><h2>Liens donateurs</h2><span className="link-admin-count">{pending.length} en attente</span></div>
    <p className="field-note">Liens demandés par les donateurs de 10 € et plus. Vérifie l’URL puis <strong>approuve</strong> pour l’afficher sur leur profil (à côté des rôles).</p>
    {error && <p className="error-text" role="alert">{error}</p>}
    {loading && links.length === 0 && <p className="field-note">Chargement…</p>}
    {pending.length === 0 ? <p className="field-note">Aucune demande en attente.</p> : <ul className="link-admin-list">
      {pending.map((link) => <li key={link.id} className="link-admin-item">
        <div className="link-admin-main">
          <strong>{link.player ? link.player.name : (link.email || 'Compte non lié')}</strong>
          <a href={link.url} target="_blank" rel="noopener noreferrer nofollow" className="link-admin-url">{link.url}</a>
          <small>{link.amount ? `${number.format(link.amount)} € · ` : ''}demandé le {new Date(link.createdAt).toLocaleString('fr-FR')}</small>
        </div>
        <div className="link-admin-actions">
          <button type="button" className="button primary small" onClick={() => review(link, 'approve')} disabled={busyId === link.id}>{busyId === link.id ? '…' : '✅ Approuver'}</button>
          <button type="button" className="button secondary small admin-delete-btn" onClick={() => review(link, 'reject')} disabled={busyId === link.id}>❌ Refuser</button>
        </div>
      </li>)}
    </ul>}
    {others.length > 0 && <div className="link-admin-history">
      <h3>Historique</h3>
      <ul>
        {others.map((link) => <li key={link.id} className={'is-' + link.status}>
          <span>{link.status === 'approved' ? '✅' : '❌'}</span>
          <span>{link.player ? link.player.name : (link.email || 'Compte non lié')}</span>
          <a href={link.url} target="_blank" rel="noopener noreferrer nofollow">{link.url}</a>
        </li>)}
      </ul>
    </div>}
  </section>
}

function today() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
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
  const { session, googleClientId, loginWithGoogle, logout, loadProfile, loadLeaderboard, loadDonors } = account
  const [profile, setProfile] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [scope, setScope] = useState('multi')
  const [mode, setMode] = useState('global')
  const [donorsOnly, setDonorsOnly] = useState(false)
  const [donors, setDonors] = useState([])
  const [error, setError] = useState('')
  const [backend, setBackend] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [selectedPlayer, setSelectedPlayer] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    fetch(apiUrl('/api/config')).then((response) => response.json()).then((data) => {
      if (!alive) return
      setBackend(data)
    }).catch(() => { if (alive) setBackend({ comptes: 'inconnu' }) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    const minDelay = new Promise((resolve) => setTimeout(resolve, 420))
    const lbPromise = loadLeaderboard(scope)
      .then((data) => { if (!cancelled) setLeaderboard(data.players ?? []) })
      .catch((problem) => { if (!cancelled) setError(problem.message) })
    const profPromise = session
      ? loadProfile().then((data) => { if (!cancelled && data) setProfile(data) }).catch(() => {})
      : Promise.resolve()
    const donorPromise = donorsOnly
      ? loadDonors().then((data) => { if (!cancelled) setDonors(data.donors ?? []) }).catch((problem) => { if (!cancelled) setError(problem.message) })
      : Promise.resolve()
    Promise.all([lbPromise, profPromise, donorPromise, minDelay]).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [session?.token, scope, donorsOnly, loadLeaderboard, loadDonors, loadProfile])

  useEffect(() => {
    if (!session) return
    function refreshProfileData() {
      loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
      loadLeaderboard(scope).then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
    }
    window.addEventListener('qc-profile-updated', refreshProfileData)
    return () => window.removeEventListener('qc-profile-updated', refreshProfileData)
  }, [session?.token, scope, loadProfile, loadLeaderboard])

  useEffect(() => {
    if (!editorOpen) return
    function onKey(event) { if (event.key === 'Escape') setEditorOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editorOpen])

  const totalGames = leaderboard.reduce((sum, row) => sum + (row.games ?? 0), 0)
  const filter = modePointFilters.find((item) => item.id === mode) ?? modePointFilters[0]
  const standardRanked = leaderboard
    .map((row) => ({ ...row, activePoints: Number(row[filter.field] ?? 0) }))
    .sort((a, b) => b.activePoints - a.activePoints || b.correct - a.correct || a.name.localeCompare(b.name, 'fr'))
    .map((row, index) => ({ ...row, rank: index + 1 }))
  const donorRows = donors
    .map((row) => ({ ...row, activePoints: row.amount, total_points: row.amount, badge: row.badge ?? '💎' }))
    .sort((a, b) => a.rank - b.rank)
  const donorRest = donorRows.filter((row) => row.rank > 3)
  const ranked = donorsOnly ? donorRows : standardRanked

  const me = profile?.player ?? session?.player
  const myIndex = session?.player?.id ? standardRanked.findIndex((row) => row.id === session.player.id) : -1
  const myRankedRow = myIndex >= 0 ? standardRanked[myIndex] : null
  const myStats = (scope === 'solo' ? (profile?.soloStats ?? myRankedRow) : (profile?.stats ?? myRankedRow))
  const myRank = myRankedRow?.rank ?? (scope === 'solo' ? profile?.soloRank : profile?.rank) ?? null
  const myPoints = myRankedRow?.activePoints ?? myStats?.total_points ?? 0
  const abovePlayer = myIndex > 0 ? standardRanked[myIndex - 1] : null
  const pointsToNext = abovePlayer ? Math.max(1, abovePlayer.activePoints - myPoints) : 0
  const progressPercent = abovePlayer
    ? (abovePlayer.activePoints > 0 ? Math.min(96, Math.max(8, Math.round((myPoints / abovePlayer.activePoints) * 100))) : 50)
    : 100

  const topThree = ranked.slice(0, 3)
  const podiumOrder = topThree.length === 3
    ? [topThree[1], topThree[0], topThree[2]]
    : topThree.length === 2
      ? [topThree[1], topThree[0]]
      : topThree

  const refreshAll = () => {
    loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
    loadLeaderboard(scope).then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
  }

  return <main className="game-page leaderboard-page lb-page">
    {loading && <div className="lb-loader-overlay" role="status" aria-live="polite">
      <div className="lb-loader-card">
        <span className="lb-loader-icon"><Trophy size={26} aria-hidden="true" /></span>
        <strong>Chargement du classement…</strong>
        <small>Récupération des statistiques et des podiums</small>
        <span className="lb-loader-bar" aria-hidden="true"><i /></span>
      </div>
    </div>}
    <header className="lb-topbar">
      <div className="lb-topbar-left">
        <div className="lb-title-row">
          <h1 className="display lb-heading">Classement</h1>
          <span className={'lb-season-pill' + (backend?.comptes === 'supabase' ? ' is-live' : '')}>
            {scope === 'solo' ? 'MODE SOLO' : 'SAISON 1 · MULTI'}
          </span>
        </div>
        <p className="lb-subtitle">{donorsOnly
          ? `${number.format(donors.length)} donateur${donors.length > 1 ? 's' : ''} · les premiers à avoir soutenu sont en tête`
          : `${number.format(leaderboard.length)} joueur${leaderboard.length > 1 ? 's' : ''} · ${number.format(totalGames)} partie${totalGames > 1 ? 's' : ''} ${scope === 'solo' ? 'en solo' : 'en multijoueur'}`}</p>
      </div>
      <div className="lb-topbar-right">
        <div className="lb-scope-switch" role="group" aria-label="Type de classement">
          <button type="button" className="lb-scope-btn" aria-pressed={scope === 'multi' && !donorsOnly} onClick={() => { setScope('multi'); setDonorsOnly(false) }}>
            <Users size={14} aria-hidden="true" /> Multijoueur
          </button>
          <button type="button" className="lb-scope-btn" aria-pressed={scope === 'solo' && !donorsOnly} onClick={() => { setScope('solo'); setDonorsOnly(false) }}>
            <UserRound size={14} aria-hidden="true" /> Solo
          </button>
          <button type="button" className="lb-scope-btn" aria-pressed={donorsOnly} onClick={() => setDonorsOnly((value) => !value)} title="Classement des donateurs (10 € et +)">
            💎 Donateurs
          </button>
        </div>
        {!donorsOnly && <div className="lb-filters" role="group" aria-label="Filtrer par mode">
          {modePointFilters.map(({ id, label, filterLabel, hint }) => <Tooltip key={id} tip={hint} inline>
            <button type="button" className="lb-filter" aria-pressed={mode === id} onClick={() => setMode(id)}>{filterLabel ?? label}</button>
          </Tooltip>)}
        </div>}
        <div className="lb-topbar-actions">
          {session && <button type="button" className="button primary small" onClick={() => setEditorOpen(true)}><Palette size={15} /> Ma carte</button>}
          <button type="button" className="button secondary small" onClick={onClose}><ArrowLeft size={15} /> Retour</button>
        </div>
      </div>
    </header>

    {error && <p className="error-text" role="alert">{error}</p>}

    {podiumOrder.length > 0 && <section className={'lb-podium-stage count-' + podiumOrder.length} aria-label="Podium Top 3">
      {podiumOrder.map((row) => donorsOnly ? <PodiumCollectorCard
        key={row.id}
        player={row}
        rank={row.rank}
        points={row.amount}
        unit="€"
        subline={<span>💎 Top donateur{row.donorMessage ? ` · “${row.donorMessage}”` : ''}</span>}
        self={Boolean(session?.player?.id && row.id === session.player.id)}
        style={cardFrame(row)}
        onClick={() => setSelectedPlayer(row)}
      /> : <PodiumCard
        key={row.id}
        row={row}
        self={Boolean(session?.player?.id && row.id === session.player.id)}
        mode={mode}
        onSelect={setSelectedPlayer}
      />)}
    </section>}

    <div className="lb-dashboard">
      {donorsOnly ? (
        <section className="lb-table-card lb-donors-card" aria-label="Classement des donateurs">
          <div className="lb-table-head">
            <h2>💎 Classement des donateurs</h2>
            <span className="lb-table-hint">Ordre d’ajout : les premiers soutiens en premier</span>
          </div>
          {donorRows.length === 0 ? (
            <p className="field-note">Aucun donateur à afficher pour l’instant. Les dons de 10 € et plus apparaissent ici.</p>
          ) : donorRest.length === 0 ? (
            <p className="field-note">Tous les donateurs sont sur le podium ci-dessus. 🎉</p>
          ) : (
            <div className="donor-rank-board">
              {donorRest.map((row) => {
                const self = Boolean(session?.player?.id && row.id === session.player.id)
                const dateBase = row.date ? new Date(row.date) : (row.addedAt ? new Date(row.addedAt) : null)
                const timeBase = row.addedAt ? new Date(row.addedAt) : null
                const dateLabel = dateBase ? dateBase.toLocaleDateString('fr-FR') : ''
                const timeLabel = timeBase ? timeBase.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''
                const meta = [dateLabel, timeLabel].filter(Boolean).join(' · ')
                return <div key={row.id} className={'donor-rank-card' + (self ? ' is-self' : '') + (row.rank === 1 ? ' is-first' : '')}>
                  <BannerCanvas player={row} rank={row.rank} meta={meta} style={cardFrame(row)} variant="row" points={null} />
                  {row.donorMessage && <p className="donor-rank-message">💬 {row.donorMessage}</p>}
                  <div className="donor-rank-foot">
                    <span className="donor-rank-amount"><strong>{number.format(row.amount)}</strong> <small>€</small></span>
                    <span className="donor-rank-tag">💎 Top donateur</span>
                  </div>
                </div>
              })}
            </div>
          )}
        </section>
      ) : (
      <section className="lb-table-card" aria-label={scope === 'solo' ? 'Classement Solo' : 'Classement Multijoueur'}>
        <div className="lb-table-head">
          <h2>{scope === 'solo' ? 'Classement Solo' : 'Classement Multijoueur'}</h2>
          <span className="lb-table-hint">Clique sur un joueur pour ses stats</span>
        </div>

        {ranked.length === 0 ? (
          <p className="field-note">Aucun score enregistré pour l’instant.</p>
        ) : (
          <div className="lb-table" role="table" aria-label="Tableau du classement">
            <div className="lb-table-cols" role="row">
              <span role="columnheader">#</span>
              <span role="columnheader">Joueur</span>
              <span role="columnheader" className="is-right">Score</span>
              <span role="columnheader" className="is-right">Victoires</span>
              <span role="columnheader" className="is-right">Série</span>
            </div>
            <div className="lb-table-body" role="rowgroup">
              {ranked.map((row) => {
                const self = Boolean(session?.player?.id && row.id === session.player.id)
                const { winRate } = playerWinStats(row, mode)
                const streak = row.best_streak ?? 0
                const photo = playerPhotoUrl(row)
                return <button
                  type="button"
                  key={row.id}
                  role="row"
                  className={'lb-trow' + (self ? ' is-self' : '') + (photo ? ' has-photo' : '') + (row.photoMode === 'side' ? ' photo-side' : '') + (row.rank === 1 ? ' is-first' : '')}
                  style={cardFrame(row)}
                  onClick={() => setSelectedPlayer(row)}
                  aria-label={`Voir les statistiques de ${row.name}`}
                >
                  <CardPhotoBackdrop player={row} variant="row" />
                  <span className={'lb-trow-rank' + (row.rank <= 3 ? ` rank-${row.rank}` : '')} role="cell">#{row.rank}</span>
                  <span className="lb-trow-player" role="cell">
                    {!photo && <span className="lb-trow-avatar">
                      <span>{row.avatar ?? '👾'}</span>
                    </span>}
                    <span className="lb-trow-identity">
                      <span className="lb-trow-name-line">
                        <PlayerName player={row} />
                      </span>
                      {row.title && row.showRoleTitle !== false && <span className="lb-trow-role"><RoleTitle player={row} /></span>}
                    </span>
                  </span>
                  <span className="lb-trow-score is-right" role="cell">
                    <strong>{number.format(row.activePoints)}</strong> <small>pts</small>
                  </span>
                  <span className="lb-trow-rate is-right" role="cell">
                    <Trophy size={13} aria-hidden="true" /> {winRate} %
                  </span>
                  <span className={'lb-trow-streak is-right' + (streak >= 3 ? ' is-hot' : '')} role="cell">
                    {streak >= 3 ? <Flame size={13} aria-hidden="true" /> : <TrendingUp size={13} aria-hidden="true" />}
                    {number.format(streak)}
                  </span>
                </button>
              })}
            </div>
          </div>
        )}
      </section>
      )}

      <aside className="lb-side-col">
        <section className="lb-player-card" aria-label="Votre Carte Joueur">
          <div className="lb-side-head">
            <h2>Votre Carte Joueur</h2>
            {session && <button type="button" className="lb-logout-mini" onClick={logout} title="Déconnexion" aria-label="Déconnexion"><LogOut size={14} /></button>}
          </div>

          {session && me ? <>
            <div className="lb-card-user">
              <span className="lb-card-ring-avatar">
                {playerPhotoUrl(me)
                  ? <img src={playerPhotoUrl(me)} alt="" referrerPolicy="no-referrer" />
                  : <span className="lb-card-ring-emoji">{me.avatar ?? '👾'}</span>}
                <span className="lb-card-bolt" aria-hidden="true"><Zap size={11} /></span>
              </span>
              <div className="lb-card-user-info">
                <strong className="lb-card-user-name"><EditableName account={account} player={me} onSaved={refreshAll} /></strong>
                {me.title && me.showRoleTitle !== false && <span className="lb-card-user-role" style={me.color ? { color: me.color } : undefined}>{me.title}</span>}
                <span className="lb-card-user-rank">Rang #{myRank ?? '—'} sur {number.format(standardRanked.length || (profile?.totalPlayers ?? 0))}</span>
              </div>
            </div>

            <div className="lb-progress-block">
              <div className="lb-progress-track" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
                <div className="lb-progress-fill" style={{ width: `${progressPercent}%` }} />
              </div>
              <p className="lb-progress-caption">
                {abovePlayer
                  ? <><b>{number.format(pointsToNext)} pts</b> avant le Rang #{abovePlayer.rank}</>
                  : <>Tu es en tête du classement · <b>{number.format(myPoints)} pts</b></>}
              </p>
            </div>

            <div className="lb-card-actions">
              <button
                type="button"
                className="lb-card-btn"
                disabled={!myStats}
                onClick={() => myStats && setSelectedPlayer({ ...me, ...myStats, rank: myRank ?? 1 })}
              ><BarChart3 size={14} /> Stats détaillées</button>
              <button
                type="button"
                className="lb-card-btn"
                onClick={() => setEditorOpen(true)}
              ><Palette size={14} /> Changer de style</button>
            </div>
          </> : <div className="lb-side-guest">
            <p>Connecte-toi avec Google pour suivre ton rang, tes records et personnaliser ta carte.</p>
            {googleClientId
              ? <GoogleSignInButton clientId={googleClientId} onLogin={(idToken) => loginWithGoogle(idToken).catch((problem) => setError(problem.message))} />
              : <span className="field-note">Connexion Google non configurée.</span>}
          </div>}
        </section>

        <RecordWidget players={leaderboard} />
      </aside>
    </div>

    {editorOpen && <Backdrop onClose={() => setEditorOpen(false)} label="Personnaliser ma carte" cardClassName="profile-editor-modal" overlayClassName="profile-editor-overlay">
      <ProfileEditor account={account} player={me} rank={myRank ?? 1} stats={myStats} onClose={() => setEditorOpen(false)} onSaved={refreshAll} />
    </Backdrop>}

    {selectedPlayer && <PlayerStatsModal player={selectedPlayer} onClose={() => setSelectedPlayer(null)} />}
  </main>
}
