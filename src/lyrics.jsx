import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Mic2, Music2, RotateCcw, Send, ThumbsUp, Trophy, X } from 'lucide-react'
import { lyricsDurationOptions, lyricsRoundsOptions } from '../shared/lyrics.js'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import { SeenPill } from './account.jsx'
import { loadYouTubeApi, readStoredMuted, readStoredVolume } from './blind-test.jsx'
import { RulesCard } from './lobby-rules.jsx'
import './fill.css'

const score = new Intl.NumberFormat('fr-FR')

function useLyricsClock(deadline, openedAt, clockOffset) {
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

// Joue l'extrait [start, stop] de la chanson puis se coupe avant le passage à écrire.
function LyricsAudio({ prompt, listenUntil, clockOffset }) {
  const hostRef = useRef(null)
  const [listening, setListening] = useState(false)
  const videoId = prompt?.videoId
  // L'extrait se coupe 1 s plus tôt que le time code (latence YouTube + chanteur qui anticipe).
  const start = Math.max(0, (prompt?.start ?? 0) - 1)
  const stop = (prompt?.stop ?? 0) - 1

  useEffect(() => {
    if (!videoId) return undefined
    let cancelled = false
    let player = null
    let timer = 0
    const host = hostRef.current
    const mount = document.createElement('div')
    host?.appendChild(mount)
    setListening(true)
    loadYouTubeApi().then((YT) => {
      if (cancelled) return
      player = new YT.Player(mount, {
        width: '256',
        height: '144',
        videoId,
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, playsinline: 1, rel: 0, start: Math.floor(start), origin: window.location.origin },
        events: {
          onReady: (event) => {
            event.target.setVolume(readStoredMuted() ? 0 : readStoredVolume())
            try { event.target.setPlaybackQuality?.('tiny') } catch { /* noop */ }
            event.target.seekTo(start, true)
            event.target.playVideo()
            timer = setInterval(() => {
              let current = 0
              try { current = event.target.getCurrentTime() } catch { /* noop */ }
              if (current >= stop) {
                clearInterval(timer)
                try { event.target.pauseVideo() } catch { /* noop */ }
                setListening(false)
              }
            }, 40)
          },
          onError: () => { if (!cancelled) setListening(false) },
        },
      })
    }).catch(() => { if (!cancelled) setListening(false) })
    return () => {
      cancelled = true
      clearInterval(timer)
      try { player?.destroy() } catch { /* noop */ }
      try { host?.replaceChildren() } catch { /* noop */ }
    }
  }, [videoId, start, stop])

  if (!videoId) return null
  return (
    <>
      <div className="lyrics-audio-host" ref={hostRef} aria-hidden="true" />
      <p className={'lyrics-listen' + (listening ? ' is-live' : '')}>
        <Music2 size={14} /> {listening ? 'Écoute l’extrait…' : 'À toi de compléter !'}
      </p>
    </>
  )
}

export function LyricsIntro({ state }) {
  const lyrics = state.lyrics
  return (
    <RulesCard icon={Mic2} title="N’oubliez pas les paroles" subtitle="Complète la suite de la chanson, puis tout le monde vote pour valider ceux qui ont eu bon !">
      <div className="lobby-rules-facts">
        <div><span>Manches</span><strong>{lyrics.rounds} chansons</strong></div>
        <div><span>Écriture</span><strong>{lyrics.duration} s</strong></div>
        <div><span>Validation</span><strong>+1 000 pts</strong></div>
      </div>
      <ul className="lobby-rules-list">
        <li><strong>Écoute</strong><span>Le début de la chanson est joué au lancement de la manche.</span></li>
        <li><strong>Écriture</strong><span>Retrouve la suite exacte des paroles avant la fin du chrono.</span></li>
        <li><strong>Vote</strong><span>Tout le monde valide ou invalide les réponses : +1 000 pts par réponse validée.</span></li>
      </ul>
      <p className="field-note">Comme au jeu télé, la validation se fait par les autres joueurs.</p>
    </RulesCard>
  )
}

export function LyricsSetup({ rounds, setRounds, duration, setDuration }) {
  return (
    <div className="creator-fields">
      <p className="field-note">Le début des paroles s’affiche : retrouve la suite exacte avant la fin du chrono, puis votez pour valider les bonnes réponses !</p>
      <div className="creator-inline-grid">
        <div className="creator-field">
          <span className="creator-label">Manches</span>
          <div className="creator-pills">
            {lyricsRoundsOptions.map((n) => (
              <button key={n} type="button" className="creator-pill" aria-pressed={rounds === n} onClick={() => setRounds(n)}>{n} chansons</button>
            ))}
          </div>
        </div>
        <div className="creator-field">
          <span className="creator-label">Temps pour écrire</span>
          <div className="creator-pills">
            {lyricsDurationOptions.map((s) => (
              <button key={s} type="button" className="creator-pill" aria-pressed={duration === s} onClick={() => setDuration(s)}>{s} s</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function LyricsRound({ state, action, clockOffset, reconnecting, error, seenQuestions, markQuestionSeen }) {
  const lyrics = state.lyrics
  const isVote = state.phase === 'lyrics-vote'
  const [text, setText] = useState('')
  const inputRef = useRef(null)
  const { seconds: rawSeconds, ratio } = useLyricsClock(lyrics.deadline, lyrics.listenUntil || lyrics.openedAt, clockOffset)
  const seconds = isVote ? rawSeconds : Math.min(rawSeconds, lyrics.duration)
  const listenLeft = !isVote && Date.now() + (clockOffset?.current ?? 0) < (lyrics.listenUntil ?? 0)
  const urgent = seconds <= 5
  const isHost = state.local || state.selfId === state.hostId

  useEffect(() => {
    setText('')
    if (!isVote) inputRef.current?.focus({ preventScroll: true })
  }, [lyrics.index, isVote])

  async function submit(event) {
    event.preventDefault()
    if (isVote || reconnecting || !text.trim()) return
    await action({ type: 'lyrics-submit', text: text.trim() })
  }

  return (
    <main className="page-width game-page fill-page">
      <header className="fill-head">
        <div>
          <p className="field-label">N’oubliez pas les paroles · Manche {lyrics.index + 1} / {lyrics.rounds}</p>
          <h1 className="display">{isVote ? 'Qui a trouvé les bonnes paroles ?' : 'Complète la suite de la chanson…'}</h1>
          <SeenPill id={lyrics.prompt ? `lyrics:${lyrics.prompt.id}` : null} seenQuestions={seenQuestions} markQuestionSeen={markQuestionSeen} />
        </div>
        <div className="clock" role="timer" aria-label={seconds + ' secondes restantes'}>
          <svg viewBox="0 0 80 80" aria-hidden="true">
            <circle cx="40" cy="40" r="34" className="clock-track" />
            <circle cx="40" cy="40" r="34" className={urgent ? 'clock-fill urgent' : 'clock-fill'} pathLength="100" strokeDasharray={ratio * 100 + ' 100'} />
          </svg>
          <span aria-hidden="true">{seconds}<small>sec</small></span>
        </div>
      </header>

      <section className="panel fill-prompt-card">
        <div className="lyrics-song-meta">
          <span className="pill"><Music2 size={14} /> {lyrics.prompt?.genre}</span>
          <strong>{lyrics.prompt?.artist} — {lyrics.prompt?.title}</strong>
        </div>
        <p className="display fill-sentence">
          « {lyrics.prompt?.before}{' '}
          <span className={'fill-blank' + (!isVote && (lyrics.mySubmission || text) ? ' has-text' : '')}>
            {!isVote ? (lyrics.mySubmission || text || '…………') : (lyrics.prompt?.answer || '…………')}
          </span> »
        </p>
        {!isVote && <LyricsAudio key={lyrics.prompt?.id + ':' + lyrics.index} prompt={lyrics.prompt} listenUntil={lyrics.listenUntil} clockOffset={clockOffset} />}
      </section>

      {!isVote ? (
        <section className="panel fill-write-panel">
          {lyrics.mySubmission ? (
            <div className="fill-submitted" role="status">
              <Check size={20} />
              <div>
                <strong>Paroles envoyées !</strong>
                <p>En attente des autres joueurs ({lyrics.submittedCount} / {lyrics.totalPlayers})…</p>
              </div>
            </div>
          ) : (
            <form className="fill-form" onSubmit={submit}>
              <input
                ref={inputRef}
                type="text"
                maxLength={140}
                value={text}
                disabled={reconnecting || listenLeft}
                placeholder={listenLeft ? 'Écoute l’extrait…' : 'Écris la suite des paroles ici…'}
                onChange={(e) => setText(e.target.value)}
              />
              <button type="submit" className="button primary" disabled={reconnecting || listenLeft || !text.trim()}>
                <Send size={16} /> Valider
              </button>
            </form>
          )}
          {error && <p className="error-text">{error}</p>}
        </section>
      ) : (
        <section className="panel fill-vote-panel">
          <div className="section-head">
            <div>
              <h2 className="display">{isHost ? 'Valide les bonnes réponses' : 'L’hôte valide les réponses'}</h2>
              <p className="field-note">Les vraies paroles sont affichées ci-dessus.</p>
            </div>
          </div>
          <div className="fill-vote-grid">
            {lyrics.answers.map((ans) => (
              <button
                key={ans.id}
                type="button"
                className={'fill-answer-card' + (ans.validated ? ' is-selected' : '') + (ans.isMine ? ' is-mine' : '')}
                disabled={reconnecting || !isHost}
                onClick={() => action({ type: 'lyrics-toggle-vote', answerId: ans.id })}
              >
                <strong>« {ans.text} »</strong>
                {ans.isMine && <small className="fill-mine-tag">Ta réponse</small>}
                {ans.validated && <span className="fill-voted-badge"><Check size={14} /> Validée</span>}
              </button>
            ))}
          </div>
          {isHost ? (
            <div className="lyrics-confirm-row">
              <button type="button" className="button primary" disabled={reconnecting} onClick={() => action({ type: 'lyrics-confirm-vote' })}>
                <ThumbsUp size={16} /> Confirmer ({lyrics.answers.filter((a) => a.validated).length} validée(s))
              </button>
            </div>
          ) : (
            <p className="wait-note"><span /> L’hôte valide les réponses…</p>
          )}
          {error && <p className="error-text">{error}</p>}
        </section>
      )}
    </main>
  )
}

export function LyricsReveal({ state, action, reconnecting, error }) {
  const lyrics = state.lyrics
  const isHost = state.local || state.selfId === state.hostId
  const last = lyrics.index + 1 >= lyrics.rounds
  const sorted = [...lyrics.answers].sort((a, b) => Number(b.validated) - Number(a.validated) || (b.votes ?? 0) - (a.votes ?? 0))

  return (
    <main className="page-width game-page fill-page">
      <header className="fill-head">
        <div>
          <p className="field-label">Résultats · Manche {lyrics.index + 1} / {lyrics.rounds}</p>
          <h1 className="display">{lyrics.prompt?.artist} — {lyrics.prompt?.title}</h1>
        </div>
      </header>

      <section className="panel fill-prompt-card">
        <p className="display fill-sentence">
          « {lyrics.prompt?.before} <span className="fill-blank has-text">{lyrics.prompt?.answer}</span> »
        </p>
      </section>

      <section className="panel">
        <ul className="fill-reveal-list">
          {sorted.map((ans) => {
            const author = state.players.find((p) => p.id === ans.authorId)
            return (
              <li key={ans.id} className={ans.validated ? 'is-winner' : ''}>
                <div className="fill-reveal-author">
                  {author && <PlayerAvatar player={author} />}
                  <strong>{author ? <PlayerName player={author} plain /> : 'Joueur'}</strong>
                  {ans.validated ? (
                    <span className="fill-top-pill"><Check size={13} /> Validée par l’hôte</span>
                  ) : (
                    <span className="lyrics-fail-pill"><X size={13} /> Refusé</span>
                  )}
                </div>
                <p className="fill-reveal-text">« {ans.text} »</p>
                <div className="fill-reveal-meta">
                  <span />
                  <strong>+{score.format(ans.points ?? 0)} pts</strong>
                </div>
              </li>
            )
          })}
        </ul>
        {error && <p className="error-text">{error}</p>}
        <div className="reveal-next">
          {state.local ? (
            <button type="button" className="button primary w-full justify-center" onClick={() => action({ type: 'next' })}>
              {last ? 'Voir le podium' : 'Chanson suivante'}
            </button>
          ) : isHost ? (
            <button type="button" className="button primary w-full justify-center" disabled={reconnecting} onClick={() => action({ type: 'next' })}>
              {last ? 'Voir le podium' : 'Chanson suivante'}
            </button>
          ) : (
            <p className="wait-note"><span /> L’hôte passe à la chanson suivante…</p>
          )}
        </div>
      </section>
    </main>
  )
}

export function LyricsResults({ state, action, leave, error }) {
  const isHost = !state.replay && (state.local || state.selfId === state.hostId)
  const winner = state.ranking?.[0]

  return (
    <main className="page-width game-page final-page">
      <section className="panel final-hero">
        <span className="final-crown"><Trophy size={26} /></span>
        <p className="field-label">Partie terminée · N’oubliez pas les paroles</p>
        <h1 className="display">{winner ? <><PlayerName player={winner} plain /> remporte le micro !</> : 'Classement final'}</h1>
      </section>

      <section className="panel">
        <ul className="ranking-list">
          {(state.ranking ?? []).map((player) => (
            <li key={player.id} className={player.place === 1 ? 'is-first' : ''}>
              <span className="rank-place">#{player.place}</span>
              <PlayerAvatar player={player} />
              <div className="rank-player">
                <strong><PlayerName player={player} /></strong>
                <small>{player.correctCount ?? 0} chanson{(player.correctCount ?? 0) > 1 ? 's' : ''} validée{(player.correctCount ?? 0) > 1 ? 's' : ''}</small>
              </div>
              <strong className="rank-score">{score.format(player.score ?? 0)} pts</strong>
            </li>
          ))}
        </ul>
        {error && <p className="error-text">{error}</p>}
        <div className="final-actions">
          <button type="button" className="button ghost" onClick={leave}><ArrowLeft size={16} /> Retour à l’accueil</button>
          {isHost && (
            <button type="button" className="button primary" onClick={() => action({ type: 'restart' })}><RotateCcw size={16} /> Rejouer</button>
          )}
        </div>
      </section>
    </main>
  )
}

