import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, Flag, MessageCircle, RefreshCw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { questions as allQuestions } from '../shared/questions.js'
import { Backdrop } from './backdrop.jsx'
import { AdminPanel, DonationAdmin, DonorLinksAdmin, GoogleSignInButton } from './account.jsx'
import './report.css'

// Motifs proposés selon le type de signalement.
const QUESTION_REASONS = ['Mauvaise réponse', 'Question mal formulée', 'Image incorrecte', 'Faute d’orthographe', 'Autre']
const FEEDBACK_REASONS = ['Problème d’affichage', 'Bug', 'Suggestion', 'Autre']

export function ReportButton({ question, onOpen }) {
  return <button type="button" className="report-trigger" title="Signaler cette question" onClick={() => onOpen({ kind: 'question', question })}>
    <Flag size={13} aria-hidden="true" />
    <span>Signaler</span>
  </button>
}

export function ReportModal({ account, target, onClose }) {
  const question = target?.question
  const [kind, setKind] = useState(question ? 'question' : 'feedback')
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState('idle') // idle | sending | sent | error
  const [error, setError] = useState('')
  const [remaining, setRemaining] = useState(null)
  const logged = Boolean(account?.session?.token)

  const submit = async (event) => {
    event.preventDefault()
    if (status === 'sending') return
    if (!logged) {
      setStatus('error')
      setError('Connecte-toi avec Google pour envoyer un signalement.')
      return
    }
    setStatus('sending')
    setError('')
    try {
      const data = await account.request('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          questionId: question?.id,
          questionPrompt: question?.prompt,
          category: question?.category ?? question?.screen,
          reason,
          message,
        }),
      })
      setRemaining(data.remaining ?? null)
      setStatus('sent')
    } catch (problem) {
      setStatus('error')
      setError(problem.message)
    }
  }

  const title = kind === 'question' ? 'Signaler une question' : 'Signaler un problème'
  return <Backdrop onClose={onClose} label={title} cardClassName="report-modal">
    <form className="report-form" onSubmit={submit}>
      <header className="report-head">
        <span className="report-icon" aria-hidden="true">{kind === 'question' ? <Flag size={22} /> : <MessageCircle size={22} />}</span>
        <div>
          <h2>{title}</h2>
          <p>Ton signalement arrive directement sur la page du créateur.</p>
        </div>
      </header>

      {!logged && <div className="report-login">
        <p><AlertTriangle size={16} aria-hidden="true" /> Il faut être connecté avec Google pour envoyer un signalement.</p>
        <GoogleSignInButton clientId={account?.googleClientId} onLogin={(idToken) => account.loginWithGoogle(idToken).catch((problem) => { setStatus('error'); setError(problem.message) })} />
      </div>}

      {status === 'sent' ? <div className="report-sent" role="status">
        <span className="report-sent-icon"><Sparkles size={22} /></span>
        <strong>Merci, c’est envoyé !</strong>
        <p>Le créateur va vérifier ça rapidement.{remaining != null ? ` Il te reste ${remaining} signalement${remaining > 1 ? 's' : ''} aujourd’hui.` : ''}</p>
        <button type="button" className="button primary w-full justify-center" onClick={onClose}>Fermer</button>
      </div> : <>
        {question && <div className="report-question">
          <span>Question signalée</span>
          <strong>{question.prompt ? question.prompt.slice(0, 140) : 'Image du mode Pixel'}</strong>
          <small>{question.id}{question.category ? ' · ' + question.category : ''}</small>
        </div>}

        <div className="report-field">
          <span className="field-label">Type</span>
          <div className="report-pills">
            <button type="button" aria-pressed={kind === 'question'} onClick={() => { setKind('question'); setReason('') }}>Question</button>
            <button type="button" aria-pressed={kind === 'feedback'} onClick={() => { setKind('feedback'); setReason('') }}>Problème / suggestion</button>
          </div>
        </div>

        <div className="report-field">
          <span className="field-label">Motif</span>
          <div className="report-chips">
            {(kind === 'question' ? QUESTION_REASONS : FEEDBACK_REASONS).map((label) => <button
              type="button"
              key={label}
              className="report-chip"
              aria-pressed={reason === label}
              onClick={() => setReason(reason === label ? '' : label)}
            >{label}</button>)}
          </div>
        </div>

        <label className="report-field">
          <span className="field-label">{kind === 'question' ? 'Détails (facultatif)' : 'Ton message'}</span>
          <textarea
            value={message}
            maxLength={800}
            rows={4}
            required={kind === 'feedback'}
            placeholder={kind === 'question' ? 'Explique ce qui ne va pas avec cette question…' : 'Décris le problème ou ton idée pour améliorer le jeu…'}
            onChange={(event) => setMessage(event.target.value)}
          />
        </label>

        {error && <p className="error-text" role="alert">{error}</p>}

        <div className="report-actions">
          <button type="button" className="button secondary" onClick={onClose}>Annuler</button>
          <button type="submit" className="button primary" disabled={status === 'sending'}>
            {status === 'sending' ? <><RefreshCw size={16} className="spin" /> Envoi…</> : <><Check size={16} /> Envoyer</>}
          </button>
        </div>
        {logged && <p className="field-note">Sans rôle : 1 signalement par jour · Membres : 5 par jour · Créateur : illimité.</p>}
      </>}
    </form>
  </Backdrop>
}

// ---------------------------------------------------------------------------
// Page /malbroye : les signalements reçus, réservés au créateur (email admin).
// ---------------------------------------------------------------------------
export function AdminReports({ account }) {
  const [reports, setReports] = useState(null)
  const [error, setError] = useState('')
  const [forbidden, setForbidden] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [loading, setLoading] = useState(false)
  const [confirmWipe, setConfirmWipe] = useState(false)
  const [wiping, setWiping] = useState(false)
  const [wipeNotice, setWipeNotice] = useState('')
  const [tab, setTab] = useState('donations')
  const questionsById = useMemo(() => new Map(allQuestions.map((q) => [q.id, q])), [])
  const detailsFor = (report) => {
    if (report.questionDetails) return report.questionDetails
    const q = report.question_id ? questionsById.get(report.question_id) : null
    if (!q) return null
    const image = q.media?.url || q.media?.file || (q.media?.items?.[0]?.url || q.media?.items?.[0]?.file) || null
    const images = q.media?.items?.map((it) => it.url || it.file).filter(Boolean) ?? null
    return {
      prompt: q.prompt,
      choices: q.choices ?? [],
      answer: q.answer,
      image,
      images: images?.length ? images : null,
      explanation: q.explanation ?? null,
      blind: q.blind ?? null,
    }
  }

  const load = useCallback(async () => {
    if (!account?.session?.token) { setReports([]); return }
    setLoading(true)
    setError('')
    setForbidden(false)
    try {
      const data = await account.request('/api/admin/reports')
      setReports(data.reports ?? [])
    } catch (problem) {
      if (/réservé|créateur/i.test(problem.message)) setForbidden(true)
      else setError(problem.message)
      setReports([])
    } finally {
      setLoading(false)
    }
  }, [account?.session?.token, account?.request])

  useEffect(() => { load() }, [load])

  const resolve = async (id) => {
    setBusyId(id)
    try {
      await account.request('/api/admin/reports/' + id + '/resolve', { method: 'POST' })
      setReports((list) => (list ?? []).filter((report) => report.id !== id))
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusyId('')
    }
  }

  const resetLeaderboard = async () => {
    if (wiping) return
    setWiping(true)
    setError('')
    setWipeNotice('')
    try {
      await account.request('/api/admin/leaderboard/reset', { method: 'POST' })
      setConfirmWipe(false)
      setWipeNotice('Classement et stats de tous les joueurs remis à zéro.')
      account.loadProfile?.().catch(() => {})
    } catch (problem) {
      setError(problem.message)
    } finally {
      setWiping(false)
    }
  }

  const login = <main className="admin-page">
    <div className="admin-login-card">
      <span className="admin-icon"><ShieldCheck size={30} /></span>
      <h1>Signalements</h1>
      <p>Cette page est réservée au créateur du site. Connecte-toi avec ton compte Google.</p>
      <GoogleSignInButton clientId={account?.googleClientId} onLogin={(idToken) => account.loginWithGoogle(idToken).catch((problem) => setError(problem.message))} />
      <a className="admin-back" href="/">← Retour au jeu</a>
    </div>
  </main>

  const forbiddenPage = <main className="admin-page">
    <div className="admin-login-card">
      <span className="admin-icon"><AlertTriangle size={30} /></span>
      <h1>Accès réservé</h1>
      <p>Ce compte n’est pas le créateur du site. Connecte-toi avec le compte Google du créateur pour voir les signalements.</p>
      <button type="button" className="button secondary" onClick={() => { account.logout(); window.location.reload() }}>Changer de compte</button>
      <a className="admin-back" href="/">← Retour au jeu</a>
    </div>
  </main>

  if (!account?.session?.token) return login
  if (forbidden) return forbiddenPage

  return <main className="admin-page">
    <header className="admin-head">
      <div>
        <p className="field-label">Espace créateur</p>
        <h1>{tab === 'donations' ? 'Dons & donateurs' : tab === 'players' ? 'Joueurs & rôles' : tab === 'links' ? 'Liens donateurs' : 'Signalements & erreurs'}</h1>
        <p>{tab === 'donations'
          ? 'Les dons validés et le classement des donateurs. Ajoute un don à la main depuis ton email PayPal.'
          : tab === 'players'
            ? 'Coche plusieurs rôles (pastilles) par compte : bêta testeur, donateur, admin… selon les rôles que tu as créés.'
            : tab === 'links'
              ? 'Valide (ou refuse) les liens demandés par les donateurs de 10 € et plus avant de les afficher sur leur profil.'
              : (reports == null ? 'Chargement…' : reports.length === 0 ? 'Rien à traiter, tout est propre !' : `${reports.length} signalement${reports.length > 1 ? 's' : ''} à traiter`)}</p>
      </div>
      <div className="admin-head-actions">
        {tab === 'reports' && <>
          {confirmWipe ? <>
            <button type="button" className="button primary small" onClick={resetLeaderboard} disabled={wiping}>
              <Trash2 size={14} /> {wiping ? 'Reset en cours…' : 'Confirmer le wipe'}
            </button>
            <button type="button" className="button secondary small" onClick={() => setConfirmWipe(false)} disabled={wiping}>
              Annuler
            </button>
          </> : <button type="button" className="button secondary small admin-wipe-btn" onClick={() => { setWipeNotice(''); setConfirmWipe(true) }}>
            <Trash2 size={14} /> Reset classement
          </button>}
          <button type="button" className="button secondary small" onClick={load} disabled={loading}><RefreshCw size={14} className={loading ? 'spin' : ''} /> Actualiser</button>
        </>}
        <a className="admin-back" href="/">← Retour au jeu</a>
      </div>
    </header>

    <nav className="admin-tabs" aria-label="Sections de l’espace créateur">
      <button type="button" aria-pressed={tab === 'donations'} onClick={() => setTab('donations')}>💎 Dons & donateurs</button>
      <button type="button" aria-pressed={tab === 'players'} onClick={() => setTab('players')}>👥 Joueurs & rôles</button>
      <button type="button" aria-pressed={tab === 'links'} onClick={() => setTab('links')}>🔗 Liens</button>
      <button type="button" aria-pressed={tab === 'reports'} onClick={() => setTab('reports')}>🚩 Signalements{reports?.length ? ` (${reports.length})` : ''}</button>
    </nav>

    {tab === 'donations' ? (
      <DonationAdmin account={account} heading={false} />
    ) : tab === 'players' ? (
      <AdminPanel account={account} />
    ) : tab === 'links' ? (
      <DonorLinksAdmin account={account} />
    ) : <>
      {wipeNotice && <p className="admin-wipe-notice" role="status"><Check size={16} aria-hidden="true" /> {wipeNotice}</p>}
      {error && <p className="error-text" role="alert">{error}</p>}

      <div className="admin-reports">
        {(reports ?? []).map((report) => {
        const details = report.kind === 'question' ? detailsFor(report) : null
        return <article className="admin-report" key={report.id} data-kind={report.kind}>
        <div className="admin-report-head">
          <span className={'admin-report-tag ' + (report.kind === 'feedback' ? 'feedback' : 'question')}>
            {report.kind === 'feedback' ? <MessageCircle size={13} /> : <Flag size={13} />}
            {report.kind === 'feedback' ? 'Message' : 'Question'}
          </span>
          <span className="admin-report-date">{report.created_at ? new Date(report.created_at).toLocaleString('fr-FR') : ''}</span>
        </div>
        {report.kind === 'question' && <div className="admin-report-question">
          <div className="admin-report-live-head">
            <span className="admin-report-live-pill">Actuel en ligne</span>
            <small>{report.question_id}{report.category ? ' · ' + report.category : ''}</small>
          </div>
          <strong>{details?.prompt || report.question_prompt || 'Image du mode Pixel / Logos'}</strong>
          {report.question_prompt && details?.prompt && report.question_prompt !== details.prompt && (
            <p className="admin-report-old">Signalé à l’origine : <em>{report.question_prompt}</em></p>
          )}
          {details?.images ? (
            <div className="admin-report-media-grid">
              {details.images.map((src, idx) => (
                <img key={idx} src={src.startsWith('http') ? src : `/${src.replace(/^\/+/, '')}`} alt="" loading="lazy" />
              ))}
            </div>
          ) : details?.image && (
            <div className="admin-report-media">
              <img src={details.image.startsWith('http') ? details.image : `/${details.image.replace(/^\/+/, '')}`} alt="" loading="lazy" />
            </div>
          )}
          {details?.blind && (
            <p className="admin-report-exp">Morceau : <strong>{details.blind.artist} — {details.blind.title}</strong></p>
          )}
          {details?.choices?.length > 0 && (
            <ul className="admin-report-choices">
              {details.choices.map((choice, idx) => (
                <li key={idx} className={idx === details.answer ? 'is-correct' : ''}>
                  {idx === details.answer && <Check size={12} aria-hidden="true" />}
                  <span>{choice}</span>
                </li>
              ))}
            </ul>
          )}
          {details?.explanation && (
            <p className="admin-report-exp">{details.explanation}</p>
          )}
          {details?.sourceLocation && (
            <div className="admin-report-source-loc">
              <code>
                {details.sourceLocation.file || 'Fichier non localisé'}
                {details.sourceLocation.line ? `:${details.sourceLocation.line}` : ''}
              </code>
              {details.sourceLocation.search && <span>Mot-clé : <code>{details.sourceLocation.search}</code></span>}
            </div>
          )}
        </div>}
        {report.reason && <p className="admin-report-reason">Motif : <strong>{report.reason}</strong></p>}
        {report.message && <p className="admin-report-message">{report.message}</p>}
        <div className="admin-report-foot">
          <span className="admin-report-author">{report.player_name || 'Joueur'}{report.player_email ? ' · ' + report.player_email : ''}{report.player_role ? ' · ' + report.player_role : ''}</span>
          <button type="button" className="button primary small" onClick={() => resolve(report.id)} disabled={busyId === report.id}>
            <Trash2 size={14} /> Marquer comme traité
          </button>
        </div>
      </article>
        })}
      </div>
    </>}
  </main>
}
