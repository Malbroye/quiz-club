import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

// Vérifie un jeton d'identité Google (JWT) via l'API tokeninfo, sans dépendance.
export async function verifyGoogleIdToken(idToken, clientId) {
  if (typeof idToken !== 'string' || !idToken || idToken.length > 8192) throw new Error('Jeton Google invalide.')
  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`)
  if (!response.ok) throw new Error('Connexion Google refusée.')
  const payload = await response.json()
  if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') throw new Error('Émetteur Google inattendu.')
  if (!payload.sub) throw new Error('Identité Google manquante.')
  if (payload.exp && payload.exp * 1000 < Date.now()) throw new Error('Session Google expirée.')
  if (clientId && payload.aud !== clientId) throw new Error('Application Google non reconnue.')
  return { id: payload.sub, email: payload.email ?? null, name: payload.name ?? null, picture: payload.picture ?? null }
}

const cleanName = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 20) : '')
const cleanText = (value, limit) => (typeof value === 'string' ? value.trim().slice(0, limit) : '')

const adminEmails = () => (process.env.ADMIN_EMAIL || 'diart.florian@gmail.com').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean)
const defaultNameStyle = { font: 'default', bold: false, italic: false, decoration: 'none', animation: 'none' }
const defaultRoles = [
  { id: 'admin', label: 'Admin', badge: '👑', title: 'Admin', color: '#ffd200' },
  { id: 'beta', label: 'Bêta testeur', badge: '🧪', title: 'Bêta testeur', color: '#9d7bff' },
  { id: 'pote', label: 'Pote', badge: '🤝', title: 'Pote', color: '#6fd0ff' },
]

export function openAccounts(filename) {
  mkdirSync(dirname(filename), { recursive: true })
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      avatar TEXT NOT NULL DEFAULT '👾',
      email TEXT,
      picture TEXT,
      photo TEXT,
      role TEXT,
      title TEXT,
      badge TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stats (
      player_id TEXT PRIMARY KEY,
      games INTEGER NOT NULL DEFAULT 0,
      blind_tests INTEGER NOT NULL DEFAULT 0,
      correct INTEGER NOT NULL DEFAULT 0,
      wrong INTEGER NOT NULL DEFAULT 0,
      timeouts INTEGER NOT NULL DEFAULT 0,
      response_ms INTEGER NOT NULL DEFAULT 0,
      timed_correct INTEGER NOT NULL DEFAULT 0,
      best_streak INTEGER NOT NULL DEFAULT 0,
      best_score INTEGER NOT NULL DEFAULT 0,
      total_points INTEGER NOT NULL DEFAULT 0,
      last_seen INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `)
  // Migration pour les bases créées avant l'ajout des rôles / photos.
  for (const [column, definition] of [['photo', 'TEXT'], ['role', 'TEXT'], ['title', 'TEXT'], ['badge', 'TEXT']]) {
    const existing = db.prepare('PRAGMA table_info(players)').all().some((col) => col.name === column)
    if (!existing) db.exec(`ALTER TABLE players ADD COLUMN ${column} ${definition}`)
  }

  const selectPlayer = db.prepare('SELECT id, name, avatar, email, picture, photo, role, title, badge, created_at FROM players WHERE id = ?')
  const insertPlayer = db.prepare('INSERT INTO players (id, name, avatar, email, picture, photo, role, title, badge, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const updatePlayerIdentity = db.prepare('UPDATE players SET email = ?, picture = ? WHERE id = ?')
  const updatePlayerProfile = db.prepare('UPDATE players SET name = ?, avatar = ?, photo = ? WHERE id = ?')
  const updatePlayerRole = db.prepare('UPDATE players SET role = ?, title = ?, badge = ? WHERE id = ?')
  const insertSession = db.prepare('INSERT INTO sessions (token, player_id, created_at) VALUES (?, ?, ?)')
  const selectSession = db.prepare('SELECT player_id FROM sessions WHERE token = ?')
  const selectStats = db.prepare('SELECT * FROM stats WHERE player_id = ?')
  const upsertStats = db.prepare(`
    INSERT INTO stats (player_id, games, blind_tests, correct, wrong, timeouts, response_ms, timed_correct, best_streak, best_score, total_points, last_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (player_id) DO UPDATE SET
      games = stats.games + excluded.games,
      blind_tests = stats.blind_tests + excluded.blind_tests,
      correct = stats.correct + excluded.correct,
      wrong = stats.wrong + excluded.wrong,
      timeouts = stats.timeouts + excluded.timeouts,
      response_ms = stats.response_ms + excluded.response_ms,
      timed_correct = stats.timed_correct + excluded.timed_correct,
      best_streak = MAX(stats.best_streak, excluded.best_streak),
      best_score = MAX(stats.best_score, excluded.best_score),
      total_points = stats.total_points + excluded.total_points,
      last_seen = excluded.last_seen
  `)
  const selectLeaderboard = db.prepare(`
    SELECT p.id, p.name, p.avatar, p.picture, p.photo, p.role, p.title, p.badge,
           s.games, s.blind_tests, s.correct, s.wrong, s.timeouts,
           s.response_ms, s.timed_correct, s.best_streak, s.best_score, s.total_points
    FROM stats s JOIN players p ON p.id = s.player_id
    ORDER BY s.total_points DESC, s.correct DESC
    LIMIT ?
  `)
  const countPlayers = db.prepare('SELECT COUNT(*) AS n FROM stats')
  const selectAllPlayers = db.prepare(`
    SELECT p.id, p.name, p.email, p.avatar, p.picture, p.photo, p.role, p.title, p.badge,
           COALESCE(s.total_points, 0) AS total_points, COALESCE(s.games, 0) AS games
    FROM players p LEFT JOIN stats s ON s.player_id = p.id
    ORDER BY p.created_at ASC
  `)
  const selectSetting = db.prepare('SELECT value FROM settings WHERE key = ?')
  const upsertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
  const selectPlayersWithRole = db.prepare('SELECT id, role FROM players WHERE role IS NOT NULL')

  function playerRow(id) {
    return selectPlayer.get(id) ?? null
  }

  function statsRow(id) {
    return selectStats.get(id) ?? { player_id: id, games: 0, blind_tests: 0, correct: 0, wrong: 0, timeouts: 0, response_ms: 0, timed_correct: 0, best_streak: 0, best_score: 0, total_points: 0, last_seen: 0 }
  }

  function rolesList() {
    try {
      const stored = JSON.parse(selectSetting.get('roles')?.value ?? '[]')
      if (Array.isArray(stored) && stored.length) return stored
    } catch { /* ignore */ }
    return defaultRoles
  }

  function roleDesign(role) {
    if (!role) return null
    return rolesList().find((item) => item.id === role) ?? { id: role, label: role, badge: '⭐', title: role, color: '#ffffff' }
  }

  function decorate(player) {
    if (!player) return player
    const design = roleDesign(player.role)
    return { ...player, badge: design?.badge ?? null, title: design?.title ?? null, color: design?.color ?? null }
  }

  function meView(player) {
    const stats = statsRow(player.id)
    const rank = countPlayers.get().n
      ? db.prepare('SELECT COUNT(*) AS n FROM stats WHERE total_points > ?').get(stats.total_points).n + 1
      : 1
    const avgMs = stats.timed_correct ? Math.round(stats.response_ms / stats.timed_correct) : null
    return { player: decorate(player), stats: { ...stats, avgResponseMs: avgMs }, rank, totalPlayers: countPlayers.get().n }
  }

  return {
    upsertPlayer({ id, name, email, picture }) {
      const existing = playerRow(id)
      if (existing) {
        updatePlayerIdentity.run(email, picture, id)
        // Promeut automatiquement les emails admin (y compris les comptes déjà créés).
        if (email && adminEmails().includes(email.toLowerCase()) && existing.role !== 'admin') {
          updatePlayerRole.run('admin', null, null, id)
        }
        return decorate(playerRow(id))
      }
      const now = Date.now()
      const isAdmin = email && adminEmails().includes(email.toLowerCase())
      const role = isAdmin ? 'admin' : null
      insertPlayer.run(id, cleanName(name) || 'Joueur', '👾', email, picture, null, role, null, null, now)
      return decorate(playerRow(id))
    },
    createSession(playerId) {
      const token = randomUUID()
      insertSession.run(token, playerId, Date.now())
      return token
    },
    playerByToken(token) {
      if (typeof token !== 'string' || !token) return null
      const session = selectSession.get(token)
      if (!session) return null
      return decorate(this.ensureAdminRole(playerRow(session.player_id)))
    },
    // Le créateur du site (email admin) garde toujours le rôle admin,
    // même si son compte a été créé avant l'ajout des rôles.
    ensureAdminRole(player) {
      if (!player) return null
      if (player.email && adminEmails().includes(player.email.toLowerCase()) && player.role !== 'admin') {
        updatePlayerRole.run('admin', null, null, player.id)
        return playerRow(player.id)
      }
      return player
    },
    me(token) {
      const player = this.playerByToken(token)
      return player ? meView(player) : null
    },
    updateProfile(token, changes) {
      const player = this.playerByToken(token)
      if (!player) return null
      const name = cleanName(changes?.name) || player.name
      const avatar = typeof changes?.avatar === 'string' && changes.avatar.length <= 8 ? changes.avatar : player.avatar
      const photo = typeof changes?.photo === 'string' && changes.photo.length > 0 && changes.photo.length <= 20000
        ? changes.photo
        : (changes?.photo === null || changes?.photo === '') ? null : player.photo
      updatePlayerProfile.run(name, avatar, photo, player.id)
      return playerRow(player.id)
    },
    recordStats(playerId, input = {}) {
      const int = (value, fallback = 0) => (Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.floor(Number(value)) : fallback)
      upsertStats.run(
        playerId,
        int(input.games, 1),
        int(input.blind, 0),
        int(input.correct),
        int(input.wrong),
        int(input.timeouts),
        int(input.responseMs),
        int(input.timedCorrect),
        int(input.bestStreak),
        int(input.bestScore),
        int(input.totalPoints),
        Date.now(),
      )
    },
    leaderboard(limit = 100) {
      return selectLeaderboard.all(limit).map((row, index) => {
        const avgMs = row.timed_correct ? Math.round(row.response_ms / row.timed_correct) : null
        return { ...decorate(row), rank: index + 1, avgResponseMs: avgMs }
      })
    },
    listPlayers(adminToken) {
      const admin = this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      return selectAllPlayers.all().map(decorate)
    },
    setPlayerRole(adminToken, targetId, changes = {}) {
      const admin = this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const target = playerRow(targetId)
      if (!target) throw new Error('Joueur introuvable.')
      const validIds = rolesList().map((item) => item.id)
      const role = validIds.includes(changes.role) ? changes.role : (changes.role === null || changes.role === '') ? null : target.role
      updatePlayerRole.run(role, null, null, targetId)
      return decorate(playerRow(targetId))
    },
    getRoles() {
      return rolesList()
    },
    setRoles(adminToken, roles) {
      const admin = this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const clean = Array.isArray(roles) ? roles.map((item) => ({
        id: cleanText(item.id, 24),
        label: cleanText(item.label, 24) || item.id,
        badge: cleanText(item.badge, 8) || '⭐',
        title: cleanText(item.title, 32) || item.label,
        color: /^#[0-9a-fA-F]{6}$/.test(item.color) ? item.color : '#ffffff',
      })).filter((item) => item.id && item.label) : defaultRoles
      const finalRoles = clean.length ? clean : defaultRoles
      upsertSetting.run('roles', JSON.stringify(finalRoles))
      // Retire le rôle des joueurs qui avaient un rôle désormais supprimé.
      const validIds = new Set(finalRoles.map((item) => item.id))
      for (const { id, role } of selectPlayersWithRole.all()) {
        if (role && !validIds.has(role)) updatePlayerRole.run(null, null, null, id)
      }
      return finalRoles
    },
    getStyle() {
      try { return { ...defaultNameStyle, ...JSON.parse(selectSetting.get('name-style')?.value ?? '{}') } } catch { return { ...defaultNameStyle } }
    },
    setStyle(adminToken, style = {}) {
      const admin = this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const next = {
        font: ['default', 'serif', 'mono'].includes(style.font) ? style.font : 'default',
        bold: style.bold === true,
        italic: style.italic === true,
        decoration: ['none', 'underline', 'boxed'].includes(style.decoration) ? style.decoration : 'none',
        animation: ['none', 'shimmer', 'pulse'].includes(style.animation) ? style.animation : 'none',
      }
      upsertSetting.run('name-style', JSON.stringify(next))
      return next
    },
  }
}
