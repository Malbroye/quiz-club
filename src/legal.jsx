import React from 'react'
import './legal.css'

const CONTACT = 'contact@malbroye.fr'

const SECTIONS = [
  { path: '/mentions-legales', key: 'mentions', label: 'Mentions légales' },
  { path: '/cgv', key: 'cgv', label: 'Conditions de vente' },
  { path: '/confidentialite', key: 'confidentialite', label: 'Confidentialité' },
  { path: '/cookies', key: 'cookies', label: 'Cookies' },
  { path: '/contact', key: 'contact', label: 'Problème de paiement' },
]

const PAGES = {
  mentions: {
    title: 'Mentions légales',
    body: <>
      <h2>Éditeur du site</h2>
      <p>Le site <strong>boulard.site</strong> (« La Bande de Quiz ») est édité par <strong>Malbroye Studio — Florian Diart</strong>, entrepreneur individuel (micro-entreprise).</p>
      <ul>
        <li>SIREN : 941 519 795</li>
        <li>SIRET (siège) : 941 519 795 00012</li>
        <li>Forme juridique : entrepreneur individuel — micro-entreprise</li>
        <li>RCS : 941 519 795 R.C.S. Nîmes (inscrit au greffe de Nîmes le 14/10/2025)</li>
        <li>RNE : inscrit le 03/03/2025</li>
        <li>Numéro EUID : FR3003.941519795</li>
        <li>TVA non applicable, article 293 B du CGI</li>
      </ul>
      <p>Directeur de la publication : Florian Diart.<br />Contact : <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
      <h2>Hébergement</h2>
      <p>Le site est hébergé par <strong>Railway Corporation</strong> (<a href="https://railway.com" target="_blank" rel="noopener noreferrer">railway.com</a>).</p>
      <p>Base de données et comptes : <strong>Supabase</strong> (<a href="https://supabase.com" target="_blank" rel="noopener noreferrer">supabase.com</a>).</p>
      <h2>Paiements et services tiers</h2>
      <p>Les dons par carte sont traités par <strong>Stripe</strong> (<a href="https://stripe.com" target="_blank" rel="noopener noreferrer">stripe.com</a>), les dons PayPal par <strong>PayPal</strong> (<a href="https://paypal.com" target="_blank" rel="noopener noreferrer">paypal.com</a>). Les emails de notification sont envoyés via <strong>Resend</strong> (<a href="https://resend.com" target="_blank" rel="noopener noreferrer">resend.com</a>).</p>
      <h2>Propriété intellectuelle</h2>
      <p>Le nom, le design et le contenu du site sont la propriété de Malbroye Studio, sauf mentions contraires (images et contenus de sources tierces citées).</p>
    </>,
  },
  cgv: {
    title: 'Conditions générales de vente',
    body: <>
      <p>Dernière mise à jour : 2026.</p>
      <p>Le service est proposé par <strong>Malbroye Studio — Florian Diart</strong>, entrepreneur individuel (micro-entreprise), SIRET 941 519 795 00012, RCS 941 519 795 R.C.S. Nîmes. Contact : <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
      <h2>1. Objet</h2>
      <p>La Bande de Quiz est un site de jeux gratuits. Il permet aussi de <strong>contribuer à son fonctionnement</strong> (hébergement, développement) via une <strong>participation</strong> payante. Cette participation rémunère un <strong>service</strong> fourni par Malbroye Studio (version soutenue : badge libellé, classement des donateurs, éventuel lien mis en avant).</p>
      <h2>2. Prix</h2>
      <p>La participation est <strong>libre</strong>, avec un <strong>minimum de 1 €</strong>, en euros TTC (TVA non applicable, article 293 B du CGI). Les frais de traitement du paiement sont ajoutés au montant pour que le site reçoive bien le montant net choisi ; le total débité est affiché avant validation sur la page de paiement.</p>
      <h2>3. Paiement</h2>
      <p>Le paiement s’effectue par <strong>carte bancaire</strong> via Stripe, ou via <strong>PayPal</strong>. Aucune donnée de carte n’est stockée sur le site : elle est saisie directement chez Stripe ou PayPal.</p>
      <h2>4. Nature de la participation et fiscalité</h2>
      <p>La participation rémunère un <strong>service</strong> fourni par Malbroye Studio (micro-entreprise). Il ne s’agit <strong>pas d’un don ouvrant droit à une réduction d’impôt</strong> : <strong>aucun reçu fiscal n’est délivré</strong>. Les sommes encaissées constituent un revenu de l’activité, déclaré et soumis aux cotisations sociales et à l’impôt sur le revenu. Les avantages (badge, classement, lien mis en avant) sont des contreparties de la participation, activées manuellement.</p>
      <h2>5. Problème de paiement</h2>
      <p>En cas de problème (paiement débité sans que le don soit enregistré, montant erroné, double paiement, etc.), écris à <a href={`mailto:${CONTACT}`}>{CONTACT}</a> en joignant :</p>
      <ul>
        <li><strong>une capture d’écran</strong> du problème ou de la confirmation de paiement ;</li>
        <li><strong>une explication claire</strong> (ce qui s’est passé, le montant, la date) ;</li>
        <li>l’adresse e-mail utilisée pour le don.</li>
      </ul>
      <p>Le créateur (Florian Diart / Malbroye Studio) examine la demande et <strong>résout le problème</strong> (régularisation, remboursement via Stripe ou PayPal si nécessaire).</p>
      <h2>6. Remboursement</h2>
      <p>Les participations sont en principe non remboursables. Un remboursement peut toutefois être accordé en cas d’erreur ou de problème technique, sur demande via <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
      <h2>7. Responsabilité</h2>
      <p>Le site est fourni « en l’état ». Des interruptions ou des bugs peuvent survenir (maintenance, hébergeur, paiement). Le créateur met tout en œuvre pour les corriger au plus vite.</p>
      <h2>8. Droit applicable</h2>
      <p>Les présentes conditions sont soumises au droit français. En cas de litige, une solution amiable sera recherchée en priorité via <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
    </>,
  },
  confidentialite: {
    title: 'Politique de confidentialité',
    body: <>
      <h2>Données collectées</h2>
      <ul>
        <li>Identité du compte Google : adresse e-mail, nom affiché, photo de profil ;</li>
        <li>Pseudo, avatar et personnalisation de la carte ;</li>
        <li>Statistiques de jeu (parties, points, victoires) ;</li>
        <li>Participations (montant, date) et, si tu le fournis, le lien à mettre en avant.</li>
      </ul>
      <h2>Pourquoi</h2>
      <p>Ces données servent à faire fonctionner ton compte, le classement, les badges et le suivi des dons. Elles ne sont <strong>jamais revendues</strong>.</p>
      <h2>Qui les héberge</h2>
      <p>Les comptes et statistiques sont stockés chez <strong>Supabase</strong> ; le site est hébergé chez <strong>Railway</strong>. Les paiements sont traités par <strong>Stripe</strong> / <strong>PayPal</strong>, et les e-mails par <strong>Resend</strong>. Ces prestataires traitent les données pour leur part nécessaire.</p>
      <h2>Durée</h2>
      <p>Tes données sont conservées tant que ton compte existe. Tu peux demander la suppression de ton compte et de tes données.</p>
      <h2>Tes droits</h2>
      <p>Conformément au RGPD, tu peux demander l’accès, la rectification, la suppression ou t’opposer au traitement de tes données en écrivant à <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
    </>,
  },
  cookies: {
    title: 'Politique de cookies',
    body: <>
      <p>Le site utilise uniquement des <strong>cookies techniques et stockages locaux</strong> nécessaires à son fonctionnement :</p>
      <ul>
        <li><strong>Session de compte</strong> (<code>qc-account</code>) : pour rester connecté ;</li>
        <li><strong>Profil local</strong> (<code>qc-profile</code>) : pseudo et avatar avant connexion ;</li>
        <li><strong>Préférences</strong> : options, lecture vocale, historique des questions vues, « clin d’œil » symbolique.</li>
      </ul>
      <p>Il n’y a <strong>pas de cookies publicitaires</strong> ni de traçage à des fins marketing. Lors d’un paiement, Stripe et PayPal peuvent déposer leurs propres cookies sur leurs pages sécurisées.</p>
      <p>Tu peux supprimer ces données à tout moment en vidant le stockage local de ton navigateur (cela te déconnectera et réinitialisera tes préférences locales).</p>
      <p>Question ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
    </>,
  },
  contact: {
    title: 'Signaler un problème de paiement',
    body: <>
      <p>Un souci avec un don ? Pas de panique : le créateur peut le régler.</p>
      <h2>Comment faire</h2>
      <p>Écris à <a href={`mailto:${CONTACT}`}>{CONTACT}</a> en joignant :</p>
      <ol>
        <li><strong>Une capture d’écran</strong> du problème (ou de la confirmation de paiement) ;</li>
        <li><strong>Une explication claire</strong> : ce qui s’est passé, le montant, la date ;</li>
        <li>L’<strong>adresse e-mail</strong> utilisée pour le don (compte Google).</li>
      </ol>
      <h2>Ce qui se passe ensuite</h2>
      <p>Je (Florian Diart / Malbroye Studio) vérifie le paiement auprès de Stripe ou PayPal, puis je <strong>corrige</strong> : régularisation du don, activation du badge, ou <strong>remboursement</strong> si nécessaire. Objectif de réponse : sous 24 à 48 h.</p>
      <div className="legal-callout">
        <strong>Exemple de mail :</strong>
        <p>« Bonjour, j’ai fait un don de 5 € le 12/12 à 14h30 avec <em>monadresse@gmail.com</em>. Le paiement est passé sur ma banque mais je n’ai pas de badge. Capture en pièce jointe. Merci ! »</p>
      </div>
      <p><a className="button primary small" href={`mailto:${CONTACT}?subject=Probl%C3%A8me%20de%20paiement`}>✉️ Écrire à {CONTACT}</a></p>
    </>,
  },
}

function keyForPath(path) {
  const clean = String(path || '').replace(/\/+$/, '')
  const found = SECTIONS.find((section) => section.path === clean)
  return found?.key ?? 'mentions'
}

export function LegalPage({ path }) {
  const page = PAGES[keyForPath(path)] ?? PAGES.mentions
  return <main className="legal-page">
    <div className="legal-inner">
      <header className="legal-head">
        <a className="legal-brand" href="/">La Bande de Quiz</a>
        <a className="legal-back" href="/">← Retour au jeu</a>
      </header>
      <nav className="legal-nav" aria-label="Pages légales">
        {SECTIONS.map((section) => <a key={section.key} href={section.path} className={keyForPath(path) === section.key ? 'is-active' : ''}>{section.label}</a>)}
      </nav>
      <article className="legal-doc">
        <h1>{page.title}</h1>
        {page.body}
      </article>
      <footer className="legal-foot">
        <p>© {new Date().getFullYear()} Malbroye Studio — Florian Diart · SIRET 941 519 795 00012 · <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
      </footer>
    </div>
  </main>
}

export { SECTIONS as legalSections }
