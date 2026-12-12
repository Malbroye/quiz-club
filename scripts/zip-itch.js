import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist-itch/', import.meta.url))
const release = fileURLToPath(new URL('../release/', import.meta.url))
const zip = fileURLToPath(new URL('../release/quiz-club-itch.zip', import.meta.url))

if (!existsSync(new URL('../dist-itch/index.html', import.meta.url))) {
  console.error('dist-itch/index.html est introuvable. Lance d’abord le build itch.')
  process.exit(1)
}

mkdirSync(release, { recursive: true })
rmSync(zip, { force: true })

// On ajoute chaque entrée de la racine pour que index.html soit bien à la racine
// du ZIP (itch.io exige index.html au premier niveau).
const entries = readdirSync(dist).filter((name) => name !== 'quiz-media-import-temp.html')
// bsdtar (fourni avec Windows 10/11 et macOS/Linux) sait créer un ZIP via -a.
execFileSync('tar', ['-a', '-c', '-f', zip, '-C', dist, ...entries], { stdio: 'inherit' })

const size = statSync(zip).size
console.log(`ZIP itch.io prêt : ${zip}`)
console.log(`Taille : ${(size / 1024 / 1024).toFixed(1)} Mo`)
