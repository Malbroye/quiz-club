import { rentListings as realEstateListings } from './questions/rents.js'
import { priceItems } from './questions/prix.js'
import { selectQuestionsForTheme } from './questionSelector.js'
import { imageCatalog } from './questions.js'

// Les objets du Juste Prix rejoignent le moteur des loyers via leur propre marché.
// La photo vient du catalogue d'images local (photoKey) ou d'une URL directe.
const priceListings = priceItems.map((item) => {
  let photos = []
  let source = item.source
  let sourceName = item.sourceName
  if (item.photoKey) {
    const entry = imageCatalog[item.photoKey]
    const image = entry?.items?.[0] ?? entry
    if (image?.file) photos = [image.file]
    source = source ?? image?.source
  } else if (item.photo) {
    photos = [item.photo]
  }
  return {
    id: 'prix-' + item.id,
    market: 'items',
    rent: item.price,
    name: item.name,
    kind: item.kind,
    note: item.note,
    minGuess: item.minGuess,
    maxGuess: item.maxGuess,
    step: item.step,
    defaultGuess: Math.round((item.minGuess + (item.maxGuess - item.minGuess) / 3) / (item.step || 1)) * (item.step || 1),
    photos,
    source,
    sourceName,
  }
})

export const ITCH_RENT_LISTING_LIMIT = 80

// itch.io limite les jeux HTML5 à 1 000 fichiers. On garde donc un sous-ensemble
// d'annonces par marché dans le build itch, avec seulement leurs photos.
export function selectItchRentListings(listings, limit = ITCH_RENT_LISTING_LIMIT) {
  const counts = new Map()
  return listings.filter((listing) => {
    const count = counts.get(listing.market) ?? 0
    if (count >= limit) return false
    counts.set(listing.market, count + 1)
    return true
  })
}

export const rentListings = (() => {
  const itchBuild = typeof __ITCH_BUILD__ !== 'undefined' && __ITCH_BUILD__
  return [...(itchBuild ? selectItchRentListings(realEstateListings) : realEstateListings), ...priceListings]
})()

// Réglages des marchés. Ils reprennent ceux de l'import (scripts/scrape-rents.py).
const marketSettings = {
  fr: { id: 'fr', label: 'France', currency: '€', currencyPosition: 'after', locale: 'fr-FR', areaUnit: 'm²', maxGuess: 6000, defaultGuess: 1200, listingName: 'SeLoger' },
  ch: { id: 'ch', label: 'Suisse', currency: 'CHF', currencyPosition: 'before', locale: 'fr-CH', areaUnit: 'm²', maxGuess: 8000, defaultGuess: 1800, listingName: 'immobilier.ch' },
  be: { id: 'be', label: 'Belgique', currency: '€', currencyPosition: 'after', locale: 'fr-BE', areaUnit: 'm²', maxGuess: 5000, defaultGuess: 950, listingName: 'immovlan.be' },
  uk: { id: 'uk', label: 'Royaume-Uni', currency: '£', currencyPosition: 'before', locale: 'en-GB', areaUnit: 'ft²', maxGuess: 6000, defaultGuess: 1400, listingName: 'Rightmove' },
  items: { id: 'items', label: 'Objets & Véhicules', currency: '€', currencyPosition: 'after', locale: 'fr-FR', areaUnit: '', maxGuess: 100000, defaultGuess: 100, listingName: 'Juste Prix' },
}

export const rentMarketList = Object.values(marketSettings)
export const rentAvailableMarkets = rentMarketList.filter((market) => rentListings.some((listing) => listing.market === market.id))

export const rentTotalOptions = [3, 5, 10, 15]
export const rentDurationOptions = [30, 45, 60, 90]
export const rentDefaults = { total: 5, duration: 60 }
export const rentRevealDuration = 7_000
export const rentMaxPoints = 1000
export const rentMaxSpeedBonus = 200
export const rentWinBonus = 500
export const rentZeroError = 0.5
export const rentCorrectThreshold = 0.10
export const rentBattleHp = 100
export const rentBattleMaxDamage = 80

export function rentMarket(id) {
  return marketSettings[id] ?? marketSettings.fr
}

export function rentPoolSize(marketId) {
  return rentListings.filter((listing) => listing.market === marketId).length
}

export function formatRent(value, marketId) {
  const market = rentMarket(marketId)
  if (!Number.isFinite(Number(value))) return '—'
  // Le Juste Prix affiche les centimes (1,20 €) ; les loyers restent en euros entiers.
  const digits = market.id === 'items' ? 2 : 0
  const amount = new Intl.NumberFormat(market.locale, { maximumFractionDigits: digits }).format(Math.round(Number(value) * 100) / 100)
  return market.currencyPosition === 'before' ? `${market.currency}${market.currency === 'CHF' ? ' ' : ''}${amount}` : `${amount} ${market.currency}`
}

export function formatSurface(value, marketId) {
  const market = rentMarket(marketId)
  if (value == null || !Number.isFinite(Number(value))) return '—'
  return `${new Intl.NumberFormat(market.locale, { maximumFractionDigits: 0 }).format(Number(value))} ${market.areaUnit}`
}

export function formatRooms(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(Number(value))} pièce${Number(value) > 1 ? 's' : ''}`
}

export function rentGuessRange(marketId, listing) {
  // Le Juste Prix n'affiche AUCUNE fourchette : une seule plage universelle de
  // 0 € à 9 999 999 €, avec un curseur logarithmique (précis sur les petits prix).
  if (marketId === 'items') {
    return { min: 0, max: 9_999_999, step: 1, default: 100, log: true }
  }
  const market = rentMarket(marketId)
  return { min: 50, max: market.maxGuess, step: 10, default: market.defaultGuess }
}

// L'écart relatif détermine les points : 100 % à loyer exact, 0 % dès 50 % d'erreur.
// Un bonus de rapidité (jusqu'à 200 points) récompense les réponses envoyées vite,
// sans jamais dépasser le poids de la précision.
export function rentScore(guess, actual, elapsed = null, duration = rentDefaults.duration * 1000) {
  const value = Number(guess)
  const rent = Number(actual)
  if (!Number.isFinite(value) || !Number.isFinite(rent) || rent <= 0 || value < 0) {
    return { points: 0, accuracyPoints: 0, speedPoints: 0, error: null, correct: false }
  }
  const error = Math.abs(value - rent) / rent
  const accuracyPoints = Math.round(rentMaxPoints * Math.max(0, 1 - error / rentZeroError))
  const speed = elapsed == null ? 0 : Math.max(0, Math.min(1, 1 - elapsed / Math.max(1, duration)))
  const speedPoints = Math.round(rentMaxSpeedBonus * speed)
  return {
    points: accuracyPoints + speedPoints,
    accuracyPoints,
    speedPoints,
    error,
    correct: error <= rentCorrectThreshold,
  }
}

function shuffle(items) {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[swap]] = [result[swap], result[index]]
  }
  return result
}

function botGuess(actual, playerId) {
  const skill = [0.14, 0.24, 0.36][Number(playerId.at(-1))] ?? 0.28
  return Math.max(50, Math.round(actual * (1 + (Math.random() * 2 - 1) * skill)))
}

function resetRentsPlayer(player, session) {
  Object.assign(player, {
    score: 0, streak: 0, bestStreak: 0, correctCount: 0, wrongCount: 0, timedOut: 0,
    responseTimeTotal: 0, timedCorrect: 0, bestTime: null, bestError: null, totalProbes: 0,
    hp: session?.battle ? session.hpMax : null, eliminated: false, lastDamage: 0, battleWins: 0,
  })
}

function rentRanking(room) {
  return [...room.players.values()].sort((a, b) =>
    b.score - a.score || b.correctCount - a.correctCount ||
    (a.bestError ?? Infinity) - (b.bestError ?? Infinity) || a.name.localeCompare(b.name, 'fr'),
  )
}

export function createRentsState({ total = rentDefaults.total, duration = rentDefaults.duration, market, battle = false } = {}) {
  const fallback = rentAvailableMarkets[0]?.id ?? 'fr'
  return {
    market: marketSettings[market] && rentPoolSize(market) ? market : fallback,
    total: rentTotalOptions.includes(total) ? total : rentDefaults.total,
    duration: rentDurationOptions.includes(duration) ? duration : rentDefaults.duration,
    battle: battle === true,
    hpMax: rentBattleHp,
    maxDamage: rentBattleMaxDamage,
    run: 0, index: -1, deck: [], round: null, nextAt: 0,
  }
}

function openRentRound(room, now) {
  const session = room.rents
  session.index += 1
  const listing = session.deck[session.index]
  const duration = session.duration * 1000
  const entries = new Map()
  for (const player of room.players.values()) {
    const eliminated = session.battle && player.eliminated === true
    const entry = {
      guess: null, locked: eliminated, deadline: now + duration, answeredAt: eliminated ? now : null,
      points: 0, error: null, accuracyPoints: 0, speedPoints: 0, correct: false, damage: 0,
      attempts: [], probeCount: 0,
    }
    if (!eliminated && player.bot) {
      entry.botAt = now + Math.round(Math.min(24_000, duration * (0.07 + Math.random() * 0.28)))
      entry.botGuess = botGuess(listing.rent, player.id)
      entry.probeCount = Math.floor(Math.random() * 4)
    }
    entries.set(player.id, entry)
  }
  session.round = { listing, openedAt: now, entries, previous: (room.ranking ?? []).map(({ id }) => id) }
  session.nextAt = 0
  room.phase = 'rents'
}

function finishRentRound(room, now) {
  const session = room.rents
  const { round } = session
  const { listing } = round
  const duration = session.duration * 1000
  for (const [playerId, entry] of round.entries) {
    const player = room.players.get(playerId)
    if (!player) continue
    if (session.battle && player.eliminated && entry.guess == null) continue
    const elapsed = entry.answeredAt == null ? null : Math.max(0, entry.answeredAt - round.openedAt)
    Object.assign(entry, rentScore(entry.guess, listing.rent, elapsed, duration))
    // Juste Prix : valider directement rapporte 100 % des points ;
    // chaque utilisation de « Proposer » (indice plus/moins) retire 15 % de précision.
    if (session.market === 'items') {
      const probes = Math.max(0, entry.probeCount ?? entry.attempts?.length ?? 0)
      const factor = Math.max(0.25, 1 - probes * 0.15)
      entry.probeCount = probes
      entry.points = Math.round(entry.accuracyPoints * factor) + entry.speedPoints
      entry.attemptFactor = factor
      player.totalProbes = (player.totalProbes ?? 0) + probes
    }
    player.score += entry.points
    if (entry.error == null) {
      player.timedOut += 1
      player.streak = 0
      continue
    }
    player.responseTimeTotal += elapsed ?? 0
    player.bestTime = Math.min(player.bestTime ?? Infinity, elapsed ?? 0)
    player.bestError = player.bestError == null ? entry.error : Math.min(player.bestError, entry.error)
    if (entry.correct) {
      player.correctCount += 1
      player.streak += 1
      player.bestStreak = Math.max(player.bestStreak, player.streak)
      player.timedCorrect += 1
    } else {
      player.wrongCount += 1
      player.streak = 0
    }
  }
  if (session.battle) {
    // Le joueur le plus proche est protégé ; les autres perdent des PV
    // proportionnels à leur écart relatif au loyer réel.
    const answered = [...round.entries].filter(([, entry]) => entry.error != null)
    const winner = answered.length
      ? answered.reduce((best, candidate) => (candidate[1].error < best[1].error ? candidate : best))[0]
      : null
    round.winnerId = winner
    for (const [playerId, entry] of round.entries) {
      const player = room.players.get(playerId)
      if (!player) continue
      const wasEliminated = player.eliminated === true
      const damage = winner && playerId !== winner && !wasEliminated
        ? (entry.error == null ? session.maxDamage : Math.min(session.maxDamage, Math.round(entry.error * 100)))
        : 0
      entry.damage = damage
      player.lastDamage = damage
      player.hp = Math.max(0, (player.hp ?? session.hpMax) - damage)
      if (player.hp === 0) player.eliminated = true
      if (playerId === winner) player.battleWins = (player.battleWins ?? 0) + 1
    }
    session.battleOver = [...room.players.values()].filter((player) => (player.hp ?? 0) > 0).length <= 1
    if (room.local && room.players.get(room.hostId)?.eliminated) session.battleOver = true
  }
  room.ranking = rentRanking(room)
  session.nextAt = 0
  session.finishedAt = now
  room.phase = 'rents-reveal'
}

function advanceRents(room, now) {
  const session = room.rents
  if (session.battleOver || session.index + 1 >= session.deck.length) {
    session.nextAt = 0
    room.phase = 'rents-final'
  } else {
    openRentRound(room, now)
  }
}

export function actRents(room, id, action, now = Date.now()) {
  const session = room.rents
  const type = action?.type

  if (type === 'start' && room.phase === 'lobby') {
    const active = [...room.players.values()].filter((player) => player.connected)
    if (!room.local && active.length < 2) throw new Error('Attends qu’un autre joueur rejoigne le salon.')
    for (const player of room.players.values()) if (!player.connected) room.players.delete(player.id)
    for (const player of active) resetRentsPlayer(player, session)
    const pool = rentListings.filter((listing) => listing.market === session.market)
    if (!pool.length) throw new Error('Aucune annonce importée. Lance « npm run rents:scrape ».')
    const { selected, nextHistory } = selectQuestionsForTheme({
      pool,
      themeId: `rents:${session.market}`,
      count: Math.min(session.total, pool.length),
      history: room.questionHistory,
      now,
    })
    room.questionHistory = nextHistory
    session.deck = selected
    session.total = session.deck.length
    session.run += 1
    session.index = -1
    session.round = null
    session.battleOver = false
    room.ranking = []
    openRentRound(room, now)
    return
  }

  if (type === 'rematch' && room.phase === 'rents-final') {
    session.index = -1
    session.round = null
    session.deck = []
    session.nextAt = 0
    for (const player of room.players.values()) {
      if (!player.connected) room.players.delete(player.id)
      else resetRentsPlayer(player, session)
    }
    session.battleOver = false
    room.ranking = []
    room.phase = 'lobby'
    return
  }

  // Juste Prix : proposer un prix → le serveur répond « c'est plus / c'est moins ».
  // On peut proposer plusieurs fois (indice), puis valider son prix final.
  if (type === 'rent-guess' && room.phase === 'rents' && session.market === 'items') {
    if (action.round !== session.index) throw new Error('Cette manche est déjà terminée.')
    const player = room.players.get(id)
    if (session.battle && player?.eliminated) throw new Error('Tu es éliminé, regarde la suite en spectateur.')
    const entry = session.round.entries.get(id)
    if (!entry || entry.locked) throw new Error('Ta réponse est déjà validée.')
    if (now >= entry.deadline) throw new Error('Temps écoulé.')
    const value = Number(action.value)
    if (!Number.isFinite(value) || value < 0 || value > 9_999_999) throw new Error('Indique un prix valide.')
    const actual = session.round.listing.rent
    const guess = Math.round(value * 100) / 100
    const hint = guess === actual ? 'exact' : guess < actual ? 'plus' : 'moins'
    entry.attempts.push({ value: guess, hint, at: now })
    entry.probeCount = (entry.probeCount ?? 0) + 1
    entry.guess = guess
    entry.answeredAt = now
    if (hint === 'exact') {
      entry.locked = true
      tickRents(room, now)
      return
    }
    room.touched = now
    return
  }

  if (type === 'rent-answer' && room.phase === 'rents') {
    if (action.round !== session.index) throw new Error('Cette manche est déjà terminée.')
    const player = room.players.get(id)
    if (session.battle && player?.eliminated) throw new Error('Tu es éliminé, regarde la suite en spectateur.')
    const entry = session.round.entries.get(id)
    if (!entry || entry.locked) throw new Error('Ta réponse est déjà enregistrée.')
    if (now >= entry.deadline) throw new Error('Temps écoulé.')
    const value = Number(action.value)
    const guessLimit = session.market === 'items' ? 9_999_999 : 100_000
    if (!Number.isFinite(value) || value < 0 || value > guessLimit) throw new Error('Indique un prix valide.')
    if (session.market === 'items') {
      // Validation finale directe : ne rajoute pas de pénalité de proposition.
      entry.guess = Math.round(value * 100) / 100
    } else {
      entry.guess = Math.round(value)
    }
    entry.locked = true
    entry.answeredAt = now
    tickRents(room, now)
    return
  }

  if (type === 'next' && room.phase === 'rents-reveal') {
    if (action.round !== session.index) throw new Error('Cette manche est déjà terminée.')
    advanceRents(room, now)
    return
  }

  throw new Error('Cette action est indisponible à ce stade.')
}

export function tickRents(room, now = Date.now()) {
  const session = room.rents
  if (room.phase === 'rents') {
    const { round } = session
    let changed = false
    for (const entry of round.entries.values()) {
      if (entry.locked) continue
      if (entry.botAt != null && now >= entry.botAt) {
        entry.guess = entry.botGuess
        entry.locked = true
        entry.answeredAt = entry.botAt
        changed = true
      } else if (now >= entry.deadline) {
        entry.locked = true
        entry.answeredAt = entry.deadline
        changed = true
      }
    }
    if (room.local) {
      if (round.entries.get(room.hostId)?.locked) {
        for (const entry of round.entries.values()) {
          if (!entry.locked) {
            entry.guess = entry.botGuess ?? null
            entry.locked = true
            entry.answeredAt = entry.botAt ?? now
          }
        }
        finishRentRound(room, now)
        return true
      }
    } else if ([...round.entries.values()].every((entry) => entry.locked)) {
      finishRentRound(room, now)
      return true
    }
    return changed
  }
  if (room.phase === 'rents-reveal' && !room.local && session.nextAt > 0 && now >= session.nextAt) {
    advanceRents(room, now)
    return true
  }
  return false
}

export function rentsView(room, id, now = Date.now()) {
  const session = room.rents
  const { round } = session
  const revealed = room.phase === 'rents-reveal' || room.phase === 'rents-final'
  const entry = round?.entries.get(id)
  const listed = round?.listing
  const players = [...room.players.values()]
  const standings = players.map((player) => ({
    id: player.id,
    hp: player.hp ?? session.hpMax,
    eliminated: player.eliminated === true,
    wins: player.battleWins ?? 0,
    score: player.score ?? 0,
    bestError: player.bestError ?? null,
  })).sort((a, b) =>
    b.hp - a.hp || b.wins - a.wins || b.score - a.score ||
    (a.bestError ?? Infinity) - (b.bestError ?? Infinity),
  )
  return {
    market: rentMarket(session.market),
    available: rentPoolSize(session.market),
    total: session.total,
    duration: session.duration,
    index: session.index,
    run: session.run,
    phase: room.phase,
    revealed,
    battle: session.battle === true,
    hpMax: session.hpMax,
    maxDamage: session.maxDamage,
    battleOver: session.battleOver === true,
    alive: players.filter((player) => (player.hp ?? session.hpMax) > 0).length,
    standings,
    winnerId: revealed ? round?.winnerId ?? null : null,
    nextAt: session.nextAt,
    openedAt: round?.openedAt ?? 0,
    deadline: entry?.deadline ?? 0,
    answered: round ? [...round.entries].filter(([playerId, item]) => item.locked && !room.players.get(playerId)?.eliminated).length : 0,
    answeredIds: round ? [...round.entries].filter(([playerId, item]) => item.locked && !room.players.get(playerId)?.eliminated).map(([playerId]) => playerId) : [],
    listing: listed && {
      id: listed.id,
      market: listed.market,
      name: listed.name,
      kind: listed.kind,
      note: listed.note,
      minGuess: listed.minGuess,
      maxGuess: listed.maxGuess,
      step: listed.step,
      rooms: listed.rooms,
      surface: listed.surface,
      latitude: listed.latitude,
      longitude: listed.longitude,
      photos: listed.photos,
      source: listed.source,
      sourceName: listed.sourceName,
      city: listed.city,
      postcode: listed.postcode,
      department: listed.department,
      departmentCode: listed.departmentCode,
      region: listed.region,
      country: listed.country,
      rent: revealed ? listed.rent : undefined,
    },
    personal: entry && {
      guess: entry.guess,
      locked: entry.locked,
      attempts: entry.attempts ?? [],
      probeCount: entry.probeCount ?? entry.attempts?.length ?? 0,
      points: revealed ? entry.points ?? 0 : null,
      accuracyPoints: revealed ? entry.accuracyPoints ?? 0 : null,
      speedPoints: revealed ? entry.speedPoints ?? 0 : null,
      error: revealed ? entry.error ?? null : null,
      correct: revealed ? Boolean(entry.correct) : undefined,
      damage: revealed ? entry.damage ?? 0 : null,
      hp: room.players.get(id)?.hp ?? session.hpMax,
      eliminated: room.players.get(id)?.eliminated === true,
    },
    results: revealed ? [...round.entries].map(([playerId, item]) => ({
      id: playerId, guess: item.guess, locked: item.locked, points: item.points ?? 0,
      accuracyPoints: item.accuracyPoints ?? 0, speedPoints: item.speedPoints ?? 0,
      error: item.error ?? null, correct: Boolean(item.correct),
      probes: item.probeCount ?? item.attempts?.length ?? 0,
      damage: item.damage ?? 0,
      hp: room.players.get(playerId)?.hp ?? session.hpMax,
      eliminated: room.players.get(playerId)?.eliminated === true,
    })) : null,
  }
}

// Coordonnées à envoyer à la carte (Google Maps). L'annonce ne fournit que
// le point exact de l'immeuble : on l'affiche pendant la manche pour situer le quartier.
export function rentMapBounds(listing) {
  const latitude = Number(listing?.latitude)
  const longitude = Number(listing?.longitude)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  return { latitude, longitude }
}
