// Moteur du « Petit Bac » : une lettre tirée au sort, six catégories à remplir
// avant la fin du chrono. Un mot unique dans la salle rapporte plus qu'un mot
// partagé avec un autre joueur.
import { bacCategories, bacWords, bacFirstLetter } from './questions/bac-words.js'
import { selectQuestionsForTheme } from './questionSelector.js'

// Lettres jouables (on écarte les plus piégeuses : K, Q, W, X, Y, Z).
export const bacLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'L', 'M', 'N', 'O', 'P', 'R', 'S', 'T', 'U', 'V']
export const bacRoundsOptions = [1]
export const bacDurationOptions = [60, 90, 120]
export const bacDefaults = { rounds: 1, duration: 60 }
export const bacRouletteDelayMs = 2850
export const bacUniquePoints = 20
export const bacSharedPoints = 10

function shuffle(items) {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[swap]] = [result[swap], result[index]]
  }
  return result
}

function resetBacPlayer(player) {
  Object.assign(player, {
    score: 0, streak: 0, bestStreak: 0, correctCount: 0, wrongCount: 0, timedOut: 0,
    responseTimeTotal: 0, timedCorrect: 0, bestTime: null, bestError: null,
  })
}

function bacRanking(room) {
  return [...room.players.values()].sort((a, b) =>
    b.score - a.score || b.correctCount - a.correctCount || a.name.localeCompare(b.name, 'fr'),
  )
}

export function createBacState({ rounds = bacDefaults.rounds, duration = bacDefaults.duration, blitz = false } = {}) {
  return {
    rounds: bacRoundsOptions.includes(rounds) ? rounds : bacDefaults.rounds,
    duration: bacDurationOptions.includes(duration) ? duration : bacDefaults.duration,
    blitz: blitz === true,
    run: 0, index: -1, deck: [], round: null, nextAt: 0,
  }
}

// Un mot est valide s'il commence par la bonne lettre et contient au moins deux
// caractères (chiffres et signes seuls refusés).
export function bacValidWord(word, letter) {
  const clean = String(word ?? '').trim()
  if (clean.length < 2) return false
  if (!/^[\p{L}][\p{L}\p{M}\s'’-]*$/u.test(clean)) return false
  return bacFirstLetter(clean) === letter
}

function normalizeWord(word) {
  return String(word ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

function botWordFor(category, letter, playerId) {
  const pool = (bacWords[category] ?? []).filter((word) => bacFirstLetter(word) === letter)
  if (!pool.length) return ''
  // ~10 % de « trous » pour que les bots ne soient jamais parfaits.
  if (Math.random() < 0.1 + Number(playerId.at(-1)) * 0.03) return ''
  return pool[Math.floor(Math.random() * pool.length)]
}

function openBacRound(room, now) {
  const session = room.bac
  session.index += 1
  const letter = session.deck[session.index]
  const duration = session.duration * 1000
  const startAt = now + bacRouletteDelayMs
  const entries = new Map()
  for (const player of room.players.values()) {
    const entry = { words: bacCategories.map(() => ''), locked: false, deadline: startAt + duration, answeredAt: null }
    if (player.bot) {
      entry.botAt = startAt + Math.round(duration * (0.15 + Math.random() * 0.45))
      entry.botWords = bacCategories.map((category) => botWordFor(category, letter, player.id))
    }
    entries.set(player.id, entry)
  }
  session.round = { letter, openedAt: startAt, entries, previous: (room.ranking ?? []).map(({ id }) => id), overrides: new Map(), cutoff: null, firstSubmitter: null }
  session.nextAt = 0
  room.phase = 'bac'
}

// (Re)calcule les résultats de la manche : validité des mots (avec les corrections
// manuelles de l'hôte), occurrences, points uniques/partagés et classement.
function computeBacResults(room) {
  const session = room.bac
  const { round } = session
  const { letter, entries } = round
  const overrides = round.overrides ?? new Map()
  const isValid = (playerId, category, word) => {
    const override = overrides.get(playerId)?.[category]
    if (override !== undefined) return override
    return bacValidWord(word, letter)
  }
  const occurrences = bacCategories.map(() => new Map())
  for (const [playerId, entry] of entries) {
    entry.words.forEach((word, category) => {
      if (!isValid(playerId, category, word)) return
      const key = normalizeWord(word)
      const counts = occurrences[category]
      counts.set(key, (counts.get(key) ?? 0) + 1)
    })
  }
  // Retire les points/statistiques de la manche précédente avant de recalculer.
  for (const previous of round.results ?? []) {
    const player = room.players.get(previous.id)
    if (!player) continue
    player.score -= previous.roundPoints
    player.correctCount -= previous.filled
    player.wrongCount -= bacCategories.length - previous.filled
  }
  const results = []
  for (const [playerId, entry] of entries) {
    const player = room.players.get(playerId)
    if (!player) continue
    const answers = entry.words.map((word, category) => {
      const valid = isValid(playerId, category, word)
      const count = valid ? occurrences[category].get(normalizeWord(word)) ?? 0 : 0
      const unique = valid && count === 1
      const points = valid ? (unique ? bacUniquePoints : bacSharedPoints) : 0
      const overridden = overrides.get(playerId)?.[category] !== undefined
      return { word: word || '', valid, unique, points, overridden }
    })
    const roundPoints = answers.reduce((sum, answer) => sum + answer.points, 0)
    const filled = answers.filter((answer) => answer.valid).length
    player.score += roundPoints
    player.correctCount += filled
    player.wrongCount += bacCategories.length - filled
    results.push({ id: playerId, answers, roundPoints, filled })
  }
  round.results = results
  room.ranking = bacRanking(room)
}

function finishBacRound(room, now) {
  computeBacResults(room)
  const session = room.bac
  session.nextAt = 0
  session.finishedAt = now
  room.phase = 'bac-reveal'
}

function advanceBac(room, now) {
  const session = room.bac
  if (session.index + 1 >= session.deck.length) {
    session.nextAt = 0
    room.phase = 'bac-final'
  } else {
    openBacRound(room, now)
  }
}

export function actBac(room, id, action, now = Date.now()) {
  const session = room.bac
  const type = action?.type

  if (type === 'start' && room.phase === 'lobby') {
    const active = [...room.players.values()].filter((player) => player.connected)
    if (!room.local && active.length < 2) throw new Error('Attends qu’un autre joueur rejoigne le salon.')
    for (const player of room.players.values()) if (!player.connected) room.players.delete(player.id)
    for (const player of active) resetBacPlayer(player)
    const letterPool = bacLetters.map((letter) => ({ id: `bac:${letter}`, letter }))
    const { selected, nextHistory } = selectQuestionsForTheme({
      pool: letterPool,
      themeId: 'bac:letters',
      count: Math.min(session.rounds, letterPool.length),
      history: room.questionHistory,
      now,
    })
    room.questionHistory = nextHistory
    session.deck = selected.map((item) => item.letter)
    session.rounds = session.deck.length
    session.run += 1
    session.index = -1
    session.round = null
    room.ranking = []
    openBacRound(room, now)
    return
  }

  if (type === 'rematch' && room.phase === 'bac-final') {
    session.index = -1
    session.round = null
    session.deck = []
    session.nextAt = 0
    for (const player of room.players.values()) {
      if (!player.connected) room.players.delete(player.id)
      else resetBacPlayer(player)
    }
    room.ranking = []
    room.phase = 'lobby'
    return
  }

  if (type === 'bac-answer' && room.phase === 'bac') {
    if (action.round !== session.index) throw new Error('Cette manche est déjà terminée.')
    const entry = session.round.entries.get(id)
    if (!entry || entry.locked) throw new Error('Ta feuille est déjà rendue.')
    if (now >= entry.deadline) throw new Error('Temps écoulé.')
    const words = Array.isArray(action.words) ? action.words.slice(0, bacCategories.length).map((word) => String(word ?? '').slice(0, 30)) : []
    if (words.length !== bacCategories.length) throw new Error('Remplis les six catégories (ou laisse un tiret).')
    entry.words = words
    entry.locked = true
    entry.answeredAt = now
    // Mode « coup de sifflet » : le premier joueur à rendre sa feuille lance le
    // compte à rebours final pour tout le monde.
    if (session.blitz && session.round.cutoff == null && !room.local) {
      session.round.cutoff = now + 3000
      session.round.firstSubmitter = id
    }
    tickBac(room, now)
    return
  }

  if (type === 'bac-override' && room.phase === 'bac-reveal') {
    if (action.round !== session.index) throw new Error('Cette manche est déjà terminée.')
    if (room.local) throw new Error('Les corrections sont réservées au salon en ligne.')
    const targetId = action.playerId
    const category = action.category
    const target = room.players.get(targetId)
    if (!target || !Number.isInteger(category) || category < 0 || category >= bacCategories.length) throw new Error('Réponse introuvable.')
    const overrides = session.round.overrides
    const playerOverrides = overrides.get(targetId) ?? bacCategories.map(() => undefined)
    // Cycle : validation automatique → forcée valide → forcée invalide → auto.
    playerOverrides[category] = playerOverrides[category] === undefined ? true : playerOverrides[category] === true ? false : undefined
    overrides.set(targetId, playerOverrides)
    computeBacResults(room)
    return
  }

  if (type === 'next' && room.phase === 'bac-reveal') {
    if (action.round !== session.index) throw new Error('Cette manche est déjà terminée.')
    advanceBac(room, now)
    return
  }

  throw new Error('Cette action est indisponible à ce stade.')
}

export function tickBac(room, now = Date.now()) {
  const session = room.bac
  if (room.phase === 'bac') {
    const { round } = session
    let changed = false
    for (const entry of round.entries.values()) {
      if (entry.locked) continue
      if (entry.botAt != null && now >= entry.botAt) {
        entry.words = entry.botWords
        entry.locked = true
        entry.answeredAt = entry.botAt
        changed = true
      } else if (now >= entry.deadline) {
        entry.locked = true
        entry.answeredAt = entry.deadline
        changed = true
      }
    }
    // Mode « coup de sifflet » : quand le compte à rebours final expire, tout le
    // monde rend sa feuille en l'état (les clients envoient leurs mots juste avant).
    const blitzOver = !room.local && session.blitz && round.cutoff != null && now >= round.cutoff
    if (blitzOver) {
      for (const entry of round.entries.values()) {
        if (!entry.locked) {
          entry.words = entry.botWords ?? entry.words
          entry.locked = true
          entry.answeredAt = entry.botAt ?? now
        }
      }
      finishBacRound(room, now)
      return true
    }
    if (room.local) {
      if (round.entries.get(room.hostId)?.locked) {
        for (const entry of round.entries.values()) {
          if (!entry.locked) {
            entry.words = entry.botWords ?? entry.words
            entry.locked = true
            entry.answeredAt = entry.botAt ?? now
          }
        }
        finishBacRound(room, now)
        return true
      }
    } else if ([...round.entries.values()].every((entry) => entry.locked)) {
      finishBacRound(room, now)
      return true
    }
    return changed
  }
  if (room.phase === 'bac-reveal' && !room.local && session.nextAt > 0 && now >= session.nextAt) {
    advanceBac(room, now)
    return true
  }
  return false
}

export function bacView(room, id, now = Date.now()) {
  const session = room.bac
  const { round } = session
  const revealed = room.phase === 'bac-reveal' || room.phase === 'bac-final'
  const entry = round?.entries.get(id)
  return {
    categories: bacCategories,
    rounds: session.rounds,
    duration: session.duration,
    index: session.index,
    run: session.run,
    phase: room.phase,
    revealed,
    blitz: session.blitz === true,
    letter: revealed || Boolean(entry) ? round?.letter : null,
    nextAt: session.nextAt,
    openedAt: round?.openedAt ?? 0,
    deadline: entry?.deadline ?? 0,
    cutoff: round?.cutoff ?? null,
    firstSubmitter: round?.firstSubmitter ?? null,
    hostOverride: !room.local && room.hostId === id,
    answered: round ? [...round.entries].filter(([playerId, item]) => item.locked).length : 0,
    answeredIds: round ? [...round.entries].filter(([playerId, item]) => item.locked).map(([playerId]) => playerId) : [],
    personal: entry && {
      words: entry.words,
      locked: entry.locked,
      roundPoints: revealed ? round.results?.find((result) => result.id === id)?.roundPoints ?? 0 : null,
      filled: revealed ? round.results?.find((result) => result.id === id)?.filled ?? 0 : null,
    },
    results: revealed ? round.results?.map((result) => ({
      id: result.id,
      answers: result.answers,
      roundPoints: result.roundPoints,
      filled: result.filled,
    })) ?? null : null,
  }
}
