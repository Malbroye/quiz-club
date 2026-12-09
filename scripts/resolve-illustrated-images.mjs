// Résout l'image réelle de chaque question d'illustrer.js :
//   - clé média du catalogue ou { ref, frame } → conservée telle quelle ;
//   - URL directe d'image → attachée comme média ;
//   - page Wikimedia Commons → résolue via l'API Commons (vignette) ;
//   - autre page → résolue via sa balise og:image / image_src.
//
// Les questions SANS image réelle sont retirées du thème « Illustré » et
// déplacées dans le fichier de leur thème (elles restent jouables normalement).
//
// Usage : node scripts/resolve-illustrated-images.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { webQuestions } from '../shared/questions/themes/illustrer.js'
import { imageCatalog } from '../shared/questions.js'
import culture from '../shared/questions/themes/culture.js'
import animals from '../shared/questions/themes/animals.js'
import sports from '../shared/questions/themes/sports.js'
import twitch from '../shared/questions/themes/twitch.js'
import youtube from '../shared/questions/themes/youtube.js'
import memes from '../shared/questions/themes/memes.js'
import games from '../shared/questions/themes/games.js'
import cinema from '../shared/questions/themes/cinema.js'

const imagePattern = /^https?:\/\/[^\s]+\.(?:jpe?g|png|webp|gif)(?:[?#][^\s]*)?$/i
const commonsFile = /^https?:\/\/(?:commons|upload)\.wikimedia\.org\/wiki\/File:(.+)$/i

const serialize = (value) => {
  if (value === undefined) return 'undefined'
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'QuizClub/1.2 (educational trivia; image resolution)' },
    signal: AbortSignal.timeout(10000),
    redirect: 'follow',
  })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  return await response.text()
}

function ogImage(html) {
  return /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i.exec(html)
    ?? /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i.exec(html)
    ?? /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i.exec(html)
    ?? /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i.exec(html)
}

function hasCatalogMedia(media) {
  if (!media) return false
  if (typeof media === 'string') return Object.hasOwn(imageCatalog, media)
  if (typeof media === 'object') return Boolean(media.ref && Object.hasOwn(imageCatalog, media.ref))
  return true
}

async function resolveRow(row) {
  const [prompt, choices, source, media] = row
  if (media) {
    if (hasCatalogMedia(media)) return { keep: true, media }
    // Média inconnu : on tente quand même la source, sinon la question est déplacée.
  }
  if (!source) return { keep: false }
  if (imagePattern.test(source)) return { keep: true, media: source }
  const commons = commonsFile.exec(source)
  if (commons) {
    try {
      const title = 'File:' + decodeURIComponent(commons[1].split('#')[0])
      const api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&titles=' + encodeURIComponent(title)
      const data = await (await fetch(api, { signal: AbortSignal.timeout(10000) })).json()
      const page = Object.values(data?.query?.pages ?? {})[0]
      const url = page?.imageinfo?.[0]?.thumburl ?? page?.imageinfo?.[0]?.url
      if (url && imagePattern.test(url)) return { keep: true, media: url }
    } catch { /* on tente l'og:image en secours */ }
  }
  try {
    const html = await fetchText(source)
    const match = ogImage(html)
    if (match?.[1] && imagePattern.test(match[1])) return { keep: true, media: match[1] }
  } catch { /* pas d'image */ }
  return { keep: false }
}

async function resolveAll(rows) {
  const results = []
  let index = 0
  const queue = [...rows]
  const workers = Array.from({ length: 8 }, async () => {
    while (true) {
      const row = queue[index++]
      if (!row) return
      results.push({ row, ...(await resolveRow(row)) })
    }
  })
  await Promise.all(workers)
  return results
}

// ---- Fusion des blocs --------------------------------------------------------
const merged = {}
for (const block of Array.isArray(webQuestions) ? webQuestions : [webQuestions]) {
  if (!block || typeof block !== 'object') continue
  for (const [category, rows] of Object.entries(block)) {
    if (!Array.isArray(rows)) continue
    ;(merged[category] ??= []).push(...rows)
  }
}

const themeFiles = { culture, animals, sports, twitch, youtube, memes, games, cinema }
const illustrated = {}   // questions avec vraie image (restent dans illustrer.js)
const leftovers = {}     // questions sans image (déplacées vers leur thème)

console.log('Résolution des images en cours…')
for (const [category, rows] of Object.entries(merged)) {
  const results = await resolveAll(rows)
  illustrated[category] = []
  leftovers[category] = []
  for (const { row, keep, media } of results) {
    const [prompt, choices, source] = row
    if (keep) illustrated[category].push([prompt, choices, source, media])
    else leftovers[category].push([prompt, choices, source])
  }
  console.log(`${category.padEnd(9)} ${String(illustrated[category].length).padStart(4)} avec image · ${String(leftovers[category].length).padStart(4)} déplacée(s) vers le thème`)
}

// ---- Réécriture d'illustrer.js ------------------------------------------------
const themesDir = fileURLToPath(new URL('../shared/questions/themes/', import.meta.url))
const read = (name) => readFileSync(`${themesDir}${name}`, 'utf8')
const oldText = read('illustrer.js')
const header = oldText.slice(0, oldText.indexOf('export const webQuestions = [')) +
  'export const webQuestions = ['
const blocks = Object.entries(illustrated).map(([category, rows]) =>
  `  {\n    ${category}: [\n${rows.map((row) => `      [${row.map(serialize).join(', ')}],`).join('\n')}\n    ],\n  },`,
).join('\n\n')
writeFileSync(`${themesDir}illustrer.js`, `${header}\n${blocks}\n]\n`, 'utf8')

// ---- Déplacement des questions sans image vers leur fichier de thème ----------
for (const [category, rows] of Object.entries(leftovers)) {
  if (!rows.length) continue
  const name = `${category}.js`
  const text = read(name)
  const close = text.lastIndexOf(']')
  const inserted = rows.map(([prompt, choices, source]) =>
    `  [${[prompt, ...choices, source, undefined].map(serialize).join(', ')}],`,
  ).join('\n')
  const next = `${text.slice(0, close)}\n${inserted}\n${text.slice(close)}`
  writeFileSync(`${themesDir}${name}`, next, 'utf8')
}

const totalImages = Object.values(illustrated).reduce((sum, rows) => sum + rows.length, 0)
const totalMoved = Object.values(leftovers).reduce((sum, rows) => sum + rows.length, 0)
console.log(`\nIllustré : ${totalImages} questions avec image · ${totalMoved} questions déplacées vers leur thème.`)
