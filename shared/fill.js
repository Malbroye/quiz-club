// Moteur du mode « Complète la Phrase / Texte à Trous » :
// Une phrase absurde avec un trou (___) s'affiche, chaque joueur écrit sa chute,
// puis tout le monde vote pour la réponse la plus drôle.
import rawPrompts from './questions/fill-prompts.json' with { type: 'json' }

export const fillRoundsOptions = [5, 8, 10]
export const fillDurationOptions = [30, 45, 60]
export const fillVoteDurationSeconds = 10
export const fillDefaults = { rounds: 5, duration: 45 }

function voteRushThreshold(totalActive) {
  if (totalActive <= 2) return 1
  return Math.min(totalActive - 1, Math.ceil(totalActive * 0.75))
}

export const fillPrompts = rawPrompts
  .map((entry, idx) => {
    const text = typeof entry === 'string' ? entry.trim() : String(entry?.text ?? '').trim()
    const id = typeof entry === 'object' && entry?.id ? String(entry.id) : `fill-${String(idx + 1).padStart(2, '0')}`
    return text ? { id, text } : null
  })
  .filter(Boolean)

const botResponses = [
  'un kebab froid de 3 jours',
  'danser la macarena en pleurant',
  'une chaussette mouillée',
  'appeler ma mère en visio',
  'un pot de mayonnaise périmé',
  'faire semblant d’être un pigeon',
  'mon historique de recherche',
  'un grille-pain connecté',
  'parler en latin à la caissière',
  'un PowerPoint de 45 slides',
  'trois litres de café froid',
  'me cacher dans le rayon surgelés',
  'une facture de dentiste',
  'imiter le bruit d’une imprimante',
  'un lama très susceptible',
  'commander une pizza à 4 heures du mat',
  'porter des Crocs fluo au tribunal',
  'négocier le prix d’une baguette',
  'un selfie flou avec le maire',
  'manger des pâtes crues dans le noir',
]

function shuffle(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function createFillState({ rounds = fillDefaults.rounds, duration = fillDefaults.duration } = {}) {
  return {
    rounds: fillRoundsOptions.includes(Number(rounds)) ? Number(rounds) : fillDefaults.rounds,
    duration: fillDurationOptions.includes(Number(duration)) ? Number(duration) : fillDefaults.duration,
    run: 0,
    index: -1,
    deck: [],
    usedPromptIds: [],
    prompt: null,
    openedAt: 0,
    deadline: 0,
    submissions: {}, // playerId -> { id, text, authorId, at, bot }
    shuffledAnswers: [], // [{ id, text, authorId }]
    votes: {}, // voterId -> answerId
    lastScores: {}, // playerId -> { points, votes }
    botQueue: {}, // botId -> { submitAt, voteAt }
  }
}

function resetFillPlayer(player) {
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

function fillRanking(room) {
  return [...room.players.values()]
    .filter((p) => p.connected || !p.bot)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (b.correctCount ?? 0) - (a.correctCount ?? 0) || a.name.localeCompare(b.name, 'fr'))
    .map((p, index) => ({ ...p, place: index + 1 }))
}

function openFillRound(room, now) {
  const session = room.fill
  session.index += 1
  session.prompt = session.deck[session.index]
  session.openedAt = now
  session.deadline = now + session.duration * 1000
  session.submissions = {}
  session.shuffledAnswers = []
  session.votes = {}
  session.lastScores = {}
  session.botQueue = {}

  const pool = shuffle(botResponses)
  let botIdx = 0
  for (const player of room.players.values()) {
    if (!player.bot) continue
    const text = pool[botIdx % pool.length]
    botIdx += 1
    session.botQueue[player.id] = {
      text,
      submitAt: now + 1500 + Math.floor(Math.random() * 3500),
      voteAt: 0,
    }
  }
  room.phase = 'fill'
}

function startVotePhase(room, now) {
  const session = room.fill
  const entries = Object.values(session.submissions).filter((s) => s.text && s.text.trim())
  if (entries.length === 0) {
    room.phase = 'fill-reveal'
    room.ranking = fillRanking(room)
    return
  }
  session.shuffledAnswers = shuffle(entries).map((s) => ({
    id: s.id,
    text: s.text,
    authorId: s.authorId,
  }))
  session.votes = {}
  session.openedAt = 0
  session.deadline = 0
  for (const player of room.players.values()) {
    if (!player.bot) continue
    if (!session.botQueue[player.id]) session.botQueue[player.id] = {}
    session.botQueue[player.id].voteAt = now + 3500 + Math.floor(Math.random() * 5000)
  }
  room.phase = 'fill-vote'
}

function maybeStartVoteCountdown(room, now) {
  const session = room.fill
  if (session.deadline > 0) return false
  const active = [...room.players.values()].filter((p) => p.connected)
  const votedActive = active.filter((p) => Boolean(session.votes[p.id])).length
  const threshold = voteRushThreshold(active.length)
  if (active.length > 1 && votedActive >= threshold && votedActive < active.length) {
    session.openedAt = now
    session.deadline = now + fillVoteDurationSeconds * 1000
    return true
  }
  return false
}

function finalizeVotes(room) {
  const session = room.fill
  const counts = {}
  for (const ans of session.shuffledAnswers) counts[ans.id] = 0
  for (const answerId of Object.values(session.votes)) {
    if (counts[answerId] !== undefined) counts[answerId] += 1
  }
  const maxVotes = Math.max(0, ...Object.values(counts))
  const scores = {}
  for (const ans of session.shuffledAnswers) {
    const v = counts[ans.id] ?? 0
    const isTop = maxVotes > 0 && v === maxVotes
    const pts = v * 150 + (isTop ? 100 : 0)
    const author = room.players.get(ans.authorId)
    if (author) {
      author.score = (author.score ?? 0) + pts
      if (v > 0) author.correctCount = (author.correctCount ?? 0) + 1
    }
    scores[ans.authorId] = { points: pts, votes: v, isTop }
  }
  session.lastScores = scores
  room.ranking = fillRanking(room)
  room.phase = 'fill-reveal'
}

function allConnectedSubmitted(room) {
  const session = room.fill
  const active = [...room.players.values()].filter((p) => p.connected)
  return active.length > 0 && active.every((p) => Boolean(session.submissions[p.id]))
}

function allConnectedVoted(room) {
  const session = room.fill
  const active = [...room.players.values()].filter((p) => p.connected)
  return active.length > 0 && active.every((p) => Boolean(session.votes[p.id]))
}

export function actFill(room, id, action, now = Date.now()) {
  const session = room.fill
  const type = action?.type

  if (type === 'start' && room.phase === 'lobby') {
    const active = [...room.players.values()].filter((p) => p.connected)
    if (!room.local && active.length < 2) throw new Error('Attends qu’un autre joueur rejoigne le salon.')
    for (const p of room.players.values()) if (!p.connected) room.players.delete(p.id)
    for (const p of active) resetFillPlayer(p)

    let available = fillPrompts.filter((p) => !session.usedPromptIds.includes(p.id))
    if (available.length < session.rounds) {
      session.usedPromptIds = []
      available = [...fillPrompts]
    }
    session.deck = shuffle(available).slice(0, session.rounds)
    session.usedPromptIds.push(...session.deck.map((p) => p.id))
    session.run += 1
    session.index = -1
    room.ranking = fillRanking(room)
    openFillRound(room, now)
    return
  }

  if (type === 'fill-submit' && room.phase === 'fill') {
    const text = String(action.text ?? '').trim()
    if (!text) throw new Error('Écris une réponse avant de valider !')
    session.submissions[id] = {
      id: `ans-${session.index}-${id}`,
      text,
      authorId: id,
      at: now,
    }
    if (allConnectedSubmitted(room)) startVotePhase(room, now)
    return
  }

  if (type === 'fill-vote' && room.phase === 'fill-vote') {
    const target = session.shuffledAnswers.find((a) => a.id === action.answerId)
    if (!target) throw new Error('Réponse introuvable.')
    if (target.authorId === id && session.shuffledAnswers.length > 1) {
      throw new Error('Tu ne peux pas voter pour ta propre réponse !')
    }
    session.votes[id] = target.id
    if (allConnectedVoted(room)) finalizeVotes(room)
    else maybeStartVoteCountdown(room, now)
    return
  }

  if (type === 'next' && room.phase === 'fill-reveal') {
    if (session.index + 1 >= session.deck.length) {
      room.ranking = fillRanking(room)
      room.phase = 'fill-final'
      return
    }
    openFillRound(room, now)
    return
  }

  if (type === 'rematch' && room.phase === 'fill-final') {
    session.index = -1
    session.prompt = null
    session.submissions = {}
    session.shuffledAnswers = []
    session.votes = {}
    session.lastScores = {}
    for (const p of room.players.values()) {
      if (!p.connected) room.players.delete(p.id)
      else resetFillPlayer(p)
    }
    room.ranking = []
    room.phase = 'lobby'
    return
  }

  throw new Error('Cette action est indisponible à ce stade.')
}

export function tickFill(room, now = Date.now()) {
  const session = room.fill
  if (!session) return false
  let changed = false

  if (room.phase === 'fill') {
    for (const [botId, q] of Object.entries(session.botQueue)) {
      if (!session.submissions[botId] && q.submitAt && now >= q.submitAt) {
        session.submissions[botId] = {
          id: `ans-${session.index}-${botId}`,
          text: q.text,
          authorId: botId,
          at: now,
        }
        changed = true
      }
    }
    if (allConnectedSubmitted(room) || now >= session.deadline) {
      startVotePhase(room, now)
      return true
    }
    return changed
  }

  if (room.phase === 'fill-vote') {
    for (const [botId, q] of Object.entries(session.botQueue)) {
      if (!session.votes[botId] && q.voteAt && now >= q.voteAt) {
        const candidates = session.shuffledAnswers.filter((a) => a.authorId !== botId)
        const pool = candidates.length ? candidates : session.shuffledAnswers
        if (pool.length) {
          const pick = pool[Math.floor(Math.random() * pool.length)]
          session.votes[botId] = pick.id
          changed = true
        }
      }
    }
    if (allConnectedVoted(room) || (session.deadline > 0 && now >= session.deadline)) {
      finalizeVotes(room)
      return true
    }
    if (maybeStartVoteCountdown(room, now)) {
      changed = true
    }
    return changed
  }

  return false
}

export function fillView(room, id) {
  const session = room.fill
  const reveal = room.phase === 'fill-reveal' || room.phase === 'fill-final'
  const voteCounts = {}
  for (const ans of session.shuffledAnswers) voteCounts[ans.id] = 0
  for (const ansId of Object.values(session.votes)) {
    if (voteCounts[ansId] !== undefined) voteCounts[ansId] += 1
  }

  const activeCount = [...room.players.values()].filter((p) => p.connected).length

  return {
    rounds: session.rounds,
    duration: session.duration,
    run: session.run,
    index: session.index,
    prompt: session.prompt,
    openedAt: session.openedAt,
    deadline: session.deadline,
    submittedCount: Object.keys(session.submissions).length,
    totalPlayers: activeCount,
    voteThreshold: voteRushThreshold(activeCount),
    mySubmission: session.submissions[id]?.text ?? null,
    myVote: session.votes[id] ?? null,
    votedCount: Object.keys(session.votes).length,
    answers: session.shuffledAnswers.map((ans) => ({
      id: ans.id,
      text: ans.text,
      isMine: ans.authorId === id,
      authorId: reveal ? ans.authorId : undefined,
      votes: reveal ? (voteCounts[ans.id] ?? 0) : undefined,
      points: reveal ? (session.lastScores[ans.authorId]?.points ?? 0) : undefined,
      isTop: reveal ? Boolean(session.lastScores[ans.authorId]?.isTop) : undefined,
    })),
  }
}

