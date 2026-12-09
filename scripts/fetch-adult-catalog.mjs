// Récupère les portraits biographiques publics des acteurs ET actrices du cinéma
// pour adultes depuis Wikidata (occupation Q488111), sans aucun contenu explicite.
//
// Usage : node scripts/fetch-adult-catalog.mjs [nombre=1000] [--skip-download]
//
// Écrit :
//   - shared/questions/adult/persons.js   (module JS relu par le jeu)
//   - data/quiz_x_category.json        (catalogue nettoyé)
//   - public/quiz-assets/x-category/   (portraits téléchargés)
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SPARQL = 'https://query.wikidata.org/sparql'
const USER_AGENT = 'QuizClub/1.2 (educational trivia; public biographical portraits; https://github.com)'
const IMAGES_DIR = join(ROOT, 'public', 'quiz-assets', 'x-category')
const PERSONS_JS = join(ROOT, 'shared', 'questions', 'adult', 'persons.js')
const DATA_FILE = join(ROOT, 'data', 'quiz_x_category.json')
const WIDTH = 800

// Normalisation de quelques libellés de pays renvoyés par Wikidata.
const NORMALIZE = {
  'Royaume des Pays-Bas': 'Pays-Bas',
  'République populaire de Chine': 'Chine',
  'royaume de Danemark': 'Danemark',
  'Institut d\'études géologiques des États-Unis': 'États-Unis',
  'couronne de Castille': 'Espagne',
  'Union soviétique': 'Russie',
}

// Fichiers génériques à rejeter (signatures, logos, drapeaux…).
const PLACEHOLDER = /replace|no[._ ]image|question|disambig|ambox|flag|nuvola|commons[._ ]?logo|wikimedia|wiktionary|red[._ ]?pog|icon|symbol|\blogo\b|map[._ ]of|coat[._ ]of[._ ]arms|example|stub|pictogram|generic|silhouette|portrait[._ ]?placeholder|avatar|defaut|neutre|signature|autograph|seal|shield/i

// Faux positifs de Wikidata : personnes surtout connues hors du cinéma adulte
// (ou cas sensibles), listées comme « pornographic actor » à tort ou pour une
// part marginale de leur carrière. On les exclut du quiz.
const DENYLIST = new Set([
  'George Floyd', 'Chyna', 'Belle Delphine', 'Chuy Bravo', 'Tila Tequila',
  'Ray J', 'Candice Michelle', 'Dustin Diamond', 'Amy Fisher', 'Cara Cunningham',
])

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const slugify = (value) => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

const QUERY = `SELECT ?person ?personLabel ?image ?countryLabelFr ?countryCode ?article ?sitelinks WHERE {
  ?person wdt:P106 wd:Q488111 .
  ?person wdt:P18 ?image .
  ?person wikibase:sitelinks ?sitelinks .
  OPTIONAL { ?person wdt:P27 ?country . ?country wdt:P297 ?countryCode . }
  OPTIONAL { ?person wdt:P27 ?country . ?country rdfs:label ?countryLabelFr . FILTER(LANG(?countryLabelFr) = "fr") }
  OPTIONAL { ?article schema:about ?person ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
ORDER BY DESC(?sitelinks)
LIMIT 3000`

async function queryWikidata(attempt = 0) {
  const url = `${SPARQL}?${new URLSearchParams({ query: QUERY, format: 'json' })}`
  let response
  try {
    response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/sparql-results+json' } })
  } catch (error) {
    if (attempt < 4) { await sleep(3000 * (attempt + 1)); return queryWikidata(attempt + 1) }
    throw error
  }
  if (response.status === 429 || response.status >= 500) {
    if (attempt < 5) { await sleep(4000 * (attempt + 1)); return queryWikidata(attempt + 1) }
    throw new Error(`HTTP ${response.status}`)
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return (await response.json()).results.bindings
}

function fileNameFrom(url) {
  try { return decodeURIComponent(String(url).split('/Special:FilePath/')[1] || '') } catch { return '' }
}

async function download(url, path, attempt = 0) {
  let response
  try {
    response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } })
  } catch (error) {
    if (attempt < 4) { await sleep(2000 * (attempt + 1)); return download(url, path, attempt + 1) }
    throw error
  }
  if (response.status === 429 || response.status >= 500) {
    if (attempt < 5) { await sleep(3000 * (attempt + 1) + Math.random() * 2000); return download(url, path, attempt + 1) }
    throw new Error(`HTTP ${response.status}`)
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, bytes)
}

async function main() {
  const args = process.argv.slice(2)
  const skipDownload = args.includes('--skip-download')
  const target = Number(args.find((a) => /^\d+$/.test(a)) || Infinity)

  console.error('Interrogation de Wikidata…')
  const bindings = await queryWikidata()
  console.error(`[wikidata] ${bindings.length} résultats`)

  const bySlug = new Map()
  for (const b of bindings) {
    const name = (b.personLabel?.value || '').trim()
    const imageUrl = String(b.image?.value || '')
    const fileName = fileNameFrom(imageUrl)
    if (!name || !fileName) continue
    if (DENYLIST.has(name) || /^Q\d+$/.test(name)) continue
    if (PLACEHOLDER.test(fileName)) continue
    const slug = slugify(name)
    if (!slug || bySlug.has(slug)) continue
    const countryCode = (b.countryCode?.value || '').toLowerCase()
    const countryName = NORMALIZE[b.countryLabelFr?.value] || b.countryLabelFr?.value || 'Autre'
    bySlug.set(slug, {
      id: slug,
      name,
      country: countryCode || slugify(countryName) || 'autre',
      countryName,
      fileName,
      popularity: Number(b.sitelinks?.value || 0),
      imageUrl: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName)}?width=${WIDTH}`,
      imagePage: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(fileName)}`,
      sourceUrl: b.article?.value || `https://www.wikidata.org/wiki/${String(b.person?.value || '').split('/').pop()}`,
    })
  }

  const persons = [...bySlug.values()]
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0) || a.name.localeCompare(b.name, 'fr'))
    .slice(0, target)
    .map((person) => {
      const ext = /\.(svg|png)$/i.test(person.fileName) ? '.png' : '.jpg'
      return {
        id: person.id,
        name: person.name,
        country: person.country,
        countryName: person.countryName,
        popularity: person.popularity,
        image_url: person.imageUrl,
        source_url: person.sourceUrl,
        image_page: person.imagePage,
        file: `quiz-assets/x-category/${person.id}${ext}`,
        alt: `Portrait biographique de ${person.name}.`,
        credit: 'Wikimedia Commons',
        license: null,
      }
    })

  const js = [
    '// Généré par scripts/fetch-adult-catalog.mjs — portraits biographiques publics.',
    '// Relance : node scripts/fetch-adult-catalog.mjs [nombre]',
    'export default [',
    ...persons.map((person) => '  ' + JSON.stringify(person) + ','),
    ']',
    '',
  ].join('\n')
  await writeFile(PERSONS_JS, js)
  await writeFile(DATA_FILE, JSON.stringify({
    category: 'adult',
    name: 'Acteur / Actrice X',
    description: 'Personnalités du cinéma pour adultes — portraits biographiques publics issus de Wikidata / Wikimedia Commons. Aucun contenu explicite.',
    generated_at: new Date().toISOString(),
    count: persons.length,
    persons,
  }, null, 2) + '\n')
  console.error(`[écrit] persons.js + data/quiz_x_category.json (${persons.length} entrées)`)

  if (!skipDownload) {
    for (const name of await readdir(IMAGES_DIR).catch(() => [])) {
      await rm(join(IMAGES_DIR, name), { force: true })
    }
    let downloaded = 0
    for (const person of persons) {
      const ext = person.file.endsWith('.png') ? '.png' : '.jpg'
      try {
        await download(person.image_url, join(IMAGES_DIR, person.id + ext))
        downloaded += 1
      } catch (error) {
        console.error(`\n[échec] ${person.name} : ${error.message}`)
      }
      if (downloaded % 50 === 0) process.stderr.write(`\r[téléchargé] ${downloaded}/${persons.length}`)
      await sleep(40)
    }
    console.error(`\nTerminé : ${persons.length} personnalités, ${downloaded} portraits téléchargés.`)
  } else {
    console.error(`Terminé : ${persons.length} personnalités (téléchargement ignoré).`)
  }
}

main().catch((error) => { console.error(error); process.exit(1) })
