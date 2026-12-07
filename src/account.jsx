import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, LogOut, ShieldCheck, Trophy, Type, UserRound } from 'lucide-react'
import { PlayerName } from './profile.jsx'

const sessionKey = 'qc-account'
const number = new Intl.NumberFormat('fr-FR')
const responseSeconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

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
    setSession((current) => ({ token: current.token, player: data.player }))
    return data
  }, [request, session?.token])

  const updateProfile = useCallback(async (changes) => {
    const data = await request('/api/me', { method: 'POST', body: JSON.stringify(changes) })
    localStorage.setItem(sessionKey, JSON.stringify({ token: session.token, player: data.player }))
    setSession((current) => ({ token: current.token, player: data.player }))
    return data.player
  }, [request, session?.token])

  const loadLeaderboard = useCallback(() => request('/api/leaderboard'), [request])

  const loadAdminPlayers = useCallback(() => request('/api/admin/players'), [request])

  const setPlayerRole = useCallback((id, changes) => request('/api/admin/player', { method: 'POST', body: JSON.stringify({ id, ...changes }) }), [request])

  const setStyle = useCallback((next) => request('/api/style', { method: 'POST', body: JSON.stringify(next) }).then((data) => { setStyleState(data.style); return data.style }), [request])

  const submitStats = useCallback((stats) => {
    if (!session?.token) return Promise.resolve(false)
    return request('/api/stats', { method: 'POST', body: JSON.stringify(stats) }).then(() => true).catch(() => false)
  }, [request, session?.token])

  return { session, googleClientId, style, loginWithGoogle, logout, loadProfile, updateProfile, loadLeaderboard, loadAdminPlayers, setPlayerRole, setStyle, submitStats }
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

function RankedAvatar({ player, size = 'tiny' }) {
  return <span className="ranked-avatar">
    {player.badge && <span className="role-badge" aria-hidden="true">{player.badge}</span>}
    <AccountAvatar player={player} size={size} />
  </span>
}

function RoleTitle({ player }) {
  if (!player.title) return null
  return <span className={'role-title role-' + (player.role || 'custom')}>{player.title}</span>
}

export function AccountButton({ session, onOpen }) {
  if (!session) return <button className="header-help" onClick={onOpen}><UserRound size={17} /> <span>Connexion</span></button>
  return <button className="header-help account-chip" onClick={onOpen} aria-label="Mon compte et classement"><AccountAvatar player={session.player} size="tiny" /><span className="account-chip-name">{session.player.name}</span></button>
}

function StatTile({ label, value, accent = false }) {
  return <div className={'stat-tile' + (accent ? ' accent' : '')}><strong>{value}</strong><span>{label}</span></div>
}

function PlayerStatsGrid({ stats }) {
  if (!stats) return null
  return <div className="account-stats">
    <StatTile label="Parties jouées" value={number.format(stats.games)} />
    <StatTile label="Blind tests" value={number.format(stats.blind_tests)} />
    <StatTile label="Bonnes réponses" value={number.format(stats.correct)} />
    <StatTile label="Mauvaises réponses" value={number.format(stats.wrong)} />
    <StatTile label="Temps moyen" value={stats.avgResponseMs != null ? responseSeconds.format(stats.avgResponseMs / 1000) + ' s' : '—'} />
    <StatTile label="Meilleure série" value={number.format(stats.best_streak)} />
    <StatTile label="Meilleur score" value={number.format(stats.best_score)} />
    <StatTile label="Total de points" value={number.format(stats.total_points)} accent />
  </div>
}

function GlobalRankingList({ leaderboard, selfId }) {
  if (!leaderboard.length) return <p className="field-note">Aucun score enregistré pour l’instant.</p>
  return <ol className="global-ranking">
    {leaderboard.map((row) => <li key={row.id} className={selfId && row.id === selfId ? 'self' : ''}>
      <span className="rank-number">{row.rank}</span>
      <RankedAvatar player={row} />
      <strong><PlayerName player={row} /><RoleTitle player={row} />{selfId && row.id === selfId && <small> (toi)</small>}</strong>
      <span className="rank-detail">{number.format(row.correct)} bonnes · {row.avgResponseMs != null ? responseSeconds.format(row.avgResponseMs / 1000) + ' s' : '—'}</span>
      <span className="rank-score">{number.format(row.total_points)} <small>pts</small></span>
    </li>)}
  </ol>
}

export function AccountPanel({ account }) {
  const { session, googleClientId, loginWithGoogle, logout, loadProfile, updateProfile, loadLeaderboard } = account
  const [profile, setProfile] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(session?.player?.name ?? '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadLeaderboard()
      .then((data) => { if (!cancelled) setLeaderboard(data.players ?? []) })
      .catch((problem) => { if (!cancelled) setError(problem.message) })
    if (session) {
      loadProfile()
        .then((data) => { if (!cancelled && data) { setProfile(data); setDraft(data.player.name) } })
        .catch(() => {})
    }
    return () => { cancelled = true }
  }, [session?.token, loadLeaderboard, loadProfile, session])

  async function saveProfile(event) {
    event.preventDefault()
    if (saving || !draft.trim()) return
    setSaving(true)
    setError('')
    try {
      const player = await updateProfile({ name: draft })
      setProfile((current) => current && { ...current, player })
    } catch (problem) {
      setError(problem.message)
    } finally {
      setSaving(false)
    }
  }

  const stats = profile?.stats
  const isGuest = !session

  return <div className="account-panel">
    <section className="account-head">
      {session ? <>
        <RankedAvatar player={session.player} size="normal" />
        <div className="account-identity">
          <strong>{session.player.name}<RoleTitle player={session.player} /></strong>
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
      <section className="account-login">
        {googleClientId
          ? <GoogleSignInButton clientId={googleClientId} onLogin={(idToken) => loginWithGoogle(idToken).catch((problem) => setError(problem.message))} />
          : <p className="field-note">La connexion Google n’est pas configurée sur ce serveur.</p>}
        <p className="field-note">Tes parties en solo et en ligne seront alors comptabilisées dans le classement.</p>
      </section>
    ) : (
      <section className="account-profile">
        <form className="account-rename" onSubmit={saveProfile}>
          <label className="field-label">Ton pseudo<input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={20} placeholder="Ton pseudo" /></label>
          <button className="button primary small" type="submit" disabled={saving || !draft.trim() || draft.trim() === session.player.name}>{saving ? '…' : 'Enregistrer'}</button>
        </form>
        <PlayerStatsGrid stats={stats} />
        {profile && <p className="account-rank">Classement : <strong>#{profile.rank}</strong> sur {number.format(profile.totalPlayers)} joueur{profile.totalPlayers > 1 ? 's' : ''}.</p>}
      </section>
    )}

    {error && <p className="error-text" role="alert">{error}</p>}

    <section className="account-board">
      <div className="section-head"><h2>Classement</h2><Trophy size={20} /></div>
      <GlobalRankingList leaderboard={leaderboard} selfId={session?.player?.id} />
    </section>
    {session?.player?.role === 'admin' && <AdminPanel account={account} />}
    {session?.player?.role === 'admin' && <NameStylePanel account={account} />}
  </div>
}

function AdminPanel({ account }) {
  const { loadAdminPlayers, setPlayerRole } = account
  const [players, setPlayers] = useState([])
  const [error, setError] = useState('')
  const [drafts, setDrafts] = useState({})

  useEffect(() => {
    let cancelled = false
    loadAdminPlayers().then((data) => { if (!cancelled) setPlayers(data.players ?? []) }).catch((problem) => { if (!cancelled) setError(problem.message) })
    return () => { cancelled = true }
  }, [loadAdminPlayers])

  function edit(id, changes) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...changes } }))
  }

  async function save(id, player) {
    const draft = drafts[id] ?? {}
    setError('')
    try {
      const updated = await setPlayerRole(id, {
        role: draft.role !== undefined ? draft.role : player.role,
        title: draft.title !== undefined ? draft.title : player.title,
        badge: draft.badge !== undefined ? draft.badge : player.badge,
      })
      setPlayers((list) => list.map((item) => (item.id === id ? updated : item)))
      setDrafts((current) => { const next = { ...current }; delete next[id]; return next })
    } catch (problem) {
      setError(problem.message)
    }
  }

  return <section className="admin-panel">
    <div className="section-head"><h2>Administration · Rôles &amp; titres</h2><ShieldCheck size={20} /></div>
    <p className="field-note">Attribue un rôle, un titre et un emoji à n’importe quel compte Google.</p>
    {error && <p className="error-text" role="alert">{error}</p>}
    {players.length === 0 ? <p className="field-note">Aucun compte enregistré.</p> : <ul className="admin-list">
      {players.map((player) => {
        const draft = drafts[player.id] ?? {}
        return <li key={player.id}>
          <RankedAvatar player={{ ...player, badge: draft.badge !== undefined ? draft.badge : player.badge }} />
          <div className="admin-player">
            <strong>{player.name}<RoleTitle player={player} /></strong>
            <small>{player.email}</small>
            <div className="admin-controls">
              <select value={draft.role !== undefined ? draft.role : (player.role ?? '')} onChange={(event) => edit(player.id, { role: event.target.value || null })}>
                <option value="">Aucun rôle</option>
                <option value="admin">Admin</option>
                <option value="beta">Bêta testeur</option>
              </select>
              <input className="admin-badge" value={draft.badge !== undefined ? draft.badge : (player.badge ?? '')} onChange={(event) => edit(player.id, { badge: event.target.value })} placeholder="Emoji" maxLength={8} aria-label={'Emoji de ' + player.name} />
              <input className="admin-title" value={draft.title !== undefined ? draft.title : (player.title ?? '')} onChange={(event) => edit(player.id, { title: event.target.value })} placeholder="Titre" maxLength={32} aria-label={'Titre de ' + player.name} />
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

export function LeaderboardPage({ account, onClose }) {
  const { session, googleClientId, loginWithGoogle, loadProfile, loadLeaderboard } = account
  const [profile, setProfile] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    loadLeaderboard().then((data) => { if (!cancelled) setLeaderboard(data.players ?? []) }).catch((problem) => { if (!cancelled) setError(problem.message) })
    if (session) loadProfile().then((data) => { if (!cancelled && data) setProfile(data) }).catch(() => {})
    return () => { cancelled = true }
  }, [session?.token, loadLeaderboard, loadProfile])

  return <main className="page-width-wide game-page leaderboard-page">
    <div className="leaderboard-heading">
      <div><h1 className="display">Classement</h1></div>
      <button className="button secondary" onClick={onClose}><ArrowLeft size={17} /> Retour</button>
    </div>
    <div className="leaderboard-grid">
      <section className="panel leaderboard-me">
        <div className="section-head"><h2>Mon classement</h2><UserRound size={20} /></div>
        {session ? <>
          <div className="account-head">
            <RankedAvatar player={session.player} size="normal" />
            <div className="account-identity"><strong>{session.player.name}<RoleTitle player={session.player} /></strong>{session.player.email && <small>{session.player.email}</small>}</div>
          </div>
          {profile ? <>
            <p className="account-rank">#{profile.rank} sur {number.format(profile.totalPlayers)} joueur{profile.totalPlayers > 1 ? 's' : ''}</p>
            <PlayerStatsGrid stats={profile.stats} />
          </> : <p className="field-note">Chargement…</p>}
        </> : <section className="account-login">
          {googleClientId ? <GoogleSignInButton clientId={googleClientId} onLogin={(idToken) => loginWithGoogle(idToken).catch((problem) => setError(problem.message))} /> : <p className="field-note">La connexion Google n’est pas configurée sur ce serveur.</p>}
          <p className="field-note">Connecte-toi pour enregistrer tes stats et apparaître dans le classement.</p>
        </section>}
        {error && <p className="error-text" role="alert">{error}</p>}
      </section>
      <section className="panel leaderboard-global">
        <div className="section-head"><h2>Meilleurs joueurs</h2><Trophy size={20} /></div>
        <GlobalRankingList leaderboard={leaderboard} selfId={session?.player?.id} />
      </section>
    </div>
  </main>
}
