import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Clock3, Pencil, Sparkles, Swords, Trophy, Users, X, Zap } from 'lucide-react'
import {
  bacDefaults, bacDurationOptions, bacLetters, bacSharedPoints, bacUniquePoints, bacValidWord,
} from '../shared/bac.js'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import { ReadyControl } from './ready.jsx'
import { SeenPill } from './account.jsx'
import './bac.css'

const score = new Intl.NumberFormat('fr-FR')

function BacClock({ deadline, openedAt, clockOffset }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(interval)
  }, [deadline])
  const effectiveNow = now + (clockOffset?.current ?? 0)
  const total = Math.max(1, deadline - openedAt)
  const remaining = effectiveNow < openedAt ? total : Math.max(0, deadline - effectiveNow)
  return { seconds: Math.ceil(remaining / 1000), ratio: Math.min(1, remaining / total), now }
}

export function BacIntro({ state }) {
  const bac = state.bac
  return <section className="panel rent-intro">
    <span className="rent-intro-icon">{bac.blitz ? <Zap size={26} /> : <Pencil size={26} />}</span>
    <h2 className="display">Petit Bac</h2>
    <p>Une lettre tirée au sort, 6 catégories à remplir avant la fin du chrono : trouve des mots uniques pour marquer un maximum de points.</p>
    <ul className="rent-intro-list">
      <li><strong>1 lettre aléatoire</strong><span>Tirée au sort façon roulette en début de partie · {bac.duration} secondes.</span></li>
      <li><strong>{bac.blitz ? 'Mode Coup de sifflet' : 'Mode Classique'}</strong><span>{bac.blitz
        ? 'Dès qu’un joueur rend sa feuille, les autres ont 3 secondes pour terminer.'
        : 'Tout le monde dispose du chrono complet avant la correction.'}</span></li>
      <li><strong>Barème</strong><span>+{bacUniquePoints} pts par mot unique · +{bacSharedPoints} pts si partagé.</span></li>
      <li><strong>6 catégories</strong><span>Prénoms, Animaux, Sports, Métiers, Villes, Objets.</span></li>
    </ul>
    <p className="field-note">À la correction, l’hôte peut valider ou invalider manuellement n’importe quelle réponse.</p>
  </section>
}

export function BacSetup({ duration, setDuration, blitz, setBlitz }) {
  return <div className="creator-fields">
    <div className="creator-field">
      <span className="creator-label">Fin de manche</span>
      <div className="creator-pair">
        <button type="button" className="creator-choice" aria-pressed={!blitz} onClick={() => setBlitz(false)}>
          <Clock3 size={16} />
          <span><strong>Classique</strong><small>Tout le monde a le chrono complet</small></span>
        </button>
        <button type="button" className="creator-choice" aria-pressed={blitz} onClick={() => setBlitz(true)}>
          <Zap size={16} />
          <span><strong>Coup de sifflet</strong><small>Le premier qui rend sa feuille coupe le jeu 3 s plus tard</small></span>
        </button>
      </div>
    </div>
    <div className="creator-field">
      <span className="creator-label">Chrono</span>
      <div className="creator-pills">
        {bacDurationOptions.map((seconds) => <button key={seconds} type="button" className="creator-pill" aria-pressed={duration === seconds} onClick={() => setDuration(seconds)}>{seconds} s</button>)}
      </div>
    </div>
    <p className="field-note">Une lettre est tirée au sort façon casino au lancement. Six catégories : Prénoms, Animaux, Sports, Métiers, Villes, Objets (+{bacUniquePoints} pts unique, +{bacSharedPoints} pts partagé).</p>
  </div>
}

function BacSheet({ letter, categories, words, setWords, locked }) {
  return <div className="bac-sheet">
    <div className="bac-letter">
      <span className="bac-letter-label">Lettre</span>
      <strong>{letter}</strong>
    </div>
    <div className="bac-grid">
      {categories.map((category, index) => (
        <label className="bac-cell" key={category}>
          <span>{category}</span>
          <input
            value={words[index]}
            maxLength={30}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            disabled={locked}
            placeholder={'… en ' + letter}
            onChange={(event) => setWords((current) => current.map((word, i) => (i === index ? event.target.value : word)))}
          />
        </label>
      ))}
    </div>
  </div>
}

function BacRoulette({ target, onDone }) {
  const [reel] = useState(() => {
    const items = []
    for (let i = 0; i < 28; i += 1) {
      items.push(bacLetters[Math.floor(Math.random() * bacLetters.length)])
    }
    items.push(target)
    items.push(bacLetters[(bacLetters.indexOf(target) + 1) % bacLetters.length])
    return items
  })
  const [spinning, setSpinning] = useState(false)
  const [landed, setLanded] = useState(false)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    const startTimer = setTimeout(() => setSpinning(true), 40)
    const landTimer = setTimeout(() => setLanded(true), 2250)
    const doneTimer = setTimeout(() => onDoneRef.current?.(), 2850)
    return () => {
      clearTimeout(startTimer)
      clearTimeout(landTimer)
      clearTimeout(doneTimer)
    }
  }, [])

  const targetIndex = reel.length - 2
  const itemHeight = 96
  const offset = spinning ? -(targetIndex - 1) * itemHeight : 0

  return <div className={'panel bac-roulette-card' + (landed ? ' is-landed' : '')}>
    <p className="eyebrow">{landed ? 'Lettre tirée !' : 'Tirage de la lettre…'}</p>
    <div className="bac-roulette-window" aria-hidden="true">
      <div className="bac-roulette-pointer" />
      <div className="bac-roulette-track" style={{ transform: `translateY(${offset}px)` }}>
        {reel.map((letter, idx) => <span
          key={idx}
          className={'bac-roulette-item display' + (landed && idx === targetIndex ? ' is-winner' : '')}
        >{letter}</span>)}
      </div>
    </div>
    <p className="field-note">{landed ? `C’est parti avec la lettre ${target} !` : 'Prépare-toi à remplir les 6 catégories…'}</p>
  </div>
}

export function BacRound({ state, action, clockOffset, reconnecting, error, seenQuestions, markQuestionSeen }) {
  const bac = state.bac
  const [words, setWords] = useState(bac.categories.map(() => ''))
  const [rouletteDone, setRouletteDone] = useState(() => Boolean(bac.personal?.locked))
  const submitted = bac.personal?.locked
  useEffect(() => {
    setWords(bac.categories.map(() => ''))
    setRouletteDone(Boolean(bac.personal?.locked))
  }, [bac.index, bac.letter])
  const { seconds, ratio, now } = BacClock({ deadline: bac.deadline, openedAt: bac.openedAt, clockOffset })
  const blitzRunning = bac.blitz && bac.cutoff != null && !submitted
  const blitzLeft = blitzRunning ? Math.max(0, Math.ceil((bac.cutoff - now) / 1000)) : 0
  const submit = () => {
    if (submitted || reconnecting) return
    action({ type: 'bac-answer', round: bac.index, words })
  }
  // Coup de sifflet : on envoie sa feuille automatiquement juste avant la coupe.
  useEffect(() => {
    if (!blitzRunning) return undefined
    const delay = Math.max(0, bac.cutoff - Date.now() - 350)
    const timer = setTimeout(() => {
      if (!submitted && !reconnecting) action({ type: 'bac-answer', round: bac.index, words })
    }, delay)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bac.cutoff, submitted, reconnecting, words])
  const whistle = state.players.find(({ id }) => id === bac.firstSubmitter)
  return <main className="page-width game-page bac-page">
    <header className="bac-head">
      <div>
        <p className="field-label">Petit Bac · Lettre {bac.index + 1} / {bac.rounds}</p>
        <h1 className="display">Trouve un mot pour chaque catégorie</h1>
        <p className="field-note">{bac.answered} / {state.players.length} feuille{state.players.length > 1 ? 's' : ''} rendue{state.players.length > 1 ? 's' : ''}</p>
        <SeenPill id={bac?.letter ? `bac:${bac.letter}` : null} seenQuestions={seenQuestions} markQuestionSeen={markQuestionSeen} />
      </div>
      <div className="clock" role="timer" aria-label={seconds + ' secondes restantes'}>
        <svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" className="clock-track"/><circle cx="40" cy="40" r="34" className={seconds <= 10 ? 'clock-fill urgent' : 'clock-fill'} pathLength="100" strokeDasharray={ratio * 100 + ' 100'} /></svg>
        <span aria-hidden="true">{seconds}<small>sec</small></span>
      </div>
    </header>
    {!rouletteDone && !submitted
      ? <BacRoulette key={`${bac.index}-${bac.letter}`} target={bac.letter} onDone={() => setRouletteDone(true)} />
      : <>
          {blitzRunning && <div className="bac-blitz-banner" role="status"><Zap size={16} /> <span><strong>{whistle?.name ?? 'Un joueur'}</strong> a rendu sa feuille ! Fin de la manche dans <b>{blitzLeft} s</b> — dépêche-toi !</span></div>}
          <BacSheet letter={bac.letter} categories={bac.categories} words={words} setWords={setWords} locked={submitted} />
          {error && <p className="field-note" role="status">{error}</p>}
          {submitted
            ? <p className="bac-waiting" role="status"><Check size={16} /> Feuille rendue ! On attend les autres joueurs…</p>
            : <button className="button primary bac-submit" onClick={submit} disabled={reconnecting}>Rendre ma feuille <ArrowRight size={17} /></button>}
        </>}
  </main>
}

function BacVerdict({ answer }) {
  if (answer.overridden) return answer.valid
    ? <span className="bac-verdict unique"><Pencil size={12} /> Forcée valide · +{answer.points}</span>
    : <span className="bac-verdict void"><Pencil size={12} /> Forcée invalide · 0 pt</span>
  if (!answer.valid) return <span className="bac-verdict void"><X size={12} /> {answer.word ? 'Invalide' : 'Vide'}</span>
  if (answer.unique) return <span className="bac-verdict unique"><Sparkles size={12} /> Unique · +{answer.points}</span>
  return <span className="bac-verdict shared"><Users size={12} /> Partagé · +{answer.points}</span>
}

function useRevealClock(nextAt) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!nextAt) return undefined
    const interval = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(interval)
  }, [nextAt])
  return Math.max(0, Math.ceil((nextAt - now) / 1000))
}

export function BacReveal({ state, action, reconnecting, error }) {
  const bac = state.bac
  const players = state.players
  const last = bac.index + 1 >= bac.rounds
  const self = players.find(({ id }) => id === state.selfId)
  const seconds = useRevealClock(bac.nextAt)
  const canCorrect = bac.hostOverride === true
  const correct = (playerId, category) => {
    if (!canCorrect || reconnecting) return
    action({ type: 'bac-override', round: bac.index, playerId, category })
  }
  return <main className="page-width game-page bac-page">
    <header className="bac-head">
      <div>
        <p className="field-label">Petit Bac · Lettre {bac.index + 1} / {bac.rounds}</p>
        <h1 className="display">Correction de la lettre {bac.letter}</h1>
        <p className="field-note">Unique : +{bacUniquePoints} pts · Partagé : +{bacSharedPoints} pts · Vide ou invalide : 0 pt{canCorrect ? ' · En tant qu’hôte, clique sur une réponse pour la corriger (valide → invalide → auto).' : ''}</p>
      </div>
      <div className="bac-letter big"><strong>{bac.letter}</strong></div>
    </header>
    <div className="bac-results">
      <div className="bac-results-grid" role="table" aria-label="Réponses des joueurs">
        {players.map((player) => {
          const result = bac.results?.find((entry) => entry.id === player.id)
          const isSelf = player.id === state.selfId
          return <div className={'bac-player-row' + (isSelf ? ' self' : '')} key={player.id}>
            <div className="bac-player-head">
              <PlayerAvatar player={player} />
              <PlayerName player={player} />
              <span className="bac-row-points">+{result?.roundPoints ?? 0}</span>
            </div>
            <div className="bac-answers">
              {bac.categories.map((category, index) => {
                const answer = result?.answers[index]
                const inner = <>
                  <span className="bac-answer-cat">{category}</span>
                  <strong>{answer?.word || '—'}</strong>
                  {result && <BacVerdict answer={answer} />}
                </>
                return canCorrect
                  ? <button type="button" className={'bac-answer bac-answer-button' + (answer?.overridden ? (answer.valid ? ' forced-valid' : ' forced-invalid') : '')} key={category} title="Clique pour corriger : valide → invalide → auto" onClick={() => correct(player.id, index)}>
                      {inner}
                    </button>
                  : <div className="bac-answer" key={category}>{inner}</div>
              })}
            </div>
          </div>
        })}
      </div>
      {self && <div className="bac-your-total"><Trophy size={18} /> Total : {score.format(self.score)} pts</div>}
      <ErrorText>{error}</ErrorText>
      <div className="reveal-next">
        {state.local ? <button className="button primary w-full justify-center" onClick={() => action({ type: 'next', round: bac.index })}>
          {last ? 'Voir le podium' : 'Lettre suivante'} <ArrowRight size={21} />
        </button> : <ReadyControl key={state.ready?.key} ready={state.ready} action={action} reconnecting={reconnecting} note={seconds > 0 ? `Encore ${seconds} s` : undefined} />}
      </div>
    </div>
  </main>
}

function ErrorText({ children }) {
  return children ? <p className="field-note" role="status">{children}</p> : null
}

export function BacResults({ state, action, leave, error }) {
  const bac = state.bac
  return <main className="page-width game-page final-page">
    <header className="final-head">
      <p className="field-label">Petit Bac · Podium</p>
      <h1 className="display">Résultats</h1>
    </header>
    <p className="final-sub">Partie terminée après {bac.rounds} lettre{bac.rounds > 1 ? 's' : ''}. Bravo à tous les mots trouvés !</p>
    <ol className="leaderboard final-board">
      {state.ranking.map((player) => {
        const isSelf = player.id === state.selfId
        return <li key={player.id} className={isSelf ? 'self' : ''}>
          <span className="rank-number">{player.place}</span>
          <PlayerAvatar player={player} />
          <div className="final-board-main">
            <strong><PlayerName player={player} />{isSelf && <small> (toi)</small>}</strong>
            <span className="final-board-sub">{player.correctCount} bon{player.correctCount > 1 ? 's' : ''} mot{player.correctCount > 1 ? 's' : ''} valide{player.correctCount > 1 ? 's' : ''}</span>
          </div>
          <span className="final-board-points">{score.format(player.score)}</span>
        </li>
      })}
    </ol>
    <ErrorText>{error}</ErrorText>
    <div className="final-actions">
      {state.selfId === state.hostId && <button className="button primary w-full justify-center" onClick={() => action({ type: 'rematch' })}>Rejouer <Pencil size={17} /></button>}
      <button className="button secondary w-full justify-center" onClick={leave}><ArrowLeft size={17} /> {!state.local && state.selfId === state.hostId ? 'Menu du groupe' : 'Accueil'}</button>
    </div>
  </main>
}
