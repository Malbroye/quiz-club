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
        // Railway (Free/Hobby) bloque le SMTP : on borne les délais pour ne jamais bloquer la requête.
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
      })
    }
  }
  return mailer
}

// Borne une promesse pour éviter qu'un envoi reste suspendu (ex. SMTP bloqué par l'hébergeur).
function withTimeout(promise, ms, label = 'envoi') {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Délai ${label} dépassé (${Math.round(ms / 1000)} s).`)), ms)),
  ])
}

// Envoie l'email de notification. Resend d'abord (HTTPS, seule méthode fiable sur
// Railway qui bloque le SMTP), puis repli Gmail SMTP pour le développement local.
// Retourne un statut pour pouvoir diagnostiquer (utile pour le bouton de test admin).
async function sendDonationEmail({ subject, html, recipients, throwOnError = false }) {
  if (!recipients.length) return { sent: false, reason: 'no-recipients' }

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
      console.error('Email de don (Resend) non envoyé :', error?.message || error)
      if (throwOnError) throw new Error(`Resend a refusé l’envoi : ${error?.message || error}`)
      return { sent: false, via: 'resend', error: error?.message || String(error) }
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
      console.error('Email de don (Gmail SMTP) non envoyé :', error?.message || error)
      if (throwOnError) throw new Error(`Gmail a refusé l’envoi : ${error?.message || error}`)
      return { sent: false, via: 'gmail', error: error?.message || String(error) }
    }
  }

  if (throwOnError) throw new Error('Aucun service email configuré : ajoute RESEND_API_KEY (recommandé sur Railway) ou EMAIL_USER + EMAIL_PASS.')
  return { sent: false, reason: 'not-configured' }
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
export async function createCheckoutSession({ amount, player, origin, donorLink }) {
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
      donorLink: typeof donorLink === 'string' ? donorLink.slice(0, 240) : '',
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
    donorLink: session.metadata?.donorLink || null,
    date: new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }),
  }

  // Notification par email : Gmail SMTP (EMAIL_TO) en priorité, sinon Resend (admins).
  const recipients = donationRecipients(adminEmails)
  await sendDonationEmail({
    subject: `💳 Nouveau don Stripe de ${payload.total}`,
    recipients,
    html: renderDonationEmail(payload),
  })

  return { received: true, handled: true, payload }
}

// Destinataires de l'email de don : EMAIL_TO si défini (Gmail), sinon les admins (Resend).
function donationRecipients(adminEmails) {
  return (process.env.EMAIL_TO
    ? process.env.EMAIL_TO.split(',')
    : (Array.isArray(adminEmails) ? adminEmails : []))
    .map((value) => String(value).trim())
    .filter(Boolean)
}

// Envoie un email de don « de test » depuis le compte admin connecté (sans paiement réel).
export async function sendTestDonationNotification({ player, amount = 5, adminEmails }) {
  const net = Number(amount) > 0 ? Number(amount) : 5
  const { netCents, totalCents, feeCents } = grossUp(net)
  const payload = {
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

// Gabarit HTML de l'email de don (design « carte » soigné, compatible clients mail).
function renderDonationEmail(payload) {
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
      <div style="background:linear-gradient(135deg,#ff2d6f 0%,#ff5a36 100%);padding:26px 28px 30px;color:#ffffff">
        <div style="font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;opacity:.9">La Bande de Quiz</div>
        <div style="font-size:22px;font-weight:800;margin-top:6px">💳 Nouveau don reçu</div>
        <div style="font-size:14px;opacity:.95;margin-top:8px">De la part de <strong>${escapeHtml(payload.pseudo || payload.email)}</strong>${payload.pseudo ? ' · ' + escapeHtml(payload.email) : ''}</div>
        <div style="font-size:42px;font-weight:900;line-height:1.1;margin-top:16px">${payload.total}</div>
        <div style="font-size:13px;opacity:.92;margin-top:3px">${payload.net} net après frais Stripe (${payload.fee})</div>
        ${testBadge}
      </div>
      <div style="padding:8px 28px 22px">
        <table role="presentation" style="width:100%;border-collapse:collapse">
          ${row('Donateur', escapeHtml(payload.email))}
          ${row('Pseudo', pseudo)}
          ${row('Don net', payload.net)}
          ${row('Frais Stripe', payload.fee)}
          ${row('Total débité', payload.total)}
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
