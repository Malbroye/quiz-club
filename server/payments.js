import Stripe from 'stripe'
import { Resend } from 'resend'
import nodemailer from 'nodemailer'

// Dons par carte bancaire (Stripe Checkout) + PayPal.Me + notifications email (Resend / Gmail SMTP).
// Aucune clé n'est stockée dans le code : tout passe par les variables d'environnement.

let stripeClient = null
let stripeChecked = false
function getStripe() {
  if (!stripeChecked) {
    stripeChecked = true
    if (process.env.STRIPE_SECRET_KEY) stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY)
  }
  return stripeClient
}

let resendClient = null
let resendChecked = false
function getResend() {
  if (!resendChecked) {
    resendChecked = true
    if (process.env.RESEND_API_KEY) resendClient = new Resend(process.env.RESEND_API_KEY)
  }
  return resendClient
}

let mailer = null
let mailerChecked = false
function getMailer() {
  if (!mailerChecked) {
    mailerChecked = true
    const user = process.env.EMAIL_USER
    const pass = process.env.EMAIL_PASS
    if (user && pass) {
      mailer = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass: String(pass).replace(/\s+/g, '') },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
      })
    }
  }
  return mailer
}

// Garde en mémoire les sessions Stripe déjà notifiées pour éviter tout doublon
// entre le retour client (/api/stripe/confirm) et le webhook (/api/stripe/webhook).
const notifiedStripeSessions = new Set()

function withTimeout(promise, ms, label = 'envoi') {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Délai ${label} dépassé (${Math.round(ms / 1000)} s).`)), ms)),
  ])
}

// Envoie l'email de notification : essaie Resend (HTTPS, fiable sur Railway) puis
// bascule automatiquement sur Gmail SMTP si Resend échoue ou n'est pas configuré.
async function sendDonationEmail({ subject, html, recipients, throwOnError = false }) {
  if (!recipients.length) {
    if (throwOnError) throw new Error('Aucun destinataire email configuré (EMAIL_TO ou ADMIN_EMAIL).')
    return { sent: false, reason: 'no-recipients' }
  }

  const errors = []
  const resend = getResend()
  if (resend) {
    try {
      const { error } = await withTimeout(
        resend.emails.send({
          from: process.env.RESEND_FROM || 'La Bande de Quiz <onboarding@resend.dev>',
          to: recipients,
          subject,
          html,
        }),
        15000,
        'd’envoi (Resend)',
      )
      if (error) throw new Error(error.message || 'Erreur Resend')
      return { sent: true, via: 'resend' }
    } catch (error) {
      const msg = error?.message || String(error)
      console.error('Email de don (Resend) non envoyé, tentative de repli SMTP :', msg)
      errors.push(`Resend: ${msg}`)
    }
  }

  const user = process.env.EMAIL_USER
  const mailerClient = getMailer()
  if (mailerClient && user) {
    try {
      await withTimeout(
        mailerClient.sendMail({
          from: `"La Bande de Quiz" <${user}>`,
          to: recipients.join(', '),
          subject,
          html,
        }),
        15000,
        'd’envoi (Gmail)',
      )
      return { sent: true, via: 'gmail' }
    } catch (error) {
      const msg = error?.message || String(error)
      console.error('Email de don (Gmail SMTP) non envoyé :', msg)
      errors.push(`Gmail: ${msg}`)
    }
  }

  if (errors.length) {
    if (throwOnError) throw new Error(`Échec d’envoi email (${errors.join(' | ')})`)
    return { sent: false, error: errors.join(' | ') }
  }

  if (throwOnError) throw new Error('Aucun service email configuré : ajoute RESEND_API_KEY ou EMAIL_USER + EMAIL_PASS.')
  return { sent: false, reason: 'not-configured' }
}

function feeConfig() {
  return {
    percent: Number(process.env.STRIPE_FEE_PERCENT ?? 1.5),
    fixedCents: Math.round(Number(process.env.STRIPE_FEE_FIXED_CENTS ?? 25)),
  }
}

const eur = (cents) => (Number(cents || 0) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'

export function grossUp(net) {
  const { percent, fixedCents } = feeConfig()
  const netCents = Math.round(net * 100)
  const totalCents = Math.ceil((netCents + fixedCents) / (1 - percent / 100))
  const feeCents = totalCents - netCents
  return { netCents, totalCents, feeCents }
}

// Crée une session de paiement Stripe (Checkout hébergé) avec {CHECKOUT_SESSION_ID}
// dans success_url pour confirmer et envoyer l'email dès le retour sur le site,
// même sans STRIPE_WEBHOOK_SECRET configuré.
export async function createCheckoutSession({ amount, player, pseudoFallback, origin, donorLink }) {
  const stripe = getStripe()
  if (!stripe) throw new Error('Paiement par carte indisponible : Stripe n’est pas configuré.')
  const net = Number(amount)
  if (!Number.isFinite(net) || net < 1 || net > 1000) throw new Error('Montant invalide : choisis entre 1 € et 1000 €.')
  const { netCents, totalCents, feeCents } = grossUp(net)
  const baseUrl = String(origin || '').replace(/\/$/, '') || 'https://www.boulard.site'
  const cleanPseudo = String(player?.name || pseudoFallback || '').trim().slice(0, 40)
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    submit_type: 'donate',
    allowed_payment_method_types: ['card'],
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: totalCents,
          product_data: {
            name: 'Soutenir La Bande de Quiz',
            description: `Don de ${eur(netCents)} net — ${eur(feeCents)} de frais Stripe inclus`,
          },
        },
      },
    ],
    customer_email: player?.email || undefined,
    metadata: {
      netCents: String(netCents),
      feeCents: String(feeCents),
      playerId: player?.id ?? '',
      playerName: cleanPseudo,
      accountEmail: player?.email ?? '',
      donorLink: typeof donorLink === 'string' ? donorLink.slice(0, 240) : '',
    },
    success_url: `${baseUrl}/?don=merci&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/?don=annule`,
  })
  return { url: session.url, netCents, totalCents, feeCents, net: eur(netCents), total: eur(totalCents), fee: eur(feeCents) }
}

async function processPaidStripeSession(session, { accounts, adminEmails }) {
  if (!session?.id) return { handled: false, reason: 'invalid-session' }
  if (session.payment_status !== 'paid') return { handled: false, reason: 'unpaid', status: session.payment_status }
  if (notifiedStripeSessions.has(session.id)) return { handled: true, duplicate: true }
  notifiedStripeSessions.add(session.id)

  const stripeEmail = session.customer_details?.email || session.customer_email || null
  const metaEmail = session.metadata?.accountEmail || null
  const totalCents = Number(session.amount_total) || 0
  const netCents = Number(session.metadata?.netCents) || totalCents
  const feeCents = Number(session.metadata?.feeCents) || Math.max(0, totalCents - netCents)

  let pseudo = session.metadata?.playerName || ''
  let accountEmail = metaEmail || stripeEmail
  const lookupEmail = metaEmail || stripeEmail
  if (lookupEmail && accounts?.playerByEmail) {
    try {
      const match = await accounts.playerByEmail(lookupEmail)
      if (match) {
        if (!pseudo) pseudo = match.name
        if (match.email) accountEmail = match.email
      }
    } catch { /* lookup facultatif */ }
  }

  const payload = {
    method: 'stripe',
    id: session.id,
    email: accountEmail || stripeEmail || 'inconnu',
    payerEmail: stripeEmail && stripeEmail !== accountEmail ? stripeEmail : null,
    pseudo: pseudo || null,
    net: eur(netCents),
    fee: eur(feeCents),
    total: eur(totalCents),
    donorLink: session.metadata?.donorLink || null,
    date: new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }),
  }

  const recipients = donationRecipients(adminEmails)
  const delivery = await sendDonationEmail({
    subject: `💳 Nouveau don Stripe de ${payload.total}${payload.pseudo ? ` (${payload.pseudo})` : ''}`,
    recipients,
    html: renderDonationEmail(payload),
  })
  if (!delivery.sent) {
    // Autorise une nouvelle tentative si l'envoi a échoué temporairement.
    notifiedStripeSessions.delete(session.id)
  }
  return { handled: true, sent: delivery.sent, via: delivery.via, payload }
}

// Vérifie directement auprès de l'API Stripe une session retournée sur /?don=merci&session_id=...
export async function confirmStripeCheckoutSession({ sessionId, accounts, adminEmails }) {
  const stripe = getStripe()
  if (!stripe) throw new Error('Stripe non configuré.')
  const cleanId = String(sessionId ?? '').trim()
  if (!/^cs_[a-zA-Z0-9_]{8,200}$/.test(cleanId)) throw new Error('Identifiant de session Stripe invalide.')
  const session = await stripe.checkout.sessions.retrieve(cleanId)
  return processPaidStripeSession(session, { accounts, adminEmails })
}

// Traite un événement webhook Stripe : fonctionne avec STRIPE_WEBHOOK_SECRET (signature)
// ou, s'il n'est pas défini, en re-vérifiant l'ID de session directement auprès de l'API Stripe.
export async function handleStripeWebhook({ rawBody, signature, accounts, adminEmails }) {
  const stripe = getStripe()
  if (!stripe) return { received: false, handled: false }

  let session = null
  if (process.env.STRIPE_WEBHOOK_SECRET) {
    let event
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET)
    } catch (error) {
      throw new Error(`Signature webhook invalide : ${error.message}`)
    }
    if (event.type !== 'checkout.session.completed') return { received: true, handled: false, type: event.type }
    session = event.data?.object ?? null
  } else {
    let parsed
    try {
      const text = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody ?? '')
      parsed = JSON.parse(text)
    } catch {
      throw new Error('Corps webhook invalide.')
    }
    if (parsed?.type !== 'checkout.session.completed') return { received: true, handled: false, type: parsed?.type }
    const sessionId = String(parsed?.data?.object?.id ?? '').trim()
    if (!/^cs_[a-zA-Z0-9_]{8,200}$/.test(sessionId)) throw new Error('Session Stripe introuvable.')
    session = await stripe.checkout.sessions.retrieve(sessionId)
  }

  const res = await processPaidStripeSession(session, { accounts, adminEmails })
  return { received: true, ...res }
}

// Envoie un email de notification lorsqu'un donateur passe par le bouton PayPal du site.
export async function sendPayPalDonationNotification({ amount, player, pseudoFallback, paypalEmail, donorLink, confirmed = false, accounts, adminEmails }) {
  const net = Number(amount)
  const cleanAmount = Number.isFinite(net) && net >= 1 && net <= 10000 ? net : 5
  const netCents = Math.round(cleanAmount * 100)
  const cleanPaypalEmail = typeof paypalEmail === 'string' && paypalEmail.includes('@') ? paypalEmail.trim().slice(0, 160) : ''

  let pseudo = String(player?.name || pseudoFallback || '').trim().slice(0, 40)
  let accountEmail = player?.email || ''

  const lookupEmail = accountEmail || cleanPaypalEmail
  if (lookupEmail && accounts?.playerByEmail) {
    try {
      const match = await accounts.playerByEmail(lookupEmail)
      if (match) {
        if (!pseudo) pseudo = match.name
        if (!accountEmail && match.email) accountEmail = match.email
      }
    } catch { /* lookup facultatif */ }
  }

  const displayEmail = accountEmail || cleanPaypalEmail || 'Non renseigné (donateur non connecté)'
  const payload = {
    method: 'paypal',
    confirmed: Boolean(confirmed),
    id: 'pp-' + Date.now().toString(36),
    email: displayEmail,
    payerEmail: cleanPaypalEmail && cleanPaypalEmail.toLowerCase() !== accountEmail.toLowerCase() ? cleanPaypalEmail : null,
    pseudo: pseudo || null,
    net: eur(netCents),
    fee: 'Selon PayPal',
    total: eur(netCents),
    donorLink: typeof donorLink === 'string' && /^https?:\/\/[^\s]+$/i.test(donorLink.trim()) ? donorLink.trim().slice(0, 240) : null,
    date: new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }),
  }

  const recipients = donationRecipients(adminEmails)
  const subject = confirmed
    ? `🅿️ Don PayPal confirmé de ${payload.total}${payload.pseudo ? ` (${payload.pseudo})` : ''}`
    : `🅿️ Don PayPal lancé sur le site (${payload.total})${payload.pseudo ? ` · ${payload.pseudo}` : ''}`
  const delivery = await sendDonationEmail({
    subject,
    recipients,
    html: renderDonationEmail(payload),
  })
  return { sent: delivery.sent, via: delivery.via, payload }
}

function donationRecipients(adminEmails) {
  return (process.env.EMAIL_TO
    ? process.env.EMAIL_TO.split(',')
    : (Array.isArray(adminEmails) ? adminEmails : []))
    .map((value) => String(value).trim())
    .filter(Boolean)
}

export async function sendTestDonationNotification({ player, amount = 5, adminEmails }) {
  const net = Number(amount) > 0 ? Number(amount) : 5
  const { netCents, totalCents, feeCents } = grossUp(net)
  const payload = {
    method: 'stripe',
    id: 'test-' + Date.now().toString(36),
    email: player?.email || 'test@exemple.fr',
    pseudo: player?.name || null,
    net: eur(netCents),
    fee: eur(feeCents),
    total: eur(totalCents),
    date: new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }),
    test: true,
  }
  const recipients = donationRecipients(adminEmails)
  const delivery = await sendDonationEmail({
    subject: `🧪 [TEST] Nouveau don Stripe de ${payload.total}`,
    recipients,
    html: renderDonationEmail(payload),
    throwOnError: true,
  })
  return { sentTo: recipients, via: delivery.via, payload }
}

function renderDonationEmail(payload) {
  const isPaypal = payload.method === 'paypal'
  const headerBg = isPaypal
    ? 'linear-gradient(135deg,#003087 0%,#0079c1 100%)'
    : 'linear-gradient(135deg,#ff2d6f 0%,#ff5a36 100%)'
  const headerTitle = isPaypal
    ? (payload.confirmed ? '🅿️ Don PayPal confirmé' : '🅿️ Don PayPal lancé depuis le site')
    : '💳 Nouveau don Stripe reçu'
  const headerSub = isPaypal
    ? (payload.confirmed
      ? 'Le joueur a confirmé avoir envoyé son don sur PayPal.Me — vérifie la réception sur ton compte PayPal.'
      : 'Le joueur a ouvert paypal.me/Malbroye depuis le site — vérifie la réception effective sur ton compte PayPal.')
    : `${payload.net} net après frais Stripe (${payload.fee})`

  const pseudo = payload.pseudo
    ? `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#ffe0ea;color:#c81e5b;font-weight:800;font-size:14px">${escapeHtml(payload.pseudo)}</span>`
    : '<span style="color:#9a9ab0">Non identifié</span>'
  const testBadge = payload.test
    ? '<div style="display:inline-block;margin-top:10px;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.22);font-size:12px;font-weight:700;letter-spacing:.04em">MODE TEST · aucun vrai paiement</div>'
    : ''
  const row = (label, value, extra = '') => `
    <tr>
      <td style="padding:11px 0;border-bottom:1px solid #f0f0f5;color:#8a8aa3;font-size:14px">${label}</td>
      <td style="padding:11px 0;border-bottom:1px solid #f0f0f5;text-align:right;font-size:15px;font-weight:700;color:#1b1b2f">${value}${extra}</td>
    </tr>`
  return `
  <div style="margin:0;padding:26px 16px;background:#f3f3f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1b1b2f">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 14px 40px rgba(24,24,60,.10)">
      <div style="background:${headerBg};padding:26px 28px 30px;color:#ffffff">
        <div style="font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;opacity:.9">La Bande de Quiz</div>
        <div style="font-size:22px;font-weight:800;margin-top:6px">${headerTitle}</div>
        <div style="font-size:14px;opacity:.95;margin-top:8px">De la part de <strong>${escapeHtml(payload.pseudo || payload.email)}</strong>${payload.pseudo ? ' · ' + escapeHtml(payload.email) : ''}</div>
        <div style="font-size:42px;font-weight:900;line-height:1.1;margin-top:16px">${payload.total}</div>
        <div style="font-size:13px;opacity:.92;margin-top:5px">${headerSub}</div>
        ${testBadge}
      </div>
      <div style="padding:8px 28px 22px">
        <table role="presentation" style="width:100%;border-collapse:collapse">
          ${row('Moyen', isPaypal ? 'PayPal (paypal.me/Malbroye)' : 'Carte bancaire (Stripe)')}
          ${row(isPaypal ? 'Compte / Email' : 'Donateur', escapeHtml(payload.email))}
          ${payload.payerEmail ? row(isPaypal ? 'Email PayPal indiqué' : 'Email carte Stripe', escapeHtml(payload.payerEmail)) : ''}
          ${row('Pseudo', pseudo)}
          ${isPaypal
            ? row('Montant sélectionné', payload.total)
            : `${row('Don net', payload.net)}${row('Frais Stripe', payload.fee)}${row('Total débité', payload.total)}`}
          ${row('Date', payload.date)}
          ${row('Référence', '<span style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;font-weight:600;color:#6b6b85">' + escapeHtml(payload.id) + '</span>')}
          ${payload.donorLink ? row('Lien à afficher', '<a href="' + escapeHtml(payload.donorLink) + '" style="color:#c81e5b;font-weight:700;text-decoration:none">' + escapeHtml(payload.donorLink) + '</a>') : ''}
        </table>
      </div>
      <div style="padding:16px 28px 26px">
        <div style="padding:14px 16px;border-radius:14px;background:#fff4f8;border:1px solid #ffe0ea;font-size:14px;line-height:1.5;color:#5a2740">
          💖 <strong>Pense à enregistrer ce don</strong> dans <a href="https://www.boulard.site/malbroye" style="color:#c81e5b;font-weight:700;text-decoration:none">/malbroye</a> avec l’email ci-dessus pour activer le badge donateur (💖 dès 5 €, 💎 dès 10 €).
        </div>
      </div>
      <div style="padding:15px 28px;background:#fafafc;color:#a0a0b5;font-size:12px;text-align:center">
        Envoyé automatiquement par La Bande de Quiz · www.boulard.site
      </div>
    </div>
  </div>`
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
}
