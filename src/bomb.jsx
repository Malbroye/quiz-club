import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Bomb, Check, Clock3, Flame, Heart, Send, Skull, Sparkles, TimerReset, Trophy, X, Zap } from 'lucide-react'
import {
  bombDefaults, bombDurationOptions, bombLivesOptions, bombModes,
} from '../shared/bomb.js'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import { SeenPill } from './account.jsx'
import { playBoom, playCorrect } from './sfx.js'
import { RulesCard } from './lobby-rules.jsx'
import './bomb.css'

const score = new Intl.NumberFormat('fr-FR')

function useBombClock(deadline, openedAt, clockOffset) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 80)
    return () => clearInterval(id)
  }, [deadline])
  const effectiveNow = now + (clockOffset?.current ?? 0)
  const total = Math.max(1, deadline - openedAt)
  const remaining = Math.max(0, deadline - effectiveNow)
  return {
    seconds: Math.ceil(remaining / 1000),
    ratio: Math.min(1, remaining / total),
  }
}

export function BombIntro({ state }) {
  const bomb = state.bomb
  return <RulesCard icon={Bomb} title="La Bombe" subtitle="Une syllabe ou un thème s’affiche : trouve un mot valide avant que la mèche explose pour passer la bombe au joueur suivant !">
    <ul className="lobby-rules-list">
      <li><strong>Mode {bomb.mode.label}</strong><span>{bomb.mode.desc}.</span></li>
      <li><strong>{bomb.livesMax} vies</strong><span>Chaque explosion retire 1 cœur. Le dernier survivant gagne !</span></li>
      <li><strong>{bomb.duration} secondes par tour</strong><span>La mèche raccourcit légèrement au fil des tours.</span></li>
      <li><strong>Zéro doublon</strong><span>Impossible de réutiliser un mot déjà joué dans la partie.</span></li>
      <li><strong>Validation finale</strong><span>À la fin, l’hôte valide ou refuse les mots : les points sont recalculés.</span></li>
    </ul>
    <p className="field-note">Chaque mot validé rapporte +100 pts (plus jusqu’à +50 pts de rapidité).</p>
  </RulesCard>
}

export function BombSetup({ mode, setMode, lives, setLives, duration, setDuration }) {
  return <div className="creator-fields">
    <div className="creator-field">
      <span className="creator-label">Type de défis</span>
      <div className="creator-pills">
        {bombModes.map((item) => <button
          key={item.id}
          type="button"
          className="creator-pill"
          aria-pressed={mode === item.id}
          onClick={() => setMode(item.id)}
        >{item.label}</button>)}
      </div>
    </div>
    <div className="creator-inline-grid">
      <div className="creator-field">
        <span className="creator-label">Vies</span>
        <div className="creator-pills">
          {bombLivesOptions.map((count) => <button
            key={count}
            type="button"
            className="creator-pill"
            aria-pressed={lives === count}
            onClick={() => setLives(count)}
          >{count} cœurs</button>)}
        </div>
      </div>
      <div className="creator-field">
        <span className="creator-label">Chrono de départ</span>
        <div className="creator-pills">
          {bombDurationOptions.map((seconds) => <button
            key={seconds}
            type="button"
            className="creator-pill"
            aria-pressed={duration === seconds}
            onClick={() => setDuration(seconds)}
          >{seconds} s</button>)}
        </div>
      </div>
    </div>
    <p className="field-note">Trouve un mot contenant la syllabe affichée ou correspondant au thème avant que la bombe n’explose !</p>
  </div>
}

export function BombRound({ state, action, clockOffset, reconnecting, error, seenQuestions, markQuestionSeen }) {
  const bomb = state.bomb
  const [word, setWord] = useState('')
  const [localError, setLocalError] = useState('')
  const inputRef = useRef(null)
  const { seconds, ratio } = useBombClock(bomb.deadline, bomb.openedAt, clockOffset)
  const activePlayer = state.players.find((p) => p.id === bomb.turnPlayerId)
  const urgent = seconds <= 3

  useEffect(() => {
    setWord('')
    setLocalError('')
    if (bomb.isMyTurn) inputRef.current?.focus({ preventScroll: true })
  }, [bomb.turn, bomb.isMyTurn])

  const lastEventAt = useRef(null)
  useEffect(() => {
    const ev = bomb.lastEvent
    if (!ev?.at || ev.at === lastEventAt.current) return
    lastEventAt.current = ev.at
    if (ev.type === 'boom') playBoom()
    else if (ev.type === 'pass') playCorrect()
  }, [bomb.lastEvent?.at, bomb.lastEvent?.type])

  async function submit(event) {
    event.preventDefault()
    if (!bomb.isMyTurn || reconnecting || !word.trim()) return
    setLocalError('')
    const ok = await action({ type: 'bomb-answer', word: word.trim() })
    if (ok) setWord('')
  }

  const promptId = bomb.prompt ? `bomb:${bomb.prompt.kind}:${bomb.prompt.value}` : null

  return <main className="page-width game-page bomb-page">
    <header className="bomb-head">
      <div>
        <p className="field-label">La Bombe · Tour #{bomb.turn}</p>
        <h1 className="display">{bomb.isMyTurn ? 'À toi ! Trouve vite un mot !' : `${activePlayer?.name ?? 'Un joueur'} tient la bombe…`}</h1>
        <SeenPill id={promptId} seenQuestions={seenQuestions} markQuestionSeen={markQuestionSeen} />
      </div>
      <div className="clock" role="timer" aria-label={seconds + ' secondes restantes'}>
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="34" className="clock-track" />
          <circle cx="40" cy="40" r="34" className={urgent ? 'clock-fill urgent' : 'clock-fill'} pathLength="100" strokeDasharray={ratio * 100 + ' 100'} />
        </svg>
        <span aria-hidden="true">{seconds}<small>sec</small></span>
      </div>
    </header>

    <section className={'panel bomb-arena' + (urgent ? ' is-urgent' : '') + (bomb.isMyTurn ? ' is-mine' : '')}>
      <div className="bomb-visual">
        <span className={'bomb-icon-wrap' + (urgent ? ' is-shaking' : '')}>
          <Bomb size={46} aria-hidden="true" />
          <Flame size={20} className="bomb-spark" aria-hidden="true" />
        </span>
        <div className="bomb-prompt">
          <span className="bomb-prompt-kind">{bomb.prompt?.kind === 'syllable' ? 'Lettres à placer' : 'Question / Thème'}</span>
          <strong className="display">{bomb.prompt?.label}</strong>
        </div>
      </div>

      <div className="bomb-fuse-track" aria-hidden="true">
        <i style={{ width: Math.round(ratio * 100) + '%' }} className={urgent ? 'is-urgent' : ''} />
      </div>

      {bomb.isMyTurn ? <form className="bomb-form" onSubmit={submit}>
        <input
          ref={inputRef}
          type="text"
          value={word}
          maxLength={32}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          disabled={reconnecting}
          placeholder={bomb.prompt?.kind === 'syllable' ? `Mot avec « ${bomb.prompt.label} »…` : `Mot pour « ${bomb.prompt?.label} »…`}
          onChange={(event) => { setWord(event.target.value); if (localError) setLocalError('') }}
        />
        <button type="submit" className="button primary" disabled={reconnecting || !word.trim()}>
          <Send size={16} /> Passer
        </button>
      </form> : <div className="bomb-wait" role="status">
        <span>
          <strong>{activePlayer?.name ?? 'Joueur'}</strong> doit trouver{' '}
          {bomb.prompt?.kind === 'syllable'
            ? <>un mot contenant les lettres <strong>« {bomb.prompt.label} »</strong>…</>
            : <>un mot pour « <strong>{bomb.prompt?.label}</strong> »…</>}
        </span>
      </div>}

      {(localError || error) && <p className="error-text" role="alert">{localError || error}</p>}
    </section>

    <div className="bomb-bottom-grid">
      <section className="panel bomb-players-panel" aria-label="Joueurs">
        <div className="section-head"><h2 className="display">Survivants</h2><span>{bomb.usedCount} mot{bomb.usedCount > 1 ? 's' : ''} joué{bomb.usedCount > 1 ? 's' : ''}</span></div>
        <ul className="bomb-player-list">
          {state.players.map((player) => {
            const pState = bomb.players.find((x) => x.id === player.id) ?? { lives: bomb.livesMax, eliminated: false, wordsCount: 0, score: 0 }
            const isActive = player.id === bomb.turnPlayerId
            return <li key={player.id} className={[isActive ? 'is-active' : '', pState.eliminated ? 'is-out' : '', player.id === state.selfId ? 'is-self' : ''].filter(Boolean).join(' ')}>
              <PlayerAvatar player={player} />
              <div className="bomb-player-meta">
                <strong><PlayerName player={player} plain />{player.id === state.selfId && <small> (toi)</small>}</strong>
                <span>{pState.wordsCount} mot{pState.wordsCount > 1 ? 's' : ''} · {score.format(pState.score)} pts</span>
              </div>
              <div className="bomb-hearts" aria-label={`${pState.lives} vie(s)`}>
                {pState.eliminated
                  ? <span className="bomb-out-tag"><Skull size={14} /> Boom</span>
                  : Array.from({ length: bomb.livesMax }, (_, i) => <Heart key={i} size={15} className={i < pState.lives ? 'is-full' : 'is-empty'} fill={i < pState.lives ? 'currentColor' : 'none'} />)}
              </div>
            </li>
          })}
        </ul>
      </section>

      <section className="panel bomb-feed-panel" aria-label="Derniers mots">
        <div className="section-head"><h2 className="display">Fil rapide</h2><Zap size={18} /></div>
        {bomb.feed.length === 0 ? <p className="field-note">La partie vient de démarrer…</p> : <ul className="bomb-feed">
          {bomb.feed.map((item, idx) => <li key={item.id ?? idx} className={[item.type, item.rejected ? 'is-rejected' : '', item.validated ? 'is-validated' : ''].filter(Boolean).join(' ')}>
            {item.type === 'boom'
              ? <><Skull size={14} /> <span><strong>{item.playerName}</strong> a explosé sur <em>{item.word}</em>{item.eliminated ? ' (éliminé !)' : ''}</span></>
              : <>
                  <Check size={14} />
                  <span>
                    <strong>{item.playerName}</strong>{item.promptLabel ? <small> ({item.promptLabel})</small> : ''} : <b>{item.word}</b>{' '}
                    {item.rejected ? <small className="bomb-rejected-tag">Refusé (-1 ♥)</small> : <small>+{item.points}</small>}
                  </span>
                </>}
          </li>)}
        </ul>}
      </section>
    </div>
  </main>
}

export function BombVerify({ state, action, reconnecting, error, leave }) {
  const bomb = state.bomb
  const answers = bomb.answers ?? []
  const isHost = bomb.canFinish
  useEffect(() => { window.scrollTo(0, 0) }, [])
  const validCount = answers.filter((answer) => !answer.rejected).length
  return <main className="page-width game-page bomb-page bomb-verify-page">
    <header className="bomb-head bomb-verify-head">
      <div>
        <p className="field-label">La Bombe · Fin de partie</p>
        <h1 className="display">Validation des réponses</h1>
        <p className="field-note">L’hôte valide ou refuse chaque mot joué. Les points sont recalculés automatiquement.</p>
      </div>
      <div className="bomb-verify-count" role="status">
        <strong>{validCount}</strong>
        <span>/ {answers.length} validé{validCount > 1 ? 's' : ''}</span>
      </div>
    </header>

    <section className="panel bomb-verify-panel" aria-labelledby="bomb-verify-title">
      <div className="section-head">
        <h2 className="display" id="bomb-verify-title">Réponses jouées</h2>
        <span>{answers.length} mot{answers.length > 1 ? 's' : ''}</span>
      </div>
      {answers.length === 0
        ? <p className="field-note">Aucun mot n’a été joué pendant cette partie.</p>
        : <ul className="bomb-verify-list">
          {answers.map((answer) => {
            const player = state.players.find((item) => item.id === answer.playerId)
            const accepted = !answer.rejected
            return <li key={answer.id} className={accepted ? 'is-accepted' : 'is-rejected'}>
              {player ? <PlayerAvatar player={player} /> : <span className="player-avatar" aria-hidden="true">?</span>}
              <div className="bomb-verify-copy">
                <strong>{player ? <PlayerName player={player} plain /> : answer.playerName} · <b>{answer.word}</b></strong>
                <span>{answer.promptKind === 'syllable' ? 'Syllabe' : 'Thème'} · {answer.promptLabel}</span>
              </div>
              <span className="bomb-verify-points">{accepted ? `+${answer.points}` : '0'} pts</span>
              {isHost
                ? <div className="bomb-verdict-btns">
                  <button
                    type="button"
                    className={'bomb-verdict-btn is-ok' + (accepted ? ' is-active' : '')}
                    disabled={reconnecting}
                    title="Valider cette réponse"
                    aria-label={`Valider ${answer.word}`}
                    aria-pressed={accepted}
                    onClick={() => action({ type: 'bomb-verdict', itemId: answer.id, accepted: true })}
                  ><Check size={14} /></button>
                  <button
                    type="button"
                    className={'bomb-verdict-btn is-no' + (!accepted ? ' is-active' : '')}
                    disabled={reconnecting}
                    title="Refuser cette réponse"
                    aria-label={`Refuser ${answer.word}`}
                    aria-pressed={!accepted}
                    onClick={() => action({ type: 'bomb-verdict', itemId: answer.id, accepted: false })}
                  ><X size={14} /></button>
                </div>
                : <span className={'bomb-verify-status ' + (accepted ? 'is-ok' : 'is-no')}>{accepted ? 'Validé' : 'Refusé'}</span>}
            </li>
          })}
        </ul>}
    </section>

    <section className="panel bomb-verify-scores" aria-labelledby="bomb-verify-scores-title">
      <div className="section-head"><h2 className="display" id="bomb-verify-scores-title">Points recalculés</h2><Trophy size={20} /></div>
      <ul className="bomb-verify-scores-list">
        {state.players.map((player) => {
          const pState = bomb.players.find((item) => item.id === player.id)
          return <li key={player.id}>
            <PlayerAvatar player={player} />
            <strong><PlayerName player={player} plain /></strong>
            <span>{score.format(pState?.score ?? 0)} pts</span>
            <small>{pState?.wordsCount ?? 0} mot{(pState?.wordsCount ?? 0) > 1 ? 's' : ''}</small>
          </li>
        })}
      </ul>
    </section>

    {error && <p className="error-text" role="alert">{error}</p>}

    <div className="bomb-verify-actions">
      {isHost
        ? <button className="button primary" disabled={reconnecting} onClick={() => action({ type: 'bomb-finish' })}><Trophy size={18} /> Voir le classement</button>
        : <p className="field-note" role="status">L’hôte valide les réponses avant le classement final…</p>}
      <button className="button secondary" onClick={leave}><ArrowLeft size={17} /> Quitter</button>
    </div>
  </main>
}

export function BombResults({ state, action, leave, error }) {
  const bomb = state.bomb
  const ranking = state.ranking ?? []
  const winner = ranking[0]
  return <main className="page-width game-page final-page">
    <div className="game-heading">
      <p className="eyebrow">La Bombe · Fin de partie</p>
      <h1 className="display">{winner ? `${winner.name} survit à la bombe !` : 'Fin de partie'}</h1>
    </div>
    <section className="panel ranking-panel">
      <div className="section-head"><h2 className="display">Classement final</h2><Trophy size={22} /></div>
      <ol className="leaderboard">
        {ranking.map((player) => {
          const pState = bomb.players.find((x) => x.id === player.id)
          return <li key={player.id} className={player.id === state.selfId ? 'self' : ''}>
            <span className="rank-number">{player.place}</span>
            <PlayerAvatar player={player} />
            <strong>
              <PlayerName player={player} plain />
              <small className="rent-probes-tag"> · {pState?.wordsCount ?? player.correctCount ?? 0} mot{(pState?.wordsCount ?? 0) > 1 ? 's' : ''} · {pState?.eliminated ? 'Éliminé' : `${pState?.lives ?? 0} ❤️`}</small>
            </strong>
            <span className="rank-score">{score.format(player.score)} <small>pts</small></span>
          </li>
        })}
      </ol>
    </section>
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="flex flex-wrap justify-center gap-3 mt-6">
      {state.selfId === state.hostId && <button className="button primary" onClick={() => action({ type: 'rematch' })}><TimerReset size={20} /> Rejouer</button>}
      <button className="button secondary" onClick={leave}><ArrowLeft size={19} /> {!state.local && state.selfId === state.hostId ? 'Menu du groupe' : 'Accueil'}</button>
    </div>
  </main>
}

