/**
 * Gestionnaire déterministe de sélection et de rotation des questions
 * ("Seed journalier" + suivi anti-répétition 48h par thème + priorité aux nouveautés).
 *
 * Fonctionne à la fois côté navigateur (localStorage) et côté serveur Node (multijoueur).
 */

export const QUESTION_HISTORY_KEY = 'qc-question-history'
export const ANTI_REPEAT_WINDOW_MS = 48 * 60 * 60 * 1000 // 48 heures (aujourd'hui + veille)

/**
 * Formate une date en clé locale YYYY-MM-DD (ex: "2026-12-09").
 */
export function todayDateKey(now = Date.now()) {
  const date = new Date(now)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Hachage déterministe cyrb128 : transforme une chaîne quelconque en 4 entiers 32 bits.
 */
export function cyrb128(str) {
  let h1 = 1779033703
  let h2 = 3144134277
  let h3 = 1013904242
  let h4 = 2773480762
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i)
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067)
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233)
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213)
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179)
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067)
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233)
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213)
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179)
  h1 ^= h2 ^ h3 ^ h4
  h2 ^= h1
  h3 ^= h1
  h4 ^= h1
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0]
}

/**
 * PRNG déterministe Mulberry32 : renvoie une fonction () => [0, 1).
 */
export function mulberry32(seed) {
  let a = seed >>> 0
  return function nextRandom() {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Construit le PRNG du jour à partir de YYYY-MM-DD + themeId + cycleNumber.
 */
export function createDailyRng(themeId = 'all', cycleNumber = 0, dateKey = todayDateKey()) {
  const seedString = `${dateKey}|${String(themeId)}|${Number(cycleNumber) || 0}`
  const [seed] = cyrb128(seedString)
  return mulberry32(seed)
}

/**
 * Mélange de Fisher-Yates déterministe avec un PRNG donné.
 */
export function seededShuffle(items, rng = Math.random) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/**
 * Identifiant stable d'une question : utilise son `id` unique, ou à défaut un hash
 * déterministe calculé sur son intitulé et sa catégorie (jamais l'index du tableau).
 */
export function stableQuestionId(question) {
  if (!question) return ''
  if (typeof question.id === 'string' && question.id.trim()) return question.id.trim()
  if (typeof question.id === 'number' && Number.isFinite(question.id)) return String(question.id)
  const basis = `${question.category ?? ''}|${question.prompt ?? ''}`
  const [h1, h2] = cyrb128(basis)
  return `q-${h1.toString(36)}-${h2.toString(36)}`
}

/**
 * Détermine dynamiquement la clé de thème pour un ensemble de réglages ou une question
 * (aucune liste de thèmes codée en dur).
 */
export function resolveThemeKey(settingsOrTheme) {
  if (typeof settingsOrTheme === 'string' && settingsOrTheme.trim()) return settingsOrTheme.trim()
  if (!settingsOrTheme || typeof settingsOrTheme !== 'object') return 'all'
  const themes = Array.isArray(settingsOrTheme.themes) ? settingsOrTheme.themes.filter(Boolean) : []
  const blindGenres = Array.isArray(settingsOrTheme.blindGenres) ? settingsOrTheme.blindGenres.filter(Boolean) : []
  if (blindGenres.length) return `blind:${[...blindGenres].sort().join('+')}`
  if (themes.length === 1) return themes[0]
  if (themes.length > 1) return `mix:${[...themes].sort().join('+')}`
  return 'all'
}

export function createEmptySeenHistory() {
  return { version: 2, played: {}, cycles: {} }
}

/**
 * Normalise un historique brut (accepte aussi l'ancien format tableau ['id1', 'id2']).
 */
export function normalizeSeenHistory(raw, fallbackNow = Date.now()) {
  const out = createEmptySeenHistory()
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (typeof id === 'string' && id) out.played[id] = fallbackNow
    }
    return out
  }
  if (!raw || typeof raw !== 'object') return out

  if (raw.played && typeof raw.played === 'object') {
    for (const [id, ts] of Object.entries(raw.played)) {
      const n = Number(ts)
      if (typeof id === 'string' && id && Number.isFinite(n) && n > 0) {
        out.played[id] = n
      }
    }
  }

  if (raw.cycles && typeof raw.cycles === 'object') {
    for (const [themeKey, entry] of Object.entries(raw.cycles)) {
      if (!entry || typeof entry !== 'object') continue
      const cycle = Math.max(0, Math.floor(Number(entry.cycle) || 0))
      const seen = Array.isArray(entry.seen)
        ? [...new Set(entry.seen.filter((id) => typeof id === 'string' && id))]
        : []
      out.cycles[themeKey] = { cycle, seen }
    }
  }
  return out
}

/**
 * Fusionne plusieurs historiques (ex: union des joueurs d'un salon multijoueur + serveur).
 * Conserve le timestamp le plus récent pour chaque question et l'union des IDs vus par thème.
 */
export function mergeSeenHistories(...histories) {
  const merged = createEmptySeenHistory()
  for (const raw of histories) {
    const h = normalizeSeenHistory(raw)
    for (const [id, ts] of Object.entries(h.played)) {
      if (!merged.played[id] || ts > merged.played[id]) {
        merged.played[id] = ts
      }
    }
    for (const [themeKey, entry] of Object.entries(h.cycles)) {
      const target = merged.cycles[themeKey] ?? { cycle: 0, seen: [] }
      if (entry.cycle > target.cycle) {
        // Un cycle plus avancé repart d'un ensemble de vus plus récent,
        // tout en conservant l'union si les cycles sont égaux.
        target.cycle = entry.cycle
        target.seen = [...entry.seen]
      } else if (entry.cycle === target.cycle) {
        target.seen = [...new Set([...target.seen, ...entry.seen])]
      }
      merged.cycles[themeKey] = target
    }
  }
  return merged
}

/**
 * Indique si une question a été jouée aujourd'hui ou dans les dernières 48 heures.
 */
export function isRecentlyPlayed(playedAt, now = Date.now(), windowMs = ANTI_REPEAT_WINDOW_MS) {
  if (!Number.isFinite(playedAt) || playedAt <= 0) return false
  if (todayDateKey(playedAt) === todayDateKey(now)) return true
  return now - playedAt < windowMs
}

/**
 * Sélectionne `count` questions pour un thème donné selon les règles :
 * - Étape A : Priorité absolue aux questions inédites du cycle (incluant tout ajout récent).
 * - Étape B : Si le cycle actuel ne suffit pas, démarre un nouveau cycle (cycle + 1) en
 *   excluant impérativement les questions jouées aujourd'hui ou ces dernières 48h
 *   (sauf si la taille totale du thème est inférieure à `count`).
 * - Mélange déterministe via le seed journalier (`YYYY-MM-DD + themeId + cycleNumber`).
 *
 * Retourne `{ selected, freshCount, cycleUsed, rng, nextHistory }`.
 */
export function selectQuestionsForTheme({
  pool,
  themeId = 'all',
  count = 5,
  history,
  now = Date.now(),
}) {
  const cleanHistory = normalizeSeenHistory(history, now)
  const themeKey = resolveThemeKey(themeId)
  const cycleEntry = cleanHistory.cycles[themeKey] ?? { cycle: 0, seen: [] }
  const cycleSeen = new Set(cycleEntry.seen)
  const dateKey = todayDateKey(now)

  // Associe chaque question à son identifiant stable.
  const entries = (Array.isArray(pool) ? pool : []).map((question) => ({
    question,
    id: stableQuestionId(question),
  }))

  // Étape A : questions pas encore vues dans le cycle actuel (détecte automatiquement les ajouts).
  const unseenInCycle = entries.filter(({ id }) => !cycleSeen.has(id))
  const rngA = createDailyRng(themeKey, cycleEntry.cycle, dateKey)
  const shuffledFresh = seededShuffle(unseenInCycle, rngA)

  const picked = []
  const pickedIds = new Set()

  for (const item of shuffledFresh) {
    if (picked.length >= count) break
    // Même dans le cycle courant, on évite toute question jouée < 48h dans un autre mode/mix.
    if (isRecentlyPlayed(cleanHistory.played[item.id], now)) continue
    picked.push(item.question)
    pickedIds.add(item.id)
  }

  let cycleUsed = cycleEntry.cycle
  let nextCycleSeen = [...cycleSeen]

  // Étape B : si pas assez de questions inédites hors 48h, on ouvre un nouveau cycle.
  if (picked.length < count) {
    cycleUsed = cycleEntry.cycle + 1
    nextCycleSeen = []
    const rngB = createDailyRng(themeKey, cycleUsed, dateKey)

    // Exclut impérativement les questions déjà choisies et celles jouées aujourd'hui / < 48h.
    const eligibleAfterReset = seededShuffle(
      entries.filter(({ id }) => !pickedIds.has(id) && !isRecentlyPlayed(cleanHistory.played[id], now)),
      rngB,
    )
    for (const item of eligibleAfterReset) {
      if (picked.length >= count) break
      picked.push(item.question)
      pickedIds.add(item.id)
    }

    // Repli ultime : uniquement si le thème ne contient pas assez de questions hors 48h
    // pour atteindre `count`, on complète par ordre d'ancienneté (les plus anciennes d'abord).
    if (picked.length < count) {
      const oldestFirst = seededShuffle(
        entries.filter(({ id }) => !pickedIds.has(id)),
        rngB,
      ).sort((a, b) => (cleanHistory.played[a.id] ?? 0) - (cleanHistory.played[b.id] ?? 0))

      for (const item of oldestFirst) {
        if (picked.length >= count) break
        picked.push(item.question)
        pickedIds.add(item.id)
      }
    }
  }

  const nextHistory = {
    version: 2,
    played: { ...cleanHistory.played },
    cycles: {
      ...cleanHistory.cycles,
      [themeKey]: { cycle: cycleUsed, seen: nextCycleSeen },
    },
  }

  return {
    selected: picked,
    freshCount: picked.length,
    cycleUsed,
    rng: createDailyRng(themeKey, cycleUsed, dateKey),
    nextHistory,
  }
}

/**
 * Étape C : marque une ou plusieurs questions comme jouées à l'instant `now`
 * dans l'historique global et dans le cycle du thème concerné.
 */
export function markQuestionsPlayed(history, questionsOrIds, themeId = 'all', now = Date.now()) {
  const next = normalizeSeenHistory(history, now)
  const themeKey = resolveThemeKey(themeId)
  const list = Array.isArray(questionsOrIds) ? questionsOrIds : [questionsOrIds]

  const ensureCycle = (key) => {
    if (!next.cycles[key]) next.cycles[key] = { cycle: 0, seen: [] }
    return next.cycles[key]
  }

  const mainCycle = ensureCycle(themeKey)
  for (const item of list) {
    const id = typeof item === 'string' ? item : stableQuestionId(item)
    if (!id) continue
    next.played[id] = now
    if (!mainCycle.seen.includes(id)) mainCycle.seen.push(id)

    // Si on connaît la catégorie propre de la question, on met aussi à jour son cycle dédié.
    if (item && typeof item === 'object') {
      const itemTheme = item.blind ? `blind:${item.category}` : (item.screen ?? item.category)
      if (itemTheme && itemTheme !== themeKey) {
        const subCycle = ensureCycle(itemTheme)
        if (!subCycle.seen.includes(id)) subCycle.seen.push(id)
      }
    }
  }
  return next
}

/**
 * Utilitaire de debug pour réinitialiser l'historique des questions (tout ou un thème précis).
 * Utilisable dans le code ou directement depuis la console navigateur (`window.resetQuestionHistory()`).
 */
export function resetQuestionHistory(themeId = null, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  let current = createEmptySeenHistory()
  if (storage) {
    try {
      const raw = JSON.parse(storage.getItem(QUESTION_HISTORY_KEY) || 'null')
      current = normalizeSeenHistory(raw)
    } catch { /* ignore */ }
  }

  if (!themeId) {
    const empty = createEmptySeenHistory()
    if (storage) {
      try { storage.setItem(QUESTION_HISTORY_KEY, JSON.stringify(empty)) } catch { /* ignore */ }
    }
    return empty
  }

  const key = resolveThemeKey(themeId)
  const next = {
    version: 2,
    played: { ...current.played },
    cycles: { ...current.cycles },
  }
  const removedIds = new Set(next.cycles[key]?.seen ?? [])
  delete next.cycles[key]
  for (const id of removedIds) {
    delete next.played[id]
  }
  if (storage) {
    try { storage.setItem(QUESTION_HISTORY_KEY, JSON.stringify(next)) } catch { /* ignore */ }
  }
  return next
}

