import { illustratedCategory, adultCategory, questions, themeOptions, blindGenreIds, adultCountryIds, adultFamousMinPopularity } from './questions.js'
import { actPersonality, getPersonalityTest, personalityView, tickPersonality } from './personality.js'
import { actArcade, arcadeFrame, arcadeLimit } from './arcade.js'

export const avatars = ['👾', '🦊', '🐸', '🤖', '🐙', '🦄', '👻', '🐼', '🐱', '👽', '🦖', '🐝']
export const nameColors = [
  { id: 'default', label: 'Blanc', hex: '#f4f2f7' },
  { id: 'lime', label: 'Citron', hex: '#e5f876' },
  { id: 'mint', label: 'Menthe', hex: '#9cf0c5' },
  { id: 'sky', label: 'Bleu ciel', hex: '#9ad9ff' },
  { id: 'lilac', label: 'Lilas', hex: '#d3baff' },
  { id: 'pink', label: 'Rose', hex: '#ffb1d5' },
  { id: 'peach', label: 'Pêche', hex: '#ffc292' },
]

export function isCustomNameColor(value) {
  return typeof value === 'string' && value.length === 7 && /^#[0-9a-f]{6}$/i.test(value)
}

export const maxAvatarPhotoLength = 4096
export const maxAvatarPreviewLength = 48 * 1024

export function isAvatarPhoto(photo, limit = maxAvatarPhotoLength) {
  if (typeof photo !== 'string' || photo.length > limit) return false
  const encoded = /^data:image\/jpeg;base64,(\/9j\/[A-Za-z0-9+/]+={0,2})$/.exec(photo)?.[1]
  return Boolean(encoded && encoded.length % 4 === 0 && atob(encoded).endsWith('\xff\xd9'))
}

export const jokers = [
  { id: 'half', name: '50/50', description: 'Retire deux mauvaises réponses.' },
  { id: 'poll', name: 'Sondage', description: 'Consulte les votes des autres joueurs, ou une estimation.' },
  { id: 'double', name: 'Double chance', description: 'Tente deux réponses. Une bonne suffit.' },
  { id: 'time', name: '+10 secondes', description: 'Prolonge ton chrono personnel.' },
]
export const counts = [5, 10, 15, 20, 30]
export const durations = [10, 15, 20, 30]
export const blindClipDurations = [0.5, 1, 2, 3]
export const maxSpeedBonus = 400
export const revealDuration = 5000
const correctAnswerPoints = 600
export const defaultSettings = {
  themes: [],
  blindGenres: [],
  adultCountries: [],
  adultFamousOnly: false,
  blindClip: false,
  blindClipSeconds: 2,
  total: 5,
  duration: 15,
  speedBonus: true,
  jokers: Object.fromEntries(jokers.map(({ id }) => [id, 1])),
}

export function jokerFitsQuestion(joker, choiceCount) {
  return choiceCount !== 2 || (joker !== 'half' && joker !== 'double')
}

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const roomCodeLength = 3
const botNames = ['Pixel', 'Mochi', 'Glitch']
const botSkill = [0.74, 0.55, 0.4]
const questionIds = new Set(questions.map(({ id }) => id))

export function mergeQuestionHistory(history, recent) {
  const ordered = new Set()
  for (const list of [history, recent]) {
    if (!Array.isArray(list)) continue
    for (const id of list) {
      if (!questionIds.has(id)) continue
      ordered.delete(id)
      ordered.add(id)
    }
  }
  return [...ordered]
}

export function makeCode() {
  return Array.from(crypto.getRandomValues(new Uint16Array(roomCodeLength)), (value) => letters[value % letters.length]).join('')
}

export function normalizeRoomCode(value) {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : ''
  return /^[A-Z]{3}$|^[A-Z0-9]{6}$/.test(code) ? code : ''
}

function shuffle(items) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function questionPool(themes, blindGenres = [], adultCountries = [], adultFamousOnly = false) {
  if (blindGenres.length) {
    return questions.filter((question) => question.blind && blindGenres.includes(question.category))
  }
  if (themes.includes(illustratedCategory.id)) {
    return questions.filter(({ media, category }) => category !== adultCategory.id && media?.stage === 'question' && (media.type === 'image' || media.type === 'video'))
  }
  const includesCasting = themes.includes('casting')
  const normal = questions.filter((question) => !question.blind)
  // La catégorie adulte n'apparaît que lorsqu'elle est choisie explicitement :
  // jamais dans « Tous les thèmes » (thèmes vides).
  let selected = themes.length ? normal.filter((question) =>
    themes.includes(question.category) || themes.includes(question.screen) || (includesCasting && question.casting)
  ) : normal.filter((question) => question.category !== adultCategory.id)
  if (adultCountries.length) {
    selected = selected.filter((question) => question.category !== adultCategory.id || adultCountries.includes(question.country))
  }
  if (adultFamousOnly) {
    selected = selected.filter((question) => question.category !== adultCategory.id || (question.popularity ?? 0) >= adultFamousMinPopularity)
  }
  return selected
}

export const questionCounts = Object.fromEntries(themeOptions.map(({ id }) => [id, questionPool([id]).length]))
export const blindCounts = Object.fromEntries(blindGenreIds.map((id) => [id, questionPool([], [id]).length]))

function settingsFrom(input) {
  const requestedThemes = Array.isArray(input?.themes) ? input.themes : []
  const requestedBlind = Array.isArray(input?.blindGenres) ? input.blindGenres : []
  const requestedAdult = Array.isArray(input?.adultCountries) ? input.adultCountries : []
  const blindGenres = blindGenreIds.filter((id) => requestedBlind.includes(id))
  const adultCountries = adultCountryIds.filter((id) => requestedAdult.includes(id))
  const adultFamousOnly = typeof input?.adultFamousOnly === 'boolean' ? input.adultFamousOnly : defaultSettings.adultFamousOnly
  const themes = blindGenres.length
    ? []
    : requestedThemes.includes(illustratedCategory.id)
      ? [illustratedCategory.id]
      : themeOptions.filter(({ id }) => requestedThemes.includes(id)).map(({ id }) => id)
  const max = questionPool(themes, blindGenres, adultCountries, adultFamousOnly).length
  const requested = counts.includes(input?.total) ? input.total : defaultSettings.total
  return {
    themes,
    blindGenres,
    adultCountries,
    adultFamousOnly,
    blindClip: typeof input?.blindClip === 'boolean' ? input.blindClip : defaultSettings.blindClip,
    blindClipSeconds: blindClipDurations.includes(input?.blindClipSeconds) ? input.blindClipSeconds : defaultSettings.blindClipSeconds,
    total: counts.filter((count) => count <= max && count <= requested).at(-1) ?? 5,
    duration: durations.includes(input?.duration) ? input.duration : defaultSettings.duration,
    speedBonus: typeof input?.speedBonus === 'boolean' ? input.speedBonus : defaultSettings.speedBonus,
    jokers: Object.fromEntries(jokers.map(({ id }) => {
      const value = input?.jokers?.[id]
      return [id, Number.isInteger(value) && value >= 0 && value <= 3 ? value : defaultSettings.jokers[id]]
    })),
  }
}

function resetPlayer(player, settings) {
  Object.assign(player, {
    score: 0, streak: 0, bestStreak: 0, correctCount: 0, bestTime: null, stock: { ...settings.jokers },
  })
}

function validatePlayerName(room, value, exceptId) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 20) : ''
  if (!name) throw new Error('Choisis un pseudo.')
  if ([...room.players.values()].some((player) => player.id !== exceptId && player.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('Ce pseudo est déjà pris dans le salon.')
  }
  return name
}

export function addPlayer(room, profile, id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join(''), bot = false) {
  if (room.phase !== 'lobby') throw new Error('Cette partie a déjà commencé.')
  if (room.players.size >= (room.arcade ? arcadeLimit : 24)) throw new Error('Ce salon est complet.')
  const player = {
    id, name: validatePlayerName(room, profile?.name), connected: true, bot,
    avatar: avatars.includes(profile.avatar) ? profile.avatar : avatars[0],
    photo: isAvatarPhoto(profile.photo) ? profile.photo : undefined,
    nameColor: isCustomNameColor(profile.nameColor)
      ? profile.nameColor.toLowerCase()
      : nameColors.find(({ id }) => id === profile.nameColor)?.id,
    nameBackground: isCustomNameColor(profile.nameBackground) ? profile.nameBackground.toLowerCase() : undefined,
  }
  if (player.photo && isAvatarPhoto(profile.photoPreview, maxAvatarPreviewLength)) player.photoPreview = profile.photoPreview
  resetPlayer(player, room.settings)
  room.players.set(id, player)
  room.hostId ??= id
  return player
}

export function createRoom(profile, { local = false, code = makeCode(), now = Date.now(), personalityTest, arcade = false, groupHome = false } = {}) {
  if (personalityTest !== undefined && !getPersonalityTest(personalityTest)) throw new Error('Ce questionnaire est indisponible.')
  if (arcade && (local || personalityTest)) throw new Error('L’arène se joue dans son propre salon en ligne.')
  const room = {
    code, local, players: new Map(), hostId: null, phase: 'lobby', settings: settingsFrom(defaultSettings),
    deck: [], questionHistory: [], round: null, index: -1, ranking: [], touched: now, groupHome: !local && groupHome,
  }
  if (personalityTest) room.personality = { testId: personalityTest, answers: {}, run: 0 }
  if (arcade) room.arcade = {}
  const player = addPlayer(room, profile)
  if (local && !room.personality) {
    botNames.forEach((name, index) => addPlayer(room, {
      name: player.name.toLowerCase() === name.toLowerCase() ? name + ' Bot' : name,
      avatar: avatars[index + 1],
    }, 'bot-' + index, true))
  }
  return { room, player }
}

export function setConnected(room, id, connected) {
  const player = room.players.get(id)
  if (!player) return
  player.connected = connected
  if (!room.players.get(room.hostId)?.connected) {
    room.hostId = [...room.players.values()].find((candidate) => !candidate.bot && candidate.connected)?.id ?? null
  }
}

export function removePlayer(room, id) {
  setConnected(room, id, false)
  if (room.phase === 'lobby') room.players.delete(id)
}

function rank(room) {
  const useSpeed = room.settings.speedBonus !== false
  return [...room.players.values()].sort((a, b) =>
    b.score - a.score || b.correctCount - a.correctCount ||
    (useSpeed ? (a.bestTime ?? Infinity) - (b.bestTime ?? Infinity) : 0) || a.name.localeCompare(b.name, 'fr'),
  )
}

const formatBlindAnswer = (track) => `${track.blind.artist} — ${track.blind.title}`

function buildBlindChoices(question, pool) {
  const correct = formatBlindAnswer(question)
  const distractors = shuffle(pool.filter((track) => track.id !== question.id && track.blind?.genre === question.blind.genre))
    .slice(0, 3)
    .map(formatBlindAnswer)
  return shuffle([correct, ...distractors])
}

function makeDeck(settings, history) {
  const pool = questionPool(settings.themes, settings.blindGenres, settings.adultCountries, settings.adultFamousOnly)
  const seen = new Set(history)
  const fresh = pool.filter(({ id }) => !seen.has(id))
  const freshLimit = Math.min(settings.total, fresh.length)
  const categoryIds = [...new Set(pool.map((question) => question.category))]
  const groups = shuffle(categoryIds.map((id) => shuffle(fresh.filter((question) => question.category === id))))
  const takeQuestion = (preferredGroups, match, prefer = match) => {
    for (const group of preferredGroups) {
      const preferred = group.findIndex((question) => match(question) && prefer(question))
      const index = preferred < 0 ? group.findIndex(match) : preferred
      if (index >= 0) return group.splice(index, 1)[0]
    }
  }
  const takeMedia = (type, preferredGroups) => {
    return takeQuestion(preferredGroups, ({ media }) => media?.type === type && media.stage === 'question', ({ media }) => type === 'image' ? media.items : media.url)
  }
  const ordered = []
  if (!settings.themes.includes(illustratedCategory.id)) {
    const firstImage = takeMedia('image', groups)
    const videoGroups = groups.filter((group) => group[0]?.category !== firstImage?.category)
    const firstVideo = takeMedia('video', videoGroups) ?? takeMedia('video', groups)
    const firstAudio = (!firstVideo || settings.total >= 10) && takeMedia('audio', groups)
    ordered.push(...[firstImage, firstVideo, firstAudio].filter(Boolean))
  }
  const mediaCount = ordered.length
  const isBinary = ({ choices }) => choices.length === 2
  const binary = mediaCount < freshLimit && !ordered.some(isBinary) && takeQuestion(groups, isBinary)
  if (binary) ordered.push(binary)
  while (ordered.length < freshLimit) {
    for (const group of shuffle(groups.filter((group) => group.length))) ordered.push(group.pop())
  }
  if (ordered.length < settings.total) {
    const byId = new Map(pool.map((question) => [question.id, question]))
    for (const id of history) {
      if (byId.has(id)) ordered.push(byId.get(id))
      if (ordered.length === settings.total) break
    }
  }
  const deck = ordered.slice(0, settings.total)
  if (binary) {
    const position = mediaCount + Math.floor(Math.random() * (freshLimit - mediaCount))
    ;[deck[mediaCount], deck[position]] = [deck[position], deck[mediaCount]]
  }
  return deck.map((question) => {
    if (question.blind) {
      const choices = buildBlindChoices(question, pool)
      return { ...question, choices, answer: choices.indexOf(formatBlindAnswer(question)) }
    }
    if (isBinary(question)) return { ...question }
    const indexes = shuffle(question.choices.map((_, index) => index))
    return { ...question, choices: indexes.map((index) => question.choices[index]), answer: indexes.indexOf(question.answer) }
  })
}

function openRound(room, now) {
  room.index += 1
  const question = room.deck[room.index]
  room.questionHistory = mergeQuestionHistory(room.questionHistory, [question.id])
  const duration = room.settings.duration * 1000
  const entries = new Map()
  for (const player of room.players.values()) {
    const entry = { deadline: now + duration, choices: [], locked: false, used: {}, eliminated: [], points: 0, guessed: false }
    if (player.bot) {
      const skill = botSkill[Number(player.id.at(-1))]
      entry.botAt = now + Math.round(duration * (0.16 + Math.random() * 0.42))
      entry.botChoice = Math.random() < skill ? question.answer : shuffle(question.choices.map((_, index) => index).filter((index) => index !== question.answer))[0]
    }
    entries.set(player.id, entry)
  }
  const simulation = shuffle(question.choices.length === 2 ? [38, 62] : [13, 18, 25, 44])
  if (Math.random() < 0.52) {
    const favorite = simulation.indexOf(Math.max(...simulation))
    ;[simulation[favorite], simulation[question.answer]] = [simulation[question.answer], simulation[favorite]]
  }
  room.round = {
    question, openedAt: now, entries, previous: room.ranking.map(({ id }) => id),
    simulation,
  }
  room.phase = 'question'
}

function recordAnswer(entry, choice, now, answer) {
  entry.choices.push(choice)
  if (entry.used.double && choice !== answer && entry.choices.length === 1) return
  entry.locked = true
  entry.answeredAt = now
}

function distribution(votes) {
  const total = votes.reduce((sum, vote) => sum + vote, 0)
  if (!total) return votes
  const exact = votes.map((vote) => vote * 100 / total)
  const rounded = exact.map(Math.floor)
  const byRemainder = votes.map((_, index) => index).sort((a, b) => (exact[b] - rounded[b]) - (exact[a] - rounded[a]))
  const remainder = 100 - rounded.reduce((sum, value) => sum + value, 0)
  for (const index of byRemainder.slice(0, remainder)) rounded[index] += 1
  return rounded
}

function tally(room, excludedId = null) {
  const votes = room.round.question.choices.map(() => 0)
  let voters = 0
  for (const [id, entry] of room.round.entries) {
    if (id === excludedId || !entry.choices.length) continue
    if (excludedId && (!room.players.get(id)?.connected || room.players.get(id)?.bot)) continue
    votes[entry.choices.at(-1)] += 1
    voters += 1
  }
  return { votes, voters }
}

function pollFor(room, id) {
  const { votes, voters } = tally(room, id)
  return { percentages: voters >= 2 ? distribution(votes) : room.round.simulation, voters, simulated: voters < 2 }
}

function finishRound(room, now) {
  const { question, entries, openedAt } = room.round
  for (const [id, entry] of entries) {
    const player = room.players.get(id)
    if (!entry.choices.includes(question.answer)) {
      player.streak = 0
      continue
    }
    const elapsed = Math.max(0, entry.answeredAt - openedAt)
    const speed = room.settings.speedBonus === false ? 0 : Math.max(0, 1 - elapsed / (room.settings.duration * 1000))
    player.streak += 1
    player.correctCount += 1
    player.bestStreak = Math.max(player.bestStreak, player.streak)
    player.bestTime = Math.min(player.bestTime ?? Infinity, elapsed)
    entry.speedPoints = Math.round(speed * maxSpeedBonus)
    entry.points = correctAnswerPoints + entry.speedPoints + Math.min(5, player.streak - 1) * 75
    player.score += entry.points
  }
  room.ranking = rank(room)
  room.round.nextAt = room.local ? now : now + revealDuration
  room.phase = 'reveal'
}

function readyGate(room) {
  if (room.local) return null
  const version = room.readyVersion ?? 0
  if (room.phase === 'lobby' && !room.groupHome) {
    return { key: `start/${version}`, action: { type: 'start' }, minimum: 2 }
  }
  if (room.phase === 'reveal') {
    return { key: `quiz/${version}/${room.index}`, action: { type: 'next', round: room.index }, minimum: 1, opensAt: room.round.nextAt }
  }
  if (room.phase === 'personality' && room.personality.revealed) {
    const { round, run } = room.personality
    return { key: `personality/${version}/${run}/${round}`, action: { type: 'next', step: round, run }, minimum: 1 }
  }
  return null
}

function resetReady(room) {
  room.readyVersion = (room.readyVersion ?? 0) + 1
  room.readiness = undefined
}

function readyPlayers(room, gate) {
  const active = [...room.players.values()].filter((player) => player.connected && !player.bot)
  const votes = room.readiness?.key === gate.key ? room.readiness.votes : {}
  const isReady = (id) => votes[id] ?? (id === room.hostId)
  const count = active.filter(({ id }) => isReady(id)).length
  return { active, isReady, count }
}

function tickReady(room, now) {
  const gate = readyGate(room)
  if (!gate || !room.readiness || now < (gate.opensAt ?? 0)) return false
  const { active, count } = readyPlayers(room, gate)
  if (active.length < gate.minimum || count !== active.length) return false
  act(room, room.hostId, { ...gate.action, history: room.readiness.history }, now)
  return true
}

export function tick(room, now = Date.now()) {
  if (tickReady(room, now)) return true
  if (room.phase === 'personality') return tickPersonality(room)
  if (room.phase !== 'question') return false
  const { entries, question } = room.round
  let changed = false
  for (const entry of entries.values()) {
    if (!entry.locked && entry.botAt != null && now >= entry.botAt) {
      recordAnswer(entry, entry.botChoice, entry.botAt, question.answer)
      changed = true
    }
    if (!entry.locked && now >= entry.deadline) {
      entry.locked = true
      changed = true
    }
  }
  const soloFinished = room.local && entries.get(room.hostId)?.locked
  if (soloFinished) {
    // Complete the simulation using the bots' preassigned answers and reaction times.
    for (const entry of entries.values()) {
      if (!entry.locked && entry.botAt != null) recordAnswer(entry, entry.botChoice, entry.botAt, question.answer)
    }
  }
  if (soloFinished || [...entries.values()].every((entry) => entry.locked)) {
    finishRound(room, now)
    return true
  }
  return changed
}

export function act(room, id, action, now = Date.now()) {
  const player = room.players.get(id)
  if (!player?.connected) throw new Error('Reconnecte-toi au salon.')
  const type = action?.type
  if (type === 'ready') {
    const gate = readyGate(room)
    if (!gate || action.key !== gate.key || typeof action.ready !== 'boolean') throw new Error('Cette étape est déjà terminée.')
    if (room.readiness?.key !== gate.key) room.readiness = { key: gate.key, votes: {} }
    room.readiness.votes[id] = action.ready
    if (action.ready && gate.action.type === 'start' && id === room.hostId) {
      room.readiness.history = mergeQuestionHistory(action.history, [])
    }
    room.touched = now
    tickReady(room, now)
    return
  }
  if (['settings', 'start', 'next', 'rematch', 'finish-personality', 'group-home', 'prepare', 'rename-player'].includes(type) && id !== room.hostId) {
    throw new Error('Cette action est réservée à l’hôte.')
  }
  if (type === 'rename-player') {
    if (room.local || room.phase !== 'lobby') throw new Error('Les pseudos se modifient dans le salon d’attente.')
    const target = room.players.get(action.playerId)
    if (!target?.connected || target.bot) throw new Error('Ce joueur n’est plus disponible.')
    target.name = validatePlayerName(room, action.name, target.id)
    room.touched = now
    return
  }
  if (type === 'group-home' && !room.local) {
    resetReady(room)
    Object.assign(room, { phase: 'lobby', groupHome: true, round: null, index: -1, deck: [], ranking: [], touched: now })
    room.personality = undefined
    room.arcade = undefined
    return
  }
  if (type === 'prepare' && room.groupHome) {
    const { personalityTest, arcade, theme, history } = action
    if (personalityTest !== undefined && !getPersonalityTest(personalityTest)) throw new Error('Ce questionnaire est indisponible.')
    if (arcade === true && personalityTest) throw new Error('Choisis un seul jeu.')
    if (arcade === true && room.players.size > arcadeLimit) throw new Error('L’arcade accueille trois joueurs maximum.')
    resetReady(room)
    room.personality = personalityTest ? { testId: personalityTest, answers: {}, run: 0 } : undefined
    room.arcade = arcade === true ? {} : undefined
    if (!room.personality && !room.arcade) room.questionHistory = mergeQuestionHistory(history, room.questionHistory)
    if (theme) room.settings = settingsFrom({ ...room.settings, themes: [theme] })
    room.groupHome = false
    room.touched = now
    return
  }
  if (room.groupHome) throw new Error('Choisis un jeu avant de lancer la partie.')
  if (room.personality) {
    actPersonality(room, id, action)
    if (type === 'start' || type === 'rematch' || type === 'next') resetReady(room)
    room.touched = now
    return
  }
  if (room.arcade) {
    actArcade(room, action, now)
    if (type === 'start' || type === 'rematch') resetReady(room)
    room.touched = now
    return
  }
  if (type === 'settings' && room.phase === 'lobby') {
    const { theme, blindGenre, adultCountry, settings } = action
    const current = room.settings
    let themes
    let blindGenres
    let adultCountries
    if (blindGenre) {
      blindGenres = current.blindGenres.includes(blindGenre)
        ? current.blindGenres.filter((id) => id !== blindGenre)
        : [...current.blindGenres, blindGenre]
      themes = blindGenres.length ? [] : current.themes
      adultCountries = current.adultCountries
    } else if (theme) {
      themes = current.themes.includes(theme)
        ? current.themes.filter((id) => id !== theme)
        : [...current.themes.filter((id) => id !== illustratedCategory.id), theme]
      blindGenres = []
      adultCountries = themes.includes(adultCategory.id) ? current.adultCountries : []
    } else if (adultCountry) {
      adultCountries = current.adultCountries.includes(adultCountry)
        ? current.adultCountries.filter((id) => id !== adultCountry)
        : [...current.adultCountries, adultCountry]
      themes = current.themes
      blindGenres = current.blindGenres
    } else if (settings?.themes !== undefined) {
      themes = settings.themes
      blindGenres = []
      adultCountries = settings.adultCountries ?? current.adultCountries
    } else if (settings?.blindGenres !== undefined) {
      blindGenres = settings.blindGenres
      themes = []
      adultCountries = current.adultCountries
    } else if (settings?.adultCountries !== undefined) {
      themes = current.themes
      blindGenres = current.blindGenres
      adultCountries = settings.adultCountries
    } else {
      themes = current.themes
      blindGenres = current.blindGenres
      adultCountries = current.adultCountries
    }
    room.settings = settingsFrom({ ...current, ...settings, themes, blindGenres, adultCountries, jokers: { ...current.jokers, ...settings?.jokers } })
    resetReady(room)
  } else if (type === 'start' && room.phase === 'lobby') {
    const active = [...room.players.values()].filter((candidate) => candidate.connected)
    if (active.length < 2) throw new Error('Attends qu’un autre joueur rejoigne le salon.')
    resetReady(room)
    for (const candidate of room.players.values()) {
      if (!candidate.connected) room.players.delete(candidate.id)
      else resetPlayer(candidate, room.settings)
    }
    const history = mergeQuestionHistory(action.history, room.questionHistory)
    room.deck = makeDeck(room.settings, history)
    room.ranking = []
    room.index = -1
    openRound(room, now)
  } else if (type === 'next' && room.phase === 'reveal') {
    if (action.round !== room.index) throw new Error('Cette manche est déjà terminée.')
    if (now < room.round.nextAt) throw new Error('Laisse quelques secondes aux joueurs pour lire les réponses.')
    resetReady(room)
    if (room.index + 1 === room.deck.length) room.phase = 'final'
    else openRound(room, now)
  } else if (type === 'rematch' && room.phase === 'final') {
    resetReady(room)
    room.phase = 'lobby'
    room.round = null
    room.index = -1
    room.deck = []
    room.ranking = []
    for (const candidate of room.players.values()) {
      if (!candidate.connected) room.players.delete(candidate.id)
      else resetPlayer(candidate, room.settings)
    }
  } else if ((type === 'answer' || type === 'joker') && room.phase === 'question') {
    if (action.round !== room.index) throw new Error('Cette question est déjà terminée.')
    const { question, entries } = room.round
    const entry = entries.get(id)
    if (entry.locked || now >= entry.deadline) throw new Error('Tes réponses sont closes.')
    if (type === 'answer') {
      const { choice, guessed } = action
      if (!Number.isInteger(choice) || choice < 0 || choice >= question.choices.length || entry.choices.includes(choice) || entry.eliminated.includes(choice)) {
        throw new Error('Cette réponse est indisponible.')
      }
      recordAnswer(entry, choice, now, question.answer)
      if (guessed === true) entry.guessed = true
    } else {
      const { joker } = action
      if (!jokers.some(({ id }) => id === joker) || !player.stock[joker] || entry.used[joker]) {
        throw new Error('Ce joker est indisponible.')
      }
      if (!jokerFitsQuestion(joker, question.choices.length)) throw new Error('Ce joker ne s’utilise pas sur un Vrai/Faux.')
      player.stock[joker] -= 1
      entry.used[joker] = true
      if (joker === 'half') {
        entry.eliminated = shuffle(question.choices.map((_, index) => index).filter((index) => index !== question.answer && !entry.choices.includes(index))).slice(0, 2)
      }
      if (joker === 'time') entry.deadline += 10000
    }
  } else {
    throw new Error('Cette action est indisponible à ce stade.')
  }
  room.touched = now
  tick(room, now)
}

function roundScore(entry, openedAt) {
  const points = entry.points
  const basePoints = points > 0 ? correctAnswerPoints : 0
  const speedPoints = entry.speedPoints ?? 0
  return {
    points, basePoints, speedPoints,
    streakPoints: points - basePoints - speedPoints,
    responseTime: typeof entry.answeredAt === 'number' ? Math.max(0, entry.answeredAt - openedAt) : null,
  }
}

export function view(room, id, now = Date.now()) {
  const { phase, round } = room
  const entry = round?.entries.get(id)
  const self = room.players.get(id)
  const revealed = phase === 'reveal' || phase === 'final'
  const votes = revealed ? tally(room) : null
  const gate = readyGate(room)
  const readiness = gate && readyPlayers(room, gate)
  const publicPlayer = ({ id, name, avatar, photo, photoPreview, nameColor, nameBackground, connected, bot }) => ({
    id, name, avatar, photo, hasPhotoPreview: Boolean(photoPreview), nameColor, nameBackground, connected, bot,
  })
  return {
    code: room.code, phase, local: room.local, hostId: room.hostId, selfId: id, groupHome: room.groupHome,
    now, settings: room.settings, index: room.index, questionCounts, blindCounts,
    ready: readiness && { key: gate.key, selected: readiness.isReady(id), count: readiness.count, total: readiness.active.length },
    personality: room.personality && personalityView(room, id),
    arcade: room.arcade && { frame: arcadeFrame(room, now) },
    players: [...room.players.values()].filter((player) => phase !== 'lobby' || player.connected).map(publicPlayer),
    stock: phase === 'lobby' ? room.settings.jokers : self.stock,
    question: round && {
      id: round.question.id,
      prompt: round.question.prompt,
      category: round.question.category,
      screen: round.question.screen,
      country: round.question.country,
      choices: round.question.choices,
      blind: revealed ? round.question.blind : undefined,
      explanation: revealed ? round.question.explanation : undefined,
      media: round.question.media?.stage === 'question' || revealed ? round.question.media : undefined,
      followUp: revealed ? round.question.followUp : undefined,
      source: revealed ? round.question.source : undefined,
    },
    answered: round ? [...round.entries.values()].filter((item) => item.choices.length && item.locked).length : 0,
    personal: entry && {
      start: round.openedAt, deadline: entry.deadline, choices: entry.choices, locked: entry.locked,
      used: entry.used, eliminated: entry.eliminated, poll: entry.used.poll ? pollFor(room, id) : null,
      guessed: entry.guessed,
      points: revealed ? entry.points : null,
      speedPoints: revealed ? entry.speedPoints ?? 0 : null,
    },
    result: revealed ? {
      answer: round.question.answer,
      percentages: distribution(votes.votes),
      voters: votes.voters,
      nextAt: round.nextAt ?? 0,
      responses: Object.fromEntries([...round.entries].map(([playerId, { choices }]) => [playerId, choices])),
      guessed: Object.fromEntries([...round.entries].map(([playerId, playerEntry]) => [playerId, playerEntry.guessed])),
      scores: Object.fromEntries([...round.entries].map(([playerId, playerEntry]) => [playerId, roundScore(playerEntry, round.openedAt)])),
    } : null,
    ranking: room.ranking.map((player, index) => {
      const previous = round.previous.indexOf(player.id)
      return {
        ...publicPlayer(player), place: index + 1, movement: previous < 0 ? null : previous - index,
        score: player.score, streak: player.streak, bestStreak: player.bestStreak, bestTime: player.bestTime, correctCount: player.correctCount,
      }
    }),
  }
}
