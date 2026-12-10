const fs = require('fs')
fs.writeFileSync('e:/QUIZ/shared/donors.json', '[\n  { "email": "exemple@gmail.com", "amount": 10, "date": "2026-12-10" }\n]\n')
fs.writeFileSync('e:/QUIZ/server/donors.js', `import { readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Donateurs : fichier shared/donors.json maintenu à la main (voir paypal.me/Malbroye).
// [{ "email": "...", "amount": 10, "date": "2026-12-10" }]  — le premier à avoir donné est en premier.
// 5 € et + : badge donateur. 10 € et + : classement des top donateurs.
const file = fileURLToPath(new URL('../shared/donors.json', import.meta.url))
let cache = { at: 0, mtime: 0, map: new Map() }

function load() {
  const now = Date.now()
  if (now - cache.at < 15000) return cache.map
  cache.at = now
  try {
    const mtime = statSync(file).mtimeMs
    if (mtime === cache.mtime) return cache.map
    const list = JSON.parse(readFileSync(file, 'utf8'))
    const entries = (Array.isArray(list) ? list : [])
      .map((item, index) => ({ email: String(item?.email ?? '').trim().toLowerCase(), amount: Number(item?.amount) || 0, date: String(item?.date ?? ''), index }))
      .filter((item) => item.email && item.amount >= 5)
    const byEmail = new Map()
    for (const entry of entries) {
      const prev = byEmail.get(entry.email)
      if (prev) { prev.amount += entry.amount; prev.date = prev.date < entry.date ? prev.date : entry.date; prev.index = Math.min(prev.index, entry.index) } else byEmail.set(entry.email, { ...entry })
    }
    const ordered = [...byEmail.values()].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.index - b.index)
    const map = new Map()
    ordered.forEach((entry, order) => map.set(entry.email, { tier: entry.amount >= 10 ? 'top' : 'supporter', since: order + 1 }))
    cache = { at: now, mtime, map }
  } catch { /* fichier absent ou invalide : aucun donateur */ }
  return cache.map
}

export function donorFor(email) {
  if (!email) return null
  return load().get(String(email).trim().toLowerCase()) ?? null
}

export const donorBadges = { top: '💎', supporter: '💖' }
`)

const p = 'e:/QUIZ/server/accounts.js'
let s = fs.readFileSync(p, 'utf8')
const rep = (a, b, all) => { if (!s.includes(a)) throw new Error('missing ' + a.slice(0, 50)); s = all ? s.split(a).join(b) : s.replace(a, b) }
rep("import { themeOptions, blindGenres } from '../shared/questions.js'", "import { themeOptions, blindGenres } from '../shared/questions.js'\nimport { donorBadges, donorFor } from './donors.js'")
// sqlite leaderboard: include email
rep("    SELECT p.id, p.name, p.avatar, p.picture, p.photo, p.role, p.title, p.badge, p.banner_data,\n           COALESCE(s.games, 0) AS games", "    SELECT p.id, p.name, p.email, p.avatar, p.picture, p.photo, p.role, p.title, p.badge, p.banner_data,\n           COALESCE(s.games, 0) AS games")
// both decorates
rep("    return { ...styled, badge: design?.badge ?? null, title: design?.title ?? null, color: design?.color ?? null, pillFont: design?.font ?? null, pillSolid: design?.solid === true }",
"    const donor = donorFor(player.email)\n    return { ...styled, donor, badge: design?.badge ?? (donor ? donorBadges[donor.tier] : null), title: design?.title ?? null, color: design?.color ?? null, pillFont: design?.font ?? null, pillSolid: design?.solid === true }", true)
// sqlite leaderboard: strip email
rep("        return { ...decorate(row), quiz_theme_stats", "        const { email: _email, ...publicRow } = decorate(row)\n        return { ...publicRow, quiz_theme_stats")
// supabase leaderboard
rep("req('players?select=id,name,avatar,picture,photo,role,banner_data')", "req('players?select=id,name,email,avatar,picture,photo,role,banner_data')")
rep("          badge: design?.badge ?? null, title: design?.title ?? null, color: design?.color ?? null, pillFont: design?.font ?? null, pillSolid: design?.solid === true,\n          games: s.games",
"          donor: donorFor(player.email), badge: design?.badge ?? (donorFor(player.email) ? donorBadges[donorFor(player.email).tier] : null), title: design?.title ?? null, color: design?.color ?? null, pillFont: design?.font ?? null, pillSolid: design?.solid === true,\n          games: s.games")
fs.writeFileSync(p, s)

// client
const c = 'e:/QUIZ/src/account.jsx'
let t = fs.readFileSync(c, 'utf8')
const rp = (a, b) => { if (!t.includes(a)) throw new Error('missing ' + a.slice(0, 50)); t = t.replace(a, b) }
rp("  const [mode, setMode] = useState('global')", "  const [mode, setMode] = useState('global')\n  const [donorsOnly, setDonorsOnly] = useState(false)")
rp(`  const ranked = leaderboard
    .map((row) => ({ ...row, activePoints: Number(row[filter.field] ?? 0) }))
    .sort((a, b) => b.activePoints - a.activePoints || b.correct - a.correct || a.name.localeCompare(b.name, 'fr'))
    .map((row, index) => ({ ...row, rank: index + 1 }))`,
`  const ranked = donorsOnly
    // Top donateurs (10 € et +) : les premiers à avoir donné sont en premier.
    ? leaderboard
      .filter((row) => row.donor?.tier === 'top')
      .map((row) => ({ ...row, activePoints: Number(row[filter.field] ?? 0) }))
      .sort((a, b) => a.donor.since - b.donor.since)
      .map((row, index) => ({ ...row, rank: index + 1 }))
    : leaderboard
      .map((row) => ({ ...row, activePoints: Number(row[filter.field] ?? 0) }))
      .sort((a, b) => b.activePoints - a.activePoints || b.correct - a.correct || a.name.localeCompare(b.name, 'fr'))
      .map((row, index) => ({ ...row, rank: index + 1 }))`)
rp(`        <div className="lb-filters" role="group" aria-label="Filtrer par mode">`,
`        <button type="button" className="lb-scope-btn lb-donors-btn" aria-pressed={donorsOnly} onClick={() => setDonorsOnly((value) => !value)} title="Top donateurs, les premiers à avoir soutenu en premier">
          💎 Donateurs
        </button>
        <div className="lb-filters" role="group" aria-label="Filtrer par mode">`)
fs.writeFileSync(c, t)

// modal text
const m = 'e:/QUIZ/src/main.jsx'
let u = fs.readFileSync(m, 'utf8')
const rq = (a, b) => { if (!u.includes(a)) throw new Error('missing ' + a.slice(0, 50)); u = u.replace(a, b) }
rq("{ amount: 5, perk: 'Pour soutenir le site' }", "{ amount: 5, perk: '💖 Badge donateur à côté de ton pseudo' }")
rq("{ amount: 10, perk: 'Pour soutenir + badge custom à côté de ton pseudo (à venir)' }", "{ amount: 10, perk: '💎 Badge Top donateur + visible dans le classement des donateurs' }")
rq("{ amount: 25, perk: 'Pour soutenir + badges custom exclusifs + mise en avant dans le classement (à venir)' }", "{ amount: 25, perk: '💎 Tout ça + badge custom sur-mesure (à venir)' }")
rq("Pour les plus gros dons : badges personnalisés et plus de visibilité dans le classement. Ces avantages arrivent bientôt, je te contacterai pour les activer après ton don.", "Dès 5 € : badge donateur. Dès 10 € : badge Top donateur et place dans le classement des donateurs (les premiers à avoir soutenu sont en tête). Après ton don, connecte-toi avec ton compte Google et indique ton adresse e-mail dans la note PayPal : je l’active à la main.")
fs.writeFileSync(m, u)

