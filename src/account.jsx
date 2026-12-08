import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, LogOut, Pencil, Plus, ShieldCheck, Sparkles, Trophy, Type, UserRound, X } from 'lucide-react'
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

function StatTile({ label, value, accent = false }) {
  return <div className={'stat-tile' + (accent ? ' accent' : '')}><strong>{value}</strong><span>{label}</span></div>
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

function PlayerStatsGrid({ stats }) {
  if (!stats) return null
  const total = totalQuestions(stats)
  const percent = accuracyPercent(stats)
  const modes = modeCounts(stats)
  return <div className="account-stats">
    <StatTile label="Parties jouées" value={number.format(stats.games)} />
    <StatTile label="Quiz" value={number.format(modes.quiz)} />
    <StatTile label="Blind tests" value={number.format(modes.blind)} />
    <StatTile label="Loyers" value={number.format(modes.rent)} />
    <StatTile label="Questionnaires" value={number.format(modes.personality)} />
    <StatTile label="Arcade" value={number.format(modes.arcade)} />
    <StatTile label="Bonnes réponses" value={`${number.format(stats.correct ?? 0)} / ${number.format(total)}`} />
    <StatTile label="Taux de réussite" value={percent != null ? percent + ' %' : '—'} />
    <StatTile label="Mauvaises réponses" value={number.format(stats.wrong)} />
    <StatTile label="Temps moyen" value={stats.avgResponseMs != null ? responseSeconds.format(stats.avgResponseMs / 1000) + ' s' : '—'} />
    <StatTile label="Meilleure série" value={number.format(stats.best_streak)} />
    <StatTile label="Meilleur score" value={number.format(stats.best_score)} />
    <StatTile label="Total de points" value={number.format(stats.total_points)} accent />
  </div>
}

function PlayerStatsModal({ player, onClose }) {
  useEffect(() => {
    function onKey(event) { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return <div className="stats-modal" role="dialog" aria-modal="true" aria-label={`Statistiques de ${player.name}`} onClick={onClose}>
    <div className="stats-modal-card" onClick={(event) => event.stopPropagation()}>
      <div className="stats-modal-head">
        <div className="stats-hover-head">
          <RankedAvatar player={player} size="normal" />
          <div>
            <strong><PlayerName player={player} /><RoleTitle player={player} /></strong>
            <small>#{player.rank} · {number.format(player.total_points)} pts · {accuracyPercent(player) != null ? accuracyPercent(player) + ' % de réussite' : '—'}</small>
          </div>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Fermer"><X size={20} /></button>
      </div>
      <PlayerStatsGrid stats={player} />
    </div>
  </div>
}

function GlobalRankingList({ leaderboard, selfId }) {
  const [selected, setSelected] = useState(null)
  if (!leaderboard.length) return <p className="field-note">Aucun score enregistré pour l’instant.</p>
  return <>
    <ol className="global-ranking">
      {leaderboard.map((row) => {
        const modes = modeCounts(row)
        return <li
          key={row.id}
          className={'clickable' + (selfId && row.id === selfId ? ' self' : '')}
          style={cardFrame(row)}
          role="button"
          tabIndex={0}
          onClick={() => setSelected(row)}
          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(row) } }}
          aria-label={`Voir les statistiques de ${row.name}`}
        >
          <span className={'rank-medal' + (row.rank <= 3 ? ' top' : '')}>{row.rank <= 3 ? ['🥇', '🥈', '🥉'][row.rank - 1] : row.rank}</span>
          <RankedAvatar player={row} />
          <div className="rank-main">
            <strong><PlayerName player={row} /><RoleTitle player={row} />{selfId && row.id === selfId && <small> (toi)</small>}</strong>
            <div className="rank-meta">
              <span>{number.format(row.correct ?? 0)}/{number.format(totalQuestions(row))} bonnes</span>
              <span className="rank-bar" aria-hidden="true"><i style={{ width: (accuracyPercent(row) ?? 0) + '%' }} /></span>
              <span>{row.avgResponseMs != null ? responseSeconds.format(row.avgResponseMs / 1000) + ' s' : '—'}</span>
            </div>
            <div className="rank-modes" aria-label="Parties par mode">
              <span>Quiz <b>{number.format(modes.quiz)}</b></span>
              <span>Blind <b>{number.format(modes.blind)}</b></span>
              <span>Loyers <b>{number.format(modes.rent)}</b></span>
              <span>Tests <b>{number.format(modes.personality)}</b></span>
              <span>Arcade <b>{number.format(modes.arcade)}</b></span>
            </div>
          </div>
          <span className="rank-score">{number.format(row.total_points)} <small>pts</small></span>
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

  return <main className="page-width-wide game-page leaderboard-page">
    <div className="leaderboard-heading">
      <div>
        <p className="lb-eyebrow">Classement général</p>
        <h1 className="display">La Bande de Quiz</h1>
        <p className="lb-sub">{number.format(leaderboard.length)} joueur{leaderboard.length > 1 ? 's' : ''} · {number.format(totalGames)} partie{totalGames > 1 ? 's' : ''} jouée{totalGames > 1 ? 's' : ''}</p>
        <p className="lb-modes">Quiz <b>{number.format(modeTotals.quiz)}</b> · Blind <b>{number.format(modeTotals.blind)}</b> · Loyers <b>{number.format(modeTotals.rent)}</b> · Tests <b>{number.format(modeTotals.personality)}</b> · Arcade <b>{number.format(modeTotals.arcade)}</b></p>
        {backend && <p className={'db-badge ' + (backend.comptes === 'supabase' ? 'ok' : backend.comptes === 'sqlite' ? 'warn' : '')}>
          {backend.comptes === 'supabase' ? '🟢 Données : Supabase (persistant)' : backend.comptes === 'sqlite' ? '🔴 Données : SQLite local (non persistant)' : '❓ Statut inconnu'}
          {backend.comptes === 'sqlite' && <small> · URL:{String(backend.supabaseUrl)} · clé:{String(backend.supabaseKey)}</small>}
        </p>}
      </div>
      <button className="button secondary" onClick={onClose}><ArrowLeft size={17} /> Retour</button>
    </div>
    <div className="leaderboard-grid">
      <section className="panel leaderboard-me" style={cardFrame(profile?.player)}>
        <div className="section-head"><h2>Mon classement</h2><UserRound size={20} /></div>
        {session ? <>
          <div className="account-head">
            <RankedAvatar player={session.player} size="normal" />
            <div className="account-identity">
              <strong><EditableName account={account} player={session.player} onSaved={() => {
                loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
                loadLeaderboard().then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
              }} /><RoleTitle player={session.player} /></strong>
              {session.player.email && <small>{session.player.email}</small>}
            </div>
            <button className="button secondary small" onClick={logout}><LogOut size={15} /> Déconnexion</button>
          </div>
          {profile ? <>
            <div className="lb-me-topline">
              <span className="lb-rank-pill">#{profile.rank}</span>
              <span className="lb-me-of">sur {number.format(profile.totalPlayers)} joueur{profile.totalPlayers > 1 ? 's' : ''}</span>
            </div>
            <PlayerStatsGrid stats={profile.stats} />
          </> : <p className="field-note">Chargement…</p>}
          <BannerEditor account={account} player={profile?.player ?? session.player} onSaved={() => {
            loadProfile().then((data) => { if (data) setProfile(data) }).catch(() => {})
            loadLeaderboard().then((data) => setLeaderboard(data.players ?? [])).catch(() => {})
          }} />
        </> : <LoginMenu account={account} onError={setError} />}
        {error && <p className="error-text" role="alert">{error}</p>}
      </section>
      <section className="panel leaderboard-global">
        <div className="section-head"><h2>Tous les joueurs</h2><Trophy size={20} /></div>
        <GlobalRankingList leaderboard={leaderboard} selfId={session?.player?.id} />
      </section>
    </div>
  </main>
}
