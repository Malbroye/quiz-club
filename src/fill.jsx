import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Clock3, MessageSquareQuote, Play, RotateCcw, Send, Sparkles, ThumbsUp, TimerReset, Trophy } from 'lucide-react'
import { fillDurationOptions, fillRoundsOptions } from '../shared/fill.js'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import { ReadyControl } from './ready.jsx'
import { SeenPill } from './account.jsx'
import { RulesCard } from './lobby-rules.jsx'
import './fill.css'

const score = new Intl.NumberFormat('fr-FR')

function useFillClock(deadline, openedAt, clockOffset) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 150)
    return () => clearInterval(id)
  }, [deadline, openedAt])
  const effectiveNow = now + (clockOffset?.current ?? 0)
  const total = Math.max(1000, (deadline ?? 0) - (openedAt ?? 0))
  const leftMs = Math.max(0, (deadline ?? 0) - effectiveNow)
  return {
    seconds: Math.ceil(leftMs / 1000),
    ratio: Math.max(0, Math.min(1, leftMs / total)),
  }
}

function PromptSentence({ text, fillText }) {
  const parts = String(text ?? '').split('___')
  if (parts.length === 1) return <span>{text}</span>
  return (
    <>
      {parts[0]}
      <span className={'fill-blank' + (fillText ? ' has-text' : '')}>{fillText || '…………'}</span>
      {parts.slice(1).join('___')}
    </>
  )
}

export function FillIntro({ state }) {
  const fill = state.fill
  return (
    <RulesCard icon={MessageSquareQuote} title="Complète la Phrase" subtitle="Une phrase à trous s’affiche, chacun invente la meilleure chute puis tout le monde vote !">
      <div className="lobby-rules-facts">
        <div><span>Manches</span><strong>{fill.rounds} phrases</strong></div>
        <div><span>Écriture</span><strong>{fill.duration} s</strong></div>
        <div><span>Vote</span><strong>+150 pts / vote</strong></div>
      </div>
      <ul className="lobby-rules-list">
        <li><strong>Écriture</strong><span>Complète la phrase avec la chute la plus drôle pendant le chrono.</span></li>
        <li><strong>Vote</strong><span>Vote pour la meilleure réponse des autres : chaque vote rapporte +150 pts à son auteur.</span></li>
      </ul>
      <p className="field-note">Le chrono de vote démarre quand assez de joueurs ont voté, ou à la fin du temps d’écriture.</p>
    </RulesCard>
  )
}

export function FillSetup({ rounds, setRounds, duration, setDuration }) {
  return (
    <div className="creator-fields">
      <p className="field-note">Une phrase absurde avec un trou (___) s’affiche. Écris la suite la plus drôle, puis votez pour la meilleure chute !</p>
      <div className="creator-inline-grid">
        <div className="creator-field">
          <span className="creator-label">Manches</span>
          <div className="creator-pills">
            {fillRoundsOptions.map((n) => (
              <button key={n} type="button" className="creator-pill" aria-pressed={rounds === n} onClick={() => setRounds(n)}>{n} phrases</button>
            ))}
          </div>
        </div>
        <div className="creator-field">
          <span className="creator-label">Temps pour écrire</span>
          <div className="creator-pills">
            {fillDurationOptions.map((s) => (
              <button key={s} type="button" className="creator-pill" aria-pressed={duration === s} onClick={() => setDuration(s)}>{s} s</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function FillRound({ state, action, clockOffset, reconnecting, error, seenQuestions, markQuestionSeen }) {
  const fill = state.fill
  const isVote = state.phase === 'fill-vote'
  const [text, setText] = useState('')
  const inputRef = useRef(null)
  const hasTimer = !isVote || Boolean(fill.deadline > 0)
  const { seconds, ratio } = useFillClock(fill.deadline, fill.openedAt, clockOffset)
  const urgent = hasTimer && (seconds <= 5 || (isVote && fill.deadline > 0))

  useEffect(() => {
    setText('')
    if (!isVote) inputRef.current?.focus({ preventScroll: true })
  }, [fill.index, isVote])

  async function submit(event) {
    event.preventDefault()
    if (isVote || reconnecting || !text.trim()) return
    await action({ type: 'fill-submit', text: text.trim() })
  }

  return (
    <main className="page-width game-page fill-page">
      <header className="fill-head">
        <div>
          <p className="field-label">Complète la Phrase · Manche {fill.index + 1} / {fill.rounds}</p>
          <h1 className="display">{isVote ? 'Vote pour la chute la plus drôle !' : 'Complète la phrase…'}</h1>
          <SeenPill id={fill.prompt ? `fill:${fill.prompt.id}` : null} seenQuestions={seenQuestions} markQuestionSeen={markQuestionSeen} />
        </div>
        {hasTimer ? (
          <div className="clock" role="timer" aria-label={seconds + ' secondes restantes'}>
            <svg viewBox="0 0 80 80" aria-hidden="true">
              <circle cx="40" cy="40" r="34" className="clock-track" />
              <circle cx="40" cy="40" r="34" className={urgent ? 'clock-fill urgent' : 'clock-fill'} pathLength="100" strokeDasharray={ratio * 100 + ' 100'} />
            </svg>
            <span aria-hidden="true">{seconds}<small>sec</small></span>
          </div>
        ) : (
          <div className="fill-vote-wait-badge" role="status">
            <Clock3 size={16} aria-hidden="true" />
            <div>
              <strong>Sans limite</strong>
              <small>Chrono 10 s dès {fill.voteThreshold ?? Math.max(1, Math.ceil((fill.totalPlayers ?? 1) * 0.75))}/{fill.totalPlayers} votes</small>
            </div>
          </div>
        )}
      </header>

      <section className="panel fill-prompt-card">
        <p className="display fill-sentence">
          <PromptSentence text={fill.prompt?.text} fillText={!isVote ? (fill.mySubmission || text) : undefined} />
        </p>
      </section>

      {!isVote ? (
        <section className="panel fill-write-panel">
          {fill.mySubmission ? (
            <div className="fill-submitted" role="status">
              <Check size={20} />
              <div>
                <strong>Réponse envoyée !</strong>
                <p>En attente des autres joueurs ({fill.submittedCount} / {fill.totalPlayers})…</p>
              </div>
            </div>
          ) : (
            <form className="fill-form" onSubmit={submit}>
              <textarea
                ref={inputRef}
                rows={2}
                value={text}
                disabled={reconnecting}
                placeholder="Écris ta chute ici (aucune limite de caractères)…"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    submit(e)
                  }
                }}
              />
              <button type="submit" className="button primary" disabled={reconnecting || !text.trim()}>
                <Send size={16} /> Valider
              </button>
            </form>
          )}
          <ErrorText>{error}</ErrorText>
        </section>
      ) : (
        <section className="panel fill-vote-panel">
          <div className="section-head">
            <h2 className="display">Choisis ta préférée</h2>
            <span>{fill.votedCount} / {fill.totalPlayers} votes</span>
          </div>
          <div className="fill-vote-grid">
            {fill.answers.map((ans) => {
              const disabled = reconnecting || (ans.isMine && fill.answers.length > 1)
              const selected = fill.myVote === ans.id
              return (
                <button
                  key={ans.id}
                  type="button"
                  className={'fill-answer-card' + (selected ? ' is-selected' : '') + (ans.isMine ? ' is-mine' : '')}
                  disabled={disabled}
                  onClick={() => action({ type: 'fill-vote', answerId: ans.id })}
                >
                  <strong><PromptSentence text={fill.prompt?.text} fillText={ans.text} /></strong>
                  {ans.isMine && <small className="fill-mine-tag">Ta réponse</small>}
                  {selected && <span className="fill-voted-badge"><ThumbsUp size={14} /> Voté</span>}
                </button>
              )
            })}
          </div>
          <ErrorText>{error}</ErrorText>
        </section>
      )}
    </main>
  )
}

export function FillReveal({ state, action, reconnecting, error }) {
  const fill = state.fill
  const isHost = state.local || state.selfId === state.hostId
  const last = fill.index + 1 >= fill.rounds
  const sorted = [...fill.answers].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0))

  return (
    <main className="page-width game-page fill-page">
      <header className="fill-head">
        <div>
          <p className="field-label">Résultats · Manche {fill.index + 1} / {fill.rounds}</p>
          <h1 className="display">Les meilleures chutes</h1>
        </div>
      </header>

      <section className="panel fill-prompt-card">
        <p className="display fill-sentence"><PromptSentence text={fill.prompt?.text} /></p>
      </section>

      <section className="panel">
        <ul className="fill-reveal-list">
          {sorted.map((ans) => {
            const author = state.players.find((p) => p.id === ans.authorId)
            return (
              <li key={ans.id} className={ans.isTop ? 'is-winner' : ''}>
                <div className="fill-reveal-author">
                  {author && <PlayerAvatar player={author} />}
                  <strong>{author ? <PlayerName player={author} plain /> : 'Joueur'}</strong>
                  {ans.isTop && <span className="fill-top-pill"><Sparkles size={13} /> Meilleure chute</span>}
                </div>
                <p className="fill-reveal-text">« {ans.text} »</p>
                <div className="fill-reveal-meta">
                  <span><ThumbsUp size={14} /> {ans.votes ?? 0} vote{(ans.votes ?? 0) > 1 ? 's' : ''}</span>
                  <strong>+{score.format(ans.points ?? 0)} pts</strong>
                </div>
              </li>
            )
          })}
        </ul>
        <ErrorText>{error}</ErrorText>
        <div className="reveal-next">
          {state.local ? (
            <button type="button" className="button primary w-full justify-center" onClick={() => action({ type: 'next' })}>
              {last ? 'Voir le podium' : 'Phrase suivante'}
            </button>
          ) : isHost ? (
            <button type="button" className="button primary w-full justify-center" disabled={reconnecting} onClick={() => action({ type: 'next' })}>
              {last ? 'Voir le podium' : 'Phrase suivante'}
            </button>
          ) : (
            <p className="wait-note"><span /> L’hôte passe à la phrase suivante…</p>
          )}
        </div>
      </section>
    </main>
  )
}

export function FillResults({ state, action, leave, error }) {
  const isHost = !state.replay && (state.local || state.selfId === state.hostId)
  const winner = state.ranking?.[0]

  return (
    <main className="page-width game-page final-page">
      <section className="panel final-hero">
        <span className="final-trophy"><Trophy size={38} /></span>
        <p className="field-label">Complète la Phrase · Classement final</p>
        <h1 className="display">{winner ? `${winner.name} remporte la partie !` : 'Partie terminée !'}</h1>
      </section>

      <section className="panel">
        <ol className="leaderboard">
          {state.ranking.map((player) => (
            <li key={player.id} className={player.id === state.selfId ? 'self' : ''}>
              <span className="rank-number">{player.place}</span>
              <PlayerAvatar player={player} />
              <strong className="lb-name"><PlayerName player={player} plain />{player.id === state.selfId && <small> (toi)</small>}</strong>
              <strong className="lb-score">{score.format(player.score)} pts</strong>
            </li>
          ))}
        </ol>
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap justify-center gap-3 mt-6">
          {isHost && <button className="button primary" onClick={() => action({ type: 'rematch' })}><TimerReset size={19} /> Rejouer</button>}
          <button className="button secondary" onClick={leave}><ArrowLeft size={19} /> {!state.local && isHost ? 'Menu du groupe' : 'Accueil'}</button>
        </div>
      </section>
    </main>
  )
}

function ErrorText({ children }) {
  if (!children) return null
  return <p className="error-text" role="alert">{children}</p>
}

