import { existsSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'

// Vérifie le ZIP itch.io contre les règles de https://itch.io/docs/creators/html5
// avant de l’envoyer : index.html à la racine, chemins relatifs, moins de
// 1 000 fichiers, chemins de moins de 240 caractères, 500 Mo décompressés max.
// Usage : npm run check:itch

const zipPath = fileURLToPath(new URL('../release/quiz-club-itch.zip', import.meta.url))

if (!existsSync(zipPath)) {
  console.error(`ZIP introuvable : ${zipPath}\nLance d’abord « npm run build:itch ».`)
  process.exit(1)
}

const buffer = readFileSync(zipPath)

function readEntries(zip) {
  let eocd = -1
  for (let i = zip.length - 22; i >= 0 && i > zip.length - 66_000; i -= 1) {
    if (zip.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('Fin de l’archive ZIP introuvable (fichier tronqué ?).')
  const count = zip.readUInt16LE(eocd + 10)
  let pointer = zip.readUInt32LE(eocd + 16)
  const entries = []
  for (let i = 0; i < count; i += 1) {
    if (zip.readUInt32LE(pointer) !== 0x02014b50) throw new Error('Annuaire central du ZIP illisible.')
    const flags = zip.readUInt16LE(pointer + 8)
    const method = zip.readUInt16LE(pointer + 10)
    const compressedSize = zip.readUInt32LE(pointer + 20)
    const size = zip.readUInt32LE(pointer + 24)
    const nameLength = zip.readUInt16LE(pointer + 28)
    const extraLength = zip.readUInt16LE(pointer + 30)
    const commentLength = zip.readUInt16LE(pointer + 32)
    const localOffset = zip.readUInt32LE(pointer + 42)
    const name = zip.subarray(pointer + 46, pointer + 46 + nameLength).toString('utf8')
    entries.push({ name, size, compressedSize, method, flags, localOffset })
    pointer += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

function readFile(zip, entry) {
  if (zip.readUInt32LE(entry.localOffset) !== 0x04034b50) throw new Error(`En-tête local illisible : ${entry.name}`)
  const nameLength = zip.readUInt16LE(entry.localOffset + 26)
  const extraLength = zip.readUInt16LE(entry.localOffset + 28)
  const start = entry.localOffset + 30 + nameLength + extraLength
  const data = zip.subarray(start, start + entry.compressedSize)
  if (entry.method === 0) return data
  if (entry.method === 8) return inflateRawSync(data)
  throw new Error(`Compression ZIP non prise en charge (${entry.method}) : ${entry.name}`)
}

const entries = readEntries(buffer)
const files = entries.filter((entry) => !entry.name.endsWith('/'))
const names = new Set(entries.map((entry) => entry.name))
const errors = []
const warnings = []

// 1. Le fichier d’entrée doit être à la racine du ZIP.
if (!names.has('index.html')) errors.push('index.html est absent de la racine du ZIP.')

// 2. Détecte l’envoi du dossier source au lieu du build.
for (const sourceFile of ['package.json', 'vite.config.js', 'src/main.jsx', 'AGENTS.md']) {
  if (names.has(sourceFile)) errors.push(`Ce ZIP contient les sources du projet (${sourceFile}). Envoie release/quiz-club-itch.zip, pas Quiz-Club.zip.`)
}

// 3. Limites itch.io.
if (files.length > 1000) errors.push(`${files.length} fichiers : la limite d’itch.io est de 1 000.`)
else if (entries.length > 950) warnings.push(`${entries.length} entrées (dossiers inclus) : proche de la limite de 1 000.`)

const totalSize = files.reduce((sum, file) => sum + file.size, 0)
const largest = files.reduce((max, file) => (file.size > max.size ? file : max), { name: '', size: 0 })
if (totalSize > 500 * 1024 * 1024) errors.push(`Contenu décompressé : ${(totalSize / 1024 / 1024).toFixed(1)} Mo (limite : 500 Mo).`)
if (largest.size > 200 * 1024 * 1024) errors.push(`${largest.name} pèse ${(largest.size / 1024 / 1024).toFixed(1)} Mo (limite : 200 Mo).`)

// 4. Chemins compatibles avec le CDN d’itch.io (sensible à la casse).
const folded = new Map()
for (const entry of entries) {
  const { name } = entry
  if (name.length > 240) errors.push(`Chemin de ${name.length} caractères (limite : 240) : ${name}`)
  if (name.includes('\\')) errors.push(`Chemin avec antislash : ${name}`)
  if (name.startsWith('/')) errors.push(`Chemin absolu dans l’archive : ${name}`)
  if (name.split('/').includes('..')) errors.push(`Chemin remontant hors du dossier : ${name}`)
  const key = name.toLowerCase()
  if (folded.has(key) && folded.get(key) !== name) errors.push(`Deux fichiers ne diffèrent que par la casse : ${folded.get(key)} / ${name}`)
  folded.set(key, name)
}

// 5. Les fichiers chargés par index.html doivent exister, à la casse près.
if (names.has('index.html')) {
  const markup = readFile(buffer, files.find((file) => file.name === 'index.html')).toString('utf8')
  const refs = [...markup.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1])
  for (const ref of refs) {
    if (/^(?:https?:|data:|#|mailto:)/i.test(ref)) continue
    if (ref.startsWith('/')) {
      errors.push(`Chemin absolu dans index.html (itch.io le refuse) : ${ref}`)
      continue
    }
    const local = ref.replace(/^\.\//, '')
    if (!names.has(local)) errors.push(`index.html référence un fichier absent du ZIP : ${ref}`)
  }
  if (/\/src\/main\.jsx/.test(markup)) errors.push('index.html pointe vers les sources de développement (/src/main.jsx).')
  if (!/<script[^>]+src="\.\/assets\//.test(markup)) warnings.push('Aucun script « ./assets/… » détecté dans index.html.')
}

// 6. Résumé.
const sizeMb = (bytes) => (bytes / 1024 / 1024).toFixed(1)
console.log('\nVérification itch.io — release/quiz-club-itch.zip')
console.log(`  Fichiers            : ${files.length} (+ ${entries.length - files.length} dossiers)`)
console.log(`  Taille décompressée : ${sizeMb(totalSize)} Mo (ZIP : ${sizeMb(statSync(zipPath).size)} Mo)`)
console.log(`  Plus gros fichier   : ${largest.name || '—'} (${sizeMb(largest.size)} Mo)`)

for (const warning of warnings) console.log(`  ! ${warning}`)
for (const error of errors) console.error(`  ✗ ${error}`)

if (errors.length) {
  console.error(`\n${errors.length} problème(s) à corriger avant l’upload.`)
  process.exit(1)
}

console.log('  ✓ ZIP conforme aux exigences HTML5 d’itch.io.\n')
console.log('Rappel pour l’upload : type de jeu « HTML », puis coche « This file will be played in the browser ».')
