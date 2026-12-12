import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Clock3, Puzzle, Send, TimerReset, Trophy, X } from 'lucide-react'
import { hangmanCategories, hangmanRevealOptions, hangmanRoundsOptions } from '../shared/hangman.js'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import { RulesCard } from './lobby-rules.jsx'
import './hangman.css'

const score = new Intl.NumberFormat('fr-FR')

function useHangmanClock(nextRevealAt, deadline, clockOffset) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 150)
    return () => clearInterval(id)
  }, [nextRevealAt, deadline])
  const effectiveNow = now + (clockOffset?.current ?? 0)
  return {
    untilLetter: Math.max(0, Math.ceil(((nextRevealAt ?? 0) - effectiveNow) / 1000)),
    untilEnd: Math.max(0, Math.ceil(((deadline ?? 0) - effectiveNow) / 1000)),
  }
}

function useNextClock(nextAt, clockOffset) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
  }, [nextAt])
  return Math.max(0, Math.ceil(((nextAt ?? 0) - (now + (clockOffset?.current ?? 0))) / 1000))
}

function categoryLabel(id) {
  return hangmanCategories.find((category) => category.id === id)?.label ?? 'Tout mélanger'
}

function HangmanDrawing({ revealed, total }) {
  const ratio = total > 0 ? Math.min(1, revealed / total) : 0
  const parts = Math.ceil(ratio * 6)
  return <svg className="hangman-drawing" viewBox="0 0 120 130" role="img" aria-label="Pendu">
    <g fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
      <path d="M12 122h96" />
      <path d="M36 122V12h48" />
      <path d="M36 12l24 22" />
      <path d="M84 12v22" />
      {parts > 0 && <circle cx="84" cy="45" r="11" />}
      {parts > 1 && <path d="M84 56v31" />}
      {parts > 2 && <path d="M84 64l-17 16" />}
      {parts > 3 && <path d="M84 64l17 16" />}
      {parts > 4 && <path d="M84 87l-14 22" />}
      {parts > 5 && <path d="M84 87l14 22" />}
    </g>
  </svg>
}

export function HangmanIntro({ state }) {
  const hangman = state.hangman
  return <RulesCard icon={Puzzle} title="Le Pendu" subtitle="Un mot est caché. Toutes les X secondes, une nouvelle lettre apparaît : écris le mot complet avant les autres !">
    <ul className="lobby-rules-list">
      <li><strong>{hangman.rounds} mots</strong><span>Une lettre révélée toutes les {hangman.revealEvery} secondes.</span></li>
      <li><strong>But</strong><span>Écris le mot complet. Accents, majuscules et tirets sont ignorés.</span></li>
      <li><strong>Points</strong><span>Plus tu trouves tôt, avec peu de lettres révélées, plus tu marques.</span></li>
      <li><strong>Catégorie</strong><span>{categoryLabel(hangman.category)}.</span></li>
    </ul>
    <p className="field-note">Tu peux retenter ta chance après une mauvaise réponse. La manche se termine quand tout le monde a trouvé ou quand toutes les lettres sont révélées.</p>
  </RulesCard>
}

export function HangmanSetup({ rounds, setRounds, revealEvery, setRevealEvery, category, setCategory }) {
  return <div className="creator-fields">
    <p className="field-note">Un mot masqué s’affiche. Toutes les X secondes, une lettre se révèle automatiquement. Les joueurs écrivent le mot complet pour marquer des points.</p>
    <div className="creator-inline-grid">
      <div className="creator-field">
        <span className="creator-label">Manches</span>
        <div className="creator-pills">
          {hangmanRoundsOptions.map((count) => <button key={count} type="button" className="creator-pill" aria-pressed={rounds === count} onClick={() => setRounds(count)}>{count} mots</button>)}
        </div>
      </div>
      <div className="creator-field">
        <span className="creator-label">Nouvelle lettre</span>
        <div className="creator-pills">
          {hangmanRevealOptions.map((seconds) => <button key={seconds} type="button" className="creator-pill" aria-pressed={revealEvery === seconds} onClick={() => setRevealEvery(seconds)}>{seconds} s</button>)}
        </div>
      </div>
    </div>
    <div className="creator-field">
      <span className="creator-label">Catégorie</span>
      <div className="creator-chips">
        {hangmanCategories.map((item) => <button
          key={item.id}
          type="button"
          className="creator-chip"
          aria-pressed={category === item.id}
          onClick={() => setCategory(item.id)}
        ><Puzzle size={14} /><span>{item.label}</span></button>)}
      </div>
    </div>
  </div>
}

export function HangmanRound({ state, action, clockOffset, reconnecting, error }) {
  const hangman = state.hangman
  const [word, setWord] = useState('')
  const inputRef = useRef(null)
  const { untilLetter, untilEnd } = useHangmanClock(hangman.nextRevealAt, hangman.deadline, clockOffset)
  const found = hangman.personal?.correct === true
  const lastLetter = hangman.revealedLetters.at(-1)

  useEffect(() => {
    setWord('')
    if (!found) inputRef.current?.focus({ preventScroll: true })
  }, [hangman.index, found])

  async function submit(event) {
    event.preventDefault()
    if (reconnecting || found || !word.trim()) return
    const ok = await action({ type: 'hangman-guess', word: word.trim() })
    setWord('')
    if (!ok) inputRef.current?.focus({ preventScroll: true })
  }

  return <main className="page-width game-page hangman-page">
    <header className="hangman-head">
      <div>
        <p className="field-label">Le Pendu · Manche {hangman.index + 1} / {hangman.rounds}</p>
        <h1 className="display">{found ? 'Mot trouvé !' : 'Quel est le mot caché ?'}</h1>
        <p className="field-note">Catégorie : <strong>{hangman.categoryLabel}</strong> · {hangman.wordLength} lettres</p>
      </div>
      <div className="hangman-clocks">
        <span className="hangman-clock-pill"><Clock3 size={14} /> Lettre dans {untilLetter} s</span>
        <span className={'hangman-clock-pill' + (untilEnd <= 5 ? ' is-urgent' : '')}>{untilEnd} s</span>
      </div>
    </header>

    <section className={'panel hangman-arena' + (found ? ' is-found' : '')}>
      <HangmanDrawing revealed={hangman.revealedLetters.length} total={hangman.uniqueLetters} />
      <div className="hangman-main">
        <div className="hangman-word" aria-label={`Mot de ${hangman.wordLength} lettres`}>
          {hangman.display.map((letter, index) => <span key={index} className={'hangman-letter' + (letter ? ' is-revealed' : '')}>{letter ?? ''}</span>)}
        </div>
        {lastLetter && <p className="hangman-last-letter" role="status">Dernière lettre révélée : <strong>{lastLetter}</strong></p>}
        {found
          ? <div className="hangman-found" role="status"><Check size={20} /> Tu as trouvé ! <strong>+{score.format(hangman.personal.points)} pts</strong></div>
          : <form className="hangman-form" onSubmit={submit}>
            <input
              ref={inputRef}
              type="text"
              value={word}
              maxLength={24}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              disabled={reconnecting}
              placeholder="Écris le mot complet…"
              onChange={(event) => setWord(event.target.value)}
            />
            <button type="submit" className="button primary" disabled={reconnecting || !word.trim()}><Send size={16} /> Proposer</button>
          </form>}
        {error && <p className="error-text" role="alert">{error}</p>}
      </div>
    </section>

    <section className="panel hangman-players-panel" aria-label="Joueurs">
      <div className="section-head"><h2 className="display">Trouvé par</h2><span>{hangman.answered} / {state.players.length}</span></div>
      <ul className="hangman-player-list">
        {state.players.map((player) => {
          const pState = hangman.players.find((item) => item.id === player.id)
          return <li key={player.id} className={pState?.found ? 'is-found' : ''}>
            <PlayerAvatar player={player} />
            <div className="hangman-player-copy">
              <strong><PlayerName player={player} plain />{player.id === state.selfId && <small> (toi)</small>}</strong>
              <span>{score.format(pState?.score ?? 0)} pts</span>
            </div>
            {pState?.found ? <span className="hangman-found-tag"><Check size={14} /> Trouvé</span> : <span className="hangman-wait-tag">Cherche…</span>}
          </li>
        })}
      </ul>
    </section>
  </main>
}

export function HangmanReveal({ state, action, clockOffset, leave, error }) {
  const hangman = state.hangman
  const remaining = useNextClock(hangman.nextAt, clockOffset)
  const isHost = state.local || state.selfId === state.hostId
  const lastRound = hangman.index + 1 >= hangman.rounds
  const results = [...(hangman.results ?? [])].sort((a, b) =>
    Number(b.correct) - Number(a.correct) || b.points - a.points || a.name.localeCompare(b.name, 'fr'),
  )
  return <main className="page-width game-page hangman-page">
    <header className="hangman-head">
      <div>
        <p className="field-label">Le Pendu · Manche {hangman.index + 1} / {hangman.rounds}</p>
        <h1 className="display">Le mot était <em>{hangman.word}</em></h1>
        <p className="field-note">Catégorie : {hangman.categoryLabel} · {lastRound ? 'Classement' : 'Manche suivante'} dans {remaining} s.</p>
      </div>
      <span className="hangman-reveal-badge"><Puzzle size={15} /> {hangman.wordLength} lettres</span>
    </header>

    <section className="panel hangman-results-panel">
      <div className="section-head"><h2 className="display">Résultats de la manche</h2><Trophy size={20} /></div>
      <ul className="hangman-reveal-list">
        {results.map((result) => {
          const player = state.players.find((item) => item.id === result.id)
          return <li key={result.id} className={result.correct ? 'is-correct' : 'is-missed'}>
            {player ? <PlayerAvatar player={player} /> : <span className="player-avatar" aria-hidden="true">?</span>}
            <strong>{player ? <PlayerName player={player} plain /> : result.name}</strong>
            <span className={result.correct ? 'is-ok' : 'is-no'}>{result.correct ? <><Check size={14} /> +{score.format(result.points)} pts</> : <><X size={14} /> Raté</>}</span>
          </li>
        })}
      </ul>
    </section>

    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="hangman-actions">
      {isHost && <button className="button primary" onClick={() => action({ type: 'next' })}><TimerReset size={18} /> {lastRound ? 'Voir le classement' : 'Manche suivante'}</button>}
      <button className="button secondary" onClick={leave}><ArrowLeft size={17} /> Quitter</button>
    </div>
  </main>
}

export function HangmanResults({ state, action, leave, error }) {
  const ranking = state.ranking ?? []
  const winner = ranking[0]
  return <main className="page-width game-page final-page">
    <div className="game-heading">
      <p className="eyebrow">Le Pendu · Fin de partie</p>
      <h1 className="display">{winner ? `${winner.name} gagne !` : 'Fin de partie'}</h1>
    </div>
    <section className="panel ranking-panel">
      <div className="section-head"><h2 className="display">Classement final</h2><Trophy size={22} /></div>
      <ol className="leaderboard">
        {ranking.map((player) => <li key={player.id} className={player.id === state.selfId ? 'self' : ''}>
          <span className="rank-number">{player.place}</span>
          <PlayerAvatar player={player} />
          <strong><PlayerName player={player} plain /><small className="rent-probes-tag"> · {player.correctCount ?? 0} mot{(player.correctCount ?? 0) > 1 ? 's' : ''}</small></strong>
          <span className="rank-score">{score.format(player.score ?? 0)} <small>pts</small></span>
        </li>)}
      </ol>
    </section>
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="flex flex-wrap justify-center gap-3 mt-6">
      {state.selfId === state.hostId && <button className="button primary" onClick={() => action({ type: 'rematch' })}><TimerReset size={20} /> Rejouer</button>}
      <button className="button secondary" onClick={leave}><ArrowLeft size={19} /> {!state.local && state.selfId === state.hostId ? 'Menu du groupe' : 'Accueil'}</button>
    </div>
  </main>
}
