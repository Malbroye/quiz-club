// Récupère l'année de sortie de chaque morceau du Blind Test (MusicBrainz puis
// iTunes en secours) et régénère `shared/questions/blind-years.js`.
// Usage : node scripts/fetch-blind-years.mjs
import { writeFileSync } from 'node:fs'
import { blindTracks } from '../shared/questions/blindtest.js'
import { blindYears as existing } from '../shared/questions/blind-years.js'

const outUrl = new URL('../shared/questions/blind-years.js', import.meta.url)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function norm(value) {
  return String(value ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim()
}

function titleMatch(name, target) {
  const a = norm(name)
  if (a === target) return true
  if (target.length > 4 && (a.includes(target) || target.includes(a))) return true
  return false
}

async function musicbrainzYear(track) {
  const target = norm(track.title)
  const query = encodeURIComponent(`recording:"${track.title}" AND artist:"${track.artist}"`.slice(0, 300))
  try {
    const res = await fetch(`https://musicbrainz.org/ws/2/recording?query=${query}&fmt=json&limit=5`, {
      headers: { 'User-Agent': 'QuizClub/1.0 (blind-test year lookup)' },
    })
    if (!res.ok) return null
    const data = await res.json()
    for (const r of data.recordings ?? []) {
      if (!titleMatch(r.title, target)) continue
      const date = r['first-release-date'] || r.date
      const year = String(date ?? '').slice(0, 4)
      if (/^\d{4}$/.test(year)) return Number(year)
    }
  } catch { /* noop */ }
  return null
}

async function itunesYear(track) {
  const target = norm(track.title)
  const query = encodeURIComponent(`${track.artist} ${track.title}`.replace(/[()]/g, '').slice(0, 120))
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${query}&media=music&entity=song&limit=5`)
    if (!res.ok) return null
    const data = await res.json()
    for (const r of data.results ?? []) {
      if (!titleMatch(r.trackName, target)) continue
      const year = String(r.releaseDate ?? '').slice(0, 4)
      if (/^\d{4}$/.test(year)) return Number(year)
    }
  } catch { /* noop */ }
  return null
}

const years = { ...existing }
let found = 0
let queried = 0
for (let i = 0; i < blindTracks.length; i++) {
  const track = blindTracks[i]
  if (years[track.youtubeId]) continue
  queried++
  const year = (await musicbrainzYear(track)) ?? (await itunesYear(track))
  if (year) {
    years[track.youtubeId] = year
    found++
  }
  if ((i + 1) % 25 === 0 || i === blindTracks.length - 1) {
    console.log(`${i + 1}/${blindTracks.length} · ${found} nouvelles · total ${Object.keys(years).length}`)
  }
  await sleep(1100)
}

writeFileSync(
  outUrl,
  `// Années de sortie des morceaux du Blind Test (récupérées via MusicBrainz / iTunes).\n` +
    `// Généré par \`node scripts/fetch-blind-years.mjs\` — clé = youtubeId.\n` +
    `export const blindYears = ${JSON.stringify(years, null, 2)}\n`,
)
console.log(`Terminé : ${Object.keys(years).length}/${blindTracks.length} années enregistrées.`)
