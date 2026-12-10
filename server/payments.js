import Stripe from 'stripe'
import { Resend } from 'resend'
import nodemailer from 'nodemailer'

// Dons par carte bancaire via Stripe Checkout + notification email via Resend.
// Aucune clé n'est stockée dans le code : tout passe par les variables d'environnement.
//   STRIPE_SECRET_KEY       → clé Stripe (sk_live_... ou clé restreinte rk_live_...) — obligatoire pour les paiements.
//   STRIPE_WEBHOOK_SECRET   → secret de signature du webhook (whsec_...) — obligatoire pour valider les paiements.
//   STRIPE_FEE_PERCENT      → % de frais Stripe (défaut 1,5 — cartes EEE / France).
//   STRIPE_FEE_FIXED_CENTS  → part fixe en centimes (défaut 25).
// Email de notification : au choix
//   Gmail SMTP : EMAIL_USER (adresse Gmail) + EMAIL_PASS (mot de passe d'application Google) + EMAIL_TO (destinataire)
//   ou Resend  : RESEND_API_KEY (re_...) + RESEND_FROM (expéditeur vérifié)
// Si EMAIL_USER/EMAIL_PASS sont définis, Gmail est utilisé en priorité ; sinon Resend.

// Les clients sont initialisés à la première utilisation (et non à l'import),
// car le .env n'est chargé qu'après les imports ESM (voir server/index.js).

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

// Envoi via Gmail SMTP (adresse Gmail + mot de passe d'application Google).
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
      })
    }
  }
  return mailer
}

// Envoie l'email de notification : Gmail SMTP en priorité, sinon Resend.
async function sendDonationEmail({ subject, html, recipients }) {
  if (!recipients.length) return
  const user = process.env.EMAIL_USER
  const mailerClient = getMailer()
  if (mailerClient && user) {
    try {
      await mailerClient.sendMail({
        from: `"La Bande de Quiz" <${user}>`,
        to: recipients.join(', '),
        subject,
        html,
      })
      return
    } catch (error) {
      console.error('Email de don (Gmail SMTP) non envoyé :', error?.message || error)
    }
  }
  const resend = getResend()
  if (resend) {
    try {
      await resend.emails.send({
        from: process.env.RESEND_FROM || 'La Bande de Quiz <onboarding@resend.dev>',
        to: recipients,
        subject,
        html,
      })
    } catch (error) {
      console.error('Email de don (Resend) non envoyé :', error?.message || error)
    }
  }
}

function feeConfig() {
  return {
    percent: Number(process.env.STRIPE_FEE_PERCENT ?? 1.5),
    fixedCents: Math.round(Number(process.env.STRIPE_FEE_FIXED_CENTS ?? 25)),
  }
}

// Formatage euros « à la française » depuis des centimes.
const eur = (cents) => (Number(cents || 0) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'

// Montant net (en €) → total à débiter (en centimes) pour que le donateur
// couvre les frais Stripe et que le compte reçoive bien le montant net demandé.
// Frais Stripe : `total × (percent / 100) + fixedCents`. On remonte donc :
//   total = (net + fixe) / (1 − taux)
// Arrondi au centime supérieur pour ne jamais recevoir moins que le net demandé.
export function grossUp(net) {
  const { percent, fixedCents } = feeConfig()
  const netCents = Math.round(net * 100)
  const totalCents = Math.ceil((netCents + fixedCents) / (1 - percent / 100))
  const feeCents = totalCents - netCents
  return { netCents, totalCents, feeCents }
}

// Crée une session de paiement Stripe (Checkout hébergé) pour un don.
export async function createCheckoutSession({ amount, player, origin }) {
  const stripe = getStripe()
  if (!stripe) throw new Error('Paiement par carte indisponible : Stripe n’est pas configuré.')
  const net = Number(amount)
  if (!Number.isFinite(net) || net < 1 || net > 1000) throw new Error('Montant invalide : choisis entre 1 € et 1000 €.')
  const { netCents, totalCents, feeCents } = grossUp(net)
  const baseUrl = String(origin || '').replace(/\/$/, '') || 'https://bande-de-quiz.fr'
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
      playerName: player?.name ?? '',
    },
    success_url: `${baseUrl}/?don=merci`,
    cancel_url: `${baseUrl}/?don=annule`,
  })
  return { url: session.url, netCents, totalCents, feeCents, net: eur(netCents), total: eur(totalCents), fee: eur(feeCents) }
}

// Traite un événement webhook Stripe (checkout terminé) : envoie un email de
// notification à l'admin avec l'email du donateur et son pseudo si on le connaît.
export async function handleStripeWebhook({ rawBody, signature, accounts, adminEmails }) {
  const stripe = getStripe()
  if (!stripe) return { received: false, handled: false }
  if (!process.env.STRIPE_WEBHOOK_SECRET) throw new Error('Webhook Stripe non configuré (STRIPE_WEBHOOK_SECRET manquant).')

  let event
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET)
  } catch (error) {
    throw new Error(`Signature webhook invalide : ${error.message}`)
  }

  if (event.type !== 'checkout.session.completed') return { received: true, handled: false, type: event.type }

  const session = event.data.object ?? {}
  const email = session.customer_details?.email || session.customer_email || null
  const totalCents = Number(session.amount_total) || 0
  const netCents = Number(session.metadata?.netCents) || totalCents
  const feeCents = Number(session.metadata?.feeCents) || 0

  // Pseudo : donné par les métadonnées si le donateur était connecté,
  // sinon retrouvé à partir de son email (compte Google lié).
  let pseudo = session.metadata?.playerName || ''
  let accountEmail = email
  if (email && accounts?.playerByEmail) {
    try {
      const match = await accounts.playerByEmail(email)
      if (match) {
        if (!pseudo) pseudo = match.name
        if (match.email) accountEmail = match.email
      }
    } catch { /* lookup facultatif */ }
  }

  const payload = {
    id: session.id,
    email: accountEmail || email || 'inconnu',
    pseudo: pseudo || null,
    net: eur(netCents),
    fee: eur(feeCents),
    total: eur(totalCents),
    date: new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }),
  }

  // Notification par email : Gmail SMTP (EMAIL_TO) en priorité, sinon Resend (admins).
  const recipients = (process.env.EMAIL_TO
    ? process.env.EMAIL_TO.split(',')
    : (Array.isArray(adminEmails) ? adminEmails : []))
    .map((value) => String(value).trim())
    .filter(Boolean)
  await sendDonationEmail({
    subject: `💳 Nouveau don Stripe de ${payload.total}`,
    recipients,
    html: `
      <div style="font-family:system-ui,Segoe UI,Roboto,Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#1b1b2f">
        <h2 style="margin:0 0 16px">💳 Nouveau don par carte (Stripe)</h2>
        <table style="border-collapse:collapse;width:100%;font-size:15px">
          <tr><td style="padding:8px 0;color:#777">Donateur (email)</td><td style="padding:8px 0;text-align:right"><strong>${escapeHtml(payload.email)}</strong></td></tr>
          <tr><td style="padding:8px 0;color:#777">Pseudo</td><td style="padding:8px 0;text-align:right"><strong>${escapeHtml(payload.pseudo || 'Non identifié')}</strong></td></tr>
          <tr><td style="padding:8px 0;color:#777">Don net</td><td style="padding:8px 0;text-align:right"><strong>${payload.net}</strong></td></tr>
          <tr><td style="padding:8px 0;color:#777">Frais Stripe</td><td style="padding:8px 0;text-align:right">${payload.fee}</td></tr>
          <tr><td style="padding:8px 0;color:#777;border-top:1px solid #eee">Total débité</td><td style="padding:8px 0;text-align:right;border-top:1px solid #eee"><strong>${payload.total}</strong></td></tr>
          <tr><td style="padding:8px 0;color:#777">Date</td><td style="padding:8px 0;text-align:right">${payload.date}</td></tr>
          <tr><td style="padding:8px 0;color:#777">Réf. Stripe</td><td style="padding:8px 0;text-align:right">${escapeHtml(payload.id)}</td></tr>
        </table>
        <p style="font-size:13px;color:#999;margin-top:20px">Pense à ajouter ce don dans /malbroye (avec l’email ci-dessus) pour activer le badge 💖/💎.</p>
      </div>
    `,
  })

  return { received: true, handled: true, payload }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
}
