import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BarChart3, Check, HeartHandshake, Sparkles, Square, Users, Volume2 } from 'lucide-react'
import { getPersonalityQuestion, getPersonalityTest, personalityTests } from '../shared/personality.js'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import { ReadyControl } from './ready.jsx'
import { SeenPill } from './account.jsx'
import { RulesCard } from './lobby-rules.jsx'

const letters = 'ABCD'

export function PersonalitySetup({ testId, setTestId }) {
  return <div className="creator-fields">
    <div className="creator-field">
      <span className="creator-label">Choisis un questionnaire</span>
      <div className="creator-test-list">
        {Object.entries(personalityTests).map(([id, test]) => <button
          type="button"
          key={id}
          className="creator-test-card"
          aria-pressed={testId === id}
          onClick={() => setTestId(id)}
        >
          <span className="creator-test-copy">
            <strong>{test.title}</strong>
            <small>{test.description}</small>
          </span>
          <span className="creator-test-count">{test.questions.length} Q</span>
        </button>)}
      </div>
    </div>
  </div>
}

export function PersonalityIntro({ testId }) {
  const test = getPersonalityTest(testId)
  return <RulesCard icon={HeartHandshake} title={test.title} subtitle={test.description}>
    <ul className="lobby-rules-list">
      <li><strong>{test.questions.length} questions</strong><span>Choisis la réponse qui te ressemble le plus.</span></li>
      <li><strong>Révélation</strong><span>Après chaque question, le groupe voit la réponse choisie par chacun.</span></li>
      <li><strong>Résultat</strong><span>Les profils et le récapitulatif arrivent à la fin du questionnaire.</span></li>
    </ul>
  </RulesCard>
}

function PersonalityPoll({ question, step, votes, players, selfId }) {
  const playerById = new Map(players.map((player) => [player.id, player]))
  const groups = question.slice(1).map(() => [])
  const missing = []
  for (const { id, choice } of votes) {
    const player = playerById.get(id)
    if (!player) continue
    if (choice === null) missing.push(player)
    else groups[choice].push(player)
  }
  const total = votes.length - missing.length
  const names = (members) => <div className="personality-voter-names">{members.map((player) => <span className="personality-voter" key={player.id}>
    <PlayerName player={player} plain />{player.id === selfId && <small> (toi)</small>}
  </span>)}</div>
  return <section className="personality-poll">
    <h3>{question[0]}</h3>
    <ul>{groups.map((_, index) => {
      const choice = (step + index) % groups.length
      const members = groups[choice]
      return <li key={choice}>
        <span>{question[choice + 1]}</span><strong>{members.length} {members.length === 1 ? 'vote' : 'votes'}</strong>
        <div className="vote-track" aria-hidden="true"><i style={{ width: `${total ? members.length / total * 100 : 0}%` }} /></div>
        {members.length > 0 && names(members)}
      </li>
    })}</ul>
    {missing.length > 0 && <div className="personality-missing"><span>Sans réponse</span>{names(missing)}</div>}
  </section>
}

export function PersonalityRound({ state, action, error, reconnecting, speech, seenQuestions, markQuestionSeen }) {
  const { testId, step, total, complete, canFinish, run, synchronized, selected, voters, expected, currentVotes } = state.personality
  const revealing = Boolean(currentVotes)
  const question = getPersonalityQuestion(testId, step, state.personality)
  const heading = useRef(null)
  const [sending, setSending] = useState(false)
  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [step, revealing])

  async function answer(choice) {
    setSending(true)
    try { await action({ type: 'answer', step, choice, run }) } finally { setSending(false) }
  }

  return <main className="page-width game-page personality-page">
    <div className="question-top"><span className="category-tag"><HeartHandshake size={15} /> Test de personnalité</span><SeenPill id={question && testId ? `personality:${testId}:${step}` : null} seenQuestions={seenQuestions} markQuestionSeen={markQuestionSeen} /><span className="eyebrow" aria-live="polite">{question ? `Question ${step + 1} sur ${total}` : `${total} réponses envoyées`}</span></div>
    <div className="progress-strip" aria-hidden="true">{Array.from({ length: total }, (_, index) => <i key={index} className={index < step || (index === step && revealing) ? 'done' : ''} />)}</div>
    {revealing ? <section className="panel personality-reveal">
      <h1 className="display" ref={heading} tabIndex={-1}>Les réponses du groupe</h1>
      <PersonalityPoll question={question} step={step} votes={currentVotes} players={state.players} selfId={state.selfId} />
      <ReadyControl key={state.ready?.key} ready={state.ready} action={action} reconnecting={reconnecting} />
    </section> : question ? <>
      <div className="question-panel"><div className="question-heading">
        <h1 ref={heading} tabIndex={-1}>{question[0]}</h1>
        {speech.supported && <button className="button secondary small read-question" type="button" onClick={speech.playing === 'question' ? () => speech.stop('question') : speech.read}>
          {speech.playing === 'question' ? <><Square size={14} /> Arrêter la lecture</> : <><Volume2 size={16} /> Lire la question</>}
        </button>}
      </div></div>
      <div className="answer-grid">
        {letters.split('').map((letter, index) => {
          const choice = (step + index) % letters.length
          return <button className="answer" type="button" key={`${step}-${choice}`} disabled={sending || reconnecting || selected != null} data-selected={selected === choice} onClick={() => answer(choice)}><span>{letter}</span><strong>{question[choice + 1]}</strong>{selected === choice && <Check size={18} aria-hidden="true" />}</button>
        })}
      </div>
      {synchronized && <p className="personality-progress" role="status"><Users size={16} /> {selected !== null ? 'Vote enregistré. ' : 'Ton choix sera visible par le groupe. '}{voters} / {expected} ont voté.</p>}
    </> : <section className="panel personality-waiting">
      <Check size={26} /><h1 className="display" ref={heading} tabIndex={-1}>T’as fini le test.</h1>
      {canFinish ? <><p>Tu peux attendre les joueurs déconnectés ou afficher les profils déjà terminés.</p><button className="button primary" type="button" disabled={reconnecting} onClick={() => action({ type: 'finish-personality' })}>Voir les profils <ArrowRight size={17} /></button></> : <p>Les profils apparaîtront quand tes potes auront fini.</p>}
    </section>}
    {!state.local && !synchronized && <p className="personality-progress" role="status"><Users size={16} /> {complete} / {state.players.length} ont terminé le test</p>}
    {(error || speech.error) && <p className="error-text" role="alert">{error || speech.error}</p>}
  </main>
}

export function PersonalityResults({ state, action, leave, error }) {
  const { testId, profiles, votes, legacy, total } = state.personality
  const test = getPersonalityTest(testId, legacy)
  const ownProfile = profiles.find(({ id }) => id === state.selfId)
  return <main className="page-width game-page personality-page">
    <div className="game-heading"><div className="eyebrow">{test.title}</div><h1 className="display">{ownProfile ? 'Ton profil' : 'Les profils du groupe'}</h1></div>
    {ownProfile && <section className="panel personality-verdict">
      <Sparkles size={24} /><h2 className="display">{ownProfile.title}</h2><p>{ownProfile.detail}</p><blockquote>{ownProfile.line}</blockquote>
    </section>}
    {!state.local && <>
      <section className="panel personality-group">
        <div className="section-head"><h2 className="display">Les profils de la bande</h2><Users size={21} /></div>
        <ul className="player-list">{profiles.map((profile) => {
          const player = state.players.find(({ id }) => id === profile.id)
          return <li key={profile.id}><PlayerAvatar player={player} /><div><strong><PlayerName player={player} plain />{player.id === state.selfId && <small> (toi)</small>}</strong><p>{profile.title}{profile.answered < total && <small> · {profile.answered}/{total} réponses</small>}</p></div></li>
        })}</ul>
      </section>
      <details className="panel personality-votes">
        <summary><BarChart3 size={21} /> Voir qui a voté quoi</summary>
        {votes.map((ballot, index) => <PersonalityPoll key={index} question={getPersonalityQuestion(testId, index, state.personality)} step={index} votes={ballot} players={state.players} selfId={state.selfId} />)}
      </details>
    </>}
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="personality-actions">
      {state.selfId === state.hostId && <button className="button primary" type="button" onClick={() => action({ type: 'rematch' })}>Rejouer <ArrowRight size={18} /></button>}
      <button className="button secondary" type="button" onClick={leave}><ArrowLeft size={17} /> {!state.local && state.selfId === state.hostId ? 'Menu du groupe' : 'Accueil'}</button>
    </div>
  </main>
}
