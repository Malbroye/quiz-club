// Nettoie les doublons de questions dans shared/questions/themes/ (illustrer.js compris).
//
// Règles :
// - Deux questions identiques = même intitulé normalisé (minuscules, accents retirés,
//   espaces superflus regroupés).
// - On conserve la version la plus complète : média/image d'abord, sinon source,
//   sinon la première rencontrée.
// - Réécrit les fichiers nettoyés et affiche le nombre de doublons retirés par thème.
//
// Usage : node scripts/clean-questions.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import culture from '../shared/questions/themes/culture.js'
import animals from '../shared/questions/themes/animals.js'
import sports from '../shared/questions/themes/sports.js'
import twitch from '../shared/questions/themes/twitch.js'
import youtube from '../shared/questions/themes/youtube.js'
import memes from '../shared/questions/themes/memes.js'
import games from '../shared/questions/themes/games.js'
import cinema from '../shared/questions/themes/cinema.js'
import { webQuestions } from '../shared/questions/themes/illustrer.js'

const normalize = (value) => String(value ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[’‘`]/g, "'")
  .replace(/\s+/g, ' ')
  .trim()

const serialize = (value) => {
  if (value === undefined) return 'undefined'
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}

// rows : [prompt, ...]. scoreOf indique la complétude (2 = média, 1 = source, 0 = rien).
function dedupeRows(rows, scoreOf) {
  const seen = new Map()
  const kept = []
  let removed = 0
  for (const row of rows) {
    const key = normalize(row[0])
    const score = scoreOf(row)
    const existing = seen.get(key)
    if (!existing) {
      const entry = { row, score }
      seen.set(key, entry)
      kept.push(entry)
    } else if (score > existing.score) {
      existing.row = row
      existing.score = score
      removed++
    } else {
      removed++
    }
  }
  return { rows: kept.map((entry) => entry.row), removed }
}

const themesDir = fileURLToPath(new URL('../shared/questions/themes/', import.meta.url))
const read = (name) => readFileSync(`${themesDir}${name}`, 'utf8')
const headerOf = (text, marker) => text.slice(0, text.indexOf(marker) + marker.length)

let grandTotal = 0

// ---- Fichiers de thème (tableaux plats) --------------------------------------
const themeFiles = { culture, animals, sports, twitch, youtube, memes, games, cinema }
for (const [name, rows] of Object.entries(themeFiles)) {
  const scoreOf = (row) => typeof row[1] === 'boolean'
    ? (row[4] ? 2 : 0) + (row[3] ? 1 : 0)   // Vrai/Faux : [question, bool, explication, source, media]
    : (row[6] ? 2 : 0) + (row[5] ? 1 : 0)   // QCM      : [question, …, source, media]
  const { rows: cleaned, removed } = dedupeRows(rows, scoreOf)
  grandTotal += removed
  const text = read(`${name}.js`)
  const header = headerOf(text, 'export default [')
  const body = cleaned.map((row) => `  [${row.map(serialize).join(', ')}],`).join('\n')
  writeFileSync(`${themesDir}${name}.js`, `${header}\n${body}\n]\n`, 'utf8')
  console.log(`${name.padEnd(10)} ${String(removed).padStart(4)} doublon(s) retiré(s) — reste ${cleaned.length} questions`)
}

// ---- illustrer.js (blocs combinés) -------------------------------------------
const merged = {}
for (const block of Array.isArray(webQuestions) ? webQuestions : [webQuestions]) {
  if (!block || typeof block !== 'object') continue
  for (const [category, rows] of Object.entries(block)) {
    if (!Array.isArray(rows)) continue
    ;(merged[category] ??= []).push(...rows)
  }
}
for (const [category, rows] of Object.entries(merged)) {
  const scoreOf = (row) => (row[3] ? 2 : 0) + (row[2] ? 1 : 0) // [question, choix, source, média]
  const { rows: cleaned, removed } = dedupeRows(rows, scoreOf)
  grandTotal += removed
  merged[category] = cleaned
  console.log(`illustré·${category.padEnd(7)} ${String(removed).padStart(4)} doublon(s) retiré(s) — reste ${cleaned.length} questions`)
}

const text = read('illustrer.js')
const header = headerOf(text, 'export const webQuestions = [')
const blocks = Object.entries(merged).map(([category, rows]) =>
  `  {\n    ${category}: [\n${rows.map((row) => `      [${row.map(serialize).join(', ')}],`).join('\n')}\n    ],\n  },`,
).join('\n\n')
writeFileSync(`${themesDir}illustrer.js`, `${header}\n${blocks}\n]\n`, 'utf8')

console.log(`\nTotal : ${grandTotal} doublon(s) retiré(s).`)
