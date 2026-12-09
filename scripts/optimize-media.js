import { mkdir, readdir, stat } from 'node:fs/promises'
import { dirname, extname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'

// Crée des versions allégées des images de public/media dans public/media-optimized.
// Les fichiers d'origine ne sont jamais modifiés.
const root = fileURLToPath(new URL('../public/', import.meta.url))
const sourceRoot = join(root, 'media')
const outputRoot = join(root, 'media-optimized')
const extensions = new Set(['.jpg', '.jpeg', '.png', '.webp'])
// Les annonces de loyer ont leur propre dossier et sont déjà servies séparément.
const ignoredDirectories = new Set(['rents'])

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (ignoredDirectories.has(entry.name)) continue
      files.push(...await walk(join(directory, entry.name)))
    } else if (extensions.has(extname(entry.name).toLowerCase())) {
      files.push(join(directory, entry.name))
    }
  }
  return files
}

export async function optimizeMedia() {
  let source
  try {
    source = await walk(sourceRoot)
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  const results = []
  for (const file of source) {
    const destination = join(outputRoot, relative(sourceRoot, file))
    await mkdir(dirname(destination), { recursive: true })
    const extension = extname(file).toLowerCase()
    const pipeline = sharp(file, { failOn: 'none' }).rotate().resize({
      width: 1280,
      height: 960,
      fit: 'inside',
      withoutEnlargement: true,
    })
    if (extension === '.png') pipeline.png({ quality: 78, compressionLevel: 9, palette: true })
    else if (extension === '.webp') pipeline.webp({ quality: 72, effort: 5 })
    else pipeline.jpeg({ quality: 72, mozjpeg: true, progressive: true })
    await pipeline.toFile(destination)
    const [before, after] = await Promise.all([stat(file), stat(destination)])
    results.push({ file: relative(sourceRoot, file), before: before.size, after: after.size })
  }
  return results
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const results = await optimizeMedia()
  let before = 0
  let after = 0
  for (const result of results) {
    before += result.before
    after += result.after
    console.log(`${result.file} : ${Math.round(result.before / 1024)} Ko → ${Math.round(result.after / 1024)} Ko`)
  }
  console.log(`${results.length} images optimisées : ${Math.round(before / 1024)} Ko → ${Math.round(after / 1024)} Ko`)
}
