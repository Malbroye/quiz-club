// Extrait la totalité des vidéos (id + titre) de playlists YouTube, en paginant
// via l'API interne "browse" (token continuation). Écrit le résultat brut en JSON.
import { writeFileSync } from 'node:fs'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

const PLAYLISTS = [
  { genre: 'blind-francais', name: 'Classique Français', list: 'PLzCXY-dIMh-VNZ8xB0_EqBGaV-AGBwdBL' },
  { genre: 'blind-80s', name: 'Années 80', list: ['PLmXxqSJJq-yXrCPGIT2gn8b34JjOrl4Xf', 'PLun_CS7whKh6quHrLiNrApbDBq-EOspBc'] },
  { genre: 'blind-90-2000', name: 'Années 1990-2000', list: 'PLwlugWU0QJTuAcPFZzaQ7vl2UVwnYVKe8' },
  { genre: 'blind-fr-2000', name: 'Chanson française 2000-2016', list: 'PLbAtcpPKcyrnUf0BIOHwibLk_pzsm2DRN' },
  { genre: 'blind-2020s', name: 'Années 2020', list: 'PLCyVw7TMSAuPlB0two-dng6ZyYoDz6OxU' },
  { genre: 'blind-pop', name: 'Pop Internationale', list: 'PLplXQ2cg9B_qrCVd1J_iId5SvP8Kf_BfS' },
  { genre: 'blind-rap', name: 'Rap Français', list: 'PLZt2YpN30WNWSgtys4Uif2zjXnY29Yj3N' },
  { genre: 'blind-rock', name: 'Rock', list: 'PL0GvsLQil0MmYC96KEs_7dTNsLm1PS6JX' },
  { genre: 'blind-electro', name: 'Électro & Dance', list: ['PLlRLo2zVtyOiekkyLXlhMSwzZ74Y1F4Lz', 'PLj3mmR7QACLpQ4f68fBB84INPVtHwo0wZ'] },
  { genre: 'blind-cine', name: 'Cinéma & BO', list: ['PLEiHuyQJJ1QVYQehdUjHap0MNJOGt6Kpa', 'PLDzOgN2eqZ2u-FNvSYns1P1gNclVK--CU'] },
  { genre: 'blind-rap-us', name: 'Rap US', list: 'PLwNv9Hhd8gZjeee8SBwokNf2JhqBvYqeB' },
  { genre: 'blind-rnb', name: 'R&B & Soul', list: ['PLi13rLFLL6Q8h6kbXHkXIKJJn9IX5Qtx5', 'PLWlo14KMbJNuSU4luz6sOf47w2XHvHwoe'] },
  { genre: 'blind-latino', name: 'Latino & Reggaeton', list: ['PLGQ8pTmtKE3LEy0h9NrVfci89psGTCQH6', 'PLXbZF9AyGdBU6Sv5BunQK5GsmTGvp8vqT'] },
  { genre: 'blind-reggae', name: 'Reggae & Dancehall', list: ['PLQxtYTS65qEqTGwNUuPzVcEPGY8Oa031q', 'PLw7aLrPJ8Hl24kczxvRoPECfTvAMsOwv1', 'PLPWk2-WmiJsWWABFSRuOoY86YsjOmL4lI'] },
  { genre: 'blind-metal', name: 'Metal', list: 'PLhQCJTkrHOwSX8LUnIMgaTq3chP1tiTut' },
  { genre: 'blind-kpop', name: 'K-Pop', list: 'PLFWnTRz9kjd__AsPFMkdw9G7P-NBhAlaf' },
  { genre: 'blind-anime', name: 'Anime & Openings', list: ['PLMWrgaLJtHC4Yav3Xp9Hrxnpgh9AE3r74', 'PL-LbshTQBjgSEpgIOTjD-qLx7NKVcL6LJ', 'PLzSjbEiFKZ_w9zWXjVSTLi5FUlcPHwQCc'] },
  { genre: 'blind-disney', name: 'Disney & Dessins Animés', list: ['PL1jgpnw5Zdm7SsOHkEU8w_nM-PNjfnYs6', 'PL2Tg2Ppj07xBVOnvB2rwCmq8qoc09jW5n', 'PLm90DCMQmtlkMAnN5D7ExgAfcK50-lWk3'] },
  { genre: 'blind-gaming', name: 'Jeux Vidéo (OST)', list: ['PLrnb8c3hFJatjyJ-wFMuFGANNoo7-LZsG', 'PL9qipSYBmJV1rjYFnf9f4mqR_Sp1Ro5No', 'PL9Ob3ua9wCurIBJwtufkgsg2LDvY_H34Z'] },
]

async function getText(url, opts = {}) {
  const r = await fetch(url, {
    method: opts.method ?? 'GET',
    body: opts.body,
    headers: { 'user-agent': UA, 'accept-language': 'fr-FR,fr;q=0.9', ...opts.headers },
  })
  return { status: r.status, text: await r.text() }
}

function collectLockups(obj, out) {
  if (!obj || typeof obj !== 'object') return
  if (Array.isArray(obj)) { obj.forEach((o) => collectLockups(o, out)); return }
  if (obj.lockupViewModel?.contentId) {
    const id = obj.lockupViewModel.contentId
    // ne garder que les vrais IDs de vidéos (11 caractères) — exclut les playlists liées (PL…)
    if (/^[\w-]{11}$/.test(id)) {
      const v = obj.lockupViewModel
      out.push({ id, title: v.metadata?.lockupMetadataViewModel?.title?.content ?? '' })
    }
  }
  for (const k in obj) collectLockups(obj[k], out)
}

const tokenRegex = /"token":"(4qmFsg[A-Za-z0-9%_=-]+)"/g
function tokensOf(text) {
  return [...new Set([...text.matchAll(tokenRegex)].map((m) => m[1]))]
}

async function extractPlaylist(listId) {
  const initial = await getText(`https://www.youtube.com/playlist?list=${listId}`)
  const key = initial.text.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1]
  const clientVersion = initial.text.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1] ?? '2.20241201.01.00'
  const data = JSON.parse(initial.text.match(/var ytInitialData = (\{.*?\});<\/script>/s)[1])
  const items = []
  collectLockups(data, items)
  // Le premier token "4qmFsg" de la page est celui du bouton « charger plus ».
  const initialTokens = tokensOf(initial.text)
  let token = initialTokens[0]
  let rounds = 0
  while (token && rounds < 12) {
    rounds += 1
    const body = JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion, hl: 'fr', gl: 'FR' } },
      continuation: token,
    })
    const resp = await getText(`https://www.youtube.com/youtubei/v1/browse?key=${key}&prettyPrint=false`, {
      headers: { 'content-type': 'application/json' },
      method: 'POST',
      body,
    })
    let json
    try { json = JSON.parse(resp.text) } catch { break }
    const before = items.length
    const contItems = json?.onResponseReceivedActions?.flatMap((a) => a?.appendContinuationItemsAction?.continuationItems ?? []) ?? []
    collectLockups(contItems, items)
    const nextCandidates = tokensOf(resp.text).filter((t) => t !== token)
    token = nextCandidates[0] ?? null
    if (items.length === before) break
  }
  return { items, rounds }
}

const result = {}
for (const { genre, name, list } of PLAYLISTS) {
  process.stdout.write(`${name} … `)
  try {
    const listIds = Array.isArray(list) ? list : [list]
    const items = []
    let rounds = 0
    for (const id of listIds) {
      const part = await extractPlaylist(id)
      items.push(...part.items)
      rounds += part.rounds
    }
    // dédoublonnage
    const seen = new Set()
    const unique = items.filter((it) => it.id && !seen.has(it.id) && seen.add(it.id))
    result[genre] = { name, list, count: unique.length, rounds, items: unique }
    console.log(`${unique.length} titres (${rounds} pages)`)
  } catch (error) {
    result[genre] = { name, list, count: 0, error: String(error) }
    console.log('ERREUR', String(error))
  }
}

writeFileSync(new URL('./playlists-raw.json', import.meta.url), JSON.stringify(result, null, 2))
console.log('\nÉcrit dans scripts/playlists-raw.json')
