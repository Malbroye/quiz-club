import express from 'express'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, addPlayer, createRoom, creatorsCode, makeCode, mergeQuestionHistory, normalizeRoomCode, removePlayer, setConnected, tick, view } from '../shared/game.js'
import { questions } from '../shared/questions.js'
import { normalizeSeenHistory } from '../shared/questionSelector.js'
import { aimArcade, arcadeFrame, arcadeStep, tickArcade } from '../shared/arcade.js'
import { rentWinBonus } from '../shared/rents.js'
import { geoWinBonus } from '../shared/geo.js'
import { addRoomMessage } from '../shared/lobby-chat.js'
import { openAccounts, openSupabaseAccounts, verifyGoogleIdToken } from './accounts.js'
import { confirmStripeCheckoutSession, createCheckoutSession, handleStripeWebhook, sendPayPalDonationNotification, sendTestDonationNotification } from './payments.js'

try { process.loadEnvFile?.() } catch { /* Pas de fichier .env */ }

const isDevelopment = process.argv.includes('--dev')
const app = express()
app.disable('x-powered-by')
const server = createServer(app)

// Le jeu peut tourner dans l’iframe d’itch.io (html-classic.itch.zone) et
// appeler cette API en HTTPS. On autorise explicitement les origines itch,
// le site public et le développement local. Les jetons passent par l’en-tête
// Authorization (pas de cookie), donc pas besoin de credentials CORS.
const EXPLICIT_ORIGINS = new Set([
  'https://www.boulard.site',
  'https://boulard.site',
])
const ITCH_ORIGIN = /^https:\/\/(?:[a-z0-9-]+\.)*itch\.(?:zone|io)$/i
const LOCAL_ORIGIN = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i
// Page de retour après un paiement Stripe : les iframes itch.io ne peuvent pas
// afficher Stripe Checkout, on renvoie donc le donateur vers le site public.
const PUBLIC_SITE_URL = (process.env.PUBLIC_SITE_URL || 'https://www.boulard.site').replace(/\/+$/, '')
function isAllowedOrigin(origin) {
  if (!origin) return false
  return EXPLICIT_ORIGINS.has(origin) || ITCH_ORIGIN.test(origin) || LOCAL_ORIGIN.test(origin)
}
app.use('/api', (request, response, next) => {
  const origin = request.headers.origin
  if (origin && isAllowedOrigin(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin)
    response.setHeader('Vary', 'Origin')
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    response.setHeader('Access-Control-Max-Age', '86400')
  }
  if (request.method === 'OPTIONS') return response.sendStatus(204)
  next()
})

const socketIO = await import('socket.io').catch((error) => {
  if (!isDevelopment || error.code !== 'ERR_MODULE_NOT_FOUND' || !error.message.startsWith("Cannot find package 'socket.io'")) throw error
  console.warn('Mode solo uniquement. Pour activer les salons, lance npm install puis relance npm run dev.')
  return null
})
// A start action can include the host's ordered history for the whole question bank.
// The bank holds ~5000 questions, so the history payload can exceed 90 KB once a player
// has seen most of them. 512 KB leaves comfortable headroom while still capping abuse.
const io = socketIO && new socketIO.Server(server, {
  maxHttpBufferSize: 512 * 1024,
  cors: {
    origin(origin, callback) {
      callback(null, !origin || isAllowedOrigin(origin))
    },
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
  },
})
const storage = io && process.env.QUIZ_DB ? (await import('./storage.js')).openStorage(process.env.QUIZ_DB) : null
const rooms = new Map((storage?.load() ?? []).map((record) => {
  record.lastPhase = record.room.phase
  return [record.room.code, record]
}))
// Historique global des questions déjà posées (survit au redémarrage via SQLite).
let globalHistory = normalizeSeenHistory(storage?.loadHistory?.())
// On accepte plusieurs noms de variables (souvent mal nommées sur Render).
// L'URL Supabase est PUBLIQUE (pas un secret) : on la met en secours si elle manque,
// pour que la présence de la clé suffise à activer Supabase.
const DEFAULT_SUPABASE_URL = 'https://yyogfphldaibighftane.supabase.co'
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_KEY
const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || (supabaseKey ? DEFAULT_SUPABASE_URL : undefined)
const useSupabase = Boolean(supabaseUrl && supabaseKey)
const accounts = useSupabase
  ? openSupabaseAccounts({ url: supabaseUrl, key: supabaseKey })
  : openAccounts(process.env.QUIZ_ACCOUNTS_DB || 'data/quiz-accounts.sqlite')
console.log(`Comptes : ${useSupabase ? `Supabase (${supabaseUrl})` : 'SQLite local (data/quiz-accounts.sqlite)'}`)
Promise.resolve(accounts.loadGlobalHistory?.()).then((saved) => {
  if (saved) globalHistory = mergeQuestionHistory(globalHistory, saved)
}).catch(() => {})
if (process.env.RENDER && !useSupabase) {
  console.warn(`⚠️ Render SANS Supabase détecté (URL=${Boolean(supabaseUrl)}, clé=${Boolean(supabaseKey)}). Les données SQLite seront perdues à chaque déploiement. Ajoute SUPABASE_SERVICE_KEY dans Environment.`)
}
// L'ID client Google n'est pas un secret : il est embarqué dans le code côté client.
// Valeur par défaut pour que la connexion fonctionne sans variable d'environnement,
// y compris sur Render.
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '713606297228-uh797ncooqu9jmu8kg0j4n8p92oqj5i5.apps.googleusercontent.com'
// Email(s) du créateur : accès aux signalements (page /malbroye).
const OWNER_EMAILS = (process.env.ADMIN_EMAIL || 'diart.florian@gmail.com').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean)
const isReportsOwner = (player) => Boolean(player?.email && OWNER_EMAILS.includes(player.email.toLowerCase()))
// Anti-spam : sans rôle = 1 signalement par jour, avec un rôle = 5, admin = illimité.
function reportQuota(player) {
  if (!player) return 0
  if (player.role === 'admin' || isReportsOwner(player)) return Infinity
  return player.role ? 5 : 1
}
// Webhook Stripe : il doit recevoir le corps BRUT (non parsé) pour vérifier la signature,
// d'où express.raw, monté AVANT le parseur JSON global.
app.post('/api/stripe/webhook', express.raw({ type: '*/*' }), async (request, response) => {
  try {
    const result = await handleStripeWebhook({
      rawBody: request.body,
      signature: request.headers['stripe-signature'] || '',
      accounts,
      adminEmails: OWNER_EMAILS,
    })
    response.json({ ok: true, ...result })
  } catch (error) {
    response.status(400).json({ ok: false, error: error.message })
  }
})
app.use(express.json({ limit: '256kb' }))
app.get('/health', (_request, response) => response.json({
  ok: true,
  comptes: useSupabase ? 'supabase' : 'sqlite',
  supabaseUrl: Boolean(supabaseUrl),
  supabaseKey: Boolean(supabaseKey),
  stripeKey: Boolean(process.env.STRIPE_SECRET_KEY),
  stripeWebhook: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
  resendKey: Boolean(process.env.RESEND_API_KEY),
  emailUser: Boolean(process.env.EMAIL_USER),
  emailPass: Boolean(process.env.EMAIL_PASS),
  emailTo: Boolean(process.env.EMAIL_TO),
}))

// Résout l'image d'aperçu (og:image / image_src) d'une page citée en source
// d'une question, pour afficher l'illustration correspondante côté client.
app.get('/api/og-image', async (request, response) => {
  const raw = String(request.query?.url ?? '')
  let target
  try { target = new URL(raw) } catch { return response.status(400).json({ ok: false }) }
  if (!['https:', 'http:'].includes(target.protocol)) return response.status(400).json({ ok: false })
  // On refuse les adresses locales pour éviter de balayer le réseau interne.
  const host = target.hostname.toLowerCase()
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) {
    return response.status(400).json({ ok: false })
  }
  try {
    const page = await fetch(target, {
      headers: { 'User-Agent': 'QuizClub/1.2 (educational trivia; image preview)' },
      signal: AbortSignal.timeout(6000),
      redirect: 'follow',
    })
    if (!page.ok) return response.json({ ok: false })
    const html = await page.text()
    const og = /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i.exec(html)
      ?? /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i.exec(html)
      ?? /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i.exec(html)
      ?? /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i.exec(html)
    const image = og?.[1]?.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0*39;/g, "'") ?? null
    response.json({ ok: true, image })
  } catch {
    response.json({ ok: false })
  }
})
if (!io) app.use('/socket.io', (_request, response) => response.sendStatus(503))

const bearerToken = (request) => /^Bearer\s+(\S+)$/i.exec(request.headers.authorization || '')?.[1] ?? ''

app.get('/api/config', (_request, response) => response.json({
  googleClientId: GOOGLE_CLIENT_ID,
  comptes: useSupabase ? 'supabase' : 'sqlite',
  supabaseUrl: Boolean(supabaseUrl),
  supabaseKey: Boolean(supabaseKey),
}))

app.post('/api/auth/google', async (request, response) => {
  try {
    const profile = await verifyGoogleIdToken(request.body?.idToken, GOOGLE_CLIENT_ID)
    const player = await accounts.upsertPlayer(profile)
    const token = await accounts.createSession(player.id)
    response.json({ ok: true, token, player })
  } catch (error) {
    response.status(401).json({ ok: false, error: error.message })
  }
})

app.get('/api/me', async (request, response) => {
  const me = await accounts.me(bearerToken(request))
  if (!me) return response.status(401).json({ ok: false, error: 'Non connecté.' })
  response.json({ ok: true, ...me })
})

app.post('/api/me', async (request, response) => {
  const token = bearerToken(request)
  const player = await accounts.updateProfile(token, request.body ?? {})
  if (!player) return response.status(401).json({ ok: false, error: 'Non connecté.' })
  response.json({ ok: true, player })
})

app.get('/api/leaderboard', async (request, response) => {
  const scope = request.query?.scope === 'solo' ? 'solo' : 'multi'
  response.json({ ok: true, scope, players: await accounts.leaderboard(100, scope) })
})

app.post('/api/stats', async (request, response) => {
  const me = await accounts.me(bearerToken(request))
  if (!me) return response.status(401).json({ ok: false, error: 'Connecte-toi pour enregistrer tes scores.' })
  // Les stats envoyées par le client viennent toujours du mode solo local :
  // elles ne peuvent jamais gonfler le classement multijoueur.
  await accounts.recordStats(me.player.id, { ...(request.body ?? {}), scope: 'solo' })
  response.json({ ok: true })
})

app.get('/api/seen-questions', async (request, response) => {
  const token = bearerToken(request)
  const player = await accounts.playerByToken(token)
  if (!player) return response.status(401).json({ ok: false, error: 'Non connecté.' })
  response.json({ ok: true, seen: await accounts.getSeenQuestions(token) })
})

app.post('/api/seen-questions', async (request, response) => {
  const token = bearerToken(request)
  const player = await accounts.playerByToken(token)
  if (!player) return response.status(401).json({ ok: false, error: 'Non connecté.' })
  const ids = Array.isArray(request.body?.ids) ? request.body.ids.slice(0, 100) : []
  response.json({ ok: true, seen: await accounts.markSeenQuestions(token, ids) })
})

// ---------------------------------------------------------------------------
// Signalements de questions & messages d'amélioration (stockés dans Supabase).
// ---------------------------------------------------------------------------
app.post('/api/reports', async (request, response) => {
  const player = await accounts.playerByToken(bearerToken(request))
  if (!player) return response.status(401).json({ ok: false, error: 'Connecte-toi avec Google pour signaler une question.' })
  const body = request.body ?? {}
  const kind = body.kind === 'feedback' ? 'feedback' : 'question'
  const reason = String(body.reason ?? '').trim().slice(0, 60)
  const message = String(body.message ?? '').trim().slice(0, 800)
  const category = String(body.category ?? '').trim().slice(0, 40)
  const questionId = String(body.questionId ?? '').trim().slice(0, 80)
  const questionPrompt = String(body.questionPrompt ?? '').trim().slice(0, 400)
  if (kind === 'feedback' && !message) return response.status(400).json({ ok: false, error: 'Écris ton message pour nous aider à améliorer le jeu.' })
  if (kind === 'question' && !questionId && !questionPrompt) return response.status(400).json({ ok: false, error: 'Indique la question concernée.' })
  const quota = reportQuota(player)
  const since = Date.now() - 24 * 60 * 60 * 1000
  let used = 0
  try { used = await accounts.countRecentReports(player.id, since) } catch { /* compte inconnu : on laisse passer */ }
  if (quota !== Infinity && used >= quota) {
    const error = quota === 1
      ? 'Tu as déjà fait un signalement aujourd’hui. Reviens demain !'
      : `Limite atteinte : ${quota} signalements par jour. Reviens demain !`
    return response.status(429).json({ ok: false, error, remaining: 0 })
  }
  try {
    await accounts.createReport({
      playerId: player.id, playerEmail: player.email, playerName: player.name, playerRole: player.role,
      kind, category, questionId, questionPrompt, reason, message,
    })
  } catch (error) {
    console.error('Signalement non enregistré :', error?.message || error)
    return response.status(500).json({ ok: false, error: 'Signalement non enregistré. Réessaie dans un instant.' })
  }
  const remaining = quota === Infinity ? null : Math.max(0, quota - used - 1)
  response.json({ ok: true, remaining })
})

const sourceRoots = ['shared/questions', 'shared/banque']
const sourceFilesCache = []
function listSourceFiles(dir) {
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) listSourceFiles(full)
      else if (/\.(?:js|json)$/i.test(entry.name)) sourceFilesCache.push(full.replace(/\\/g, '/'))
    }
  } catch { /* noop */ }
}

function locateQuestionSource(q) {
  if (!q) return null
  if (!sourceFilesCache.length) sourceRoots.forEach(listSourceFiles)
  if (q.logo && q.id?.startsWith('logo-')) {
    const num = Number(q.id.slice(5))
    const brand = q.choices?.[q.answer] ?? q.id
    return { file: 'shared/questions/logos.json', line: Number.isFinite(num) ? num + 1 : null, search: brand }
  }
  if (q.pixel && q.id?.startsWith('pixel-')) {
    const needle = q.choices?.[q.answer] ?? q.media?.url ?? q.id
    return findInFile('shared/questions/pixel-bank.json', needle) ?? { file: 'shared/questions/pixel-bank.json', line: null, search: needle }
  }
  if (q.intrus) {
    return findInFile('shared/questions/intrus.js', q.prompt) ?? { file: 'shared/questions/intrus.js', line: null, search: q.prompt }
  }
  if (q.blind) {
    const needle = q.media?.youtubeId ?? q.blind?.title ?? q.id
    return findInFile('shared/questions/blindtest.js', needle) ?? { file: 'shared/questions/blindtest.js', line: null, search: needle }
  }
  const needle = (q.prompt && q.prompt.length >= 12 ? q.prompt.slice(0, 48) : q.choices?.[q.answer]) || q.id
  for (const file of sourceFilesCache) {
    const hit = findInFile(file, needle)
    if (hit) return hit
  }
  return { file: null, line: null, search: needle }
}

function findInFile(file, needle) {
  if (!needle) return null
  try {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/)
    const idx = lines.findIndex((line) => line.includes(needle))
    if (idx >= 0) return { file, line: idx + 1, search: needle }
  } catch { /* noop */ }
  return null
}

app.get('/api/admin/reports', async (request, response) => {
  const player = await accounts.playerByToken(bearerToken(request))
  if (!isReportsOwner(player)) return response.status(403).json({ ok: false, error: 'Accès réservé au créateur du site.' })
  const reports = await accounts.listReports('open', 200)
  const questionsById = new Map(questions.map((q) => [q.id, q]))
  const enriched = reports.map((report) => {
    const q = report.kind === 'question' && report.question_id ? questionsById.get(report.question_id) : null
    if (!q) return report
    const image = q.media?.url || q.media?.file || (q.media?.items?.[0]?.url || q.media?.items?.[0]?.file) || null
    const images = q.media?.items?.map((it) => it.url || it.file).filter(Boolean) ?? null
    return {
      ...report,
      questionDetails: {
        prompt: q.prompt,
        choices: q.choices ?? [],
        answer: q.answer,
        image,
        images: images?.length ? images : null,
        explanation: q.explanation ?? null,
        blind: q.blind ?? null,
        sourceLocation: locateQuestionSource(q),
      },
    }
  })
  response.json({ ok: true, reports: enriched })
})

app.post('/api/admin/reports/:id/resolve', async (request, response) => {
  const player = await accounts.playerByToken(bearerToken(request))
  if (!isReportsOwner(player)) return response.status(403).json({ ok: false, error: 'Accès réservé au créateur du site.' })
  await accounts.deleteReport(request.params.id)
  response.json({ ok: true })
})

app.post('/api/admin/leaderboard/reset', async (request, response) => {
  const player = await accounts.playerByToken(bearerToken(request))
  if (!isReportsOwner(player) && player?.role !== 'admin') {
    return response.status(403).json({ ok: false, error: 'Accès réservé au créateur du site.' })
  }
  try {
    await accounts.resetLeaderboard()
    response.json({ ok: true })
  } catch (error) {
    response.status(500).json({ ok: false, error: error?.message || 'Impossible de réinitialiser le classement.' })
  }
})

app.get('/api/admin/players', async (request, response) => {
  try {
    response.json({ ok: true, players: await accounts.listPlayers(bearerToken(request)) })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

app.post('/api/admin/player', async (request, response) => {
  try {
    const player = await accounts.setPlayerRole(bearerToken(request), request.body?.id, request.body ?? {})
    response.json({ ok: true, player })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

// Définit le montant total donné par un joueur (onglet Joueurs & rôles).
app.post('/api/admin/player/donation', async (request, response) => {
  try {
    const result = await accounts.setPlayerDonationTotal(bearerToken(request), request.body?.playerId, request.body?.amount)
    response.json({ ok: true, ...result })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

app.post('/api/admin/player/fake', async (request, response) => {
  try {
    const player = await accounts.createFakePlayer(bearerToken(request), request.body ?? {})
    response.json({ ok: true, player })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

app.delete('/api/admin/player/:id', async (request, response) => {
  try {
    await accounts.deletePlayer(bearerToken(request), request.params.id)
    response.json({ ok: true })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

// Dons PayPal : liste publique (classement) + gestion manuelle réservée aux admins.
app.get('/api/donors', async (_request, response) => {
  try {
    response.json({ ok: true, donors: await accounts.publicDonors() })
  } catch (error) {
    response.status(500).json({ ok: false, error: error?.message || 'Classement des donateurs indisponible.' })
  }
})

app.get('/api/admin/donors', async (request, response) => {
  try {
    response.json({ ok: true, ...(await accounts.adminDonors(bearerToken(request))) })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

app.post('/api/admin/donors', async (request, response) => {
  try {
    response.json({ ok: true, ...(await accounts.saveDonation(bearerToken(request), request.body ?? {})) })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

app.delete('/api/admin/donors/:id', async (request, response) => {
  try {
    response.json({ ok: true, ...(await accounts.removeDonation(bearerToken(request), request.params.id)) })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

// Dons par carte (Stripe Checkout) : crée une session avec les frais inclus,
// puis redirige le donateur vers la page de paiement hébergée par Stripe.
app.post('/api/stripe/checkout', async (request, response) => {
  try {
    const player = await accounts.playerByToken(bearerToken(request))
    const requestOrigin = request.headers.origin || `https://${request.headers.host}`
    const origin = ITCH_ORIGIN.test(requestOrigin) ? PUBLIC_SITE_URL : requestOrigin
    const rawLink = typeof request.body?.donorLink === 'string' ? request.body.donorLink.trim() : ''
    const donorLink = /^https?:\/\/[^\s]+$/i.test(rawLink) ? rawLink.slice(0, 240) : ''
    const session = await createCheckoutSession({ amount: request.body?.amount, player, pseudoFallback: request.body?.pseudo, origin, donorLink })
    // Garde une demande de lien (à valider par l'admin avant affichage sur le profil).
    if (donorLink && accounts.addDonorLinkRequest) {
      try { await accounts.addDonorLinkRequest({ player, url: donorLink, amount: request.body?.amount }) } catch { /* non bloquant */ }
    }
    response.json({ ok: true, ...session })
  } catch (error) {
    response.status(400).json({ ok: false, error: error.message })
  }
})

// Confirme un paiement Stripe au retour sur /?don=merci&session_id=cs_... et déclenche l'email admin
// (dédupliqué avec le webhook Stripe pour ne jamais envoyer deux fois le même email).
app.post('/api/stripe/confirm', async (request, response) => {
  try {
    const result = await confirmStripeCheckoutSession({
      sessionId: request.body?.sessionId,
      accounts,
      adminEmails: OWNER_EMAILS,
    })
    response.json({ ok: true, ...result })
  } catch (error) {
    response.status(400).json({ ok: false, error: error.message })
  }
})

// Anti-spam léger pour les notifications PayPal.Me (max 6 envois / 15 min par IP).
const paypalRateByIp = new Map()
app.post('/api/paypal/notify', async (request, response) => {
  try {
    const ip = String(request.headers['x-forwarded-for'] || request.socket?.remoteAddress || 'local').split(',')[0].trim()
    const now = Date.now()
    const recent = (paypalRateByIp.get(ip) ?? []).filter((ts) => now - ts < 15 * 60 * 1000)
    if (recent.length >= 6) {
      return response.status(429).json({ ok: false, error: 'Trop de notifications récentes, réessaie dans quelques minutes.' })
    }
    recent.push(now)
    paypalRateByIp.set(ip, recent)

    const player = await accounts.playerByToken(bearerToken(request))
    const rawLink = typeof request.body?.donorLink === 'string' ? request.body.donorLink.trim() : ''
    const donorLink = /^https?:\/\/[^\s]+$/i.test(rawLink) ? rawLink.slice(0, 240) : ''
    if (donorLink && Number(request.body?.amount) >= 10 && accounts.addDonorLinkRequest) {
      try { await accounts.addDonorLinkRequest({ player, url: donorLink, amount: request.body?.amount }) } catch { /* non bloquant */ }
    }
    const result = await sendPayPalDonationNotification({
      amount: request.body?.amount,
      player,
      pseudoFallback: request.body?.pseudo,
      paypalEmail: request.body?.paypalEmail,
      donorLink,
      confirmed: request.body?.confirmed === true,
      accounts,
      adminEmails: OWNER_EMAILS,
    })
    response.json({ ok: true, ...result })
  } catch (error) {
    response.status(400).json({ ok: false, error: error.message })
  }
})

// Demandes de lien à afficher sur le profil des donateurs (validation admin).
app.get('/api/admin/donor-links', async (request, response) => {
  try {
    response.json({ ok: true, links: await accounts.listDonorLinks(bearerToken(request)) })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

app.post('/api/admin/donor-links/:id', async (request, response) => {
  try {
    const links = await accounts.reviewDonorLink(bearerToken(request), request.params.id, request.body?.action === 'approve' ? 'approve' : 'reject')
    response.json({ ok: true, links })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

// Envoie un email de don « de test » (réservé aux admins) pour prévisualiser le rendu,
// avec l'email et le pseudo du compte admin connecté. Aucun paiement, aucune écriture.
app.post('/api/admin/test-donation', async (request, response) => {
  try {
    const player = await accounts.playerByToken(bearerToken(request))
    if (!player || (player.role !== 'admin' && !isReportsOwner(player))) throw new Error('Action réservée aux admins.')
    const result = await sendTestDonationNotification({ player, amount: request.body?.amount, adminEmails: OWNER_EMAILS })
    response.json({ ok: true, ...result })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

app.get('/api/style', async (_request, response) => response.json({ ok: true, style: await accounts.getStyle() }))

app.post('/api/style', async (request, response) => {
  try {
    response.json({ ok: true, style: await accounts.setStyle(bearerToken(request), request.body ?? {}) })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

app.get('/api/roles', async (_request, response) => response.json({ ok: true, roles: await accounts.getRoles() }))

app.post('/api/roles', async (request, response) => {
  try {
    response.json({ ok: true, roles: await accounts.setRoles(bearerToken(request), request.body?.roles) })
  } catch (error) {
    response.status(403).json({ ok: false, error: error.message })
  }
})

app.get('/api/open-rooms', (_request, response) => {
  const list = [...rooms.values()].filter((record) =>
    record.room.phase === 'lobby' && record.room.open === true && !record.room.arcade && record.room.code !== creatorsCode,
  ).map((record) => ({
    code: record.room.code,
    hostName: record.room.players.get(record.room.hostId)?.name ?? '',
    players: record.room.players.size,
    personality: Boolean(record.room.personality),
    rents: Boolean(record.room.rents),
    geo: Boolean(record.room.geo),
    blind: record.room.settings.blindGenres.length > 0,
    groupHome: record.room.groupHome,
  }))
  response.json({ ok: true, rooms: list })
})

if (isDevelopment) {
  const { createServer: createViteServer } = await import('vite')
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: { server },
    },
  })
  app.use(vite.middlewares)
} else {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url))
  app.use(express.static(dist, {
    setHeaders(response, filePath) {
      // index.html ne doit jamais être mis en cache (sinon il référence un vieux hash CSS/JS),
      // les assets hashés peuvent être mis en cache très longtemps.
      if (filePath.endsWith('index.html')) response.setHeader('Cache-Control', 'no-cache')
      else response.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    },
  }))
  app.get('/', (_request, response) => {
    response.setHeader('Cache-Control', 'no-cache')
    response.sendFile('index.html', { root: dist })
  })
  // Route SPA : les URL comme /malbroye servent l'application (sans casser les assets).
  app.use((request, response, next) => {
    if (request.method !== 'GET') return next()
    if (request.path.startsWith('/api') || request.path.startsWith('/socket.io')) return next()
    if (/\.[a-z0-9]+$/i.test(request.path)) return next()
    response.setHeader('Cache-Control', 'no-cache')
    response.sendFile('index.html', { root: dist })
  })
}

function roomMode(room) {
  if (room.rents) return room.rents.market === 'items' ? 'price' : 'rent'
  if (room.geo) return 'geo'
  if (room.bac) return 'bac'
  if (room.bomb) return 'bomb'
  if (room.fill) return 'fill'
  if (room.hangman) return 'hangman'
  if (room.personality) return 'personality'
  if (room.arcade) return 'arcade'
  if (room.settings.blindGenres.length > 0) return 'blind'
  if (room.settings.themes.length === 1 && room.settings.themes[0] === 'intrus') return 'intrus'
  if (room.settings.themes.length === 1 && room.settings.themes[0] === 'pixel') return 'pixel'
  if (room.settings.themes.length === 1 && room.settings.themes[0] === 'logos') return 'logos'
  return 'quiz'
}

function rentWinner(room) {
  const players = [...room.players.values()]
  if (!players.length) return null
  if (room.rents?.battle) {
    const alive = players.filter((player) => (player.hp ?? 0) > 0)
    const pool = alive.length ? alive : players
    return [...pool].sort((a, b) =>
      (b.hp ?? 0) - (a.hp ?? 0) || (b.score ?? 0) - (a.score ?? 0) || (b.correctCount ?? 0) - (a.correctCount ?? 0),
    )[0]
  }
  return [...players].sort((a, b) =>
    (b.score ?? 0) - (a.score ?? 0) || (b.correctCount ?? 0) - (a.correctCount ?? 0),
  )[0]
}

function arcadeWinner(room) {
  const snakes = room.arcade?.snakes
  if (!snakes?.length) return null
  const [first] = [...snakes].sort((a, b) =>
    Number(b.connectedAtFinish ?? true) - Number(a.connectedAtFinish ?? true) || (b.score ?? 0) - (a.score ?? 0),
  )
  return room.players.get(first.id) ?? null
}

function gameWinner(room, mode) {
  if (mode === 'rent') return rentWinner(room)
  if (mode === 'arcade') return arcadeWinner(room)
  if (mode === 'personality') return null
  return room.ranking?.[0] ?? null
}

async function recordFinalStats(record) {
  const mode = roomMode(record.room)
  // Le Pendu n'a pas encore de colonnes dédiées dans les statistiques de compte.
  if (mode === 'hangman') return
  const quizLike = mode === 'quiz' || mode === 'blind' || mode === 'intrus' || mode === 'pixel' || mode === 'logos'
  const winner = gameWinner(record.room, mode)
  const humanCount = [...record.room.players.values()].filter((player) => !player.bot).length
  // Une partie en ligne jouée seul (avec ou sans bots) compte en Solo,
  // pour empêcher le grind en solitaire sur le classement Multijoueur.
  const scope = humanCount >= 2 ? 'multi' : 'solo'
  for (const player of record.room.players.values()) {
    if (player.bot || !player.accountId) continue
    const stats = {
      scope,
      mode,
      won: Boolean(winner && winner.id === player.id),
      themes: ['quiz', 'intrus', 'pixel', 'logos'].includes(mode) ? record.room.settings.themes : [],
      blindGenres: mode === 'blind' ? record.room.settings.blindGenres : [],
    }
    if (quizLike) {
      Object.assign(stats, {
        points: player.score ?? 0,
        correct: player.correctCount ?? 0,
        wrong: player.wrongCount ?? 0,
        timeouts: player.timedOut ?? 0,
        responseMs: player.responseTimeTotal ?? 0,
        timedCorrect: player.timedCorrect ?? 0,
        bestStreak: player.bestStreak ?? 0,
        bestScore: player.score ?? 0,
      })
    } else if (mode === 'rent' || mode === 'price') {
      stats.points = (player.score ?? 0) + (player.id === winner?.id ? rentWinBonus : 0)
      stats.bestScore = player.score ?? 0
    } else if (mode === 'geo') {
      stats.points = (player.score ?? 0) + (player.id === winner?.id ? geoWinBonus : 0)
      stats.bestScore = player.score ?? 0
    } else if (mode === 'bac' || mode === 'bomb' || mode === 'fill' || mode === 'arcade') {
      stats.points = player.score ?? 0
      stats.bestScore = player.score ?? 0
    }
    await accounts.recordStats(player.accountId, stats)
  }
}

function publish(record, now = Date.now()) {
  const previousPhase = record.lastPhase
  record.lastPhase = record.room.phase
  const finalPhases = new Set(['final', 'rents-final', 'geo-final', 'bac-final', 'bomb-final', 'fill-final', 'lyrics-final', 'hangman-final', 'personality-final', 'arcade-final'])
  if (finalPhases.has(record.room.phase) && previousPhase !== record.room.phase) {
    recordFinalStats(record).catch((error) => console.error('Stats non enregistrées :', error?.message || error))
  }
  for (const [token, playerId] of record.tokens) {
    if (!record.room.players.has(playerId)) {
      record.tokens.delete(token)
      record.away.delete(playerId)
    }
  }
  storage?.save(record)
  for (const [id, socket] of record.sockets) {
    if (socket.connected) socket.emit('state', view(record.room, id, now))
  }
}

function attach(socket, record, id, token) {
  const previous = record.sockets.get(id)
  socket.data.session = { record, id, token }
  record.sockets.set(id, socket)
  record.away.delete(id)
  if (previous && previous !== socket) previous.disconnect()
  setConnected(record.room, id, true)
  record.room.touched = Date.now()
}

function closeRoom(record, hostId) {
  const { code } = record.room
  storage?.remove(code)
  rooms.delete(code)
  for (const [id, member] of record.sockets) {
    delete member.data.session
    if (id !== hostId) member.emit('room-closed')
  }
  record.sockets.clear()
  record.tokens.clear()
  record.away.clear()
}

function detach(socket, leaving = false) {
  const session = socket.data.session
  if (!session) return
  const { record, id, token } = session
  const current = record.sockets.get(id) === socket
  if (current && leaving && record.room.hostId === id) {
    closeRoom(record, id)
    return
  }
  delete socket.data.session
  if (!current) return
  record.sockets.delete(id)
  if (leaving) {
    record.tokens.delete(token)
    record.away.delete(id)
    removePlayer(record.room, id)
  } else {
    record.away.set(id, Date.now())
    setConnected(record.room, id, false)
  }
  record.room.touched = Date.now()
  publish(record)
}

io?.on('connection', (socket) => {
  let windowStart = Date.now()
  let events = 0

  function handle(event, callback) {
    socket.on(event, async (payload, reply) => {
      if (typeof reply !== 'function') return
      const now = Date.now()
      if (now - windowStart > 1000) {
        windowStart = now
        events = 0
      }
      if (++events > 30) return reply({ ok: false, error: 'Réessaie dans un instant.' })
      try {
        const result = await callback(payload, now)
        reply({ ok: true, ...result })
      } catch (error) {
        reply({ ok: false, error: error.message })
      }
    })
  }

  handle('enter', async (payload, now) => {
    if (socket.data.session) {
      const { record, id, token } = socket.data.session
      return { state: view(record.room, id, now), token, chat: record.chat ?? [] }
    }
    if (payload?.mode === 'resume') {
      const record = rooms.get(payload.code)
      if (!record) throw new Error('Ce salon est fermé ou a expiré.')
      const id = record.tokens.get(payload.token)
      if (!id || !record.room.players.has(id)) throw new Error('Ta place a expiré. Rejoins le salon avec son code.')
      attach(socket, record, id, payload.token)
      publish(record, now)
      return { state: view(record.room, id, now), token: payload.token, chat: record.chat ?? [] }
    }
    const token = randomUUID()
    let record
    let player
    if (payload?.mode === 'create') {
      if (rooms.size >= 500) throw new Error('Le serveur est plein. Réessaie dans quelques minutes.')
      let code
      do { code = makeCode() } while (rooms.has(code))
      const created = createRoom(payload.profile, {
        code, now,
        settings: payload.settings,
        personalityTest: payload.personalityTest,
        arcade: payload.arcade === true,
        rentGuess: payload.rentGuess === true,
        rentTotal: payload.rentTotal,
        rentDuration: payload.rentDuration,
        rentMarket: payload.rentMarket,
        rentBattle: payload.rentBattle === true,
        geoGuess: payload.geoGuess === true,
        geoTotal: payload.geoTotal,
        geoDuration: payload.geoDuration,
        geoMap: payload.geoMap,
        geoAllowSearch: payload.geoAllowSearch === true,
        bacGuess: payload.bacGuess === true,
        bacRounds: payload.bacRounds,
        bacDuration: payload.bacDuration,
        bacBlitz: payload.bacBlitz === true,
        bombGuess: payload.bombGuess === true,
        bombMode: payload.bombMode,
        bombLives: payload.bombLives,
        bombDuration: payload.bombDuration,
        fillGuess: payload.fillGuess === true,
        fillRounds: payload.fillRounds,
        fillDuration: payload.fillDuration,
        lyricsGuess: payload.lyricsGuess === true,
        lyricsRounds: payload.lyricsRounds,
        lyricsDuration: payload.lyricsDuration,
        hangmanGuess: payload.hangmanGuess === true,
        hangmanRounds: payload.hangmanRounds,
        hangmanRevealEvery: payload.hangmanRevealEvery,
        hangmanCategory: payload.hangmanCategory,
        groupHome: payload.groupHome === true,
      })
      player = created.player
      record = { room: created.room, tokens: new Map(), sockets: new Map(), away: new Map() }
      rooms.set(code, record)
    } else if (payload?.mode === 'join') {
      const code = normalizeRoomCode(payload.code)
      record = rooms.get(code)
      if (!record && code === creatorsCode) {
        // Easter egg : le code secret 768 rejoint (ou crée) le groupe des créateurs.
        const created = createRoom(payload.profile, { code, now, groupHome: true })
        player = created.player
        record = { room: created.room, tokens: new Map(), sockets: new Map(), away: new Map() }
        rooms.set(code, record)
      } else if (!record) {
        throw new Error('Salon introuvable. Vérifie le code.')
      } else {
        player = addPlayer(record.room, payload.profile)
      }
    } else {
      throw new Error('Action inconnue.')
    }
    const account = payload?.auth ? await accounts.playerByToken(payload.auth) : null
    const accountId = account?.id ?? null
    if (accountId) {
      player.accountId = accountId
      // Le profil de compte est la source de vérité pour l'identité et la personnalisation.
      if (account.name) player.name = account.name
      if (account.avatar) player.avatar = account.avatar
      player.picture = account.picture ?? null
      player.photo = account.photo ?? undefined
      player.photoPreview = account.photoPreview ?? undefined
      player.role = account.role ?? null
      player.badge = account.badge ?? null
      player.title = account.title ?? null
      player.color = account.color ?? null
      player.pillFont = account.pillFont ?? null
      player.pillSolid = account.pillSolid === true
      for (const key of [
        'nameColor', 'nameBackground', 'nameBackground2', 'nameBorderColor', 'nameFont', 'nameBold', 'nameItalic',
        'nameUppercase', 'nameDecoration', 'nameAnimation', 'nameSize', 'nameSpacing', 'namePaddingX', 'namePaddingY',
        'nameMarginX', 'nameMarginY', 'nameRadius', 'nameBorderWidth', 'nameShadow', 'nameBackdrop',
        'cardDesign', 'cardColor', 'cardSecondary', 'cardIntensity', 'cardBorderWidth', 'cardRadius',
        'badges', 'modeBadges', 'showRoleBadge', 'showRoleTitle', 'showRankMedal', 'showLeaderTag', 'showCurrentTag', 'showModeBadges', 'layout', 'photoMode', 'photoY', 'photoListY',
      ]) {
        if (account[key] !== undefined) player[key] = account[key]
      }
    }
    record.tokens.set(token, player.id)
    attach(socket, record, player.id, token)
    publish(record, now)
    return { state: view(record.room, player.id, now), token, chat: record.chat ?? [] }
  })

  handle('avatar-preview', (playerId) => {
    const session = socket.data.session
    if (!session || session.record.sockets.get(session.id) !== socket) throw new Error('Rejoins un salon pour voir la photo.')
    return { photo: session.record.room.players.get(playerId)?.photoPreview ?? null }
  })

  handle('chat-send', (text, now) => {
    const session = socket.data.session
    if (!session || session.record.sockets.get(session.id) !== socket) throw new Error('Rejoins un salon pour écrire.')
    const { record, id } = session
    const message = addRoomMessage(record, id, text, now, randomUUID())
    for (const member of record.sockets.values()) {
      if (member.connected) member.emit('chat-message', { code: record.room.code, message })
    }
  })

async function verifyStreetViewLocation(loc) {
  const raw = String(loc?.panoIdOrUrl || '').trim()
  if (raw && !raw.startsWith('streetview:')) return { ok: true }
  let lat = Number(loc?.lat)
  let lng = Number(loc?.lng)
  if (raw.startsWith('streetview:')) {
    const parts = raw.slice('streetview:'.length).split(',').map(Number)
    if (Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      lat = parts[0]
      lng = parts[1]
    }
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { ok: false }
  try {
    const payload = [
      ['apiv3'],
      [[null, null, lat, lng], 50],
      [null, ['fr', 'FR'], null, null, null, null, null, null, [2], null, [[[2, true, 2]]]],
      [[2, 6]],
    ]
    const resp = await fetch('https://maps.googleapis.com/$rpc/google.internal.maps.mapsjs.v1.MapsJsInternalService/SingleImageSearch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json+protobuf' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2500),
    })
    if (!resp.ok) return { ok: true }
    const data = await resp.json()
    const node = data?.[1]
    const sourceType = node?.[1]?.[0]
    const panoId = node?.[1]?.[1]
    if (sourceType !== 2 || typeof panoId !== 'string' || panoId.length < 12) return { ok: false }
    const coord = node?.[5]?.[0]?.[1]?.[0]
    const snapLat = Number(coord?.[2])
    const snapLng = Number(coord?.[3])
    const heading = Number(node?.[5]?.[0]?.[1]?.[2]?.[0])
    return {
      ok: true,
      lat: Number.isFinite(snapLat) ? snapLat : lat,
      lng: Number.isFinite(snapLng) ? snapLng : lng,
      heading: Number.isFinite(heading) ? Math.round(((heading % 360) + 360) % 360) : (Number(loc?.heading) || 0),
    }
  } catch {
    return { ok: true }
  }
}

async function ensureGeoRoundStreetView(record, now) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const session = record.room.geo
    if (!session || record.room.phase !== 'geo' || !session.round?.location) return
    const loc = session.round.location
    const check = await verifyStreetViewLocation(loc)
    if (check.ok) {
      if (Number.isFinite(check.lat) && Number.isFinite(check.lng)) {
        const updated = {
          ...loc,
          lat: Number(check.lat.toFixed(5)),
          lng: Number(check.lng.toFixed(5)),
          heading: check.heading,
          panoIdOrUrl: `streetview:${check.lat.toFixed(5)},${check.lng.toFixed(5)},${check.heading}`,
        }
        session.round.location = updated
        session.deck[session.index] = updated
      }
      return
    }
    try {
      act(record.room, record.room.hostId, { type: 'geo-reroll', round: session.index }, now)
    } catch {
      return
    }
  }
}

  handle('action', async (input, now) => {
    const session = socket.data.session
    if (!session) throw new Error('Rejoins un salon pour jouer.')
    if (input?.type === 'leave') {
      detach(socket, true)
      return
    }
    const { record, id } = session
    // Historique global des questions vues, conservé côté serveur (mémoire),
    // pour que les questions ne se répètent pas même si le cache du navigateur
    // est vidé ou si l'hôte change d'appareil.
    if (input?.type === 'start' || input?.type === 'ready') {
      input.history = mergeQuestionHistory(input.history, globalHistory)
    }
    act(record.room, id, input, now)
    if (record.room.geo && record.room.phase === 'geo' && (input?.type === 'start' || input?.type === 'next' || input?.type === 'geo-reroll')) {
      await ensureGeoRoundStreetView(record, Date.now())
    }
    if (input?.type === 'kick') {
      for (const [token, playerId] of record.tokens) {
        if (playerId === input.playerId) {
          record.tokens.delete(token)
          const kickedSocket = record.sockets.get(input.playerId)
          if (kickedSocket && kickedSocket !== socket) kickedSocket.emit('kicked')
          record.sockets.delete(input.playerId)
          record.away.delete(input.playerId)
          break
        }
      }
    }
    globalHistory = mergeQuestionHistory(globalHistory, record.room.questionHistory)
    if (input?.type === 'start' || input?.type === 'next') {
      storage?.saveHistory(globalHistory)
      accounts.saveGlobalHistory?.(globalHistory)
    }
    publish(record, now)
  })

  socket.on('disconnect', () => detach(socket))
  let lastAimAt = 0
  socket.on('arcade-aim', (angle) => {
    const session = socket.data.session
    const now = Date.now()
    if (!session?.record.room.arcade || now - lastAimAt < 25) return
    lastAimAt = now
    aimArcade(session.record.room, session.id, angle)
  })
})

setInterval(() => {
  const now = Date.now()
  for (const record of rooms.values()) {
    if (record.room.phase !== 'arcade' || !record.sockets.size) continue
    if (tickArcade(record.room, now)) {
      publish(record, now)
      continue
    }
    const frame = arcadeFrame(record.room, now)
    for (const socket of record.sockets.values()) socket.volatile.emit('arcade-frame', frame)
  }
}, arcadeStep).unref()

setInterval(() => {
  const now = Date.now()
  for (const [code, record] of rooms) {
    if (!record.sockets.size && now - record.room.touched > (record.room.phase === 'lobby' ? 120_000 : 1_800_000)) {
      rooms.delete(code)
      storage?.remove(code)
      continue
    }
    let changed = tick(record.room, now)
    if (record.room.phase === 'lobby') {
      for (const [token, id] of record.tokens) {
        const awaySince = record.away.get(id)
        if (awaySince == null || now - awaySince < 45_000) continue
        removePlayer(record.room, id)
        record.tokens.delete(token)
        record.away.delete(id)
        changed = true
      }
    }
    if (changed) {
      publish(record, now)
    }
  }
}, 100).unref()

const port = Number(process.env.PORT || (isDevelopment ? 3000 : 3001))
server.listen(port, '0.0.0.0', () => console.log(`La Bande de Quiz · http://localhost:${port}`))
