import { illustratedCategory, adultCategory, questions, themeOptions, blindGenreIds, adultCountryIds, adultFamousMinPopularity } from './questions.js'
import { actPersonality, getPersonalityTest, personalityView, tickPersonality } from './personality.js'
import { actArcade, arcadeFrame, arcadeLimit } from './arcade.js'
import { actRents, createRentsState, rentsView, tickRents } from './rents.js'
import { actBac, bacView, createBacState, tickBac } from './bac.js'
import { actBomb, bombView, createBombState, tickBomb } from './bomb.js'
import { actHangman, createHangmanState, hangmanView, tickHangman } from './hangman.js'
import { actFill, createFillState, fillView, tickFill } from './fill.js'
import { actLyrics, createLyricsState, lyricsView, tickLyrics } from './lyrics.js'
import { actGeo, createGeoState, geoView, tickGeo } from './geo.js'
import {
  createEmptySeenHistory,
  markQuestionsPlayed,
  mergeSeenHistories,
  resolveThemeKey,
  seededShuffle,
  selectQuestionsForTheme,
} from './questionSelector.js'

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

export const nameFonts = ['default', 'serif', 'mono']
export const nameDecorations = ['none', 'underline', 'boxed']
export const nameAnimations = ['none', 'shimmer', 'pulse']
export const nameBackdrops = ['none', 'solid', 'gradient', 'glass']
export const cardDesigns = ['none', 'gradient', 'glow', 'neon', 'gold', 'glass', 'rainbow', 'stripes', 'sunset', 'ocean', 'fire', 'dashed']
export const profileModes = ['quiz', 'blind', 'rent', 'geo', 'personality', 'arcade']
export const profileBadgePalette = ['⭐', '🔥', '👑', '🎯', '🚀', '💎', '🎵', '🏆', '🦊', '👾', '💫', '⚡', '🍀', '🎮', '🧠', '😎']

// Éléments de la bannière que l'on peut déplacer et redimensionner librement
// (type Figma) : la photo/avatar, le pseudo et les badges. Les positions sont
// exprimées en % de la bannière, « s » est l'échelle (0.4 à 3).
// (Conservé pour la compatibilité des profils existants ; la bannière affichée
// est désormais une disposition compacte automatique.)
export const bannerElements = ['photo', 'name', 'roleBadge', 'roleTitle', 'badges']
export const defaultBannerLayout = {
  photo: { x: 15, y: 50, s: 1 },
  name: { x: 44, y: 30, s: 1 },
  roleBadge: { x: 22, y: 52, s: 1 },
  roleTitle: { x: 46, y: 52, s: 1 },
  badges: { x: 44, y: 74, s: 1 },
}

const clampNumber = (value, min, max, fallback) => {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.round(number * 100) / 100))
}

const cleanBadge = (value) => typeof value === 'string'
  ? value.trim().slice(0, 16)
  : ''

// Normalise le style de bannière/pseudo d'un joueur (utilisé côté client ET côté serveur).
export function sanitizeNameStyle(input = {}) {
  const source = input && typeof input === 'object' ? input : {}
  const color = isCustomNameColor(source.nameColor)
    ? source.nameColor.toLowerCase()
    : nameColors.some(({ id }) => id === source.nameColor) ? source.nameColor : undefined
  const background = isCustomNameColor(source.nameBackground) ? source.nameBackground.toLowerCase() : undefined
  const background2 = isCustomNameColor(source.nameBackground2) ? source.nameBackground2.toLowerCase() : undefined
  const borderColor = isCustomNameColor(source.nameBorderColor) ? source.nameBorderColor.toLowerCase() : undefined
  const backdrop = nameBackdrops.includes(source.nameBackdrop)
    ? source.nameBackdrop
    : (background ? 'solid' : 'none')
  const style = {
    nameFont: nameFonts.includes(source.nameFont) ? source.nameFont : 'default',
    nameBold: source.nameBold === true,
    nameItalic: source.nameItalic === true,
    nameUppercase: source.nameUppercase === true,
    nameDecoration: nameDecorations.includes(source.nameDecoration) ? source.nameDecoration : 'none',
    nameAnimation: nameAnimations.includes(source.nameAnimation) ? source.nameAnimation : 'none',
    nameSize: clampNumber(source.nameSize, .8, 2, 1),
    nameSpacing: clampNumber(source.nameSpacing, -1, 4, 0),
    namePaddingX: clampNumber(source.namePaddingX, 0, 24, 6),
    namePaddingY: clampNumber(source.namePaddingY, 0, 16, 2),
    nameMarginX: clampNumber(source.nameMarginX, 0, 24, 0),
    nameMarginY: clampNumber(source.nameMarginY, 0, 24, 0),
    nameRadius: clampNumber(source.nameRadius, 0, 999, 999),
    nameBorderWidth: clampNumber(source.nameBorderWidth, 0, 4, 0),
    nameShadow: clampNumber(source.nameShadow, 0, 20, 0),
    nameBackdrop: backdrop,
    cardDesign: cardDesigns.includes(source.cardDesign) ? source.cardDesign : 'none',
    cardIntensity: clampNumber(source.cardIntensity, 0, 100, 100),
    cardBorderWidth: clampNumber(source.cardBorderWidth, 0, 4, 1),
    cardRadius: clampNumber(source.cardRadius, 0, 28, 12),
    showRoleBadge: source.showRoleBadge !== false,
    showRoleTitle: source.showRoleTitle !== false,
    showRankMedal: source.showRankMedal !== false,
    showLeaderTag: source.showLeaderTag !== false,
    showCurrentTag: source.showCurrentTag !== false,
    showModeBadges: source.showModeBadges !== false,
  }
  if (color !== undefined) style.nameColor = color
  if (background !== undefined) style.nameBackground = background
  if (background2 !== undefined) style.nameBackground2 = background2
  if (borderColor !== undefined) style.nameBorderColor = borderColor
  if (isCustomNameColor(source.cardColor)) style.cardColor = source.cardColor.toLowerCase()
  if (isCustomNameColor(source.cardSecondary)) style.cardSecondary = source.cardSecondary.toLowerCase()
  if (Array.isArray(source.badges)) {
    style.badges = source.badges.map(cleanBadge).filter(Boolean).slice(0, 4)
  }
  if (Array.isArray(source.roles)) {
    style.roles = [...new Set(source.roles.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim().slice(0, 24)))].slice(0, 8)
  }
  if (typeof source.donorMessage === 'string' && source.donorMessage.trim()) {
    style.donorMessage = source.donorMessage.trim().slice(0, 80)
  }
  if (typeof source.donorLink === 'string') {
    const donorLink = source.donorLink.trim().slice(0, 240)
    if (/^https?:\/\//i.test(donorLink)) style.donorLink = donorLink
  }
  if (Array.isArray(source.modeBadges)) {
    style.modeBadges = [...new Set(source.modeBadges.filter((mode) => profileModes.includes(mode)))].slice(0, profileModes.length)
  }
  if (isAvatarPhoto(source.photoPreview, maxAvatarPreviewLength)) style.photoPreview = source.photoPreview
  style.photoMode = source.photoMode === 'side' ? 'side' : 'full'
  style.layout = sanitizeLayout(source.layout)
  const layoutPhotoFallback = style.layout?.photo?.s === 2 ? style.layout.photo : null
  style.photoY = source.photoY != null && Number.isFinite(Number(source.photoY))
    ? clampNumber(source.photoY, 0, 100, 24)
    : clampNumber(layoutPhotoFallback?.y, 0, 100, 24)
  style.photoListY = source.photoListY != null && Number.isFinite(Number(source.photoListY))
    ? clampNumber(source.photoListY, 0, 100, 24)
    : clampNumber(layoutPhotoFallback?.x, 0, 100, 24)
  return style
}

// Nettoie la disposition libre de la bannière (positions en %, échelle bornée).
export function sanitizeLayout(layout) {
  const out = {}
  for (const key of bannerElements) {
    const item = layout && typeof layout === 'object' ? layout[key] : null
    const def = defaultBannerLayout[key]
    out[key] = {
      x: clampNumber(item?.x, 0, 100, def.x),
      y: clampNumber(item?.y, 0, 100, def.y),
      s: clampNumber(item?.s, 0.4, 3, def.s),
    }
  }
  return out
}

export const maxAvatarPhotoLength = 4096
export const maxAvatarPreviewLength = 96 * 1024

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
export const blindDecades = [
  { id: 'all', name: 'Toutes les années' },
  { id: 'pre80', name: 'Avant 1980' },
  { id: '80s', name: 'Années 80' },
  { id: '90s', name: 'Années 90' },
  { id: '00s', name: 'Années 2000' },
  { id: '10s', name: 'Années 2010' },
  { id: '20s', name: 'Années 2020' },
]
export function decadeOf(year) {
  if (!year) return null
  if (year < 1980) return 'pre80'
  if (year < 1990) return '80s'
  if (year < 2000) return '90s'
  if (year < 2010) return '00s'
  if (year < 2020) return '10s'
  return '20s'
}
export const maxSpeedBonus = 400
export const revealDuration = 5000
const correctAnswerPoints = 600
const typedAnswerBonus = 200
export const defaultSettings = {
  themes: [],
  blindGenres: [],
  adultCountries: [],
  adultFamousOnly: false,
  adultPornhubTop: false,
  adultRecent: false,
  blindClip: false,
  blindClipSeconds: 2,
  blindMidStart: false,
  blindDecade: 'all',
  logosHardcore: true,
  total: 5,
  duration: 15,
  speedBonus: true,
  typedAnswer: false,
  jokers: Object.fromEntries(jokers.map(({ id }) => [id, 1])),
}

export function jokerFitsQuestion(joker, choiceCount) {
  return choiceCount !== 2 || (joker !== 'half' && joker !== 'double')
}

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const roomCodeLength = 3
// Code secret (easter egg) : rejoint le groupe des créateurs.
export const creatorsCode = '768'
const botNames = ['Pixel', 'Mochi', 'Glitch']
const botSkill = [0.74, 0.55, 0.4]
const questionIds = new Set(questions.map(({ id }) => id))

export function mergeQuestionHistory(history, recent) {
  return mergeSeenHistories(history, recent)
}

export function makeCode() {
  return Array.from(crypto.getRandomValues(new Uint16Array(roomCodeLength)), (value) => letters[value % letters.length]).join('')
}

export function normalizeRoomCode(value) {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : ''
  if (code === creatorsCode) return code
  return /^[A-Z]{3}$|^[A-Z0-9]{6}$/.test(code) ? code : ''
}

// Normalise une réponse libre pour la comparaison : minuscules, sans accents,
// sans ponctuation ni articles de tête. Les fautes de frappe sont ensuite tolérées.
export function normalizeAnswer(value) {
  const raw = String(value ?? '').trim()
  let normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, ' ')
    .replace(/&/g, ' et ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^(le|la|les|l|un|une|du|des|the|a|an)\s+/, '')
  if (!normalized) normalized = raw.toLowerCase()
  return normalized.split(' ').map((token) => ANSWER_SYNONYMS[token] ?? token).join(' ')
}

// Mots de remplissage ignorés pour comparer l'essentiel de la réponse :
// « Les années 1980 » et « 1980 » désignent la même réponse.
const ANSWER_FILLERS = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'the', 'a', 'an', 'of', 'in', 'et', 'and', 'annees', 'annee', 'ans', 'dans', 'en', 'sur'])

// Synonymes admis : pour les Vrai/Faux, « oui » vaut « vrai » et « non » vaut « faux ».
const ANSWER_SYNONYMS = { oui: 'vrai', non: 'faux', yes: 'vrai', no: 'faux', true: 'vrai', false: 'faux' }

function stripFillers(normalized) {
  return normalized.split(' ').filter((token) => token && !ANSWER_FILLERS.has(token)).join(' ')
}

// Distance de Damerau-Levenshtein : compte une insertion, une suppression, une
// substitution ou l'inversion de deux lettres voisines comme une seule faute.
function editDistance(a, b) {
  if (a === b) return 0
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  const d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
  for (let i = 0; i <= m; i++) d[i][0] = i
  for (let j = 0; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + cost)
      }
    }
  }
  return d[m][n]
}

// Compare une réponse tapée à la bonne réponse en tolérant les fautes de frappe :
// une lettre de trop, une lettre manquante ou deux lettres inversées, dans la
// limite d'environ un quart de la longueur du mot. Les mots de remplissage sont
// ignorés, pour que « 1980 » compte comme « Les années 1980 ».
export function fuzzyAnswer(candidate, answer) {
  const a = normalizeAnswer(candidate)
  const b = normalizeAnswer(answer)
  if (!a || !b) return false
  if (a === b) return true
  // Les nombres doivent correspondre exactement : « 10 000 » ≠ « 100 000 »,
  // « 1984 » ≠ « 1985 », « 5 secondes » ≠ « 19 secondes ». Mais si tous les
  // nombres correspondent, on valide même si le séparateur diffère (« 1920x1080 »
  // vaut « 1920 × 1080 »).
  const aDigits = digitSignature(a)
  const bDigits = digitSignature(b)
  if (aDigits !== bDigits) return false
  if (bDigits) return true
  const aCore = stripFillers(a)
  const bCore = stripFillers(b)
  if (aCore && bCore && aCore === bCore) return true
  if (withinTolerance(a, b)) return true
  return aCore && bCore ? withinTolerance(aCore, bCore) : false
}

function digitSignature(value) {
  return (value.match(/\d+/g) ?? []).join('')
}

function withinTolerance(a, b) {
  const length = Math.max(a.length, b.length)
  const distance = editDistance(a, b)
  if (length <= 4) return distance === 0
  if (length <= 6) return distance <= 1
  if (distance <= 1) return true
  return length >= 12 && distance <= 2 && distance / length <= 0.15
}

function correctAnswerText(question) {
  return question.choices[question.answer]
}

function wrongAnswerText(question) {
  const wrong = question.choices.map((_, index) => index).filter((index) => index !== question.answer)
  return question.choices[wrong[Math.floor(Math.random() * wrong.length)]]
}

function shuffle(items) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function questionPool(themes, blindGenres = [], adultCountries = [], adultFamousOnly = false, blindDecade = 'all', adultPornhubTop = false, adultRecent = false) {
  if (blindGenres.length) {
    const decade = blindDecades.some(({ id }) => id === blindDecade) ? blindDecade : 'all'
    return questions.filter((question) =>
      question.blind && blindGenres.includes(question.category) && (decade === 'all' || decadeOf(question.year) === decade),
    )
  }
  if (themes.includes(illustratedCategory.id)) {
    // Le thème Illustré regroupe toutes les questions du fichier illustrer.js
    // (identifiants « catégorie-web-n ») : leur image s'affiche depuis le média
    // ou se résout automatiquement depuis le lien source au moment de la question.
    return questions.filter(({ category, illustrated }) => category !== adultCategory.id && illustrated)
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
  if (adultPornhubTop) {
    // Ne garder que les personnalités présentes dans le classement Top Pornhub, triées par rang.
    selected = selected.filter((question) => question.category !== adultCategory.id || question.pornhubRank != null)
    if (selected.length && selected.every((question) => question.category === adultCategory.id)) {
      selected = [...selected].sort((a, b) => (a.pornhubRank ?? Infinity) - (b.pornhubRank ?? Infinity))
    }
  }
  if (adultRecent) {
    // Catégorie « Récente » : uniquement les performers du classement, triées par rang.
    selected = selected.filter((question) => question.category !== adultCategory.id || question.recentRank != null)
    if (selected.length && selected.every((question) => question.category === adultCategory.id)) {
      selected = [...selected].sort((a, b) => (a.recentRank ?? Infinity) - (b.recentRank ?? Infinity))
    }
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
  const adultPornhubTop = typeof input?.adultPornhubTop === 'boolean' ? input.adultPornhubTop : defaultSettings.adultPornhubTop
  const adultRecent = typeof input?.adultRecent === 'boolean' ? input.adultRecent : defaultSettings.adultRecent
  const blindDecade = blindDecades.some(({ id }) => id === input?.blindDecade) ? input.blindDecade : defaultSettings.blindDecade
  const themes = blindGenres.length
    ? []
    : requestedThemes.includes(illustratedCategory.id)
      ? [illustratedCategory.id]
      : themeOptions.filter(({ id }) => requestedThemes.includes(id)).map(({ id }) => id)
  const max = questionPool(themes, blindGenres, adultCountries, adultFamousOnly, blindDecade, adultPornhubTop, adultRecent).length
  const requested = counts.includes(input?.total) ? input.total : defaultSettings.total
  return {
    themes,
    blindGenres,
    adultCountries,
    adultFamousOnly,
    adultPornhubTop,
    adultRecent,
    blindClip: typeof input?.blindClip === 'boolean' ? input.blindClip : defaultSettings.blindClip,
    blindClipSeconds: blindClipDurations.includes(input?.blindClipSeconds) ? input.blindClipSeconds : defaultSettings.blindClipSeconds,
    blindMidStart: typeof input?.blindMidStart === 'boolean' ? input.blindMidStart : defaultSettings.blindMidStart,
    blindDecade,
    logosHardcore: typeof input?.logosHardcore === 'boolean' ? input.logosHardcore : defaultSettings.logosHardcore,
    total: counts.filter((count) => count <= max && count <= requested).at(-1) ?? 5,
    duration: durations.includes(input?.duration) ? input.duration : defaultSettings.duration,
    speedBonus: typeof input?.speedBonus === 'boolean' ? input.speedBonus : defaultSettings.speedBonus,
    typedAnswer: typeof input?.typedAnswer === 'boolean' ? input.typedAnswer : defaultSettings.typedAnswer,
    jokers: Object.fromEntries(jokers.map(({ id }) => {
      const value = input?.jokers?.[id]
      return [id, Number.isInteger(value) && value >= 0 && value <= 3 ? value : defaultSettings.jokers[id]]
    })),
  }
}

function resetPlayer(player, settings) {
  Object.assign(player, {
    score: 0, streak: 0, bestStreak: 0, correctCount: 0, bestTime: null, stock: { ...settings.jokers },
    wrongCount: 0, timedOut: 0, responseTimeTotal: 0, timedCorrect: 0,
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
    ...sanitizeNameStyle(profile),
  }
  if (player.photo && isAvatarPhoto(profile.photoPreview, maxAvatarPreviewLength)) player.photoPreview = profile.photoPreview
  resetPlayer(player, room.settings)
  room.players.set(id, player)
  room.hostId ??= id
  return player
}

export function createRoom(profile, { local = false, code = makeCode(), now = Date.now(), settings, personalityTest, arcade = false, rentGuess = false, rentTotal, rentDuration, rentMarket, rentBattle = false, geoGuess = false, geoTotal, geoDuration, geoMap, geoAllowSearch = false, bacGuess = false, bacRounds, bacDuration, bacBlitz = false, bombGuess = false, bombMode, bombLives, bombDuration, fillGuess = false, fillRounds, fillDuration, lyricsGuess = false, lyricsRounds, lyricsDuration, hangmanGuess = false, hangmanRounds, hangmanRevealEvery, hangmanCategory, groupHome = false } = {}) {
  if (personalityTest !== undefined && !getPersonalityTest(personalityTest)) throw new Error('Ce questionnaire est indisponible.')
  if (arcade && (local || personalityTest)) throw new Error('L’arène se joue dans son propre salon en ligne.')
  if ([arcade, personalityTest !== undefined, rentGuess, geoGuess, bacGuess, bombGuess, fillGuess, lyricsGuess, hangmanGuess].filter(Boolean).length > 1) throw new Error('Choisis un seul jeu.')
  const room = {
    code, local, players: new Map(), hostId: null, phase: 'lobby', settings: settings ? settingsFrom(settings) : settingsFrom(defaultSettings),
    deck: [], questionHistory: createEmptySeenHistory(), round: null, index: -1, ranking: [], touched: now, groupHome: !local && groupHome,
    open: true,
  }
  if (personalityTest) room.personality = { testId: personalityTest, answers: {}, run: 0 }
  if (arcade) room.arcade = {}
  if (rentGuess) room.rents = createRentsState({ total: rentTotal, duration: rentDuration, market: rentMarket, battle: rentBattle })
  if (geoGuess) room.geo = createGeoState({ total: geoTotal, duration: geoDuration, map: geoMap, allowSearch: geoAllowSearch })
  if (bacGuess) room.bac = createBacState({ rounds: bacRounds, duration: bacDuration, blitz: bacBlitz })
  if (bombGuess) room.bomb = createBombState({ mode: bombMode, lives: bombLives, duration: bombDuration })
  if (fillGuess) room.fill = createFillState({ rounds: fillRounds, duration: fillDuration })
  if (lyricsGuess) room.lyrics = createLyricsState({ rounds: lyricsRounds, duration: lyricsDuration })
  if (hangmanGuess) room.hangman = createHangmanState({ rounds: hangmanRounds, revealEvery: hangmanRevealEvery, category: hangmanCategory })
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

// À la fin d'une partie, le rôle d'hôte passe au joueur humain suivant,
// pour que chacun choisisse le thème à son tour.
function rotateHost(room) {
  if (room.local) return
  const humans = [...room.players.values()].filter((player) => !player.bot && player.connected)
  if (humans.length < 2) return
  const index = humans.findIndex((player) => player.id === room.hostId)
  const next = humans[(index + 1) % humans.length]
  if (next?.id) room.hostId = next.id
}

// Une partie se termine : l'hôte passe au joueur humain suivant, pour que
// chacun choisisse le thème du prochain jeu (tous modes confondus).
const finalPhaseSet = new Set(['final', 'rents-final', 'geo-final', 'bac-final', 'bomb-final', 'fill-final', 'lyrics-final', 'hangman-final', 'personality-final', 'arcade-final'])
function rotateHostAtFinal(room, phaseBefore) {
  if (room.local) return
  if (finalPhaseSet.has(room.phase) && !finalPhaseSet.has(phaseBefore)) rotateHost(room)
}

function rank(room) {
  const useSpeed = room.settings.speedBonus !== false
  return [...room.players.values()].sort((a, b) =>
    b.score - a.score || b.correctCount - a.correctCount ||
    (useSpeed ? (a.bestTime ?? Infinity) - (b.bestTime ?? Infinity) : 0) || a.name.localeCompare(b.name, 'fr'),
  )
}

const blindPromptText = 'Trouve le titre de cette musique !'
const formatBlindChoice = (track) => `${track.blind.artist} — ${track.blind.title}`

function buildBlindChoices(question, pool, rng = Math.random) {
  const correct = formatBlindChoice(question)
  const seen = new Set([correct.trim().toLowerCase()])
  const genre = question.blind?.genre
  const poolIds = new Set(pool.map((track) => track.id))
  const sameGenreInPool = seededShuffle(pool.filter((track) => track.id !== question.id && track.blind?.genre === genre), rng)
  const sameGenreExtra = seededShuffle(questions.filter((track) => track.id !== question.id && !poolIds.has(track.id) && track.blind?.genre === genre), rng)
  const otherGenres = seededShuffle(pool.filter((track) => track.id !== question.id && track.blind && track.blind.genre !== genre), rng)
  const distractors = []
  for (const track of [...sameGenreInPool, ...sameGenreExtra, ...otherGenres]) {
    const label = formatBlindChoice(track)
    const key = label.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    distractors.push(label)
    if (distractors.length === 3) break
  }
  const choices = seededShuffle([correct, ...distractors], rng)
  return { prompt: blindPromptText, choices, answer: choices.indexOf(correct) }
}

function makeDeck(settings, history, now = Date.now()) {
  const pool = questionPool(settings.themes, settings.blindGenres, settings.adultCountries, settings.adultFamousOnly, settings.blindDecade, settings.adultPornhubTop, settings.adultRecent)
  const themeKey = resolveThemeKey(settings)
  const { selected, rng, nextHistory } = selectQuestionsForTheme({
    pool,
    themeId: themeKey,
    count: settings.total,
    history,
    now,
  })
  const freshLimit = selected.length
  const categoryIds = [...new Set(selected.map((question) => question.category))]
  const groups = seededShuffle(categoryIds.map((id) => seededShuffle(selected.filter((question) => question.category === id), rng)), rng)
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
    for (const group of seededShuffle(groups.filter((group) => group.length), rng)) ordered.push(group.pop())
  }
  const deck = ordered.slice(0, settings.total)
  if (binary && freshLimit > mediaCount) {
    const position = mediaCount + Math.floor(rng() * (freshLimit - mediaCount))
    ;[deck[mediaCount], deck[position]] = [deck[position], deck[mediaCount]]
  }
  // Évite de revoir un même leurre plusieurs fois dans la partie : chaque texte de
  // choix (bonne réponse ou leurre) n'apparaît qu'une seule fois dans le deck.
  const used = new Set()
  const answerPool = seededShuffle(pool.filter((question) => !question.blind && !isBinary(question)).map((question) => question.choices[question.answer]), rng)
  const built = deck.map((question) => {
    if (question.blind) {
      const clipRatio = Math.round((0.15 + rng() * 0.7) * 1000) / 1000
      return {
        ...question,
        media: { ...question.media, clipRatio },
        ...buildBlindChoices(question, pool, rng),
      }
    }
    if (isBinary(question)) return { ...question }
    // L'Intrus : les quatre éléments (et leurs images) restent exactement ceux
    // de la série, mais leur ordre est mélangé — l'intrus n'est jamais toujours
    // au même endroit.
    if (question.intrus) {
      const indexes = seededShuffle(question.choices.map((_, index) => index), rng)
      return {
        ...question,
        choices: indexes.map((index) => question.choices[index]),
        images: question.images ? indexes.map((index) => question.images[index]) : question.images,
        answer: indexes.indexOf(question.answer),
      }
    }
    const correct = question.choices[question.answer]
    const chosen = [correct]
    for (const distractor of question.choices.filter((_, index) => index !== question.answer)) {
      if (!used.has(distractor)) {
        chosen.push(distractor)
      } else {
        const replacement = answerPool.find((candidate) => candidate !== correct && !used.has(candidate))
        chosen.push(replacement ?? distractor)
      }
    }
    for (const text of chosen) used.add(text)
    const indexes = seededShuffle(chosen.map((_, index) => index), rng)
    return { ...question, choices: indexes.map((index) => chosen[index]), answer: indexes.indexOf(0) }
  })
  return { deck: built, nextHistory }
}

function openRound(room, now) {
  room.index += 1
  const question = room.deck[room.index]
  room.questionHistory = markQuestionsPlayed(room.questionHistory, [question], resolveThemeKey(room.settings), now)
  const duration = room.settings.duration * 1000
  const typedMode = room.settings.typedAnswer
  const entries = new Map()
  for (const player of room.players.values()) {
    const entry = { deadline: now + duration, choices: [], locked: false, used: {}, eliminated: [], points: 0, guessed: false, text: undefined, typed: false, typedCorrect: false, override: undefined }
    if (player.bot) {
      const skill = botSkill[Number(player.id.at(-1))]
      entry.botAt = now + Math.round(duration * (0.16 + Math.random() * 0.42))
      entry.botCorrect = Math.random() < skill
      if (typedMode) {
        entry.botTyped = true
      } else {
        entry.botChoice = entry.botCorrect ? question.answer : shuffle(question.choices.map((_, index) => index).filter((index) => index !== question.answer))[0]
      }
    }
    entries.set(player.id, entry)
  }
  // État des joueurs avant cette manche, pour pouvoir re-calculer le score
  // si l'hôte corrige une réponse à la main pendant la correction.
  const before = new Map()
  for (const player of room.players.values()) {
    before.set(player.id, { score: player.score, streak: player.streak, correctCount: player.correctCount, bestStreak: player.bestStreak, bestTime: player.bestTime, wrongCount: player.wrongCount, timedOut: player.timedOut, responseTimeTotal: player.responseTimeTotal, timedCorrect: player.timedCorrect })
  }
  const simulation = shuffle(question.choices.length === 2 ? [38, 62] : [13, 18, 25, 44])
  if (Math.random() < 0.52) {
    const favorite = simulation.indexOf(Math.max(...simulation))
    ;[simulation[favorite], simulation[question.answer]] = [simulation[question.answer], simulation[favorite]]
  }
  room.round = {
    question, openedAt: now, entries, previous: room.ranking.map(({ id }) => id),
    simulation, before,
  }
  room.phase = 'question'
}

function recordAnswer(entry, choice, now, answer) {
  entry.choices.push(choice)
  if (entry.used.double && choice !== answer && entry.choices.length === 1) return
  entry.locked = true
  entry.answeredAt = now
}

function lockBot(entry, question) {
  if (entry.botTyped) {
    entry.text = entry.botCorrect ? correctAnswerText(question) : wrongAnswerText(question)
    entry.typed = true
    entry.typedCorrect = entry.botCorrect
    entry.locked = true
    entry.answeredAt = entry.botAt
  } else {
    recordAnswer(entry, entry.botChoice, entry.botAt, question.answer)
  }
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

function entryCorrect(entry, question) {
  return entry.typed ? entry.typedCorrect : entry.choices.includes(question.answer)
}

// Verdict final : la correction manuelle de l'hôte prime sur le verdict automatique.
function finalCorrect(entry, question) {
  return entry.override !== undefined ? entry.override : entryCorrect(entry, question)
}

// (Re)calcule les scores de la manche à partir de l'état d'avant la manche,
// pour pouvoir appliquer les corrections manuelles de l'hôte sans double comptage.
function scoreRound(room) {
  const { question, entries, openedAt, before } = room.round
  for (const player of room.players.values()) {
    const state = before.get(player.id)
    if (state) Object.assign(player, state)
  }
  for (const [id, entry] of entries) {
    const player = room.players.get(id)
    entry.points = 0
    entry.speedPoints = 0
    entry.typedPoints = 0
    const correct = finalCorrect(entry, question)
    if (!correct) {
      player.streak = 0
      if (entry.choices.length || entry.typed || typeof entry.text === 'string') player.wrongCount += 1
      else player.timedOut += 1
      continue
    }
    const elapsed = Math.max(0, entry.answeredAt - openedAt)
    const speed = room.settings.speedBonus === false ? 0 : Math.max(0, 1 - elapsed / (room.settings.duration * 1000))
    player.streak += 1
    player.correctCount += 1
    player.bestStreak = Math.max(player.bestStreak, player.streak)
    player.bestTime = Math.min(player.bestTime ?? Infinity, elapsed)
    player.responseTimeTotal += elapsed
    player.timedCorrect += 1
    entry.speedPoints = Math.round(speed * maxSpeedBonus)
    entry.typedPoints = entry.typed ? typedAnswerBonus : 0
    entry.points = correctAnswerPoints + entry.speedPoints + Math.min(5, player.streak - 1) * 75 + entry.typedPoints
    player.score += entry.points
  }
  room.ranking = rank(room)
}

function finishRound(room, now) {
  scoreRound(room)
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
  if (room.phase === 'rents-reveal' && room.rents) {
    const { index, run } = room.rents
    return { key: `rents/${version}/${run}/${index}`, action: { type: 'next', round: index }, minimum: 1 }
  }
  if (room.phase === 'bac-reveal' && room.bac) {
    const { index, run } = room.bac
    return { key: `bac/${version}/${run}/${index}`, action: { type: 'next', round: index }, minimum: 1 }
  }
  if (room.phase === 'geo-reveal' && room.geo) {
    const { index, run } = room.geo
    return { key: `geo/${version}/${run}/${index}`, action: { type: 'next', round: index }, minimum: 1 }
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
  const isReady = (id) => votes[id] === true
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
  if (room.rents) return tickRents(room, now)
  if (room.geo) return tickGeo(room, now)
  if (room.bac) return tickBac(room, now)
  if (room.bomb) return tickBomb(room, now)
  if (room.fill) return tickFill(room, now)
  if (room.lyrics) return tickLyrics(room, now)
  if (room.hangman) return tickHangman(room, now)
  if (room.phase === 'personality') return tickPersonality(room)
  if (room.phase !== 'question') return false
  const { entries, question } = room.round
  let changed = false
  for (const entry of entries.values()) {
    if (!entry.locked && entry.botAt != null && now >= entry.botAt) {
      lockBot(entry, question)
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
      if (!entry.locked && entry.botAt != null) lockBot(entry, question)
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
  const phaseBefore = room.phase
  if (type === 'ready') {
    const gate = readyGate(room)
    if (!gate || action.key !== gate.key || typeof action.ready !== 'boolean') throw new Error('Cette étape est déjà terminée.')
    if (room.readiness?.key !== gate.key) room.readiness = { key: gate.key, votes: {} }
    room.readiness.votes[id] = action.ready
    if (action.ready && gate.action.type === 'start' && id === room.hostId) {
      room.readiness.history = mergeQuestionHistory(room.readiness.history, action.history)
    } else if (action.ready && gate.action.type === 'start') {
      // En multijoueur, on fusionne l'historique de chaque joueur qui clique Prêt
      // pour éviter toute question vue récemment par l'un des participants.
      room.readiness.history = mergeQuestionHistory(room.readiness.history, action.history)
    }
    room.touched = now
    tickReady(room, now)
    return
  }
  if (['settings', 'start', 'next', 'rematch', 'finish-personality', 'group-home', 'prepare', 'rename-player', 'override', 'bac-override', 'kick', 'set-open'].includes(type) && id !== room.hostId) {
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
  if (type === 'set-open' && room.phase === 'lobby') {
    room.open = action.open === true
    room.touched = now
    return
  }
  if (type === 'kick' && room.phase === 'lobby') {
    const target = room.players.get(action.playerId)
    if (!target || target.id === room.hostId || target.bot) throw new Error('Ce joueur ne peut pas être exclu.')
    removePlayer(room, target.id)
    resetReady(room)
    room.touched = now
    return
  }
  if (type === 'group-home' && !room.local) {
    resetReady(room)
    Object.assign(room, { phase: 'lobby', groupHome: true, round: null, index: -1, deck: [], ranking: [], touched: now })
    room.personality = undefined
    room.arcade = undefined
    room.rents = undefined
    room.geo = undefined
    room.bac = undefined
    room.bomb = undefined
    room.fill = undefined
    room.lyrics = undefined
    room.hangman = undefined
    return
  }
  if (type === 'prepare' && (room.groupHome || (room.phase === 'lobby' && id === room.hostId))) {
    const { personalityTest, arcade, rentGuess, geoGuess, bacGuess, bombGuess, fillGuess, lyricsGuess, hangmanGuess, theme, themes, history, rentTotal, rentDuration, rentMarket, rentBattle, geoTotal, geoDuration, geoMap, geoAllowSearch, bacRounds, bacDuration, bacBlitz, bombMode, bombLives, bombDuration, fillRounds, fillDuration, lyricsRounds, lyricsDuration, hangmanRounds, hangmanRevealEvery, hangmanCategory, blindGenres, total, duration, speedBonus, typedAnswer, logosHardcore, blindClip, blindClipSeconds, blindMidStart, blindDecade } = action
    if (personalityTest !== undefined && !getPersonalityTest(personalityTest)) throw new Error('Ce questionnaire est indisponible.')
    if ([arcade === true, personalityTest !== undefined, rentGuess === true, geoGuess === true, bacGuess === true, bombGuess === true, fillGuess === true, lyricsGuess === true, hangmanGuess === true].filter(Boolean).length > 1) throw new Error('Choisis un seul jeu.')
    if (arcade === true && room.players.size > arcadeLimit) throw new Error('L’arcade accueille trois joueurs maximum.')
    resetReady(room)
    room.personality = personalityTest ? { testId: personalityTest, answers: {}, run: 0 } : undefined
    room.arcade = arcade === true ? {} : undefined
    room.rents = rentGuess === true ? createRentsState({ total: rentTotal, duration: rentDuration, market: rentMarket, battle: rentBattle }) : undefined
    room.geo = geoGuess === true ? createGeoState({ total: geoTotal, duration: geoDuration, map: geoMap, allowSearch: geoAllowSearch }) : undefined
    room.bac = bacGuess === true ? createBacState({ rounds: bacRounds, duration: bacDuration, blitz: bacBlitz }) : undefined
    room.bomb = bombGuess === true ? createBombState({ mode: bombMode, lives: bombLives, duration: bombDuration }) : undefined
    room.fill = fillGuess === true ? createFillState({ rounds: fillRounds, duration: fillDuration }) : undefined
    room.lyrics = lyricsGuess === true ? createLyricsState({ rounds: lyricsRounds, duration: lyricsDuration }) : undefined
    room.hangman = hangmanGuess === true ? createHangmanState({ rounds: hangmanRounds, revealEvery: hangmanRevealEvery, category: hangmanCategory }) : undefined
    if (!room.personality && !room.arcade && !room.rents && !room.geo && !room.bac && !room.bomb && !room.fill && !room.lyrics && !room.hangman) {
      room.questionHistory = mergeQuestionHistory(history, room.questionHistory)
      if (Array.isArray(blindGenres) && blindGenres.length) {
        room.settings = settingsFrom({
          ...room.settings, themes: [], blindGenres, total, duration,
          blindClip, blindClipSeconds, blindMidStart, blindDecade, speedBonus: true,
        })
      } else if (theme !== undefined || Array.isArray(themes)) {
        room.settings = settingsFrom({
          ...room.settings,
          themes: Array.isArray(themes) ? themes : theme ? [theme] : [],
          blindGenres: [],
          ...(total !== undefined ? { total } : {}),
          ...(duration !== undefined ? { duration } : {}),
          ...(speedBonus !== undefined ? { speedBonus } : {}),
          ...(typedAnswer !== undefined ? { typedAnswer } : {}),
          ...(logosHardcore !== undefined ? { logosHardcore } : {}),
        })
      }
    }
    room.groupHome = false
    room.touched = now
    return
  }
  if (room.groupHome) throw new Error('Choisis un jeu avant de lancer la partie.')
  if (action.history) room.questionHistory = mergeQuestionHistory(action.history, room.questionHistory)
  if (room.personality) {
    actPersonality(room, id, action)
    if (type === 'start' || type === 'rematch' || type === 'next') resetReady(room)
    rotateHostAtFinal(room, phaseBefore)
    room.touched = now
    return
  }
  if (room.arcade) {
    actArcade(room, action, now)
    if (type === 'start' || type === 'rematch') resetReady(room)
    rotateHostAtFinal(room, phaseBefore)
    room.touched = now
    return
  }
  if (room.rents) {
    actRents(room, id, action, now)
    if (type === 'start' || type === 'rematch' || type === 'next') resetReady(room)
    rotateHostAtFinal(room, phaseBefore)
    room.touched = now
    return
  }
  if (room.geo) {
    actGeo(room, id, action, now)
    if (type === 'start' || type === 'rematch' || type === 'next') resetReady(room)
    rotateHostAtFinal(room, phaseBefore)
    room.touched = now
    return
  }
  if (room.bac) {
    actBac(room, id, action, now)
    if (type === 'start' || type === 'rematch' || type === 'next') resetReady(room)
    rotateHostAtFinal(room, phaseBefore)
    room.touched = now
    return
  }
  if (room.bomb) {
    actBomb(room, id, action, now)
    if (type === 'start' || type === 'rematch' || type === 'next') resetReady(room)
    rotateHostAtFinal(room, phaseBefore)
    room.touched = now
    return
  }
  if (room.fill) {
    actFill(room, id, action, now)
    if (type === 'start' || type === 'rematch' || type === 'next') resetReady(room)
    rotateHostAtFinal(room, phaseBefore)
    room.touched = now
    return
  }
  if (room.lyrics) {
    actLyrics(room, id, action, now)
    if (type === 'start' || type === 'rematch' || type === 'next') resetReady(room)
    rotateHostAtFinal(room, phaseBefore)
    room.touched = now
    return
  }
  if (room.hangman) {
    actHangman(room, id, action, now)
    if (type === 'start' || type === 'rematch' || type === 'next') resetReady(room)
    rotateHostAtFinal(room, phaseBefore)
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
    const { deck, nextHistory } = makeDeck(room.settings, history, now)
    room.questionHistory = nextHistory
    room.deck = deck
    room.ranking = []
    room.index = -1
    openRound(room, now)
  } else if (type === 'next' && room.phase === 'reveal') {
    if (action.round !== room.index) throw new Error('Cette manche est déjà terminée.')
    if (now < room.round.nextAt) throw new Error('Laisse quelques secondes aux joueurs pour lire les réponses.')
    resetReady(room)
    if (room.index + 1 === room.deck.length) { room.phase = 'final'; rotateHost(room) }
    else openRound(room, now)
  } else if (type === 'admin-jump' && room.local && (room.phase === 'question' || room.phase === 'reveal')) {
    const pool = questionPool(room.settings.themes, room.settings.blindGenres, room.settings.adultCountries, room.settings.adultFamousOnly, room.settings.blindDecade, room.settings.adultPornhubTop, room.settings.adultRecent)
    const target = action.questionId ? pool.find((q) => q.id === action.questionId) : null
    if (target) {
      const idx = Math.max(0, room.index)
      room.deck[idx] = target.blind ? { ...target, ...buildBlindChoices(target, pool) } : target
      room.index = idx - 1
      openRound(room, now)
    } else {
      if (room.index + 1 >= room.deck.length) room.index = -1
      openRound(room, now)
    }
  } else if (type === 'override' && room.phase === 'reveal') {
    if (action.round !== room.index) throw new Error('Cette manche est déjà terminée.')
    const entry = room.round.entries.get(action.playerId)
    if (!entry) throw new Error('Ce joueur n’a pas de réponse à corriger.')
    const value = action.correct === true ? true : action.correct === false ? false : undefined
    entry.override = value
    scoreRound(room)
    room.touched = now
  } else if (type === 'blind-control' && room.phase === 'reveal') {
    if (!room.local && id !== room.hostId) throw new Error('Seul l’hôte peut contrôler la musique.')
    if (room.round?.question?.media?.type !== 'blind-audio') throw new Error('Aucune musique en cours.')
    const command = ['play', 'pause', 'seek', 'delta'].includes(action.command) ? action.command : null
    if (!command) throw new Error('Commande audio invalide.')
    room.round.blindControl = {
      seq: (room.round.blindControl?.seq ?? 0) + 1,
      command,
      time: Number.isFinite(Number(action.time)) ? Math.max(0, Number(action.time)) : undefined,
      delta: Number.isFinite(Number(action.delta)) ? Number(action.delta) : undefined,
      at: now,
    }
    room.touched = now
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
  } else if (['answer', 'answer-text', 'joker'].includes(type) && room.phase === 'question') {
    if (action.round !== room.index) throw new Error('Cette question est déjà terminée.')
    const { question, entries } = room.round
    const entry = entries.get(id)
    if (entry.locked || now >= entry.deadline) throw new Error('Tes réponses sont closes.')
    if (type === 'answer') {
      if (room.settings.typedAnswer) throw new Error('Ce mode utilise la saisie libre.')
      const { choice, guessed } = action
      if (!Number.isInteger(choice) || choice < 0 || choice >= question.choices.length || entry.choices.includes(choice) || entry.eliminated.includes(choice)) {
        throw new Error('Cette réponse est indisponible.')
      }
      recordAnswer(entry, choice, now, question.answer)
      if (guessed === true) entry.guessed = true
    } else if (type === 'answer-text') {
      if (!room.settings.typedAnswer) throw new Error('Le QCM est actif, choisis une réponse.')
      const text = typeof action.text === 'string' ? action.text.trim().slice(0, 120) : ''
      if (!text) throw new Error('Écris ta réponse.')
      entry.text = text
      entry.typed = true
      entry.typedCorrect = fuzzyAnswer(text, correctAnswerText(question))
      entry.locked = true
      entry.answeredAt = now
      if (action.guessed === true) entry.guessed = true
    } else {
      const { joker } = action
      if (!jokers.some(({ id }) => id === joker) || !player.stock[joker] || entry.used[joker]) {
        throw new Error('Ce joker est indisponible.')
      }
      if (!jokerFitsQuestion(joker, question.choices.length)) throw new Error('Ce joker ne s’utilise pas sur un Vrai/Faux.')
      if (room.settings.typedAnswer && joker !== 'time') throw new Error('En mode Réponse libre, seul le joker +10 secondes est disponible.')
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
  const typedPoints = entry.typedPoints ?? 0
  return {
    points, basePoints, speedPoints, typedPoints,
    streakPoints: points - basePoints - speedPoints - typedPoints,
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
  const publicPlayer = ({ id, name, avatar, photo, photoPreview, nameColor, nameBackground, nameBackground2, nameBorderColor, nameFont, nameBold, nameItalic, nameUppercase, nameDecoration, nameAnimation, nameSize, nameSpacing, namePaddingX, namePaddingY, nameMarginX, nameMarginY, nameRadius, nameBorderWidth, nameShadow, nameBackdrop, cardDesign, cardColor, cardSecondary, cardIntensity, cardBorderWidth, cardRadius, badges, modeBadges, showRoleBadge, showRoleTitle, showRankMedal, showLeaderTag, showCurrentTag, showModeBadges, layout, connected, bot, role, badge, title, color, pillFont, pillSolid }) => ({
    id, name, avatar, photo, hasPhotoPreview: Boolean(photoPreview), connected, bot,
    nameColor, nameBackground, nameBackground2, nameBorderColor, nameFont, nameBold, nameItalic, nameUppercase,
    nameDecoration, nameAnimation, nameSize, nameSpacing, namePaddingX, namePaddingY, nameMarginX, nameMarginY,
    nameRadius, nameBorderWidth, nameShadow, nameBackdrop, cardDesign, cardColor, cardSecondary, cardIntensity,
    cardBorderWidth, cardRadius, badges, modeBadges, showRoleBadge, showRoleTitle, showRankMedal, showLeaderTag,
    showCurrentTag, showModeBadges, layout,
    role: role ?? null, badge: badge ?? null, title: title ?? null, color: color ?? null,
    pillFont: pillFont ?? null, pillSolid: pillSolid === true,
  })
  // Joueurs ayant répondu juste à toutes les questions (sans faute), hors bots.
  const perfect = phase === 'final' && room.settings.total > 0
    ? [...room.players.values()].filter((player) => !player.bot && player.correctCount === room.settings.total).map(publicPlayer)
    : []
  return {
    code: room.code, phase, local: room.local, hostId: room.hostId, selfId: id, groupHome: room.groupHome, open: room.open !== false,
    now, settings: room.settings, index: room.index, questionCounts, blindCounts, perfect,
    ready: readiness && { key: gate.key, selected: readiness.isReady(id), count: readiness.count, total: readiness.active.length },
    personality: room.personality && personalityView(room, id),
    arcade: room.arcade && { frame: arcadeFrame(room, now) },
    rents: room.rents ? rentsView(room, id, now) : undefined,
    geo: room.geo ? geoView(room, id) : undefined,
    bac: room.bac ? bacView(room, id, now) : undefined,
    bomb: room.bomb ? bombView(room, id, now) : undefined,
    fill: room.fill ? fillView(room, id) : undefined,
    lyrics: room.lyrics ? lyricsView(room, id) : undefined,
    hangman: room.hangman ? hangmanView(room, id, now) : undefined,
    players: [...room.players.values()].filter((player) => phase !== 'lobby' || player.connected).map(publicPlayer),
    stock: phase === 'lobby' ? room.settings.jokers : self.stock,
    question: round && {
      id: round.question.id,
      prompt: round.question.prompt,
      category: round.question.category,
      screen: round.question.screen,
      country: round.question.country,
      choices: round.question.choices,
      intrus: round.question.intrus === true,
      pixel: round.question.pixel === true,
      images: round.question.images,
      blind: revealed ? round.question.blind : undefined,
      explanation: revealed ? round.question.explanation : undefined,
      media: round.question.media?.stage === 'question' || revealed ? round.question.media : undefined,
      followUp: revealed ? round.question.followUp : undefined,
      source: revealed ? round.question.source : undefined,
      blindControl: revealed ? round.blindControl : undefined,
    },
    answered: round ? [...round.entries.values()].filter((item) => item.locked && (item.choices.length || item.typed || typeof item.text === 'string')).length : 0,
    answeredIds: round ? [...round.entries].filter(([, item]) => item.locked && (item.choices.length || item.typed || typeof item.text === 'string')).map(([playerId]) => playerId) : [],
    personal: entry && {
      start: round.openedAt, deadline: entry.deadline, choices: entry.choices, locked: entry.locked,
      used: entry.used, eliminated: entry.eliminated, poll: entry.used.poll ? pollFor(room, id) : null,
      guessed: entry.guessed, text: entry.text, typed: entry.typed,
      correct: revealed ? finalCorrect(entry, round.question) : undefined,
      points: revealed ? entry.points : null,
      speedPoints: revealed ? entry.speedPoints ?? 0 : null,
      typedPoints: revealed ? entry.typedPoints ?? 0 : null,
    },
    result: revealed ? {
      answer: round.question.answer,
      percentages: distribution(votes.votes),
      voters: votes.voters,
      nextAt: round.nextAt ?? 0,
      responses: Object.fromEntries([...round.entries].map(([playerId, { choices }]) => [playerId, choices])),
      typed: Object.fromEntries([...round.entries].map(([playerId, playerEntry]) => [playerId, playerEntry.text ? { text: playerEntry.text, correct: playerEntry.typedCorrect } : null])),
      correct: Object.fromEntries([...round.entries].map(([playerId, playerEntry]) => [playerId, finalCorrect(playerEntry, round.question)])),
      overrides: Object.fromEntries([...round.entries].map(([playerId, playerEntry]) => [playerId, playerEntry.override ?? null])),
      guessed: Object.fromEntries([...round.entries].map(([playerId, playerEntry]) => [playerId, playerEntry.guessed])),
      scores: Object.fromEntries([...round.entries].map(([playerId, playerEntry]) => [playerId, roundScore(playerEntry, round.openedAt)])),
    } : null,
    ranking: room.ranking.map((player, index) => {
      const previous = round ? round.previous.indexOf(player.id) : -1
      return {
        ...publicPlayer(player), place: index + 1, movement: previous < 0 ? null : previous - index,
        score: player.score, streak: player.streak, bestStreak: player.bestStreak, bestTime: player.bestTime, correctCount: player.correctCount,
        wrongCount: player.wrongCount, timedOut: player.timedOut, responseTimeTotal: player.responseTimeTotal, timedCorrect: player.timedCorrect,
        totalProbes: player.totalProbes ?? 0,
      }
    }),
  }
}
