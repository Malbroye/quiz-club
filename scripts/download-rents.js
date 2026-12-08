import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('./scrape-rents.py', import.meta.url))
const args = process.argv.slice(2)
const candidates = process.env.QUIZ_PYTHON
  ? [process.env.QUIZ_PYTHON]
  : process.platform === 'win32'
    ? ['py', 'python', 'python3']
    : ['python3', 'python']

let missing = []
for (const python of candidates) {
  const result = spawnSync(python, [script, ...args], { stdio: 'inherit' })
  if (result.error?.code === 'ENOENT') {
    missing.push(python)
    continue
  }
  if (result.error) {
    console.error('Impossible de démarrer Python : ' + result.error.message)
    process.exit(1)
  }
  process.exit(result.status ?? 1)
}

console.error(
  'Python est introuvable. Installe Python 3.10+ puis Scrapling :\n' +
  '  py -m pip install "scrapling[fetchers]==0.4.8"\n' +
  'Puis relance npm run rents:scrape. Testé avec : ' + missing.join(', '),
)
process.exit(1)
