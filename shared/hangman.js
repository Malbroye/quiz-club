// Mode « Le Pendu » : un mot est caché, une nouvelle lettre est révélée toutes
// les X secondes, et les joueurs écrivent le mot complet pour marquer des points.
import { bacWords } from './questions/bac-words.js'
import { selectQuestionsForTheme } from './questionSelector.js'

export const hangmanRoundsOptions = [3, 5, 10]
export const hangmanRevealOptions = [3, 5, 8, 10]
export const hangmanDefaults = { rounds: 5, revealEvery: 5, category: 'all' }

export const hangmanCategories = [
  { id: 'all', label: 'Tout mélanger' },
  ...Object.keys(bacWords).map((category) => ({ id: category, label: category })),
]

export function normalizeHangmanWord(word) {
  return String(word ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[Œœ]/g, 'OE')
    .replace(/[Ææ]/g, 'AE')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
}

function buildHangmanWords() {
  const seen = new Set()
  const words = []
  for (const [category, list] of Object.entries(bacWords)) {
    for (const label of list) {
      const word = normalizeHangmanWord(label)
      if (word.length < 4 || word.length > 14) continue
      if (new Set(word).size < 3) continue
      if (seen.has(word)) continue
      seen.add(word)
      words.push({ id: `hangman-${words.length + 1}`, word, label, category })
    }
  }
  return words
}

export const hangmanWords = buildHangmanWords()

function shuffle(items) {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[swap]] = [result[swap], result[index]]
  }
  return result
}

function resetHangmanPlayer(player) {
  Object.assign(player, {
    score: 0,
    streak: 0,
    bestStreak: 0,
    correctCount: 0,
    wrongCount: 0,
    timedOut: 0,
    responseTimeTotal: 0,
    timedCorrect: 0,
    bestTime: null,
  })
}

function hangmanRanking(room) {
  return [...room.players.values()].sort((a, b) =>
    (b.score ?? 0) - (a.score ?? 0) ||
    (b.correctCount ?? 0) - (a.correctCount ?? 0) ||
    (a.bestTime ?? Infinity) - (b.bestTime ?? Infinity) ||
    a.name.localeCompare(b.name, 'fr'),
  )
}

export function createHangmanState({ rounds = hangmanDefaults.rounds, revealEvery = hangmanDefaults.revealEvery, category = hangmanDefaults.category } = {}) {
  return {
    rounds: hangmanRoundsOptions.includes(rounds) ? rounds : hangmanDefaults.rounds,
    revealEvery: hangmanRevealOptions.includes(revealEvery) ? revealEvery : hangmanDefaults.revealEvery,
    category: hangmanCategories.some((item) => item.id === category) ? category : hangmanDefaults.category,
    run: 0,
    index: -1,
    deck: [],
    round: null,
    nextAt: 0,
  }
}

function openHangmanRound(room, now) {
  const session = room.hangman
  session.index += 1
  const item = session.deck[session.index]
  const order = shuffle([...new Set([...item.word])])
  const interval = session.revealEvery * 1000
  const duration = Math.max(20_000, (order.length + 1) * interval)
  const entries = new Map()
  for (const player of room.players.values()) {
    const entry = {
      correct: false,
      locked: false,
      answeredAt: null,
      attempts: 0,
      points: 0,
      hiddenAtAnswer: null,
    }
    if (player.bot) {
      const skill = [0.72, 0.54, 0.36][Number(player.id.at(-1))] ?? 0.5
      entry.botCorrect = Math.random() < skill
      entry.botAt = now + Math.round(duration * (0.16 + Math.random() * 0.52))
    }
    entries.set(player.id, entry)
  }
  session.round = {
    item,
    word: item.word,
    order,
    revealed: [],
    openedAt: now,
    nextRevealAt: now + interval,
    deadline: now + duration,
    entries,
    previous: (room.ranking ?? []).map(({ id }) => id),
  }
  session.nextAt = 0
  room.phase = 'hangman'
}

// Une lettre est révélée toutes les X secondes. On renvoie true si l'état a changé.
function revealDueLetters(room, now) {
  const session = room.hangman
  const round = session.round
  if (!round) return false
  let changed = false
  while (round.revealed.length < round.order.length && now >= round.nextRevealAt) {
    round.revealed.push(round.order[round.revealed.length])
    round.nextRevealAt += session.revealEvery * 1000
    changed = true
  }
  return changed
}

function activePlayers(room) {
  return [...room.players.values()].filter((player) => player.connected)
}

function everyoneFound(room) {
  const active = activePlayers(room)
  return active.length > 0 && active.every((player) => room.hangman.round?.entries.get(player.id)?.correct)
}

function finishHangmanRound(room, now) {
  const session = room.hangman
  const round = session.round
  room.ranking = hangmanRanking(room)
  session.nextAt = now + 6000
  round.finishedAt = now
  round.results = [...round.entries].map(([playerId, entry]) => {
    const player = room.players.get(playerId)
    return {
      id: playerId,
      name: player?.name ?? '',
      correct: entry.correct === true,
      points: entry.points ?? 0,
      attempts: entry.attempts ?? 0,
    }
  })
  room.phase = 'hangman-reveal'
}

function advanceHangman(room, now) {
  const session = room.hangman
  if (session.index + 1 >= session.deck.length) {
    session.nextAt = 0
    room.phase = 'hangman-final'
  } else {
    openHangmanRound(room, now)
  }
}

function submitHangmanWord(room, id, raw, now) {
  const session = room.hangman
  const round = session.round
  const entry = round.entries.get(id)
  const player = room.players.get(id)
  if (!entry || !player) throw new Error('Joueur introuvable.')
  if (entry.correct) throw new Error('Tu as déjà trouvé ce mot.')
  if (now >= round.deadline) throw new Error('Temps écoulé.')
  const word = normalizeHangmanWord(raw)
  if (word.length < 2) throw new Error('Écris le mot complet pour tenter ta chance.')
  entry.attempts += 1
  if (word !== round.word) {
    player.wrongCount += 1
    entry.lastWrongAt = now
    throw new Error('Ce n’est pas le bon mot. Réessaie !')
  }
  const hidden = round.order.filter((letter) => !round.revealed.includes(letter)).length
  const total = Math.max(1, round.order.length)
  const remaining = Math.max(0, Math.min(1, (round.deadline - now) / Math.max(1, round.deadline - round.openedAt)))
  const progressPoints = Math.round(600 * hidden / total)
  const speedPoints = Math.round(400 * remaining)
  const points = 200 + progressPoints + speedPoints
  entry.correct = true
  entry.locked = true
  entry.answeredAt = now
  entry.points = points
  entry.hiddenAtAnswer = hidden
  player.score += points
  player.correctCount += 1
  player.streak += 1
  player.bestStreak = Math.max(player.bestStreak, player.streak)
  const elapsed = Math.max(0, now - round.openedAt)
  player.responseTimeTotal += elapsed
  player.timedCorrect += 1
  player.bestTime = Math.min(player.bestTime ?? Infinity, elapsed)
  room.ranking = hangmanRanking(room)
  if (everyoneFound(room)) finishHangmanRound(room, now)
}

export function actHangman(room, id, action, now = Date.now()) {
  const session = room.hangman
  const type = action?.type

  if (type === 'start' && room.phase === 'lobby') {
    const active = [...room.players.values()].filter((player) => player.connected)
    if (!room.local && active.length < 2) throw new Error('Attends qu’un autre joueur rejoigne le salon.')
    for (const player of room.players.values()) if (!player.connected) room.players.delete(player.id)
    for (const player of active) resetHangmanPlayer(player)
    const pool = hangmanWords.filter((item) => session.category === 'all' || item.category === session.category)
    const { selected, nextHistory } = selectQuestionsForTheme({
      pool,
      themeId: `hangman:${session.category}`,
      count: Math.min(session.rounds, pool.length),
      history: room.questionHistory,
      now,
    })
    room.questionHistory = nextHistory
    session.deck = selected
    session.rounds = session.deck.length
    if (!session.deck.length) throw new Error('Aucun mot disponible pour cette catégorie.')
    session.run += 1
    session.index = -1
    session.round = null
    room.ranking = []
    openHangmanRound(room, now)
    return
  }

  if (type === 'rematch' && room.phase === 'hangman-final') {
    session.index = -1
    session.deck = []
    session.round = null
    session.nextAt = 0
    for (const player of room.players.values()) {
      if (!player.connected) room.players.delete(player.id)
      else resetHangmanPlayer(player)
    }
    room.ranking = []
    room.phase = 'lobby'
    return
  }

  if (type === 'hangman-guess' && room.phase === 'hangman') {
    submitHangmanWord(room, id, action.word, now)
    return
  }

  if (type === 'next' && room.phase === 'hangman-reveal') {
    if (!room.local && id !== room.hostId) throw new Error('Seul l’hôte peut passer à la manche suivante.')
    advanceHangman(room, now)
    return
  }

  throw new Error('Cette action est indisponible à ce stade.')
}

export function tickHangman(room, now = Date.now()) {
  const session = room.hangman
  if (room.phase === 'hangman') {
    const round = session.round
    let changed = revealDueLetters(room, now)
    for (const [playerId, entry] of round.entries) {
      const player = room.players.get(playerId)
      if (!player?.bot || entry.correct || entry.locked) continue
      if (entry.botAt != null && now >= entry.botAt) {
        if (entry.botCorrect) {
          submitHangmanWord(room, playerId, round.word, now)
        } else {
          entry.locked = true
          player.wrongCount += 1
        }
        changed = true
        if (room.phase !== 'hangman') return true
      }
    }
    if (room.phase !== 'hangman') return true
    if (round.revealed.length >= round.order.length || everyoneFound(room) || now >= round.deadline) {
      finishHangmanRound(room, now)
      return true
    }
    return changed
  }
  if (room.phase === 'hangman-reveal' && session.nextAt > 0 && now >= session.nextAt) {
    advanceHangman(room, now)
    return true
  }
  return false
}

export function hangmanView(room, id, now = Date.now()) {
  const session = room.hangman
  const round = session.round
  const revealed = room.phase === 'hangman-reveal' || room.phase === 'hangman-final'
  const entry = round?.entries.get(id)
  return {
    rounds: session.rounds,
    revealEvery: session.revealEvery,
    category: session.category,
    index: session.index,
    run: session.run,
    phase: room.phase,
    nextAt: session.nextAt,
    openedAt: round?.openedAt ?? 0,
    nextRevealAt: round?.nextRevealAt ?? 0,
    deadline: round?.deadline ?? 0,
    categoryLabel: round?.item.category ?? null,
    wordLength: round?.word.length ?? 0,
    uniqueLetters: round?.order.length ?? 0,
    revealedLetters: round?.revealed ?? [],
    display: round ? [...round.word].map((letter) => (round.revealed.includes(letter) ? letter : null)) : [],
    revealed,
    word: revealed ? round?.word ?? null : null,
    answered: round ? [...round.entries.values()].filter((item) => item.correct).length : 0,
    answeredIds: round ? [...round.entries].filter(([, item]) => item.correct).map(([playerId]) => playerId) : [],
    personal: entry && {
      correct: entry.correct === true,
      points: entry.points ?? 0,
      attempts: entry.attempts ?? 0,
      hiddenAtAnswer: entry.hiddenAtAnswer ?? null,
    },
    results: revealed ? round?.results ?? [] : null,
    players: [...room.players.values()].map((player) => {
      const item = round?.entries.get(player.id)
      return {
        id: player.id,
        score: player.score ?? 0,
        correctCount: player.correctCount ?? 0,
        found: item?.correct === true,
      }
    }),
  }
}
