import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { sanitizeNameStyle } from '../shared/game.js'
import { themeOptions, blindGenres } from '../shared/questions.js'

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

const adminEmails = () => (process.env.ADMIN_EMAIL || '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean)
const ownerEmails = () => (process.env.ADMIN_EMAIL || 'diart.florian@gmail.com').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean)
const canManageDonations = (player) => Boolean(player && (player.role === 'admin' || (player.email && ownerEmails().includes(player.email.toLowerCase()))))

// Dons PayPal : ajoutés à la main par l'admin depuis les emails PayPal (aucune API de paiement).
// 5 € et + = badge donateur, 10 € et + = classement des donateurs (ordre d'ajout admin).
const donorBadges = { top: '💎', supporter: '💖' }
const donorTopThreshold = 10
const donorBadgeThreshold = 5
const cleanEmail = (value) => (typeof value === 'string' ? value.trim().toLowerCase().slice(0, 160) : '')
const cleanDate = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? value.trim() : '')

function donationTier(amount) {
  const total = Number(amount) || 0
  if (total >= donorTopThreshold) return 'top'
  if (total >= donorBadgeThreshold) return 'supporter'
  return null
}

function sanitizeDonation(item) {
  if (!item || typeof item !== 'object') return null
  const email = cleanEmail(item.email)
  const playerId = typeof item.playerId === 'string' && item.playerId.trim() ? item.playerId.trim().slice(0, 128) : null
  const amount = Math.round((Number(item.amount) || 0) * 100) / 100
  if (!email && !playerId) return null
  if (!(amount > 0)) return null
  return {
    id: typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : randomUUID(),
    email: email || null,
    playerId,
    amount,
    date: cleanDate(item.date),
    handled: item.handled === true,
    addedAt: Number(item.addedAt) > 0 ? Math.floor(Number(item.addedAt)) : Date.now(),
  }
}

// Demande de lien à afficher sur le profil (réservée aux dons de 10 € et plus,
// validée par l'admin avant affichage).
function sanitizeDonorLink(item) {
  if (!item || typeof item !== 'object') return null
  const url = typeof item.url === 'string' ? item.url.trim().slice(0, 240) : ''
  if (!/^https?:\/\/[^\s]+$/i.test(url)) return null
  const playerId = typeof item.playerId === 'string' && item.playerId.trim() ? item.playerId.trim().slice(0, 128) : null
  const email = cleanEmail(item.email)
  return {
    id: typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : randomUUID(),
    playerId,
    email: email || null,
    url,
    amount: Math.round((Number(item.amount) || 0) * 100) / 100,
    status: ['pending', 'approved', 'rejected'].includes(item.status) ? item.status : 'pending',
    createdAt: Number(item.createdAt) > 0 ? Math.floor(Number(item.createdAt)) : Date.now(),
  }
}

// Un don est rattaché au compte via playerId (lien manuel ou email reconnu à l'ajout).
// Les dons plus anciens sans playerId retombent sur l'email du compte Google.
function donationMatchesPlayer(donation, player) {
  if (!donation || !player) return false
  if (donation.playerId) return donation.playerId === player.id
  return Boolean(player.email && donation.email && player.email.toLowerCase() === donation.email)
}

function donorForPlayer(player, donations) {
  if (!player) return null
  const mine = (donations ?? []).filter((donation) => donationMatchesPlayer(donation, player))
  if (!mine.length) return null
  const amount = Math.round(mine.reduce((sum, donation) => sum + donation.amount, 0) * 100) / 100
  const tier = donationTier(amount)
  if (!tier) return null
  return {
    tier,
    amount,
    badge: donorBadges[tier],
    since: mine.reduce((min, donation) => Math.min(min, donation.addedAt), Infinity),
  }
}

function donationRanking(donations, players) {
  const byId = new Map(players.map((player) => [player.id, player]))
  const byEmail = new Map(players.filter((player) => player.email).map((player) => [player.email.toLowerCase(), player]))
  const groups = new Map()
  for (const donation of donations ?? []) {
    const player = donation.playerId ? byId.get(donation.playerId) : byEmail.get(donation.email)
    if (!player) continue
    const group = groups.get(player.id) ?? { player, amount: 0, addedAt: Infinity, date: '' }
    group.amount = Math.round((group.amount + donation.amount) * 100) / 100
    group.addedAt = Math.min(group.addedAt, donation.addedAt)
    if (donation.date && (!group.date || donation.date < group.date)) group.date = donation.date
    groups.set(player.id, group)
  }
  return [...groups.values()]
    .filter((group) => group.amount >= donorTopThreshold)
    .sort((a, b) => a.addedAt - b.addedAt || a.player.name.localeCompare(b.player.name, 'fr'))
    .map((group, index) => {
      const { email: _email, ...publicPlayer } = group.player
      return {
        ...publicPlayer,
        amount: group.amount,
        addedAt: group.addedAt,
        date: group.date || null,
        donor: { tier: 'top', amount: group.amount, badge: donorBadges.top, since: group.addedAt },
        badge: donorBadges.top,
        rank: index + 1,
      }
    })
}

// Un joueur peut avoir plusieurs rôles (pastilles) stockés dans sa bannière.
// On retombe sur l'ancien champ `role` unique si la liste est vide.
function roleIdsFor(styled) {
  const list = Array.isArray(styled?.roles) ? styled.roles.filter((id) => typeof id === 'string') : []
  if (list.length) return list
  return styled?.role ? [styled.role] : []
}

function donorLinkPayload(links, players) {
  const byId = new Map(players.map((player) => [player.id, player]))
  const byEmail = new Map(players.filter((player) => player.email).map((player) => [player.email.toLowerCase(), player]))
  return (links ?? []).slice().sort((a, b) => b.createdAt - a.createdAt).map((link) => {
    const player = link.playerId ? byId.get(link.playerId) : (link.email ? byEmail.get(link.email) : null)
    return {
      ...link,
      player: player ? { id: player.id, name: player.name, email: player.email ?? null, avatar: player.avatar, picture: player.picture ?? null } : null,
    }
  })
}

function donorAdminPayload(donations, players) {
  const byId = new Map(players.map((player) => [player.id, player]))
  const byEmail = new Map(players.filter((player) => player.email).map((player) => [player.email.toLowerCase(), player]))
  return {
    donations: [...(donations ?? [])]
      .sort((a, b) => a.addedAt - b.addedAt)
      .map((donation) => {
        const player = donation.playerId ? byId.get(donation.playerId) : byEmail.get(donation.email)
        return {
          ...donation,
          player: player ? {
            id: player.id,
            name: player.name,
            email: player.email ?? null,
            avatar: player.avatar,
            picture: player.picture ?? null,
            photo: player.photo ?? null,
            role: player.role ?? null,
          } : null,
        }
      }),
    ranking: donationRanking(donations, players),
  }
}

const gameModes = ['quiz', 'blind', 'bac', 'bomb', 'fill', 'intrus', 'pixel', 'logos', 'price', 'rent', 'geo', 'personality', 'arcade']
const extraModes = ['bac', 'bomb', 'fill', 'intrus', 'pixel', 'logos', 'price']
const fakeNames = ['Luna', 'Milo', 'Sacha', 'Chloé', 'Théo', 'Nora', 'Léo', 'Zack', 'Iris', 'Kévin', 'Maya', 'Hugo', 'Jade', 'Tom', 'Léa', 'Noah']
const fakeAvatars = ['👾', '🦊', '🐱', '🐼', '🐸', '🦁', '🐙', '🦄', '🐝', '🦉', '🐧', '🦖', '🚀', '⚡', '🔥', '👑']

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1))
}

function buildFakeStats(playerId, input = {}) {
  const int = (value, fallback = 0) => (Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.floor(Number(value)) : fallback)
  const row = emptyStatsRow(playerId)
  const useRandom = input.random === true || (input.totalPoints === undefined && input.games === undefined)
  if (useRandom) {
    const activeModes = gameModes.filter(() => Math.random() < 0.65)
    if (!activeModes.length) activeModes.push('quiz', 'bac')
    let totalGames = 0
    let totalWins = 0
    let totalPoints = 0
    for (const mode of activeModes) {
      const g = randInt(1, 14)
      const w = mode === 'personality' ? 0 : randInt(0, g)
      const p = mode === 'personality' ? 0 : g * randInt(450, 2400) + w * randInt(300, 900)
      const gameKey = mode === 'blind' ? 'blind_tests' : `${mode}_games`
      row[gameKey] = g
      row[`${mode}_wins`] = w
      row[`${mode}_points`] = p
      totalGames += g
      totalWins += w
      totalPoints += p
    }
    row.games = totalGames
    row.wins = totalWins
    row.total_points = totalPoints
    row.correct = randInt(10, 140)
    row.wrong = randInt(4, 65)
    row.timeouts = randInt(0, 15)
    row.timed_correct = Math.max(1, Math.floor(row.correct * 0.8))
    row.response_ms = row.timed_correct * randInt(1800, 6200)
    row.best_streak = randInt(2, Math.min(18, row.correct))
    row.best_score = randInt(1200, Math.max(2500, Math.min(18000, totalPoints || 4000)))
    const themePool = [...quizThemeIds].filter((id) => id !== 'adult')
    for (let i = 0; i < 3; i += 1) {
      const id = themePool[randInt(0, themePool.length - 1)]
      const g = randInt(1, 6)
      row.quiz_theme_stats[id] = { games: g, wins: randInt(0, g) }
    }
    const genrePool = [...blindGenreIds]
    for (let i = 0; i < 2; i += 1) {
      const id = genrePool[randInt(0, genrePool.length - 1)]
      const g = randInt(1, 5)
      row.blind_genre_stats[id] = { games: g, wins: randInt(0, g) }
    }
    row.last_seen = Date.now()
    return row
  }

  const mode = gameModes.includes(input.mode) ? input.mode : 'quiz'
  const games = Math.max(1, int(input.games, 5))
  const wins = Math.min(games, int(input.wins, 1))
  const totalPoints = int(input.totalPoints, 3500)
  const correct = int(input.correct, games * 4)
  const wrong = int(input.wrong, games * 2)
  const bestStreak = int(input.bestStreak, Math.min(8, Math.max(1, correct)))
  row.games = games
  row.wins = wins
  row.total_points = totalPoints
  row[mode === 'blind' ? 'blind_tests' : `${mode}_games`] = games
  row[`${mode}_wins`] = wins
  row[`${mode}_points`] = totalPoints
  row.correct = correct
  row.wrong = wrong
  row.timeouts = int(input.timeouts, 0)
  row.timed_correct = correct
  row.response_ms = correct * randInt(2100, 4800)
  row.best_streak = bestStreak
  row.best_score = int(input.bestScore, Math.round(totalPoints / Math.max(1, games)))
  row.last_seen = Date.now()
  return row
}
const quizThemeIds = new Set(themeOptions.map(({ id }) => id))
const blindGenreIds = new Set(blindGenres.map(({ id }) => id))

function parseBreakdown(value) {
  let data = value
  if (typeof data === 'string') {
    try { data = JSON.parse(data) } catch { return {} }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
  const out = {}
  for (const [id, entry] of Object.entries(data)) {
    if (!entry || typeof entry !== 'object') continue
    const games = Math.max(0, Math.floor(Number(entry.games) || 0))
    const wins = Math.max(0, Math.min(games, Math.floor(Number(entry.wins) || 0)))
    if (games > 0) out[id] = { games, wins }
  }
  return out
}

function mergeBreakdown(current, ids, won, allowed) {
  const out = parseBreakdown(current)
  const unique = [...new Set((Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && allowed.has(id)))]
  for (const id of unique) {
    const entry = out[id] ?? { games: 0, wins: 0 }
    out[id] = { games: entry.games + 1, wins: entry.wins + (won ? 1 : 0) }
  }
  return out
}


const normalizeScope = (scope) => (scope === 'solo' ? 'solo' : 'multi')

function emptyStatsRow(playerId = '') {
  return {
    player_id: playerId, games: 0, blind_tests: 0, quiz_games: 0, bac_games: 0, bomb_games: 0, fill_games: 0, intrus_games: 0, pixel_games: 0, logos_games: 0, price_games: 0, rent_games: 0, geo_games: 0, personality_games: 0, arcade_games: 0,
    wins: 0, quiz_wins: 0, blind_wins: 0, bac_wins: 0, bomb_wins: 0, fill_wins: 0, intrus_wins: 0, pixel_wins: 0, logos_wins: 0, price_wins: 0, rent_wins: 0, geo_wins: 0, personality_wins: 0, arcade_wins: 0,
    quiz_theme_stats: {}, blind_genre_stats: {},
    correct: 0, wrong: 0, timeouts: 0, response_ms: 0, timed_correct: 0, best_streak: 0, best_score: 0,
    total_points: 0, quiz_points: 0, blind_points: 0, bac_points: 0, bomb_points: 0, fill_points: 0, intrus_points: 0, pixel_points: 0, logos_points: 0, price_points: 0, rent_points: 0, geo_points: 0, personality_points: 0, arcade_points: 0, last_seen: 0,
  }
}

function mergeStatsEntry(current, input = {}) {
  const int = (value, fallback = 0) => (Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.floor(Number(value)) : fallback)
  const base = { ...emptyStatsRow(current?.player_id ?? ''), ...(current ?? {}) }
  const modes = modeIncrements(input)
  const won = input.won === true ? 1 : 0
  const points = int(input.points ?? input.totalPoints)
  const gamesAdd = int(input.games, 1)
  return {
    ...base,
    games: (base.games ?? 0) + gamesAdd,
    blind_tests: (base.blind_tests ?? 0) + modes.blind,
    quiz_games: (base.quiz_games ?? 0) + modes.quiz,
    bac_games: (base.bac_games ?? 0) + modes.bac,
    bomb_games: (base.bomb_games ?? 0) + modes.bomb,
    fill_games: (base.fill_games ?? 0) + modes.fill,
    intrus_games: (base.intrus_games ?? 0) + modes.intrus,
    pixel_games: (base.pixel_games ?? 0) + modes.pixel,
    logos_games: (base.logos_games ?? 0) + modes.logos,
    price_games: (base.price_games ?? 0) + modes.price,
    rent_games: (base.rent_games ?? 0) + modes.rent,
    geo_games: (base.geo_games ?? 0) + modes.geo,
    personality_games: (base.personality_games ?? 0) + modes.personality,
    arcade_games: (base.arcade_games ?? 0) + modes.arcade,
    wins: (base.wins ?? 0) + won,
    quiz_wins: (base.quiz_wins ?? 0) + (won && modes.quiz ? 1 : 0),
    blind_wins: (base.blind_wins ?? 0) + (won && modes.blind ? 1 : 0),
    bac_wins: (base.bac_wins ?? 0) + (won && modes.bac ? 1 : 0),
    bomb_wins: (base.bomb_wins ?? 0) + (won && modes.bomb ? 1 : 0),
    fill_wins: (base.fill_wins ?? 0) + (won && modes.fill ? 1 : 0),
    intrus_wins: (base.intrus_wins ?? 0) + (won && modes.intrus ? 1 : 0),
    pixel_wins: (base.pixel_wins ?? 0) + (won && modes.pixel ? 1 : 0),
    logos_wins: (base.logos_wins ?? 0) + (won && modes.logos ? 1 : 0),
    price_wins: (base.price_wins ?? 0) + (won && modes.price ? 1 : 0),
    rent_wins: (base.rent_wins ?? 0) + (won && modes.rent ? 1 : 0),
    geo_wins: (base.geo_wins ?? 0) + (won && modes.geo ? 1 : 0),
    personality_wins: (base.personality_wins ?? 0) + (won && modes.personality ? 1 : 0),
    arcade_wins: (base.arcade_wins ?? 0) + (won && modes.arcade ? 1 : 0),
    quiz_theme_stats: mergeBreakdown(base.quiz_theme_stats, input.themes, won === 1, quizThemeIds),
    blind_genre_stats: mergeBreakdown(base.blind_genre_stats, input.blindGenres, won === 1, blindGenreIds),
    correct: (base.correct ?? 0) + int(input.correct),
    wrong: (base.wrong ?? 0) + int(input.wrong),
    timeouts: (base.timeouts ?? 0) + int(input.timeouts),
    response_ms: (base.response_ms ?? 0) + int(input.responseMs),
    timed_correct: (base.timed_correct ?? 0) + int(input.timedCorrect),
    best_streak: Math.max(base.best_streak ?? 0, int(input.bestStreak)),
    best_score: Math.max(base.best_score ?? 0, int(input.bestScore)),
    total_points: (base.total_points ?? 0) + points,
    quiz_points: (base.quiz_points ?? 0) + (modes.quiz ? points : 0),
    blind_points: (base.blind_points ?? 0) + (modes.blind ? points : 0),
    bac_points: (base.bac_points ?? 0) + (modes.bac ? points : 0),
    bomb_points: (base.bomb_points ?? 0) + (modes.bomb ? points : 0),
    fill_points: (base.fill_points ?? 0) + (modes.fill ? points : 0),
    intrus_points: (base.intrus_points ?? 0) + (modes.intrus ? points : 0),
    pixel_points: (base.pixel_points ?? 0) + (modes.pixel ? points : 0),
    logos_points: (base.logos_points ?? 0) + (modes.logos ? points : 0),
    price_points: (base.price_points ?? 0) + (modes.price ? points : 0),
    rent_points: (base.rent_points ?? 0) + (modes.rent ? points : 0),
    geo_points: (base.geo_points ?? 0) + (modes.geo ? points : 0),
    personality_points: (base.personality_points ?? 0) + (modes.personality ? points : 0),
    arcade_points: (base.arcade_points ?? 0) + (modes.arcade ? points : 0),
    last_seen: Date.now(),
  }
}

// Un enregistrement de stats correspond à une partie terminée. Le mode détermine
// la colonne à incrémenter ; sans mode explicite, on retombe sur l'ancien champ blind.
function modeIncrements(input = {}) {
  const requested = typeof input.mode === 'string' ? input.mode : ''
  const mode = gameModes.includes(requested) ? requested : (Number(input.blind) > 0 ? 'blind' : 'quiz')
  const increments = Object.fromEntries(gameModes.map((id) => [id, 0]))
  increments[mode] = 1
  return increments
}
const defaultNameStyle = { font: 'default', bold: false, italic: false, decoration: 'none', animation: 'none' }
const defaultRoles = [
  { id: 'admin', label: 'Admin', badge: '👑', title: 'Admin', color: '#ffd200', font: 'default', solid: false },
  { id: 'beta', label: 'Bêta testeur', badge: '🧪', title: 'Bêta testeur', color: '#9d7bff', font: 'default', solid: false },
  { id: 'pote', label: 'Pote', badge: '🤝', title: 'Pote', color: '#6fd0ff', font: 'default', solid: false },
]

// Transforme une ligne DB (avec banner_data JSON) en objet joueur avec les champs de style aplatis.
function parseBanner(row) {
  if (!row || !row.banner_data) return row
  let banner
  try { banner = JSON.parse(row.banner_data) } catch { return row }
  const { banner_data, ...rest } = row
  return banner && typeof banner === 'object' ? { ...rest, ...banner } : rest
}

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
      banner_data TEXT,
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
      quiz_games INTEGER NOT NULL DEFAULT 0,
      rent_games INTEGER NOT NULL DEFAULT 0,
      personality_games INTEGER NOT NULL DEFAULT 0,
      arcade_games INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      quiz_wins INTEGER NOT NULL DEFAULT 0,
      blind_wins INTEGER NOT NULL DEFAULT 0,
      rent_wins INTEGER NOT NULL DEFAULT 0,
      personality_wins INTEGER NOT NULL DEFAULT 0,
      arcade_wins INTEGER NOT NULL DEFAULT 0,
      quiz_theme_stats TEXT NOT NULL DEFAULT '{}',
      blind_genre_stats TEXT NOT NULL DEFAULT '{}',
      correct INTEGER NOT NULL DEFAULT 0,
      wrong INTEGER NOT NULL DEFAULT 0,
      timeouts INTEGER NOT NULL DEFAULT 0,
      response_ms INTEGER NOT NULL DEFAULT 0,
      timed_correct INTEGER NOT NULL DEFAULT 0,
      best_streak INTEGER NOT NULL DEFAULT 0,
      best_score INTEGER NOT NULL DEFAULT 0,
      total_points INTEGER NOT NULL DEFAULT 0,
      quiz_points INTEGER NOT NULL DEFAULT 0,
      blind_points INTEGER NOT NULL DEFAULT 0,
      rent_points INTEGER NOT NULL DEFAULT 0,
      personality_points INTEGER NOT NULL DEFAULT 0,
      arcade_points INTEGER NOT NULL DEFAULT 0,
      last_seen INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS stats_solo (
      player_id TEXT PRIMARY KEY,
      games INTEGER NOT NULL DEFAULT 0,
      blind_tests INTEGER NOT NULL DEFAULT 0,
      quiz_games INTEGER NOT NULL DEFAULT 0,
      rent_games INTEGER NOT NULL DEFAULT 0,
      personality_games INTEGER NOT NULL DEFAULT 0,
      arcade_games INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      quiz_wins INTEGER NOT NULL DEFAULT 0,
      blind_wins INTEGER NOT NULL DEFAULT 0,
      rent_wins INTEGER NOT NULL DEFAULT 0,
      personality_wins INTEGER NOT NULL DEFAULT 0,
      arcade_wins INTEGER NOT NULL DEFAULT 0,
      quiz_theme_stats TEXT NOT NULL DEFAULT '{}',
      blind_genre_stats TEXT NOT NULL DEFAULT '{}',
      correct INTEGER NOT NULL DEFAULT 0,
      wrong INTEGER NOT NULL DEFAULT 0,
      timeouts INTEGER NOT NULL DEFAULT 0,
      response_ms INTEGER NOT NULL DEFAULT 0,
      timed_correct INTEGER NOT NULL DEFAULT 0,
      best_streak INTEGER NOT NULL DEFAULT 0,
      best_score INTEGER NOT NULL DEFAULT 0,
      total_points INTEGER NOT NULL DEFAULT 0,
      quiz_points INTEGER NOT NULL DEFAULT 0,
      blind_points INTEGER NOT NULL DEFAULT 0,
      rent_points INTEGER NOT NULL DEFAULT 0,
      personality_points INTEGER NOT NULL DEFAULT 0,
      arcade_points INTEGER NOT NULL DEFAULT 0,
      last_seen INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      player_id TEXT NOT NULL,
      player_email TEXT,
      player_name TEXT,
      player_role TEXT,
      kind TEXT NOT NULL DEFAULT 'question',
      category TEXT,
      question_id TEXT,
      question_prompt TEXT,
      reason TEXT,
      message TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      resolved_at INTEGER,
      resolved_by TEXT
    );
  `)
  // Migration pour les bases créées avant l'ajout des rôles / photos.
  for (const [column, definition] of [['photo', 'TEXT'], ['role', 'TEXT'], ['title', 'TEXT'], ['badge', 'TEXT'], ['banner_data', 'TEXT']]) {
    const existing = db.prepare('PRAGMA table_info(players)').all().some((col) => col.name === column)
    if (!existing) db.exec(`ALTER TABLE players ADD COLUMN ${column} ${definition}`)
  }
  // Migration des compteurs par mode de jeu.
  let addedQuizGames = false
  for (const column of ['quiz_games', 'rent_games', 'personality_games', 'arcade_games']) {
    const existing = db.prepare('PRAGMA table_info(stats)').all().some((col) => col.name === column)
    if (existing) continue
    db.exec(`ALTER TABLE stats ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0`)
    if (column === 'quiz_games') addedQuizGames = true
  }
  if (addedQuizGames) {
    // Les anciennes stats ne distinguaient que quiz et blind test : le reste est du quiz.
    db.exec(`UPDATE stats SET quiz_games = MAX(games - blind_tests - rent_games - personality_games - arcade_games, 0)`)
  }
  let addedQuizPoints = false
  for (const column of ['quiz_points', 'blind_points', 'rent_points', 'personality_points', 'arcade_points']) {
    const existing = db.prepare('PRAGMA table_info(stats)').all().some((col) => col.name === column)
    if (existing) continue
    db.exec(`ALTER TABLE stats ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0`)
    if (column === 'quiz_points') addedQuizPoints = true
  }
  if (addedQuizPoints) {
    // Avant le détail par mode, total_points mélangeait quiz et blind : on l'attribue au quiz.
    db.exec(`UPDATE stats SET quiz_points = total_points`)
  }
  // Migration des victoires (total et par mode).
  for (const column of ['wins', 'quiz_wins', 'blind_wins', 'rent_wins', 'personality_wins', 'arcade_wins']) {
    const existing = db.prepare('PRAGMA table_info(stats)').all().some((col) => col.name === column)
    if (existing) continue
    db.exec(`ALTER TABLE stats ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0`)
  }
  // Migration des détails par thème / genre musical.
  for (const column of ['quiz_theme_stats', 'blind_genre_stats']) {
    const existing = db.prepare('PRAGMA table_info(stats)').all().some((col) => col.name === column)
    if (existing) continue
    db.exec(`ALTER TABLE stats ADD COLUMN ${column} TEXT NOT NULL DEFAULT '{}'`)
  }
  // Migration du mode « Où suis-je ? » (Geo) et des nouveaux modes sur stats et stats_solo.
  for (const table of ['stats', 'stats_solo']) {
    for (const column of [
      'geo_games', 'geo_wins', 'geo_points',
      'bac_games', 'bac_wins', 'bac_points',
      'bomb_games', 'bomb_wins', 'bomb_points',
      'fill_games', 'fill_wins', 'fill_points',
      'intrus_games', 'intrus_wins', 'intrus_points',
      'pixel_games', 'pixel_wins', 'pixel_points',
      'logos_games', 'logos_wins', 'logos_points',
      'price_games', 'price_wins', 'price_points',
    ]) {
      const existing = db.prepare(`PRAGMA table_info(${table})`).all().some((col) => col.name === column)
      if (!existing) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0`)
    }
  }

  const selectPlayer = db.prepare('SELECT id, name, avatar, email, picture, photo, role, title, badge, banner_data, created_at FROM players WHERE id = ?')
  const insertPlayer = db.prepare('INSERT INTO players (id, name, avatar, email, picture, photo, role, title, badge, banner_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const updatePlayerIdentity = db.prepare('UPDATE players SET email = ?, picture = ? WHERE id = ?')
  const updatePlayerProfile = db.prepare('UPDATE players SET name = ?, avatar = ?, photo = ? WHERE id = ?')
  const updatePlayerBanner = db.prepare('UPDATE players SET banner_data = ? WHERE id = ?')
  const updatePlayerRole = db.prepare('UPDATE players SET role = ?, title = ?, badge = ? WHERE id = ?')
  const insertSession = db.prepare('INSERT INTO sessions (token, player_id, created_at) VALUES (?, ?, ?)')
  const selectSession = db.prepare('SELECT player_id FROM sessions WHERE token = ?')
  const selectStats = db.prepare('SELECT * FROM stats WHERE player_id = ?')
  const selectSoloStats = db.prepare('SELECT * FROM stats_solo WHERE player_id = ?')
  const makeStatsUpsert = (table) => db.prepare(`
    INSERT INTO ${table} (player_id, games, blind_tests, quiz_games, bac_games, bomb_games, fill_games, intrus_games, pixel_games, logos_games, price_games, rent_games, geo_games, personality_games, arcade_games, wins, quiz_wins, blind_wins, bac_wins, bomb_wins, fill_wins, intrus_wins, pixel_wins, logos_wins, price_wins, rent_wins, geo_wins, personality_wins, arcade_wins, quiz_theme_stats, blind_genre_stats, correct, wrong, timeouts, response_ms, timed_correct, best_streak, best_score, total_points, quiz_points, blind_points, bac_points, bomb_points, fill_points, intrus_points, pixel_points, logos_points, price_points, rent_points, geo_points, personality_points, arcade_points, last_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (player_id) DO UPDATE SET
      games = ${table}.games + excluded.games,
      blind_tests = ${table}.blind_tests + excluded.blind_tests,
      quiz_games = ${table}.quiz_games + excluded.quiz_games,
      bac_games = ${table}.bac_games + excluded.bac_games,
      bomb_games = ${table}.bomb_games + excluded.bomb_games,
      fill_games = ${table}.fill_games + excluded.fill_games,
      intrus_games = ${table}.intrus_games + excluded.intrus_games,
      pixel_games = ${table}.pixel_games + excluded.pixel_games,
      logos_games = ${table}.logos_games + excluded.logos_games,
      price_games = ${table}.price_games + excluded.price_games,
      rent_games = ${table}.rent_games + excluded.rent_games,
      geo_games = ${table}.geo_games + excluded.geo_games,
      personality_games = ${table}.personality_games + excluded.personality_games,
      arcade_games = ${table}.arcade_games + excluded.arcade_games,
      wins = ${table}.wins + excluded.wins,
      quiz_wins = ${table}.quiz_wins + excluded.quiz_wins,
      blind_wins = ${table}.blind_wins + excluded.blind_wins,
      bac_wins = ${table}.bac_wins + excluded.bac_wins,
      bomb_wins = ${table}.bomb_wins + excluded.bomb_wins,
      fill_wins = ${table}.fill_wins + excluded.fill_wins,
      intrus_wins = ${table}.intrus_wins + excluded.intrus_wins,
      pixel_wins = ${table}.pixel_wins + excluded.pixel_wins,
      logos_wins = ${table}.logos_wins + excluded.logos_wins,
      price_wins = ${table}.price_wins + excluded.price_wins,
      rent_wins = ${table}.rent_wins + excluded.rent_wins,
      geo_wins = ${table}.geo_wins + excluded.geo_wins,
      personality_wins = ${table}.personality_wins + excluded.personality_wins,
      arcade_wins = ${table}.arcade_wins + excluded.arcade_wins,
      quiz_theme_stats = excluded.quiz_theme_stats,
      blind_genre_stats = excluded.blind_genre_stats,
      correct = ${table}.correct + excluded.correct,
      wrong = ${table}.wrong + excluded.wrong,
      timeouts = ${table}.timeouts + excluded.timeouts,
      response_ms = ${table}.response_ms + excluded.response_ms,
      timed_correct = ${table}.timed_correct + excluded.timed_correct,
      best_streak = MAX(${table}.best_streak, excluded.best_streak),
      best_score = MAX(${table}.best_score, excluded.best_score),
      total_points = ${table}.total_points + excluded.total_points,
      quiz_points = ${table}.quiz_points + excluded.quiz_points,
      blind_points = ${table}.blind_points + excluded.blind_points,
      bac_points = ${table}.bac_points + excluded.bac_points,
      bomb_points = ${table}.bomb_points + excluded.bomb_points,
      fill_points = ${table}.fill_points + excluded.fill_points,
      intrus_points = ${table}.intrus_points + excluded.intrus_points,
      pixel_points = ${table}.pixel_points + excluded.pixel_points,
      logos_points = ${table}.logos_points + excluded.logos_points,
      price_points = ${table}.price_points + excluded.price_points,
      rent_points = ${table}.rent_points + excluded.rent_points,
      geo_points = ${table}.geo_points + excluded.geo_points,
      personality_points = ${table}.personality_points + excluded.personality_points,
      arcade_points = ${table}.arcade_points + excluded.arcade_points,
      last_seen = excluded.last_seen
  `)
  const upsertStats = makeStatsUpsert('stats')
  const upsertSoloStats = makeStatsUpsert('stats_solo')
  const makeLeaderboardQuery = (table) => db.prepare(`
    SELECT p.id, p.name, p.email, p.avatar, p.picture, p.photo, p.role, p.title, p.badge, p.banner_data,
           COALESCE(s.games, 0) AS games, COALESCE(s.blind_tests, 0) AS blind_tests, COALESCE(s.quiz_games, 0) AS quiz_games,
           COALESCE(s.bac_games, 0) AS bac_games, COALESCE(s.bomb_games, 0) AS bomb_games, COALESCE(s.fill_games, 0) AS fill_games, COALESCE(s.intrus_games, 0) AS intrus_games, COALESCE(s.pixel_games, 0) AS pixel_games, COALESCE(s.logos_games, 0) AS logos_games, COALESCE(s.price_games, 0) AS price_games,
           COALESCE(s.rent_games, 0) AS rent_games, COALESCE(s.geo_games, 0) AS geo_games, COALESCE(s.personality_games, 0) AS personality_games,
           COALESCE(s.arcade_games, 0) AS arcade_games, COALESCE(s.wins, 0) AS wins,
           COALESCE(s.quiz_wins, 0) AS quiz_wins, COALESCE(s.blind_wins, 0) AS blind_wins,
           COALESCE(s.bac_wins, 0) AS bac_wins, COALESCE(s.bomb_wins, 0) AS bomb_wins, COALESCE(s.fill_wins, 0) AS fill_wins, COALESCE(s.intrus_wins, 0) AS intrus_wins, COALESCE(s.pixel_wins, 0) AS pixel_wins, COALESCE(s.logos_wins, 0) AS logos_wins, COALESCE(s.price_wins, 0) AS price_wins,
           COALESCE(s.rent_wins, 0) AS rent_wins, COALESCE(s.geo_wins, 0) AS geo_wins, COALESCE(s.personality_wins, 0) AS personality_wins,
           COALESCE(s.arcade_wins, 0) AS arcade_wins, COALESCE(s.quiz_theme_stats, '{}') AS quiz_theme_stats,
           COALESCE(s.blind_genre_stats, '{}') AS blind_genre_stats, COALESCE(s.correct, 0) AS correct,
           COALESCE(s.wrong, 0) AS wrong, COALESCE(s.timeouts, 0) AS timeouts, COALESCE(s.response_ms, 0) AS response_ms,
           COALESCE(s.timed_correct, 0) AS timed_correct, COALESCE(s.best_streak, 0) AS best_streak, COALESCE(s.best_score, 0) AS best_score,
           COALESCE(s.total_points, 0) AS total_points, COALESCE(s.quiz_points, 0) AS quiz_points,
           COALESCE(s.blind_points, 0) AS blind_points, COALESCE(s.bac_points, 0) AS bac_points, COALESCE(s.bomb_points, 0) AS bomb_points, COALESCE(s.fill_points, 0) AS fill_points, COALESCE(s.intrus_points, 0) AS intrus_points, COALESCE(s.pixel_points, 0) AS pixel_points, COALESCE(s.logos_points, 0) AS logos_points, COALESCE(s.price_points, 0) AS price_points, COALESCE(s.rent_points, 0) AS rent_points,
           COALESCE(s.geo_points, 0) AS geo_points, COALESCE(s.personality_points, 0) AS personality_points, COALESCE(s.arcade_points, 0) AS arcade_points
    FROM players p LEFT JOIN ${table} s ON s.player_id = p.id
    ORDER BY total_points DESC, correct DESC
    LIMIT ?
  `)
  const selectLeaderboard = makeLeaderboardQuery('stats')
  const selectSoloLeaderboard = makeLeaderboardQuery('stats_solo')
  const countPlayers = db.prepare('SELECT COUNT(*) AS n FROM stats')
  const selectAllPlayers = db.prepare(`
    SELECT p.id, p.name, p.email, p.avatar, p.picture, p.photo, p.role, p.title, p.badge, p.banner_data,
           COALESCE(s.total_points, 0) AS total_points, COALESCE(s.games, 0) AS games
    FROM players p LEFT JOIN stats s ON s.player_id = p.id
    ORDER BY p.created_at ASC
  `)
  const selectSetting = db.prepare('SELECT value FROM settings WHERE key = ?')
  const upsertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
  const selectPlayersWithRole = db.prepare('SELECT id, role FROM players WHERE role IS NOT NULL')

  function readDonations() {
    try {
      const parsed = JSON.parse(selectSetting.get('donations')?.value ?? '[]')
      return Array.isArray(parsed) ? parsed.map(sanitizeDonation).filter(Boolean) : []
    } catch {
      return []
    }
  }

  function writeDonations(list) {
    const clean = (Array.isArray(list) ? list : []).map(sanitizeDonation).filter(Boolean)
    upsertSetting.run('donations', JSON.stringify(clean))
    return clean
  }

  function readDonorLinks() {
    try {
      const parsed = JSON.parse(selectSetting.get('donor-links')?.value ?? '[]')
      return Array.isArray(parsed) ? parsed.map(sanitizeDonorLink).filter(Boolean) : []
    } catch {
      return []
    }
  }

  function writeDonorLinks(list) {
    const clean = (Array.isArray(list) ? list : []).map(sanitizeDonorLink).filter(Boolean)
    upsertSetting.run('donor-links', JSON.stringify(clean))
    return clean
  }

  function allPlayers() {
    return selectAllPlayers.all().map(parseBanner)
  }

  const insertReport = db.prepare('INSERT INTO reports (id, created_at, player_id, player_email, player_name, player_role, kind, category, question_id, question_prompt, reason, message, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const selectOpenReports = db.prepare('SELECT * FROM reports WHERE status = ? ORDER BY created_at DESC LIMIT ?')
  const selectReportCount = db.prepare('SELECT COUNT(*) AS n FROM reports WHERE player_id = ? AND created_at >= ?')
  const deleteReportRow = db.prepare('DELETE FROM reports WHERE id = ?')

  function playerRow(id) {
    return selectPlayer.get(id) ?? null
  }

  function statsRow(id, scope = 'multi') {
    const stmt = normalizeScope(scope) === 'solo' ? selectSoloStats : selectStats
    return stmt.get(id) ?? { ...emptyStatsRow(id), quiz_theme_stats: '{}', blind_genre_stats: '{}' }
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
    return rolesList().find((item) => item.id === role) ?? { id: role, label: role, badge: '⭐', title: role, color: '#ffffff', font: 'default', solid: false }
  }

  function decorate(player, donations = readDonations()) {
    if (!player) return player
    const styled = parseBanner(player)
    const roleList = rolesList()
    const ids = roleIdsFor(styled).filter((id) => roleList.some((role) => role.id === id))
    const rolePills = ids.map((id) => {
      const design = roleList.find((role) => role.id === id)
      return { id, label: design.label, badge: design.badge, title: design.title, color: design.color, font: design.font, solid: design.solid === true }
    })
    const primary = rolePills[0] ?? null
    const donor = donorForPlayer(styled, donations)
    return {
      ...styled,
      roles: ids,
      rolePills,
      donor,
      badge: donor?.badge ?? primary?.badge ?? null,
      title: primary?.title ?? null,
      color: primary?.color ?? null,
      pillFont: primary?.font ?? null,
      pillSolid: primary?.solid === true,
    }
  }

  function formatStatsRow(stats) {
    const avgMs = stats.timed_correct ? Math.round(stats.response_ms / stats.timed_correct) : null
    return { ...stats, quiz_theme_stats: parseBreakdown(stats.quiz_theme_stats), blind_genre_stats: parseBreakdown(stats.blind_genre_stats), avgResponseMs: avgMs }
  }

  function meView(player) {
    const stats = statsRow(player.id, 'multi')
    const solo = statsRow(player.id, 'solo')
    const totalPlayers = db.prepare('SELECT COUNT(*) AS n FROM players').get().n
    const rank = db.prepare('SELECT COUNT(*) AS n FROM players p LEFT JOIN stats s ON s.player_id = p.id WHERE COALESCE(s.total_points, 0) > ?').get(stats.total_points).n + 1
    const soloRank = db.prepare('SELECT COUNT(*) AS n FROM players p LEFT JOIN stats_solo s ON s.player_id = p.id WHERE COALESCE(s.total_points, 0) > ?').get(solo.total_points).n + 1
    return { player: decorate(player), stats: formatStatsRow(stats), soloStats: formatStatsRow(solo), rank, soloRank, totalPlayers }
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
      insertPlayer.run(id, cleanName(name) || 'Joueur', '👾', email, picture, null, role, null, null, null, now)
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
    // Retrouve un compte (et son pseudo) à partir de son adresse email.
    playerByEmail(email) {
      if (typeof email !== 'string' || !email.trim()) return null
      const row = db.prepare('SELECT id, name, avatar, email, picture, photo, role, title, badge, banner_data, created_at FROM players WHERE lower(email) = ?').get(email.trim().toLowerCase())
      return row ? decorate(parseBanner(row)) : null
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
      const bannerSource = changes?.banner !== undefined
        ? changes.banner
        : changes?.photoPreview !== undefined ? { ...player, photoPreview: changes.photoPreview } : undefined
      if (bannerSource !== undefined) updatePlayerBanner.run(JSON.stringify(sanitizeNameStyle(bannerSource)), player.id)
      return decorate(playerRow(player.id))
    },
    recordStats(playerId, input = {}) {
      const int = (value, fallback = 0) => (Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.floor(Number(value)) : fallback)
      const scope = normalizeScope(input.scope)
      const modes = modeIncrements(input)
      const won = input.won === true ? 1 : 0
      const wins = Object.fromEntries(gameModes.map((mode) => [mode, won && modes[mode] ? 1 : 0]))
      const current = statsRow(playerId, scope)
      const themeStats = mergeBreakdown(current.quiz_theme_stats, input.themes, won === 1, quizThemeIds)
      const genreStats = mergeBreakdown(current.blind_genre_stats, input.blindGenres, won === 1, blindGenreIds)
      const points = int(input.points ?? input.totalPoints)
      const modePoints = Object.fromEntries(gameModes.map((mode) => [mode, modes[mode] * points]))
      const targetUpsert = scope === 'solo' ? upsertSoloStats : upsertStats
      targetUpsert.run(
        playerId,
        int(input.games, 1),
        modes.blind,
        modes.quiz,
        modes.bac,
        modes.bomb,
        modes.fill,
        modes.intrus,
        modes.pixel,
        modes.logos,
        modes.price,
        modes.rent,
        modes.geo,
        modes.personality,
        modes.arcade,
        won,
        wins.quiz,
        wins.blind,
        wins.bac,
        wins.bomb,
        wins.fill,
        wins.intrus,
        wins.pixel,
        wins.logos,
        wins.price,
        wins.rent,
        wins.geo,
        wins.personality,
        wins.arcade,
        JSON.stringify(themeStats),
        JSON.stringify(genreStats),
        int(input.correct),
        int(input.wrong),
        int(input.timeouts),
        int(input.responseMs),
        int(input.timedCorrect),
        int(input.bestStreak),
        int(input.bestScore),
        points,
        modePoints.quiz,
        modePoints.blind,
        modePoints.bac,
        modePoints.bomb,
        modePoints.fill,
        modePoints.intrus,
        modePoints.pixel,
        modePoints.logos,
        modePoints.price,
        modePoints.rent,
        modePoints.geo,
        modePoints.personality,
        modePoints.arcade,
        Date.now(),
      )
    },
    leaderboard(limit = 100, scope = 'multi') {
      const query = normalizeScope(scope) === 'solo' ? selectSoloLeaderboard : selectLeaderboard
      const donations = readDonations()
      return query.all(limit).map((row, index) => {
        const avgMs = row.timed_correct ? Math.round(row.response_ms / row.timed_correct) : null
        const { email: _email, ...publicRow } = decorate(row, donations)
        return { ...publicRow, quiz_theme_stats: parseBreakdown(row.quiz_theme_stats), blind_genre_stats: parseBreakdown(row.blind_genre_stats), rank: index + 1, avgResponseMs: avgMs }
      })
    },
    listPlayers(adminToken) {
      const admin = this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const donations = readDonations()
      return selectAllPlayers.all().map((row) => decorate(row, donations))
    },
    publicDonors() {
      return donationRanking(readDonations(), allPlayers())
    },
    adminDonors(adminToken) {
      const admin = this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      return donorAdminPayload(readDonations(), allPlayers())
    },
    saveDonation(adminToken, input = {}) {
      const admin = this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      const donation = sanitizeDonation(input)
      if (!donation) throw new Error('Renseigne un email PayPal et un montant valide.')
      const donations = readDonations()
      const existing = input.id ? donations.find((entry) => entry.id === donation.id) : null
      if (input.id && !existing) throw new Error('Don introuvable.')
      let player = donation.playerId ? playerRow(donation.playerId) : null
      if (donation.playerId && !player) throw new Error('Compte joueur introuvable.')
      if (!player && donation.email) {
        const match = db.prepare('SELECT id FROM players WHERE lower(email) = ?').get(donation.email)
        player = match ? playerRow(match.id) : null
      }
      if (player) donation.playerId = player.id
      const next = existing
        ? donations.map((entry) => (entry.id === donation.id ? { ...donation, addedAt: existing.addedAt } : entry))
        : [...donations, donation]
      writeDonations(next)
      return donorAdminPayload(readDonations(), allPlayers())
    },
    // Définit le montant total donné par un joueur (remplace ses dons existants).
    setPlayerDonationTotal(adminToken, playerId, amount) {
      const admin = this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      const player = playerRow(playerId)
      if (!player) throw new Error('Joueur introuvable.')
      const total = Math.round((Number(amount) || 0) * 100) / 100
      const email = player.email ? player.email.toLowerCase() : null
      const donations = readDonations().filter((entry) => entry.playerId !== playerId && !(email && entry.email && entry.email.toLowerCase() === email))
      if (total > 0) donations.push(sanitizeDonation({ playerId, email: player.email ?? null, amount: total, handled: true }))
      writeDonations(donations)
      return donorAdminPayload(readDonations(), allPlayers())
    },
    removeDonation(adminToken, id) {
      const admin = this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      const next = readDonations().filter((entry) => entry.id !== id)
      writeDonations(next)
      return donorAdminPayload(readDonations(), allPlayers())
    },
    // Enregistre une demande de lien (appelée au lancement d'un don par carte).
    addDonorLinkRequest({ player, url, amount } = {}) {
      const link = sanitizeDonorLink({ url, amount, playerId: player?.id ?? null, email: player?.email ?? null })
      if (!link) return null
      const links = readDonorLinks()
      const next = links.filter((entry) => !(entry.status === 'pending' && entry.url === link.url && entry.playerId === link.playerId))
      next.push(link)
      writeDonorLinks(next)
      return link
    },
    listDonorLinks(adminToken) {
      const admin = this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      return donorLinkPayload(readDonorLinks(), allPlayers())
    },
    reviewDonorLink(adminToken, id, action) {
      const admin = this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      const links = readDonorLinks()
      const link = links.find((entry) => entry.id === id)
      if (!link) throw new Error('Demande introuvable.')
      if (action === 'approve') {
        let player = link.playerId ? playerRow(link.playerId) : null
        if (!player && link.email) {
          const match = db.prepare('SELECT id FROM players WHERE lower(email) = ?').get(link.email)
          player = match ? playerRow(match.id) : null
        }
        if (!player) throw new Error('Aucun compte lié à cette demande : associe un email/compte d’abord.')
        const nextBanner = { ...parseBanner(player), donorLink: link.url }
        updatePlayerBanner.run(JSON.stringify(sanitizeNameStyle(nextBanner)), player.id)
        link.status = 'approved'
        link.playerId = player.id
      } else {
        link.status = 'rejected'
      }
      writeDonorLinks(links)
      return donorLinkPayload(readDonorLinks(), allPlayers())
    },

    resetLeaderboard() {
      db.exec('DELETE FROM stats; DELETE FROM stats_solo;')
    },
    createFakePlayer(adminToken, input = {}) {
      const admin = this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const id = `fake-${randomUUID().slice(0, 8)}`
      const name = cleanName(input.name) || `${fakeNames[randInt(0, fakeNames.length - 1)]}${randInt(10, 99)}`
      const avatar = typeof input.avatar === 'string' && input.avatar.trim() ? input.avatar.trim().slice(0, 8) : fakeAvatars[randInt(0, fakeAvatars.length - 1)]
      const validIds = rolesList().map((item) => item.id)
      const role = validIds.includes(input.role) ? input.role : null
      const now = Date.now()
      insertPlayer.run(id, name, avatar, null, null, null, role, null, null, null, now)
      const s = buildFakeStats(id, input)
      upsertStats.run(
        id, s.games, s.blind_tests, s.quiz_games, s.bac_games, s.bomb_games, s.fill_games, s.intrus_games, s.pixel_games, s.logos_games, s.price_games,
        s.rent_games, s.geo_games, s.personality_games, s.arcade_games,
        s.wins, s.quiz_wins, s.blind_wins, s.bac_wins, s.bomb_wins, s.fill_wins, s.intrus_wins, s.pixel_wins, s.logos_wins, s.price_wins,
        s.rent_wins, s.geo_wins, s.personality_wins, s.arcade_wins,
        JSON.stringify(s.quiz_theme_stats), JSON.stringify(s.blind_genre_stats),
        s.correct, s.wrong, s.timeouts, s.response_ms, s.timed_correct, s.best_streak, s.best_score,
        s.total_points, s.quiz_points, s.blind_points, s.bac_points, s.bomb_points, s.fill_points, s.intrus_points, s.pixel_points, s.logos_points, s.price_points,
        s.rent_points, s.geo_points, s.personality_points, s.arcade_points, now,
      )
      return { ...decorate(playerRow(id)), total_points: s.total_points, games: s.games }
    },
    deletePlayer(adminToken, targetId) {
      const admin = this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      if (!targetId || targetId === admin.id) throw new Error('Tu ne peux pas supprimer ton propre compte.')
      const target = playerRow(targetId)
      if (!target) throw new Error('Joueur introuvable.')
      db.prepare('DELETE FROM sessions WHERE player_id = ?').run(targetId)
      db.prepare('DELETE FROM stats WHERE player_id = ?').run(targetId)
      db.prepare('DELETE FROM stats_solo WHERE player_id = ?').run(targetId)
      db.prepare('DELETE FROM players WHERE id = ?').run(targetId)
      return true
    },
    setPlayerRole(adminToken, targetId, changes = {}) {
      const admin = this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const target = playerRow(targetId)
      if (!target) throw new Error('Joueur introuvable.')
      const validIds = rolesList().map((item) => item.id)
      // Rôles multiples (pastilles) : tableau d'IDs. Repli sur l'ancien champ `role` unique.
      let roles = null
      if (Array.isArray(changes.roles)) roles = [...new Set(changes.roles.filter((id) => validIds.includes(id)))]
      else if (changes.role !== undefined) roles = (changes.role && validIds.includes(changes.role)) ? [changes.role] : []
      const primaryRole = roles ? (roles.includes('admin') ? 'admin' : (roles[0] ?? null)) : target.role
      updatePlayerRole.run(primaryRole, null, null, targetId)
      if (roles !== null || typeof changes.donorMessage === 'string') {
        const nextBanner = { ...parseBanner(target) }
        if (roles !== null) nextBanner.roles = roles
        if (typeof changes.donorMessage === 'string') nextBanner.donorMessage = changes.donorMessage
        updatePlayerBanner.run(JSON.stringify(sanitizeNameStyle(nextBanner)), targetId)
      }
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
        badge: cleanText(item.badge, 8),
        title: cleanText(item.title, 32) || item.label,
        color: /^#[0-9a-fA-F]{6}$/.test(item.color) ? item.color : '#ffffff',
        font: ['default', 'serif', 'mono'].includes(item.font) ? item.font : 'default',
        solid: item.solid === true,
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
    // Signalements de questions / messages (anti-spam géré par le serveur).
    createReport(report) {
      const id = randomUUID()
      const createdAt = Date.now()
      insertReport.run(
        id, createdAt, report.playerId, report.playerEmail ?? null, report.playerName ?? null,
        report.playerRole ?? null, report.kind === 'feedback' ? 'feedback' : 'question',
        report.category ?? null, report.questionId ?? null, report.questionPrompt ?? null,
        report.reason ?? null, report.message ?? null, 'open',
      )
      return { id, createdAt, status: 'open' }
    },
    countRecentReports(playerId, since) {
      return selectReportCount.get(playerId, since)?.n ?? 0
    },
    listReports(status = 'open', limit = 200) {
      return selectOpenReports.all(status, limit)
    },
    deleteReport(id) {
      deleteReportRow.run(String(id))
    },
    getSeenQuestions(token) {
      const player = this.playerByToken(token)
      if (!player) return {}
      try {
        const raw = JSON.parse(selectSetting.get(`seen-questions:${player.id}`)?.value ?? '{}')
        return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
      } catch { return {} }
    },
    markSeenQuestions(token, ids = []) {
      const player = this.playerByToken(token)
      if (!player) return {}
      const current = this.getSeenQuestions(token)
      const unique = [...new Set((Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && id.trim()))]
      if (!unique.length) return current
      const next = { ...current }
      for (const id of unique) next[id] = (Number(next[id]) || 0) + 1
      upsertSetting.run(`seen-questions:${player.id}`, JSON.stringify(next))
      return next
    },
    loadGlobalHistory() {
      return null
    },
    saveGlobalHistory() {},
  }
}

// Stockage Supabase (PostgreSQL via REST). Même interface que openAccounts, mais
// asynchrone et persistant. Utilisé quand SUPABASE_URL + SUPABASE_SERVICE_KEY sont définis.
export function openSupabaseAccounts({ url, key }) {
  const base = `${url.replace(/\/$/, '')}/rest/v1`

  async function req(path, options = {}) {
    const response = await fetch(`${base}/${path}`, {
      ...options,
      headers: {
        apikey: key,
        authorization: `Bearer ${key}`,
        'content-type': 'application/json',
        ...options.headers,
      },
    })
    const text = await response.text()
    let data = null
    if (text) { try { data = JSON.parse(text) } catch { data = null } }
    if (!response.ok) throw new Error(data?.message || data?.error || `Erreur Supabase (${response.status})`)
    return data
  }

  async function getPlayer(id) {
    const rows = await req(`players?id=eq.${encodeURIComponent(id)}&select=*`)
    return rows?.[0] ?? null
  }
  async function patchPlayer(id, patch) {
    await req(`players?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) })
  }
  async function postPlayer(player) {
    await req('players', { method: 'POST', body: JSON.stringify(player) })
  }
  async function setSetting(name, value) {
    await req('settings?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ key: name, value }) })
  }

  let rolesCache = null
  async function rolesList() {
    if (rolesCache) return rolesCache
    try {
      const rows = await req('settings?key=eq.roles&select=value')
      const parsed = JSON.parse(rows?.[0]?.value ?? 'null')
      if (Array.isArray(parsed) && parsed.length) rolesCache = parsed
    } catch { /* fallthrough */ }
    return rolesCache ?? defaultRoles
  }

  let donationsCache = { at: 0, list: [] }
  async function donationsList(force = false) {
    if (!force && Date.now() - donationsCache.at < 30000) return donationsCache.list
    try {
      const rows = await req('settings?key=eq.donations&select=value')
      const parsed = JSON.parse(rows?.[0]?.value ?? '[]')
      donationsCache = { at: Date.now(), list: Array.isArray(parsed) ? parsed.map(sanitizeDonation).filter(Boolean) : [] }
    } catch {
      return donationsCache.list
    }
    return donationsCache.list
  }
  async function writeDonations(list) {
    const clean = (Array.isArray(list) ? list : []).map(sanitizeDonation).filter(Boolean)
    await setSetting('donations', JSON.stringify(clean))
    donationsCache = { at: Date.now(), list: clean }
    return clean
  }

  let donorLinksCache = { at: 0, list: [] }
  async function donorLinksList(force = false) {
    if (!force && Date.now() - donorLinksCache.at < 30000) return donorLinksCache.list
    try {
      const rows = await req('settings?key=eq.donor-links&select=value')
      const parsed = JSON.parse(rows?.[0]?.value ?? '[]')
      donorLinksCache = { at: Date.now(), list: Array.isArray(parsed) ? parsed.map(sanitizeDonorLink).filter(Boolean) : [] }
    } catch {
      return donorLinksCache.list
    }
    return donorLinksCache.list
  }
  async function writeDonorLinks(list) {
    const clean = (Array.isArray(list) ? list : []).map(sanitizeDonorLink).filter(Boolean)
    await setSetting('donor-links', JSON.stringify(clean))
    donorLinksCache = { at: Date.now(), list: clean }
    return clean
  }
  async function allPlayers() {
    const rows = await req('players?select=*&order=created_at.asc')
    return (Array.isArray(rows) ? rows : []).map(parseBanner)
  }
  async function roleDesign(role) {
    if (!role) return null
    const list = await rolesList()
    return list.find((item) => item.id === role) ?? { id: role, label: role, badge: '⭐', title: role, color: '#ffffff', font: 'default', solid: false }
  }
  async function decorate(player, donations) {
    if (!player) return player
    const styled = parseBanner(player)
    const roleList = await rolesList()
    const ids = roleIdsFor(styled).filter((id) => roleList.some((role) => role.id === id))
    const rolePills = ids.map((id) => {
      const design = roleList.find((role) => role.id === id)
      return { id, label: design.label, badge: design.badge, title: design.title, color: design.color, font: design.font, solid: design.solid === true }
    })
    const primary = rolePills[0] ?? null
    const donor = donorForPlayer(styled, donations ?? (await donationsList()))
    return {
      ...styled,
      roles: ids,
      rolePills,
      donor,
      badge: donor?.badge ?? primary?.badge ?? null,
      title: primary?.title ?? null,
      color: primary?.color ?? null,
      pillFont: primary?.font ?? null,
      pillSolid: primary?.solid === true,
    }
  }
  let soloTableAvailable = null
  const soloSettingKey = (id) => `solo-stats:${id}`
  function parseSoloSetting(row) {
    if (!row?.value) return null
    try {
      const parsed = JSON.parse(row.value)
      if (!parsed || typeof parsed !== 'object') return null
      const playerId = parsed.player_id || String(row.key || '').replace(/^solo-stats:/, '')
      return { ...emptyStatsRow(playerId), ...parsed, player_id: playerId }
    } catch { return null }
  }
  async function readAllSoloStats() {
    if (soloTableAvailable !== false) {
      try {
        const rows = await req('stats_solo?select=*')
        soloTableAvailable = true
        return Array.isArray(rows) ? rows : []
      } catch {
        soloTableAvailable = false
      }
    }
    try {
      const rows = await req('settings?key=like.solo-stats:*&select=key,value')
      return (Array.isArray(rows) ? rows : []).map(parseSoloSetting).filter(Boolean)
    } catch {
      return []
    }
  }
  const extraModeSettingKey = (id, scope = 'multi') => `mode-stats:${normalizeScope(scope)}:${id}`
  function parseExtraModeSetting(row) {
    if (!row?.value) return null
    try {
      const parsed = JSON.parse(row.value)
      return parsed && typeof parsed === 'object' ? parsed : null
    } catch { return null }
  }
  async function readExtraModes(id, scope = 'multi') {
    try {
      const rows = await req(`settings?key=eq.${encodeURIComponent(extraModeSettingKey(id, scope))}&select=value`)
      return parseExtraModeSetting(rows?.[0]) ?? {}
    } catch { return {} }
  }
  async function readAllExtraModes(scope = 'multi') {
    try {
      const prefix = `mode-stats:${normalizeScope(scope)}:`
      const rows = await req(`settings?key=like.${encodeURIComponent(prefix)}*&select=key,value`)
      const map = new Map()
      for (const row of Array.isArray(rows) ? rows : []) {
        const id = String(row.key || '').slice(prefix.length)
        const parsed = parseExtraModeSetting(row)
        if (id && parsed) map.set(id, parsed)
      }
      return map
    } catch { return new Map() }
  }
  async function statsRow(id, scope = 'multi') {
    const normalized = normalizeScope(scope)
    if (normalized === 'solo') {
      const extra = await readExtraModes(id, 'solo')
      if (soloTableAvailable !== false) {
        try {
          const rows = await req(`stats_solo?player_id=eq.${encodeURIComponent(id)}&select=*`)
          soloTableAvailable = true
          const row = rows?.[0] ?? emptyStatsRow(id)
          return { ...row, ...extra, quiz_theme_stats: parseBreakdown(row.quiz_theme_stats), blind_genre_stats: parseBreakdown(row.blind_genre_stats) }
        } catch {
          soloTableAvailable = false
        }
      }
      try {
        const rows = await req(`settings?key=eq.${encodeURIComponent(soloSettingKey(id))}&select=key,value`)
        const row = parseSoloSetting(rows?.[0]) ?? emptyStatsRow(id)
        return { ...row, ...extra, quiz_theme_stats: parseBreakdown(row.quiz_theme_stats), blind_genre_stats: parseBreakdown(row.blind_genre_stats) }
      } catch {
        return { ...emptyStatsRow(id), ...extra }
      }
    }
    const [rows, extra] = await Promise.all([
      req(`stats?player_id=eq.${encodeURIComponent(id)}&select=*`),
      readExtraModes(id, 'multi'),
    ])
    const row = rows?.[0] ?? emptyStatsRow(id)
    return { ...row, ...extra, quiz_theme_stats: parseBreakdown(row.quiz_theme_stats), blind_genre_stats: parseBreakdown(row.blind_genre_stats) }
  }
  async function meView(player) {
    const [stats, solo, players, statsRows, soloRows, donations] = await Promise.all([
      statsRow(player.id, 'multi'),
      statsRow(player.id, 'solo'),
      req('players?select=id'),
      req('stats?select=player_id,total_points'),
      readAllSoloStats(),
      donationsList(),
    ])
    const points = new Map(statsRows.map((row) => [row.player_id, row.total_points]))
    const myPoints = points.get(player.id) ?? 0
    const rank = players.filter((entry) => (points.get(entry.id) ?? 0) > myPoints).length + 1
    const soloPoints = new Map(soloRows.map((row) => [row.player_id, row.total_points ?? 0]))
    const mySoloPoints = soloPoints.get(player.id) ?? 0
    const soloRank = players.filter((entry) => (soloPoints.get(entry.id) ?? 0) > mySoloPoints).length + 1
    const avgMs = stats.timed_correct ? Math.round(stats.response_ms / stats.timed_correct) : null
    const soloAvgMs = solo.timed_correct ? Math.round(solo.response_ms / solo.timed_correct) : null
    return {
      player: await decorate(player, donations),
      stats: { ...stats, avgResponseMs: avgMs },
      soloStats: { ...solo, avgResponseMs: soloAvgMs },
      rank,
      soloRank,
      totalPlayers: players.length,
    }
  }

  return {
    async upsertPlayer({ id, name, email, picture }) {
      const existing = await getPlayer(id)
      if (existing) {
        await patchPlayer(id, { email: email ?? null, picture: picture ?? null })
        if (email && adminEmails().includes(email.toLowerCase()) && existing.role !== 'admin') {
          await patchPlayer(id, { role: 'admin' })
        }
        return decorate(await getPlayer(id))
      }
      const isAdmin = email && adminEmails().includes(email.toLowerCase())
      const player = { id, name: cleanName(name) || 'Joueur', avatar: '👾', email: email ?? null, picture: picture ?? null, photo: null, role: isAdmin ? 'admin' : null, created_at: Date.now() }
      await postPlayer(player)
      return decorate(await getPlayer(id))
    },
    async createSession(playerId) {
      const token = randomUUID()
      await req('sessions', { method: 'POST', body: JSON.stringify({ token, player_id: playerId, created_at: Date.now() }) })
      return token
    },
    async playerByToken(token) {
      if (typeof token !== 'string' || !token) return null
      const rows = await req(`sessions?token=eq.${encodeURIComponent(token)}&select=player_id,players(*)`)
      const player = rows?.[0]?.players
      if (!player) return null
      return decorate(await this.ensureAdminRole(player))
    },
    async ensureAdminRole(player) {
      if (!player) return null
      if (player.email && adminEmails().includes(player.email.toLowerCase()) && player.role !== 'admin') {
        await patchPlayer(player.id, { role: 'admin' })
        return getPlayer(player.id)
      }
      return player
    },
    async me(token) {
      const player = await this.playerByToken(token)
      return player ? meView(player) : null
    },
    async playerByEmail(email) {
      if (typeof email !== 'string' || !email.trim()) return null
      const rows = await req(`players?email=eq.${encodeURIComponent(email.trim().toLowerCase())}&select=*`)
      const row = Array.isArray(rows) ? rows[0] : null
      return row ? decorate(parseBanner(row)) : null
    },
    async updateProfile(token, changes) {
      const player = await this.playerByToken(token)
      if (!player) return null
      const name = cleanName(changes?.name) || player.name
      const avatar = typeof changes?.avatar === 'string' && changes.avatar.length <= 8 ? changes.avatar : player.avatar
      const photo = typeof changes?.photo === 'string' && changes.photo.length > 0 && changes.photo.length <= 20000
        ? changes.photo
        : (changes?.photo === null || changes?.photo === '') ? null : player.photo
      const patch = { name, avatar, photo }
      const bannerSource = changes?.banner !== undefined
        ? changes.banner
        : changes?.photoPreview !== undefined ? { ...player, photoPreview: changes.photoPreview } : undefined
      if (bannerSource !== undefined) patch.banner_data = JSON.stringify(sanitizeNameStyle(bannerSource))
      await patchPlayer(player.id, patch)
      return decorate(await getPlayer(player.id))
    },
    async recordStats(playerId, input = {}) {
      const int = (value, fallback = 0) => (Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.floor(Number(value)) : fallback)
      const scope = normalizeScope(input.scope)
      const modes = modeIncrements(input)
      const points = int(input.points ?? input.totalPoints)
      const current = await statsRow(playerId, scope)
      const themeStats = mergeBreakdown(current.quiz_theme_stats, input.themes, input.won === true, quizThemeIds)
      const genreStats = mergeBreakdown(current.blind_genre_stats, input.blindGenres, input.won === true, blindGenreIds)
      const rpcBody = JSON.stringify({
        p_player_id: playerId,
        p_blind: modes.blind,
        p_correct: int(input.correct),
        p_wrong: int(input.wrong),
        p_timeouts: int(input.timeouts),
        p_response_ms: int(input.responseMs),
        p_timed_correct: int(input.timedCorrect),
        p_best_streak: int(input.bestStreak),
        p_best_score: int(input.bestScore),
        p_total_points: points,
        p_win: input.won === true ? 1 : 0,
        p_quiz: modes.quiz,
        p_rent: modes.rent,
        p_personality: modes.personality,
        p_arcade: modes.arcade,
        p_quiz_points: modes.quiz ? points : 0,
        p_blind_points: modes.blind ? points : 0,
        p_rent_points: modes.rent ? points : 0,
        p_personality_points: modes.personality ? points : 0,
        p_arcade_points: modes.arcade ? points : 0,
        p_quiz_theme_stats: themeStats,
        p_blind_genre_stats: genreStats,
      })
      if (scope === 'solo') {
        let recordedViaTable = false
        if (soloTableAvailable !== false) {
          try {
            await req('rpc/record_solo_stats', { method: 'POST', body: rpcBody })
            soloTableAvailable = true
            recordedViaTable = true
          } catch {
            soloTableAvailable = false
          }
        }
        if (!recordedViaTable) {
          const merged = mergeStatsEntry(current, input)
          await setSetting(soloSettingKey(playerId), JSON.stringify(merged))
        }
        const activeExtra = extraModes.find((name) => modes[name] > 0)
        if (activeExtra) {
          const prevExtra = await readExtraModes(playerId, 'solo')
          const nextExtra = {
            ...prevExtra,
            [`${activeExtra}_games`]: (prevExtra[`${activeExtra}_games`] ?? current[`${activeExtra}_games`] ?? 0) + 1,
            [`${activeExtra}_wins`]: (prevExtra[`${activeExtra}_wins`] ?? current[`${activeExtra}_wins`] ?? 0) + (input.won === true ? 1 : 0),
            [`${activeExtra}_points`]: (prevExtra[`${activeExtra}_points`] ?? current[`${activeExtra}_points`] ?? 0) + points,
          }
          await setSetting(extraModeSettingKey(playerId, 'solo'), JSON.stringify(nextExtra))
        }
        return
      }
      await req('rpc/record_stats', { method: 'POST', body: rpcBody })
      if (modes.geo) {
        try {
          await req(`stats?player_id=eq.${encodeURIComponent(playerId)}`, {
            method: 'PATCH',
            body: JSON.stringify({
              geo_games: (current.geo_games ?? 0) + 1,
              geo_wins: (current.geo_wins ?? 0) + (input.won === true ? 1 : 0),
              geo_points: (current.geo_points ?? 0) + points,
            }),
          })
        } catch { /* Colonnes geo optionnelles tant que schema.sql n'est pas ré-exécuté */ }
      }
      const activeExtra = extraModes.find((name) => modes[name] > 0)
      if (activeExtra) {
        const prevExtra = await readExtraModes(playerId, 'multi')
        const nextGames = (prevExtra[`${activeExtra}_games`] ?? current[`${activeExtra}_games`] ?? 0) + 1
        const nextWins = (prevExtra[`${activeExtra}_wins`] ?? current[`${activeExtra}_wins`] ?? 0) + (input.won === true ? 1 : 0)
        const nextPoints = (prevExtra[`${activeExtra}_points`] ?? current[`${activeExtra}_points`] ?? 0) + points
        const patch = {
          [`${activeExtra}_games`]: nextGames,
          [`${activeExtra}_wins`]: nextWins,
          [`${activeExtra}_points`]: nextPoints,
        }
        try {
          await req(`stats?player_id=eq.${encodeURIComponent(playerId)}`, { method: 'PATCH', body: JSON.stringify(patch) })
        } catch { /* Colonnes optionnelles tant que schema.sql n'est pas ré-exécuté */ }
        await setSetting(extraModeSettingKey(playerId, 'multi'), JSON.stringify({ ...prevExtra, ...patch }))
      }
    },
    async leaderboard(limit = 100, scope = 'multi') {
      // On liste TOUS les comptes (même sans partie jouée), pour que le classement ne soit jamais vide.
      const isSolo = normalizeScope(scope) === 'solo'
      const [players, statsRows, extraMap, list, donations] = await Promise.all([
        req('players?select=id,name,email,avatar,picture,photo,role,banner_data'),
        isSolo ? readAllSoloStats() : req('stats?select=*'),
        readAllExtraModes(isSolo ? 'solo' : 'multi'),
        rolesList(),
        donationsList(),
      ])
      const statsMap = new Map(statsRows.map((row) => [row.player_id, row]))
      const empty = emptyStatsRow()
      const rows = players.map((raw) => {
        const player = parseBanner(raw)
        const s = { ...(statsMap.get(player.id) ?? empty), ...(extraMap.get(player.id) ?? {}) }
        const roleIds = roleIdsFor(player).filter((id) => list.some((role) => role.id === id))
        const rolePills = roleIds.map((id) => {
          const d = list.find((role) => role.id === id)
          return { id, label: d.label, badge: d.badge, title: d.title, color: d.color, font: d.font, solid: d.solid === true }
        })
        const primary = rolePills[0] ?? null
        const donor = donorForPlayer(player, donations)
        return {
          id: player.id, name: player.name, avatar: player.avatar, picture: player.picture, photo: player.photo, photoPreview: player.photoPreview, role: player.role, roles: roleIds, rolePills,
          nameColor: player.nameColor, nameBackground: player.nameBackground, nameBackground2: player.nameBackground2,
          nameBorderColor: player.nameBorderColor, nameFont: player.nameFont, nameBold: player.nameBold, nameItalic: player.nameItalic,
          nameUppercase: player.nameUppercase, nameDecoration: player.nameDecoration, nameAnimation: player.nameAnimation,
          nameSize: player.nameSize, nameSpacing: player.nameSpacing, namePaddingX: player.namePaddingX, namePaddingY: player.namePaddingY,
          nameMarginX: player.nameMarginX, nameMarginY: player.nameMarginY, nameRadius: player.nameRadius,
          nameBorderWidth: player.nameBorderWidth, nameShadow: player.nameShadow, nameBackdrop: player.nameBackdrop,
          cardDesign: player.cardDesign, cardColor: player.cardColor, cardSecondary: player.cardSecondary,
          cardIntensity: player.cardIntensity, cardBorderWidth: player.cardBorderWidth, cardRadius: player.cardRadius,
          showRoleBadge: player.showRoleBadge, showRoleTitle: player.showRoleTitle, showRankMedal: player.showRankMedal,
          showLeaderTag: player.showLeaderTag, showCurrentTag: player.showCurrentTag, showModeBadges: player.showModeBadges,
          badges: player.badges, modeBadges: player.modeBadges, layout: player.layout, photoMode: player.photoMode,
          photoY: player.photoY, photoListY: player.photoListY,
          donor,
          badge: donor?.badge ?? primary?.badge ?? null, title: primary?.title ?? null, color: primary?.color ?? null, pillFont: primary?.font ?? null, pillSolid: primary?.solid === true,
          games: s.games, blind_tests: s.blind_tests, quiz_games: s.quiz_games ?? 0,
          bac_games: s.bac_games ?? 0, intrus_games: s.intrus_games ?? 0, pixel_games: s.pixel_games ?? 0, price_games: s.price_games ?? 0,
          rent_games: s.rent_games ?? 0, geo_games: s.geo_games ?? 0, personality_games: s.personality_games ?? 0, arcade_games: s.arcade_games ?? 0,
          wins: s.wins ?? 0, quiz_wins: s.quiz_wins ?? 0, blind_wins: s.blind_wins ?? 0,
          bac_wins: s.bac_wins ?? 0, intrus_wins: s.intrus_wins ?? 0, pixel_wins: s.pixel_wins ?? 0, price_wins: s.price_wins ?? 0,
          rent_wins: s.rent_wins ?? 0, geo_wins: s.geo_wins ?? 0, personality_wins: s.personality_wins ?? 0, arcade_wins: s.arcade_wins ?? 0,
          quiz_theme_stats: parseBreakdown(s.quiz_theme_stats), blind_genre_stats: parseBreakdown(s.blind_genre_stats),
          correct: s.correct, wrong: s.wrong, timeouts: s.timeouts,
          response_ms: s.response_ms, timed_correct: s.timed_correct, best_streak: s.best_streak, best_score: s.best_score, total_points: s.total_points,
          quiz_points: s.quiz_points ?? 0, blind_points: s.blind_points ?? 0,
          bac_points: s.bac_points ?? 0, intrus_points: s.intrus_points ?? 0, pixel_points: s.pixel_points ?? 0, price_points: s.price_points ?? 0,
          rent_points: s.rent_points ?? 0, geo_points: s.geo_points ?? 0, personality_points: s.personality_points ?? 0, arcade_points: s.arcade_points ?? 0,
          avgResponseMs: s.timed_correct ? Math.round(s.response_ms / s.timed_correct) : null,
        }
      })
      rows.sort((a, b) => b.total_points - a.total_points || b.correct - a.correct)
      return rows.slice(0, limit).map((row, index) => ({ ...row, rank: index + 1 }))
    },
    async listPlayers(adminToken) {
      const admin = await this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const [players, statsRows, list, donations] = await Promise.all([
        req('players?select=*&order=created_at.asc'),
        req('stats?select=*'),
        rolesList(),
        donationsList(),
      ])
      const statsMap = new Map(statsRows.map((row) => [row.player_id, row]))
      return players.map((player) => {
        const styled = parseBanner(player)
        const stats = statsMap.get(styled.id) ?? { games: 0, total_points: 0 }
        const roleIds = roleIdsFor(styled).filter((id) => list.some((role) => role.id === id))
        const rolePills = roleIds.map((id) => {
          const design = list.find((role) => role.id === id)
          return { id, label: design.label, badge: design.badge, title: design.title, color: design.color, font: design.font, solid: design.solid === true }
        })
        const primary = rolePills[0] ?? null
        const donor = donorForPlayer(styled, donations)
        return { ...styled, roles: roleIds, rolePills, donor, badge: donor?.badge ?? primary?.badge ?? null, title: primary?.title ?? null, color: primary?.color ?? null, pillFont: primary?.font ?? null, pillSolid: primary?.solid === true, total_points: stats.total_points, games: stats.games }
      })
    },
    async publicDonors() {
      return donationRanking(await donationsList(), await allPlayers())
    },
    async adminDonors(adminToken) {
      const admin = await this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      return donorAdminPayload(await donationsList(true), await allPlayers())
    },
    async saveDonation(adminToken, input = {}) {
      const admin = await this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      const donation = sanitizeDonation(input)
      if (!donation) throw new Error('Renseigne un email PayPal et un montant valide.')
      const [donations, players] = await Promise.all([donationsList(true), allPlayers()])
      const existing = input.id ? donations.find((entry) => entry.id === donation.id) : null
      if (input.id && !existing) throw new Error('Don introuvable.')
      let player = donation.playerId ? players.find((entry) => entry.id === donation.playerId) : null
      if (donation.playerId && !player) throw new Error('Compte joueur introuvable.')
      if (!player && donation.email) player = players.find((entry) => entry.email && entry.email.toLowerCase() === donation.email) ?? null
      if (player) donation.playerId = player.id
      const next = existing
        ? donations.map((entry) => (entry.id === donation.id ? { ...donation, addedAt: existing.addedAt } : entry))
        : [...donations, donation]
      await writeDonations(next)
      return donorAdminPayload(donationsCache.list, await allPlayers())
    },
    // Définit le montant total donné par un joueur (remplace ses dons existants).
    async setPlayerDonationTotal(adminToken, playerId, amount) {
      const admin = await this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      const player = await getPlayer(playerId)
      if (!player) throw new Error('Joueur introuvable.')
      const total = Math.round((Number(amount) || 0) * 100) / 100
      const email = player.email ? player.email.toLowerCase() : null
      const donations = (await donationsList(true)).filter((entry) => entry.playerId !== playerId && !(email && entry.email && entry.email.toLowerCase() === email))
      if (total > 0) donations.push(sanitizeDonation({ playerId, email: player.email ?? null, amount: total, handled: true }))
      await writeDonations(donations)
      return donorAdminPayload(donationsCache.list, await allPlayers())
    },
    async removeDonation(adminToken, id) {
      const admin = await this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      const next = (await donationsList(true)).filter((entry) => entry.id !== id)
      await writeDonations(next)
      return donorAdminPayload(donationsCache.list, await allPlayers())
    },

    async addDonorLinkRequest({ player, url, amount } = {}) {
      const link = sanitizeDonorLink({ url, amount, playerId: player?.id ?? null, email: player?.email ?? null })
      if (!link) return null
      const links = await donorLinksList(true)
      const next = links.filter((entry) => !(entry.status === 'pending' && entry.url === link.url && entry.playerId === link.playerId))
      next.push(link)
      await writeDonorLinks(next)
      return link
    },
    async listDonorLinks(adminToken) {
      const admin = await this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      return donorLinkPayload(await donorLinksList(true), await allPlayers())
    },
    async reviewDonorLink(adminToken, id, action) {
      const admin = await this.playerByToken(adminToken)
      if (!canManageDonations(admin)) throw new Error('Action réservée aux admins.')
      const links = await donorLinksList(true)
      const link = links.find((entry) => entry.id === id)
      if (!link) throw new Error('Demande introuvable.')
      if (action === 'approve') {
        let player = link.playerId ? await getPlayer(link.playerId) : null
        if (!player && link.email) {
          const rows = await req(`players?email=eq.${encodeURIComponent(link.email.toLowerCase())}&select=*`)
          player = Array.isArray(rows) ? rows[0] : null
        }
        if (!player) throw new Error('Aucun compte lié à cette demande : associe un email/compte d’abord.')
        const nextBanner = { ...parseBanner(player), donorLink: link.url }
        await patchPlayer(player.id, { banner_data: JSON.stringify(sanitizeNameStyle(nextBanner)) })
        link.status = 'approved'
        link.playerId = player.id
      } else {
        link.status = 'rejected'
      }
      await writeDonorLinks(links)
      return donorLinkPayload(donorLinksCache.list, await allPlayers())
    },

    async resetLeaderboard() {
      await req('stats?player_id=not.is.null', { method: 'DELETE' })
      try { await req('stats_solo?player_id=not.is.null', { method: 'DELETE' }) } catch {}
      try { await req('settings?key=like.solo-stats:*', { method: 'DELETE' }) } catch {}
      try { await req('settings?key=like.mode-stats:*', { method: 'DELETE' }) } catch {}
    },
    async createFakePlayer(adminToken, input = {}) {
      const admin = await this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const id = `fake-${randomUUID().slice(0, 8)}`
      const name = cleanName(input.name) || `${fakeNames[randInt(0, fakeNames.length - 1)]}${randInt(10, 99)}`
      const avatar = typeof input.avatar === 'string' && input.avatar.trim() ? input.avatar.trim().slice(0, 8) : fakeAvatars[randInt(0, fakeAvatars.length - 1)]
      const list = await rolesList()
      const validIds = list.map((item) => item.id)
      const role = validIds.includes(input.role) ? input.role : null
      const now = Date.now()
      await req('players', {
        method: 'POST',
        body: JSON.stringify({ id, name, avatar, email: null, picture: null, photo: null, role, created_at: now }),
      })
      const s = buildFakeStats(id, input)
      await req('stats', {
        method: 'POST',
        body: JSON.stringify({
          player_id: id,
          games: s.games, blind_tests: s.blind_tests, quiz_games: s.quiz_games,
          rent_games: s.rent_games, personality_games: s.personality_games, arcade_games: s.arcade_games,
          wins: s.wins, quiz_wins: s.quiz_wins, blind_wins: s.blind_wins,
          rent_wins: s.rent_wins, personality_wins: s.personality_wins, arcade_wins: s.arcade_wins,
          quiz_theme_stats: s.quiz_theme_stats, blind_genre_stats: s.blind_genre_stats,
          correct: s.correct, wrong: s.wrong, timeouts: s.timeouts,
          response_ms: s.response_ms, timed_correct: s.timed_correct, best_streak: s.best_streak, best_score: s.best_score,
          total_points: s.total_points, quiz_points: s.quiz_points, blind_points: s.blind_points,
          rent_points: s.rent_points, personality_points: s.personality_points, arcade_points: s.arcade_points,
          last_seen: now,
        }),
      })
      if (s.geo_games || s.geo_wins || s.geo_points) {
        try {
          await req(`stats?player_id=eq.${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ geo_games: s.geo_games, geo_wins: s.geo_wins, geo_points: s.geo_points }),
          })
        } catch { /* Colonnes geo optionnelles tant que schema.sql n'est pas ré-exécuté */ }
      }
      const extraPatch = {}
      for (const m of extraModes) {
        if (s[`${m}_games`] || s[`${m}_wins`] || s[`${m}_points`]) {
          extraPatch[`${m}_games`] = s[`${m}_games`]
          extraPatch[`${m}_wins`] = s[`${m}_wins`]
          extraPatch[`${m}_points`] = s[`${m}_points`]
        }
      }
      if (Object.keys(extraPatch).length) {
        try {
          await req(`stats?player_id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(extraPatch) })
        } catch { /* Colonnes optionnelles */ }
        await setSetting(extraModeSettingKey(id, 'multi'), JSON.stringify(extraPatch))
      }
      const design = list.find((item) => item.id === role) ?? null
      return {
        id, name, avatar, email: null, picture: null, photo: null, role, created_at: now,
        badge: design?.badge ?? null, title: design?.title ?? null, color: design?.color ?? null,
        pillFont: design?.font ?? null, pillSolid: design?.solid === true,
        total_points: s.total_points, games: s.games,
      }
    },
    async deletePlayer(adminToken, targetId) {
      const admin = await this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      if (!targetId || targetId === admin.id) throw new Error('Tu ne peux pas supprimer ton propre compte.')
      const target = await getPlayer(targetId)
      if (!target) throw new Error('Joueur introuvable.')
      await req(`players?id=eq.${encodeURIComponent(targetId)}`, { method: 'DELETE' })
      try { await req(`settings?key=eq.${encodeURIComponent(soloSettingKey(targetId))}`, { method: 'DELETE' }) } catch {}
      try { await req(`settings?key=eq.${encodeURIComponent(extraModeSettingKey(targetId, 'multi'))}`, { method: 'DELETE' }) } catch {}
      try { await req(`settings?key=eq.${encodeURIComponent(extraModeSettingKey(targetId, 'solo'))}`, { method: 'DELETE' }) } catch {}
      return true
    },
    async setPlayerRole(adminToken, targetId, changes = {}) {
      const admin = await this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const list = await rolesList()
      const validIds = list.map((item) => item.id)
      const target = await getPlayer(targetId)
      if (!target) throw new Error('Joueur introuvable.')
      // Rôles multiples (pastilles) : tableau d'IDs. Repli sur l'ancien champ `role` unique.
      let roles = null
      if (Array.isArray(changes.roles)) roles = [...new Set(changes.roles.filter((id) => validIds.includes(id)))]
      else if (changes.role !== undefined) roles = (changes.role && validIds.includes(changes.role)) ? [changes.role] : []
      const primaryRole = roles ? (roles.includes('admin') ? 'admin' : (roles[0] ?? null)) : target.role
      const patch = { role: primaryRole }
      if (roles !== null || typeof changes.donorMessage === 'string') {
        const nextBanner = { ...parseBanner(target) }
        if (roles !== null) nextBanner.roles = roles
        if (typeof changes.donorMessage === 'string') nextBanner.donorMessage = changes.donorMessage
        patch.banner_data = JSON.stringify(sanitizeNameStyle(nextBanner))
      }
      await patchPlayer(targetId, patch)
      return decorate(await getPlayer(targetId))
    },
    async getRoles() {
      return rolesList()
    },
    async setRoles(adminToken, roles) {
      const admin = await this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const clean = Array.isArray(roles) ? roles.map((item) => ({
        id: cleanText(item.id, 24),
        label: cleanText(item.label, 24) || item.id,
        badge: cleanText(item.badge, 8),
        title: cleanText(item.title, 32) || item.label,
        color: /^#[0-9a-fA-F]{6}$/.test(item.color) ? item.color : '#ffffff',
        font: ['default', 'serif', 'mono'].includes(item.font) ? item.font : 'default',
        solid: item.solid === true,
      })).filter((item) => item.id && item.label) : defaultRoles
      const finalRoles = clean.length ? clean : defaultRoles
      await setSetting('roles', JSON.stringify(finalRoles))
      rolesCache = finalRoles
      const validIds = new Set(finalRoles.map((item) => item.id))
      const players = await req('players?select=id,role')
      for (const player of players) {
        if (player.role && !validIds.has(player.role)) await patchPlayer(player.id, { role: null })
      }
      return finalRoles
    },
    async getStyle() {
      try {
        const rows = await req('settings?key=eq.name-style&select=value')
        return { ...defaultNameStyle, ...JSON.parse(rows?.[0]?.value ?? '{}') }
      } catch { return { ...defaultNameStyle } }
    },
    async setStyle(adminToken, style = {}) {
      const admin = await this.playerByToken(adminToken)
      if (!admin || admin.role !== 'admin') throw new Error('Action réservée aux admins.')
      const next = {
        font: ['default', 'serif', 'mono'].includes(style.font) ? style.font : 'default',
        bold: style.bold === true,
        italic: style.italic === true,
        decoration: ['none', 'underline', 'boxed'].includes(style.decoration) ? style.decoration : 'none',
        animation: ['none', 'shimmer', 'pulse'].includes(style.animation) ? style.animation : 'none',
      }
      await setSetting('name-style', JSON.stringify(next))
      return next
    },
    // Signalements de questions / messages — table `quiz_reports`
    // (RLS activée, aucune policy publique : seul le service role y accède).
    async createReport(report) {
      const rows = await req('quiz_reports', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          player_id: report.playerId,
          player_email: report.playerEmail ?? null,
          player_name: report.playerName ?? null,
          player_role: report.playerRole ?? null,
          kind: report.kind === 'feedback' ? 'feedback' : 'question',
          category: report.category ?? null,
          question_id: report.questionId ?? null,
          question_prompt: report.questionPrompt ?? null,
          reason: report.reason ?? null,
          message: report.message ?? null,
          status: 'open',
        }),
      })
      return rows?.[0] ?? null
    },
    async countRecentReports(playerId, since) {
      const rows = await req(`quiz_reports?player_id=eq.${encodeURIComponent(playerId)}&created_at=gte.${encodeURIComponent(new Date(since).toISOString())}&select=id`)
      return Array.isArray(rows) ? rows.length : 0
    },
    async listReports(status = 'open', limit = 200) {
      const rows = await req(`quiz_reports?status=eq.${encodeURIComponent(status)}&select=*&order=created_at.desc&limit=${limit}`)
      return Array.isArray(rows) ? rows : []
    },
    async deleteReport(id) {
      await req(`quiz_reports?id=eq.${encodeURIComponent(String(id))}`, { method: 'DELETE' })
    },
    async getSeenQuestions(token) {
      const player = await this.playerByToken(token)
      if (!player) return {}
      try {
        const rows = await req(`settings?key=eq.${encodeURIComponent(`seen-questions:${player.id}`)}&select=value`)
        const raw = JSON.parse(rows?.[0]?.value ?? '{}')
        return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
      } catch { return {} }
    },
    async markSeenQuestions(token, ids = []) {
      const player = await this.playerByToken(token)
      if (!player) return {}
      const current = await this.getSeenQuestions(token)
      const unique = [...new Set((Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && id.trim()))]
      if (!unique.length) return current
      const next = { ...current }
      for (const id of unique) next[id] = (Number(next[id]) || 0) + 1
      await setSetting(`seen-questions:${player.id}`, JSON.stringify(next))
      return next
    },
    async loadGlobalHistory() {
      try {
        const rows = await req('settings?key=eq.global-question-history&select=value')
        return rows?.[0]?.value ? JSON.parse(rows[0].value) : null
      } catch { return null }
    },
    async saveGlobalHistory(history) {
      try { await setSetting('global-question-history', JSON.stringify(history)) } catch { /* noop */ }
    },
  }
}
