import locations from './locations.js'
import { selectQuestionsForTheme } from './questionSelector.js'

export const geoLocations = locations
export const geoMaxRoundPoints = 5000
export const geoWinBonus = 300
export const geoTotalOptions = [3, 5, 8, 10, 15]
export const geoDurationOptions = [30, 45, 60, 90, 120]
export const geoMaps = [
  { id: 'all', label: 'Monde & France', decayKm: 2000, center: [32, 8], zoom: 2 },
  { id: 'fr', label: 'France', decayKm: 180, center: [46.6, 2.3], zoom: 5 },
  { id: 'world', label: 'Monde', decayKm: 2000, center: [22, 10], zoom: 2 },
]
export const geoDefaults = { total: 5, duration: 60, map: 'all', allowSearch: false }

const toRad = (deg) => (deg * Math.PI) / 180

// Formule de Haversine : distance exacte en km sur la sphère terrestre.
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function geoMapConfig(id = 'all') {
  return geoMaps.find((item) => item.id === id) ?? geoMaps[0]
}

export function geoPool(mapId = 'all') {
  if (mapId === 'fr') return geoLocations.filter((loc) => loc.map === 'fr')
  if (mapId === 'world') return geoLocations.filter((loc) => loc.map === 'world')
  return geoLocations
}

export function geoPoolSize(mapId = 'all') {
  return geoPool(mapId).length
}

// Score sur 5 000 pts par manche :
// - 5 000 pts si la distance est <= 50 mètres (0.05 km)
// - Décroissance exponentielle réaliste selon l'échelle de la carte (Monde ou France).
export function geoScore(distanceKm, mapId = 'all') {
  if (distanceKm == null || !Number.isFinite(distanceKm) || distanceKm < 0) return 0
  if (distanceKm <= 0.05) return geoMaxRoundPoints
  const { decayKm } = geoMapConfig(mapId)
  return Math.max(0, Math.min(geoMaxRoundPoints, Math.round(geoMaxRoundPoints * Math.exp(-distanceKm / decayKm))))
}

export function formatGeoDistance(distanceKm) {
  if (distanceKm == null || !Number.isFinite(distanceKm)) return 'Aucune position'
  if (distanceKm < 1) return `${Math.max(1, Math.round(distanceKm * 1000))} m`
  if (distanceKm < 100) return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(distanceKm)} km`
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(distanceKm)} km`
}

function shuffle(items) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function clampCoord(lat, lng) {
  const la = Number(lat)
  const ln = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return null
  return {
    lat: Math.max(-85, Math.min(85, la)),
    lng: ((((ln + 180) % 360) + 360) % 360) - 180,
  }
}

function botPin(location, mapId, botId) {
  // Bots aux précisions crédibles et variées.
  const skill = botId === 'bot-1' ? 0.55 : botId === 'bot-2' ? 1.15 : 2.1
  const spread = (mapId === 'fr' ? 1.15 : 7.5) * skill
  const angle = Math.random() * Math.PI * 2
  const radius = (0.12 + Math.random() * 0.88) * spread
  return clampCoord(
    location.lat + Math.sin(angle) * radius * 0.65,
    location.lng + Math.cos(angle) * radius,
  )
}

export function createGeoState({ total = geoDefaults.total, duration = geoDefaults.duration, map = geoDefaults.map, allowSearch = geoDefaults.allowSearch } = {}) {
  const chosenMap = geoMapConfig(map).id
  const poolSize = geoPoolSize(chosenMap)
  const cleanTotal = geoTotalOptions.includes(Number(total)) ? Number(total) : geoDefaults.total
  const cleanDuration = geoDurationOptions.includes(Number(duration)) ? Number(duration) : geoDefaults.duration
  return {
    map: chosenMap,
    total: Math.min(cleanTotal, Math.max(1, poolSize)),
    duration: cleanDuration,
    allowSearch: Boolean(allowSearch),
    run: 0,
    index: -1,
    deck: [],
    skippedIds: [],
    round: null,
    history: [],
  }
}

function resetGeoPlayer(player) {
  player.score = 0
  player.correctCount = 0
  player.wrongCount = 0
  player.timedOut = 0
  player.streak = 0
  player.bestStreak = 0
  player.responseTimeTotal = 0
  player.timedCorrect = 0
  player.bestTime = null
  player.bestDistanceKm = null
}

function geoRanking(room) {
  return [...room.players.values()]
    .sort((a, b) =>
      b.score - a.score ||
      (a.bestDistanceKm ?? Infinity) - (b.bestDistanceKm ?? Infinity) ||
      a.name.localeCompare(b.name, 'fr'),
    )
    .map((player, index) => ({
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      photo: player.photo,
      hasPreview: Boolean(player.photoPreview),
      nameColor: player.nameColor,
      nameBackground: player.nameBackground,
      nameBackground2: player.nameBackground2,
      nameBorderColor: player.nameBorderColor,
      nameFont: player.nameFont,
      nameBold: player.nameBold,
      nameItalic: player.nameItalic,
      nameUppercase: player.nameUppercase,
      nameDecoration: player.nameDecoration,
      nameAnimation: player.nameAnimation,
      nameSize: player.nameSize,
      nameSpacing: player.nameSpacing,
      namePaddingX: player.namePaddingX,
      namePaddingY: player.namePaddingY,
      nameMarginX: player.nameMarginX,
      nameMarginY: player.nameMarginY,
      nameRadius: player.nameRadius,
      nameBorderWidth: player.nameBorderWidth,
      nameShadow: player.nameShadow,
      nameBackdrop: player.nameBackdrop,
      role: player.role,
      badge: player.badge,
      title: player.title,
      color: player.color,
      pillFont: player.pillFont,
      pillSolid: player.pillSolid,
      bot: player.bot,
      connected: player.connected,
      score: player.score,
      correctCount: player.correctCount,
      wrongCount: player.wrongCount,
      timedOut: player.timedOut,
      bestStreak: player.bestStreak,
      bestDistanceKm: player.bestDistanceKm,
      place: index + 1,
    }))
}

function openGeoRound(room, now, { replace = false } = {}) {
  const session = room.geo
  if (!replace) session.index += 1
  const location = session.deck[session.index]
  const duration = session.duration * 1000
  const entries = new Map()
  for (const player of room.players.values()) {
    const entry = {
      draft: null,
      guess: null,
      locked: false,
      deadline: now + duration,
      answeredAt: null,
      distanceKm: null,
      points: 0,
    }
    if (player.bot) {
      entry.botAt = now + Math.round(Math.min(22_000, duration * (0.1 + Math.random() * 0.3)))
      entry.botGuess = botPin(location, session.map, player.id)
    }
    entries.set(player.id, entry)
  }
  session.round = { location, openedAt: now, entries }
  room.phase = 'geo'
}

function finishGeoRound(room, now) {
  const session = room.geo
  const { round } = session
  const { location } = round
  const roundResults = []

  for (const [playerId, entry] of round.entries) {
    const player = room.players.get(playerId)
    if (!player) continue
    if (!entry.guess && entry.draft) entry.guess = entry.draft
    if (entry.guess) {
      const distanceKm = haversineKm(entry.guess.lat, entry.guess.lng, location.lat, location.lng)
      const points = geoScore(distanceKm, session.map)
      entry.distanceKm = distanceKm
      entry.points = points
      player.score += points
      player.bestDistanceKm = player.bestDistanceKm == null ? distanceKm : Math.min(player.bestDistanceKm, distanceKm)
      const elapsed = entry.answeredAt == null ? session.duration * 1000 : Math.max(0, entry.answeredAt - round.openedAt)
      if (points >= 3500) {
        player.correctCount += 1
        player.streak += 1
        player.bestStreak = Math.max(player.bestStreak, player.streak)
        player.responseTimeTotal += elapsed
        player.timedCorrect += 1
      } else {
        player.wrongCount += 1
        player.streak = 0
      }
    } else {
      entry.distanceKm = null
      entry.points = 0
      player.timedOut += 1
      player.streak = 0
    }
    roundResults.push({
      id: playerId,
      guess: entry.guess,
      distanceKm: entry.distanceKm,
      points: entry.points,
    })
  }

  session.history.push({
    index: session.index,
    location,
    results: roundResults,
  })
  room.ranking = geoRanking(room)
  room.phase = 'geo-reveal'
  session.finishedAt = now
}

function advanceGeo(room, now) {
  const session = room.geo
  if (session.index + 1 >= session.deck.length) {
    room.phase = 'geo-final'
  } else {
    openGeoRound(room, now)
  }
}

export function actGeo(room, id, action, now = Date.now()) {
  const session = room.geo
  const type = action?.type

  if (type === 'start' && room.phase === 'lobby') {
    const active = [...room.players.values()].filter((player) => player.connected)
    if (!room.local && active.length < 2) throw new Error('Attends qu’un autre joueur rejoigne le salon.')
    for (const player of room.players.values()) if (!player.connected) room.players.delete(player.id)
    for (const player of active) resetGeoPlayer(player)
    const pool = geoPool(session.map)
    if (!pool.length) throw new Error('Aucun lieu disponible pour cette carte.')
    const { selected, nextHistory } = selectQuestionsForTheme({
      pool,
      themeId: `geo:${session.map}`,
      count: Math.min(session.total, pool.length),
      history: room.questionHistory,
      now,
    })
    room.questionHistory = nextHistory
    session.deck = selected
    session.total = session.deck.length
    session.skippedIds = []
    session.run += 1
    session.index = -1
    session.round = null
    session.history = []
    room.ranking = []
    openGeoRound(room, now)
    return
  }

  if (type === 'rematch' && room.phase === 'geo-final') {
    session.index = -1
    session.round = null
    session.deck = []
    session.skippedIds = []
    session.history = []
    for (const player of room.players.values()) {
      if (!player.connected) room.players.delete(player.id)
      else resetGeoPlayer(player)
    }
    room.ranking = []
    room.phase = 'lobby'
    return
  }

  if (type === 'geo-pin' && room.phase === 'geo') {
    if (action.round !== session.index) return
    const entry = session.round?.entries.get(id)
    if (!entry || entry.locked) return
    const coords = clampCoord(action.lat, action.lng)
    if (coords) entry.draft = coords
    return
  }

  if (type === 'geo-answer' && room.phase === 'geo') {
    if (action.round !== session.index) throw new Error('Cette manche est déjà terminée.')
    const entry = session.round.entries.get(id)
    if (!entry || entry.locked) throw new Error('Ta position est déjà validée.')
    if (now >= entry.deadline) throw new Error('Temps écoulé.')
    const coords = clampCoord(action.lat, action.lng) ?? entry.draft
    if (!coords) throw new Error('Place d’abord un marqueur sur la carte.')
    entry.draft = coords
    entry.guess = coords
    entry.locked = true
    entry.answeredAt = now
    tickGeo(room, now)
    return
  }

  if (type === 'geo-reroll' && room.phase === 'geo') {
    if (!room.local && id !== room.hostId) throw new Error('Seul l’hôte peut changer de lieu.')
    if (action.round != null && action.round !== session.index) throw new Error('Cette manche est déjà terminée.')
    const current = session.deck[session.index]
    const skipped = new Set(session.skippedIds ?? [])
    if (current?.id) skipped.add(current.id)
    session.skippedIds = [...skipped]
    const inDeck = new Set(session.deck.map((item) => item?.id).filter(Boolean))
    const pool = shuffle(geoPool(session.map))
    const replacement =
      pool.find((item) => !skipped.has(item.id) && !inDeck.has(item.id)) ||
      pool.find((item) => !skipped.has(item.id)) ||
      pool.find((item) => item.id !== current?.id)
    if (!replacement) throw new Error('Aucun autre lieu disponible pour cette carte.')
    session.deck[session.index] = replacement
    openGeoRound(room, now, { replace: true })
    return
  }

  if (type === 'next' && room.phase === 'geo-reveal') {
    if (action.round !== session.index) throw new Error('Cette manche est déjà terminée.')
    advanceGeo(room, now)
    return
  }

  throw new Error('Cette action est indisponible à ce stade.')
}

export function tickGeo(room, now = Date.now()) {
  const session = room.geo
  if (room.phase !== 'geo' || !session?.round) return false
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
      // Si le temps expire, on valide automatiquement le pin posé (sinon 0 pt).
      entry.guess = entry.draft ?? null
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
      finishGeoRound(room, now)
      return true
    }
  } else if ([...round.entries.values()].every((entry) => entry.locked)) {
    finishGeoRound(room, now)
    return true
  }
  return changed
}

export function geoView(room, id) {
  const session = room.geo
  const { round } = session
  const revealed = room.phase === 'geo-reveal' || room.phase === 'geo-final'
  const entry = round?.entries.get(id)
  const loc = round?.location
  const mapCfg = geoMapConfig(session.map)
  const answeredIds = round
    ? [...round.entries].filter(([, item]) => item.locked).map(([playerId]) => playerId)
    : []

  return {
    map: mapCfg,
    available: geoPoolSize(session.map),
    total: session.total,
    duration: session.duration,
    allowSearch: Boolean(session.allowSearch),
    index: session.index,
    run: session.run,
    phase: room.phase,
    revealed,
    openedAt: round?.openedAt ?? 0,
    deadline: entry?.deadline ?? 0,
    answered: answeredIds.length,
    answeredIds,
    // Pendant la manche, on envoie uniquement ce qui est nécessaire à la vue 360° (sans dévoiler le nom).
    location: loc && {
      id: loc.id,
      panoIdOrUrl: loc.panoIdOrUrl,
      heading: loc.heading ?? 0,
      lat: loc.lat,
      lng: loc.lng,
      name: revealed ? loc.name : undefined,
      country: revealed ? loc.country : undefined,
      region: revealed ? loc.region : undefined,
    },
    personal: entry && {
      draft: entry.draft,
      guess: entry.guess,
      locked: entry.locked,
      distanceKm: revealed ? entry.distanceKm : null,
      points: revealed ? entry.points : null,
    },
    results: revealed && round ? [...round.entries].map(([playerId, item]) => ({
      id: playerId,
      guess: item.guess,
      locked: item.locked,
      distanceKm: item.distanceKm,
      points: item.points,
    })) : null,
    history: room.phase === 'geo-final' ? session.history.map((item) => ({
      index: item.index,
      location: {
        id: item.location.id,
        name: item.location.name,
        country: item.location.country,
        lat: item.location.lat,
        lng: item.location.lng,
      },
      self: item.results.find((r) => r.id === id) ?? null,
      best: [...item.results].sort((a, b) => b.points - a.points)[0] ?? null,
    })) : null,
  }
}

