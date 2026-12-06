// Catégorie « Acteur / Actrice X » — uniquement des portraits biographiques publics.
// Aucun contenu explicite : chaque question consiste à reconnaître une personnalité
// du cinéma pour adultes d'après son portrait (Wikidata / Wikimedia Commons).
import persons from './persons.js'
import { pornhubTopRankBySlug } from './pornhub-top.js'
import { recentTop } from './recent.js'

const normalizeName = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
const recentRankByName = new Map(recentTop.map((name, index) => [normalizeName(name), index + 1]))

export const adultMediaLibrary = Object.fromEntries(persons.map((person) => [person.id, {
  type: 'image',
  stage: 'question',
  file: person.file ?? `quiz-assets/x-category/${person.id}.jpg`,
  url: person.image_url || undefined,
  source: person.image_page || person.source_url,
  alt: person.alt ?? `Portrait biographique de ${person.name}.`,
  credit: person.credit,
  license: person.license,
}]))

// Liste des pays (France en premier, puis ordre alphabétique), avec le nombre de questions.
const countryCounts = new Map()
for (const person of persons) countryCounts.set(person.country, (countryCounts.get(person.country) || 0) + 1)

export const adultCountries = [...countryCounts.entries()]
  .map(([id, count]) => ({
    id,
    name: persons.find((person) => person.country === id)?.countryName || id,
    count,
  }))
  .sort((a, b) => (a.id === 'fr' ? 0 : 1) - (b.id === 'fr' ? 0 : 1) || a.name.localeCompare(b.name, 'fr'))

export const adultCountryIds = adultCountries.map(({ id }) => id)

// Seuil de notoriété (nombre de liens interlangues Wikidata) pour « les plus connus ».
export const adultFamousMinPopularity = 15

// Trois leurres distincts tirés des autres personnalités, en rotation pour varier.
function distractors(index, names) {
  const start = index % names.length
  return [...names.slice(start), ...names.slice(0, start)].slice(0, 3)
}

export default persons.map((person, index) => [
  'Quelle personnalité du cinéma pour adultes figure sur ce portrait ?',
  person.name,
  ...distractors(index, persons.filter((_, other) => other !== index).map(({ name }) => name)),
  person.source_url,
  { ref: person.id },
  person.country,
  person.popularity ?? 0,
  pornhubTopRankBySlug.get(person.id) ?? null,
  recentRankByName.get(normalizeName(person.name)) ?? null,
])
