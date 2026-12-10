// Moteur du mode « N'oubliez pas les paroles » :
// Un extrait de chanson s'affiche avec la suite manquante, chaque joueur écrit les paroles,
// puis les paroles officielles s'affichent et chacun vote pour valider ceux qui ont eu bon.
import rawPrompts from './questions/lyrics-prompts.json' with { type: 'json' }

export const lyricsRoundsOptions = [5, 8, 10]
export const lyricsDurationOptions = [25, 35, 45]
export const lyricsVoteDurationSeconds = 90
export const lyricsDefaults = { rounds: 5, duration: 35 }

function parseYoutube(entry) {
  const raw = String(entry?.url ?? entry?.videoId ?? '').trim()
  if (!raw) return null
  let videoId = ''
  let t = 0
  try {
    const u = new URL(raw.includes('://') ? raw : 'https://www.youtube.com/watch?v=' + raw)
    videoId = u.hostname.includes('youtu.be') ? u.pathname.slice(1) : (u.searchParams.get('v') ?? '')
    t = parseInt(u.searchParams.get('t') ?? u.searchParams.get('start') ?? '0', 10) || 0
  } catch { /* lien invalide */ }
  if (!/^[\w-]{11}$/.test(videoId)) return null
  if (!t && entry?.start == null && entry?.stop == null) return null // pas de moment d'extrait : texte seul
  const start = Number.isFinite(Number(entry?.start)) ? Number(entry.start) : t
  const stop = Number.isFinite(Number(entry?.stop)) && Number(entry.stop) > start ? Number(entry.stop) : start + 15
  return { videoId, start, stop }
}

// Format JSON : { "artist", "title", "before", "answer", "url" (lien YouTube, ?t=secondes de début), "stop" (secondes, optionnel) }
export const lyricsPrompts = rawPrompts
  .map((entry, idx) => {
    const artist = String(entry?.artist ?? '').trim()
    const title = String(entry?.title ?? '').trim()
    const before = String(entry?.before ?? '').trim()
    const answer = String(entry?.answer ?? '').trim()
    const id = String(entry?.id ?? `lyrics-${String(idx + 1).padStart(2, '0')}`)
    if (!before || !answer) return null
    return { id, artist, title, genre: String(entry?.genre ?? 'Chanson').trim(), before, answer, ...(parseYoutube(entry) ?? {}) }
  })
  .filter(Boolean)

const botWrongLyrics = [
  'je sais plus la suite mais ça rime avec soleil',
  'la la la quelque chose dans le vent',
  'et puis tout le monde danse jusqu’au matin',
  'un truc du genre mon cœur s’envole',
  'trou de mémoire total sur ce couplet',
  'probablement une histoire d’amour impossible',
]

function shuffle(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function normalizeWords(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1)
}

function lyricSimilarity(submitted, expected) {
  const a = normalizeWords(submitted)
  const b = normalizeWords(expected)
  if (a.length === 0 || b.length === 0) return 0
  const bSet = new Set(b)
  const hits = a.filter((w) => bSet.has(w)).length
  return hits / Math.max(b.length, 1)
}

export function createLyricsState({ rounds = lyricsDefaults.rounds, duration = lyricsDefaults.duration } = {}) {
  return {
    rounds: lyricsRoundsOptions.includes(Number(rounds)) ? Number(rounds) : lyricsDefaults.rounds,
    duration: lyricsDurationOptions.includes(Number(duration)) ? Number(duration) : lyricsDefaults.duration,
    run: 0,
    index: -1,
    deck: [],
    usedPromptIds: [],
    prompt: null,
    openedAt: 0,
    listenUntil: 0,
    deadline: 0,
    submissions: {}, // playerId -> { id, text, authorId, at, bot }
    shuffledAnswers: [], // [{ id, text, authorId }]
    validated: [], // answerIds validés par l’hôte
    lastScores: {}, // playerId -> { points, votes, validated }
    botQueue: {}, // botId -> { submitAt, voteAt, text }
  }
}

function resetLyricsPlayer(player) {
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

function lyricsRanking(room) {
  return [...room.players.values()]
    .filter((p) => p.connected || !p.bot)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (b.correctCount ?? 0) - (a.correctCount ?? 0) || a.name.localeCompare(b.name, 'fr'))
    .map((p, index) => ({ ...p, place: index + 1 }))
}

function openLyricsRound(room, now) {
  const session = room.lyrics
  session.index += 1
  session.prompt = session.deck[session.index]
  session.openedAt = now
  const listen = session.prompt?.videoId ? Math.ceil(session.prompt.stop - session.prompt.start) + 2 : 0
  session.listenUntil = now + listen * 1000
  session.deadline = session.listenUntil + session.duration * 1000
  session.submissions = {}
  session.shuffledAnswers = []
  session.validated = []
  session.lastScores = {}
  session.botQueue = {}

  const wrongPool = shuffle(botWrongLyrics)
  let wrongIdx = 0
  for (const player of room.players.values()) {
    if (!player.bot) continue
    const knows = Math.random() < 0.45
    const text = knows ? session.prompt.answer : wrongPool[wrongIdx++ % wrongPool.length]
    session.botQueue[player.id] = {
      text,
      submitAt: session.listenUntil + 1800 + Math.floor(Math.random() * 4200),
      voteAt: 0,
    }
  }
  room.phase = 'lyrics'
}

function startLyricsVotePhase(room, now) {
  const session = room.lyrics
  const entries = Object.values(session.submissions).filter((s) => s.text && s.text.trim())
  if (entries.length === 0) {
    room.phase = 'lyrics-reveal'
    room.ranking = lyricsRanking(room)
    return
  }
  session.shuffledAnswers = shuffle(entries).map((s) => ({
    id: s.id,
    text: s.text,
    authorId: s.authorId,
  }))
  session.validated = session.shuffledAnswers
    .filter((ans) => lyricSimilarity(ans.text, session.prompt?.answer) >= 0.7)
    .map((ans) => ans.id)
  session.openedAt = now
  session.deadline = now + lyricsVoteDurationSeconds * 1000
  room.phase = 'lyrics-vote'
}

function finishLyricsVote(room) {
  const session = room.lyrics
  const validatedSet = new Set(session.validated)
  const lastScores = {}
  for (const ans of session.shuffledAnswers) {
    const player = room.players.get(ans.authorId)
    if (!player) continue
    if (validatedSet.has(ans.id)) {
      player.streak = (player.streak ?? 0) + 1
      player.bestStreak = Math.max(player.bestStreak ?? 0, player.streak)
      player.correctCount = (player.correctCount ?? 0) + 1
      const points = 1000 + Math.min(player.streak - 1, 4) * 150
      player.score = (player.score ?? 0) + points
      lastScores[player.id] = { points, validated: true }
    } else {
      player.streak = 0
      player.wrongCount = (player.wrongCount ?? 0) + 1
      lastScores[player.id] = { points: 0, validated: false }
    }
  }
  for (const player of room.players.values()) {
    if (!lastScores[player.id] && !session.submissions[player.id]) {
      player.streak = 0
      player.timedOut = (player.timedOut ?? 0) + 1
    }
  }
  session.lastScores = lastScores
  room.phase = 'lyrics-reveal'
  room.ranking = lyricsRanking(room)
}

function activeHumans(room) {
  return [...room.players.values()].filter((p) => !p.bot && p.connected)
}

function allSubmitted(room) {
  const session = room.lyrics
  for (const player of room.players.values()) {
    if (!player.bot && !player.connected) continue
    if (!session.submissions[player.id]) return false
  }
  return true
}

export function actLyrics(room, playerId, action, now) {
  const session = room.lyrics
  const { type } = action ?? {}

  if (type === 'start') {
    if (playerId !== room.hostId) throw new Error('Seul l’hôte peut lancer la partie.')
    const humans = activeHumans(room)
    if (!room.local && humans.length < 2) throw new Error('Il faut au moins 2 joueurs.')
    if (!Array.isArray(session.usedPromptIds)) session.usedPromptIds = []
    let available = lyricsPrompts.filter((p) => !session.usedPromptIds.includes(p.id))
    if (available.length < session.rounds) {
      session.usedPromptIds = []
      available = [...lyricsPrompts]
    }
    session.deck = shuffle(available).slice(0, session.rounds)
    session.usedPromptIds.push(...session.deck.map((p) => p.id))
    session.run += 1
    session.index = -1
    for (const player of room.players.values()) resetLyricsPlayer(player)
    openLyricsRound(room, now)
    return
  }

  if (type === 'lyrics-submit' && room.phase === 'lyrics') {
    const player = room.players.get(playerId)
    if (!player) throw new Error('Joueur introuvable.')
    if (session.submissions[playerId]) return
    if (now < session.listenUntil) throw new Error('Écoute d’abord l’extrait !')
    const text = String(action.text ?? '').trim().slice(0, 140)
    if (!text) throw new Error('Écris la suite des paroles avant de valider.')
    session.submissions[playerId] = {
      id: `lyr-${playerId}-${session.index}`,
      text,
      authorId: playerId,
      at: now,
      bot: Boolean(player.bot),
    }
    if (allSubmitted(room)) startLyricsVotePhase(room, now)
    return
  }

  if (type === 'lyrics-toggle-vote' && room.phase === 'lyrics-vote') {
    if (!room.local && playerId !== room.hostId) throw new Error('Seul l’hôte valide les réponses.')
    const answerId = String(action.answerId ?? '')
    if (!session.shuffledAnswers.some((ans) => ans.id === answerId)) throw new Error('Réponse introuvable.')
    const idx = session.validated.indexOf(answerId)
    if (idx >= 0) session.validated.splice(idx, 1)
    else session.validated.push(answerId)
    return
  }

  if (type === 'lyrics-confirm-vote' && room.phase === 'lyrics-vote') {
    if (!room.local && playerId !== room.hostId) throw new Error('Seul l’hôte valide les réponses.')
    finishLyricsVote(room)
    return
  }

  if (type === 'next' && room.phase === 'lyrics-reveal') {
    if (!room.local && playerId !== room.hostId) throw new Error('Seul l’hôte peut continuer.')
    if (session.index + 1 >= session.rounds) {
      room.phase = 'lyrics-final'
      room.ranking = lyricsRanking(room)
      return
    }
    openLyricsRound(room, now)
    return
  }

  if (type === 'restart' && room.phase === 'lyrics-final') {
    if (!room.local && playerId !== room.hostId) throw new Error('Seul l’hôte peut relancer.')
    actLyrics(room, room.hostId, { type: 'start' }, now)
    return
  }
}

export function tickLyrics(room, now) {
  const session = room.lyrics
  if (!session) return false
  let changed = false

  if (room.phase === 'lyrics') {
    for (const [botId, entry] of Object.entries(session.botQueue)) {
      if (!session.submissions[botId] && now >= entry.submitAt) {
        session.submissions[botId] = {
          id: `lyr-${botId}-${session.index}`,
          text: entry.text,
          authorId: botId,
          at: now,
          bot: true,
        }
        changed = true
      }
    }
    if (allSubmitted(room) || now >= session.deadline) {
      startLyricsVotePhase(room, now)
      return true
    }
  }

  if (room.phase === 'lyrics-vote' && now >= session.deadline) {
    finishLyricsVote(room)
    return true
  }

  return changed
}

export function lyricsView(room, viewerId) {
  const session = room.lyrics
  const isVote = room.phase === 'lyrics-vote'
  const isReveal = room.phase === 'lyrics-reveal'
  const mySubmission = session.submissions[viewerId]?.text ?? null
  const validatedSet = new Set(session.validated)
  const totalPlayers = [...room.players.values()].filter((p) => p.bot || p.connected).length
  const answers = isVote || isReveal
    ? session.shuffledAnswers.map((ans) => ({
        id: ans.id,
        text: ans.text,
        isMine: ans.authorId === viewerId,
        authorId: isReveal ? ans.authorId : undefined,
        points: isReveal ? (session.lastScores[ans.authorId]?.points ?? 0) : undefined,
        validated: validatedSet.has(ans.id),
      }))
    : []

  return {
    rounds: session.rounds,
    duration: session.duration,
    run: session.run,
    index: session.index,
    prompt: session.prompt
      ? {
          id: session.prompt.id,
          artist: session.prompt.artist,
          title: session.prompt.title,
          genre: session.prompt.genre,
          before: session.prompt.before,
          videoId: session.prompt.videoId,
          start: session.prompt.start,
          stop: session.prompt.stop,
          answer: isVote || isReveal ? session.prompt.answer : undefined,
        }
      : null,
    openedAt: session.openedAt,
    listenUntil: session.listenUntil,
    deadline: session.deadline,
    submittedCount: Object.keys(session.submissions).length,
    totalPlayers,
    mySubmission,
    answers,
  }
}

