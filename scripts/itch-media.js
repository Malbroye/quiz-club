import { cp, mkdir, readdir, rm } from 'node:fs/promises'
import { dirname, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rentListings, selectItchRentListings } from '../shared/rents.js'

const dist = fileURLToPath(new URL('../dist-itch/', import.meta.url))
const mediaSource = fileURLToPath(new URL('../public/media/', import.meta.url))
const mediaTarget = join(dist, 'media')

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await walk(full))
    else files.push(full)
  }
  return files
}

// Vite copie tout public/media, soit plus de 1 000 fichiers : trop pour itch.io.
await rm(mediaTarget, { recursive: true, force: true })
await mkdir(mediaTarget, { recursive: true })

let copied = 0

// Les annonces de loyer gardent leurs photos originales, mais seulement pour le
// sous-ensemble d'annonces conservé dans le build itch.
const rentals = selectItchRentListings(rentListings.filter((listing) => listing.market !== 'items'))
for (const listing of rentals) {
  for (const photo of listing.photos ?? []) {
    const source = join(mediaSource, photo)
    const target = join(mediaTarget, photo)
    await mkdir(dirname(target), { recursive: true })
    await cp(source, target)
    copied += 1
  }
}

// Les images passent par media-optimized ; on ne garde de public/media que les
// fichiers non image (SVG d'illustration, sons…) et jamais le dossier rents.
const mediaFiles = await walk(mediaSource)
for (const file of mediaFiles) {
  const rel = relative(mediaSource, file)
  if (rel === 'rents' || rel.startsWith('rents' + sep)) continue
  const extension = extname(file).toLowerCase()
  if (['.jpg', '.jpeg', '.png', '.webp', '.md'].includes(extension)) continue
  const target = join(mediaTarget, rel)
  await mkdir(dirname(target), { recursive: true })
  await cp(file, target)
  copied += 1
}

console.log(`Médias itch préparés : ${rentals.length} annonces, ${copied} fichiers dans dist-itch/media.`)
