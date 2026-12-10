// Point d'entrée des questions du quiz.
// Toutes les questions d'un thème vivent dans un seul fichier : questions/themes/<theme>.js
// (voir l'en-tête de ces fichiers pour le format d'une ligne).
import { mediaLibrary } from './media-library.js'
import { customMedia, customMediaLibrary, customQuestions } from './mes-questions.js'
import adultRows, { adultMediaLibrary, adultCountries, adultCountryIds, adultFamousMinPopularity } from './questions/adult/index.js'
import { blindGenres, blindGenreIds, blindTracks } from './questions/blindtest.js'
import { blindYears } from './questions/blind-years.js'
import { expansionImages } from './questions/images.js'
import cultureRows from './questions/themes/culture.js'
import animalsRows from './questions/themes/animals.js'
import sportsRows from './questions/themes/sports.js'
import twitchRows from './questions/themes/twitch.js'
import youtubeRows from './questions/themes/youtube.js'
import memesRows from './questions/themes/memes.js'
import gamesRows from './questions/themes/games.js'
import cinemaRows from './questions/themes/cinema.js'
import { webQuestions } from './questions/themes/illustrer.js'
import intrusRows from './questions/intrus.js'
import { pixelQuestions as buildPixelQuestions } from './questions/pixel.js'
import logosBank from './questions/logos.json' with { type: 'json' }

export { adultCountries, adultCountryIds, adultFamousMinPopularity }

export { blindGenres, blindGenreIds }

export const adultCategory = { id: 'adult', name: 'Acteur / Actrice X', icon: 'star' }

export const categories = [
  { id: 'culture', name: 'Culture générale', icon: 'brain' },
  { id: 'animals', name: 'Animaux', icon: 'paw' },
  { id: 'sports', name: 'Sport', icon: 'trophy' },
  { id: 'twitch', name: 'Twitch & Streaming', icon: 'twitch' },
  { id: 'youtube', name: 'YouTube', icon: 'youtube' },
  { id: 'memes', name: 'Mèmes & Culture Internet', icon: 'smile' },
  { id: 'games', name: 'Jeux vidéo', icon: 'gamepad' },
  { id: 'cinema', name: 'Cinéma & Séries', icon: 'film' },
  { id: 'intrus', name: 'L’Intrus', icon: 'eye' },
  { id: 'pixel', name: 'Pixel', icon: 'grid' },
  { id: 'logos', name: 'Logos & Marques', icon: 'award' },
  adultCategory,
]

export const illustratedCategory = { id: 'illustrated', name: 'Illustré', icon: 'image' }
export const screenThemes = [
  { id: 'films', name: 'Cinéma', icon: 'film' },
  { id: 'series', name: 'Séries', icon: 'tv' },
  { id: 'casting', name: 'Devine l’acteur ou l’actrice', icon: 'film' },
]
export const homeThemes = [...categories, ...screenThemes]
export const themeOptions = [...homeThemes, illustratedCategory]

// Une question peut fournir directement une URL d'image (6e champ, ou 5e champ
// si aucune image n'est précisée), sans passer par le catalogue de médias.
const imageUrlPattern = /^https?:\/\/[^\s]+\.(?:jpe?g|png|webp|gif)(?:[?#][^\s]*)?$/i

function webMediaFile(category, index, url) {
  let pathname
  try { pathname = new URL(url).pathname } catch { return undefined }
  const match = pathname.match(/\.(jpe?g|png)(?:$|\/)/i)
  if (!match) return undefined
  const extension = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase()
  let name = pathname.split('/').pop() || 'image'
  try { name = decodeURIComponent(name) } catch { /* nom déjà décodé */ }
  const base = name
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'image'
  return `web-questions/${category}/${String(index + 1).padStart(3, '0')}-${base}.${extension}`
}

export function webQuestionMedia({ category, index, prompt, source, media }) {
  const direct = typeof media === 'string' && imageUrlPattern.test(media)
    ? media
    : !media && typeof source === 'string' && imageUrlPattern.test(source)
      ? source
      : null
  if (direct) {
    return {
      type: 'image', stage: 'question', url: direct,
      file: webMediaFile(category, index, direct),
      alt: prompt,
      source: source !== direct ? source : undefined,
    }
  }
  if (media && typeof media === 'object' && !media.type && typeof media.url === 'string' && imageUrlPattern.test(media.url)) {
    return {
      type: 'image', stage: 'question',
      ...media,
      file: media.file ?? webMediaFile(category, index, media.url),
      alt: media.alt ?? prompt,
    }
  }
  return media
}

// Les thèmes du quiz : un fichier par thème, une ligne par question.
// Format d'une ligne :
//   QCM        : [question, bonne réponse, choix 2, choix 3, choix 4, source?, image?, options?]
//   Vrai/Faux  : [question, true|false, explication?, source?, image?, options?]
const themeBanks = { culture: cultureRows, animals: animalsRows, sports: sportsRows, twitch: twitchRows, youtube: youtubeRows, memes: memesRows, games: gamesRows, cinema: cinemaRows }

// Intitulé normalisé (minuscules, accents retirés, espaces regroupés) :
// sert à détecter les doublons de questions partout dans le jeu.
export function normalizePrompt(value) {
  return String(value ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

// Dédoublonne une liste de questions par thème + intitulé, en gardant la version
// la plus complète (média > source > première venue). Le drapeau `illustrated`
// est transmis à la version conservée dès qu'une des doublures le portait.
function dedupeByPrompt(list, scoreOf) {
  const seen = new Map()
  const kept = []
  for (const entry of list) {
    // Intitulé normalisé ; si la question n'a pas d'énoncé (mode Pixel), on
    // dédoublonne sur son identifiant unique au lieu d'un intitulé vide.
    const promptKey = normalizePrompt(entry.prompt) || `id:${entry.id ?? kept.length}`
    const key = `${entry.category}|${promptKey}`
    const score = scoreOf(entry)
    const existing = seen.get(key)
    if (!existing) {
      const record = { index: kept.length, score }
      seen.set(key, record)
      kept.push(entry)
    } else if (score > existing.score) {
      kept[existing.index] = entry
      existing.score = score
      if (entry.illustrated) kept[existing.index].illustrated = true
    } else if (entry.illustrated && !kept[existing.index].illustrated) {
      kept[existing.index].illustrated = true
    }
  }
  return kept
}

function buildThemeQuestions(rows, category) {
  return rows.map((row, index) => {
    const id = `${category}-${index + 1}`
    if (typeof row[1] === 'boolean') {
      const [prompt, truth, explanation, source, media, flags] = row
      return {
        id, category, prompt, explanation, source,
        choices: ['Vrai', 'Faux'], answer: truth ? 0 : 1,
        media: webQuestionMedia({ category, index, prompt, source, media }),
        ...(flags ?? {}),
      }
    }
    const [prompt, correct, second, third, fourth, source, media, flags] = row
    return {
      id, category, prompt, choices: [correct, second, third, fourth], answer: 0, source,
      media: webQuestionMedia({ category, index, prompt, source, media }),
      ...(flags ?? {}),
    }
  })
}

const themeQuestions = Object.entries(themeBanks).flatMap(([category, rows]) => buildThemeQuestions(rows, category))

// L'Intrus : quatre éléments, un seul n'appartient pas à la série. Les choix
// conservent leur ordre (les images de chaque élément sont alignées dessus).
const intrusQuestions = intrusRows.map((row, index) => {
  const [prompt, correct, second, third, fourth, source, media, flags] = row
  return {
    id: `intrus-${index + 1}`, category: 'intrus', prompt,
    choices: [correct, second, third, fourth], answer: 0, source,
    media: webQuestionMedia({ category: 'intrus', index, prompt, source, media }),
    ...(flags ?? {}), intrus: true,
  }
})

// Mode Pixel : la banque ET la logique d'affichage vivent dans questions/pixel.js.
const pixelQuestions = buildPixelQuestions()

// Mode Logos & Marques : banque JSON simple (brand, image, choices).
const logoQuestions = logosBank
  .map((item, index) => {
    const brand = String(item?.brand ?? '').trim()
    const image = String(item?.image ?? item?.url ?? '').trim()
    if (!brand || !image) return null
    const choices = Array.isArray(item.choices) && item.choices.length >= 2
      ? item.choices
      : [brand, ...logosBank.filter((x) => x.brand && x.brand !== brand).slice(0, 3).map((x) => x.brand)]
    const answer = choices.indexOf(brand)
    return {
      id: `logo-${index + 1}`,
      category: 'logos',
      prompt: item.prompt ?? 'Quelle est cette marque ?',
      choices,
      answer: answer >= 0 ? answer : 0,
      explanation: item.hint ?? (item.sector ? `Secteur : ${item.sector}` : undefined),
      media: { type: 'image', stage: 'question', url: image, alt: 'Logo à deviner' },
      logo: true,
    }
  })
  .filter(Boolean)

// Questions illustrées (shared/questions/themes/illustrer.js) : elles appartiennent
// à leur thème d'origine ET au thème « Illustré ». Le fichier est une liste de blocs ;
// les blocs d'un même thème sont combinés automatiquement (on peut donc en ajouter
// plusieurs fois le même, dans n'importe quel ordre). Les identifiants gardent la forme
// « catégorie-web-n » pour préserver l'historique des questions déjà jouées.
function mergeIllustratedBlocks(blocks) {
  const merged = {}
  for (const block of Array.isArray(blocks) ? blocks : [blocks]) {
    if (!block || typeof block !== 'object') continue
    for (const [category, rows] of Object.entries(block)) {
      if (!Array.isArray(rows)) continue
      ;(merged[category] ??= []).push(...rows)
    }
  }
  // Sécurité anti-doublons : une seule version de chaque question par thème,
  // en gardant la plus complète (image > source > première venue), même si des
  // blocs du même thème sont ajoutés plusieurs fois plus tard.
  for (const category of Object.keys(merged)) {
    const seen = new Map()
    const kept = []
    for (const row of merged[category]) {
      const key = normalizePrompt(row[0])
      const score = (row[3] ? 2 : 0) + (row[2] ? 1 : 0) // [question, choix, source, média]
      const existing = seen.get(key)
      if (!existing) {
        const record = { index: kept.length, score }
        seen.set(key, record)
        kept.push(row)
      } else if (score > existing.score) {
        kept[existing.index] = row
        existing.score = score
      }
    }
    merged[category] = kept
  }
  return merged
}
const illustratedQuestions = Object.entries(mergeIllustratedBlocks(webQuestions)).flatMap(([category, entries]) =>
  entries.map(([prompt, choices, source, media], index) => ({
    id: `${category}-web-${index + 1}`,
    category, prompt, choices, answer: 0, source,
    media: webQuestionMedia({ category, index, prompt, source, media }),
    illustrated: Boolean(media) || Boolean(source),
  })),
)

// Catégorie adulte : les portraits sont générés par scripts/fetch-adult-catalog.mjs.
const adultQuestions = adultRows.map((row, index) => {
  const [prompt, correct, second, third, fourth, source, media, country, popularity, pornhubRank, recentRank] = row
  return {
    id: `adult-${index + 1}`, category: adultCategory.id, prompt,
    choices: [correct, second, third, fourth], answer: 0,
    source, media, country, popularity, pornhubRank, recentRank,
  }
})

// Les médias éditoriaux priment sur les anciennes images d'extension ;
// les bibliothèques personnalisées et adultes gardent la priorité finale.
export const imageCatalog = { ...expansionImages, ...mediaLibrary, ...customMediaLibrary, ...adultMediaLibrary }

function resolveMedia(value) {
  if (value?.type === 'video' && value.preview) return { ...value, preview: resolveMedia(value.preview) }
  const ref = typeof value === 'string' ? value : value?.ref
  if (!ref) return value
  if (!Object.hasOwn(imageCatalog, ref)) return undefined
  const entry = imageCatalog[ref]
  if (!entry.items?.length || value.gallery) return entry
  const image = entry.items[value.frame ?? 0]
  return image && { ...image, type: 'image', stage: entry.stage }
}

// Les choix (« Artiste — Titre » + 3 leurres de la même catégorie) sont tirés au sort
// à chaque partie dans shared/game.js (makeDeck), d'où `choices: []` ici.
const blindQuestions = blindTracks.map((track, index) => ({
  id: `blind-${track.genre}-${index + 1}`,
  category: track.genre,
  prompt: 'Quel artiste et quel titre entends-tu ?',
  choices: [],
  answer: 0,
  year: blindYears[track.youtubeId] ?? track.year ?? null,
  blind: { title: track.title, artist: track.artist, genre: track.genre, year: blindYears[track.youtubeId] ?? track.year ?? null },
  media: { type: 'blind-audio', stage: 'question', youtubeId: track.youtubeId, startTime: track.startTime, alternates: track.alternates ?? [] },
}))

const allQuestions = [...themeQuestions, ...intrusQuestions, ...pixelQuestions, ...logoQuestions, ...illustratedQuestions, ...adultQuestions, ...customQuestions, ...blindQuestions].map((question) => {
  const media = customMedia[question.id] ?? question.media
  const isSeries = question.screen === 'series'
  return {
    ...question,
    screen: question.category === 'cinema' ? (isSeries ? 'series' : 'films') : undefined,
    casting: question.casting === true,
    media: resolveMedia(media),
    followUp: question.followUp,
  }
})

// Dernier filet anti-doublons : aucune question identique (même thème, même
// intitulé) ne peut être chargée en partie, même si elle existe dans plusieurs
// fichiers. On garde la version la plus complète. Les questions adultes, logos
// et du blind test (toutes libellées pareil) sont exclues de cette règle.
const guarded = allQuestions.filter((question) => !question.blind && !question.logo && question.category !== adultCategory.id)
const unguarded = allQuestions.filter((question) => question.blind || question.logo || question.category === adultCategory.id)
export const questions = [
  ...dedupeByPrompt(guarded, (question) => (question.media ? 2 : 0) + (question.source ? 1 : 0)),
  ...unguarded,
]
