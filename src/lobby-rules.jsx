import React from 'react'
import { Award, BookOpen, CircleHelp, Disc3, Eye, LayoutGrid } from 'lucide-react'
import { blindDecades, jokers } from '../shared/game.js'

export function RulesCard({ icon: Icon, title, subtitle, children }) {
  return <section className="panel lobby-rules">
    <div className="lobby-rules-head">
      <span className="lobby-rules-badge"><BookOpen size={14} aria-hidden="true" /> Règles du jeu</span>
      {Icon && <span className="lobby-rules-icon" aria-hidden="true"><Icon size={22} /></span>}
    </div>
    <h2 className="display">{title}</h2>
    {subtitle && <p className="lobby-rules-subtitle">{subtitle}</p>}
    {children}
  </section>
}

function RulesList({ rows }) {
  return <ul className="lobby-rules-list">
    {rows.map(([label, text]) => <li key={label}><strong>{label}</strong><span>{text}</span></li>)}
  </ul>
}

function activeJokerText(settings) {
  const active = jokers
    .map((joker) => ({ ...joker, count: Number(settings?.jokers?.[joker.id] ?? 0) }))
    .filter((joker) => joker.count > 0)
  if (!active.length) return 'Aucun joker activé pour cette partie.'
  return active.map((joker) => `${joker.name}${joker.count > 1 ? ` ×${joker.count}` : ''}`).join(' · ')
}

function scoringText(settings) {
  const speed = settings?.speedBonus === false ? '' : ', plus jusqu’à +400 pts de rapidité'
  return `+600 pts par bonne réponse${speed}, et +75 pts par bonne réponse consécutive.`
}

export function ModeRules({ state }) {
  const settings = state.settings ?? {}
  const theme = settings.themes?.length === 1 ? settings.themes[0] : null
  const mode = settings.blindGenres?.length ? 'blind'
    : theme === 'intrus' ? 'intrus'
      : theme === 'pixel' ? 'pixel'
        : theme === 'logos' ? 'logos'
          : 'quiz'

  const total = Number(settings.total) || 5
  const duration = Number(settings.duration) || 15
  const jokerText = activeJokerText(settings)

  if (mode === 'blind') {
    const decade = blindDecades.find(({ id }) => id === settings.blindDecade)?.name ?? 'Toutes les années'
    const clip = settings.blindClip
      ? `Extrait court en boucle de ${String(settings.blindClipSeconds ?? 2).replace('.', ',')} s`
      : settings.blindMidStart ? 'L’extrait démarre au milieu du morceau' : 'L’extrait démarre au début du morceau'
    return <RulesCard icon={Disc3} title="Blind Test" subtitle="Écoute l’extrait et retrouve l’artiste et le titre.">
      <RulesList rows={[
        [`${total} extraits`, `${duration} secondes par extrait · ${decade}.`],
        ['Réponse', 'QCM de 4 propositions « artiste — titre ».'],
        ['Extrait', clip + '.'],
        ['Points', scoringText(settings)],
        ['Jokers', jokerText],
      ]} />
      <p className="field-note">Le son se lance automatiquement au début de chaque manche.</p>
    </RulesCard>
  }

  if (mode === 'intrus') {
    return <RulesCard icon={Eye} title="L’Intrus" subtitle="Quatre éléments s’affichent : trouve celui qui ne va pas avec les autres.">
      <RulesList rows={[
        [`${total} séries`, `${duration} secondes par série.`],
        ['Bonne réponse', scoringText(settings)],
        ['Indices', 'Les mots et les images sont mélangés à chaque partie.'],
        ['Jokers', jokerText],
      ]} />
      <p className="field-note">Une seule réponse est correcte par série : l’intrus.</p>
    </RulesCard>
  }

  if (mode === 'pixel') {
    return <RulesCard icon={LayoutGrid} title="Pixel" subtitle="Une image se dépixélise petit à petit : devine-la le plus vite possible.">
      <RulesList rows={[
        [`${total} images`, `${duration} secondes par image.`],
        ['Bonne réponse', scoringText(settings)],
        ['Dépixélisation', 'Plus tu réponds tôt, plus tu marques de points.'],
        ['Jokers', jokerText],
      ]} />
      <p className="field-note">Valide une réponse avant la fin du chrono pour marquer des points.</p>
    </RulesCard>
  }

  if (mode === 'logos') {
    return <RulesCard icon={Award} title="Logos & Marques" subtitle="Retrouve la marque cachée derrière le logo.">
      <RulesList rows={[
        [`${total} logos`, `${duration} secondes par logo.`],
        ['Mode', settings.logosHardcore !== false ? 'Hardcore : des fines bandes masquent une partie du logo.' : 'Normal : le logo est affiché en entier.'],
        ['Bonne réponse', scoringText(settings)],
        ['Jokers', jokerText],
      ]} />
      <p className="field-note">Le mode Hardcore se règle dans « Options avancées & Jokers ».</p>
    </RulesCard>
  }

  return <RulesCard icon={CircleHelp} title="Quiz" subtitle="Réponds à des questions de culture, cinéma, gaming, mèmes et images.">
    <RulesList rows={[
      [`${total} questions`, `${duration} secondes par question.`],
      ['Bonne réponse', scoringText(settings)],
      [settings.typedAnswer ? 'Réponse libre' : 'QCM', settings.typedAnswer ? 'Écris la réponse : +200 pts si elle est juste.' : 'Choisis la bonne réponse parmi les propositions.'],
      ['Jokers', jokerText],
    ]} />
    <p className="field-note">Le joueur avec le meilleur score remporte la partie.</p>
  </RulesCard>
}
