// Moteur du mode « La Bombe / Mot Rapide » :
// Une syllabe ou un thème s'affiche, le chrono tourne, le joueur actif doit
// trouver un mot valide avant l'explosion pour passer la bombe au suivant.

export const bombModes = [
  { id: 'mixed', label: 'Mixte', desc: 'Syllabes et thèmes alternés' },
  { id: 'syllable', label: 'Syllabes', desc: 'Trouve un mot contenant la syllabe' },
  { id: 'theme', label: 'Thèmes', desc: 'Trouve un mot dans le thème' },
]
export const bombLivesOptions = [2, 3]
export const bombDurationOptions = [8, 10, 12]
export const bombDefaults = { mode: 'mixed', lives: 3, duration: 10 }

export const bombSyllables = [
  'MA', 'PA', 'LA', 'TA', 'CA', 'RA', 'SA', 'BA', 'DA', 'FA', 'VA', 'GA', 'NA',
  'ME', 'RE', 'TE', 'LE', 'DE', 'SE', 'PE', 'NE', 'VE', 'CE', 'GE',
  'MI', 'TI', 'LI', 'RI', 'SI', 'PI', 'DI', 'VI', 'FI', 'NI', 'BI', 'CI',
  'MO', 'PO', 'LO', 'TO', 'RO', 'SO', 'CO', 'BO', 'DO', 'FO', 'NO', 'VO',
  'CH', 'TR', 'BR', 'PR', 'CR', 'GR', 'FR', 'DR', 'BL', 'PL', 'CL', 'FL', 'GL', 'ST', 'SP',
  'ON', 'AN', 'EN', 'IN', 'OU', 'OI', 'AU', 'EU', 'AI', 'EI', 'ER', 'IR', 'AR', 'OR', 'UR', 'AL', 'EL', 'IL', 'OL',
  'ION', 'EUR', 'AGE', 'ENT', 'ANT', 'AIN', 'EAU', 'IEN', 'OIS', 'ART', 'EST', 'IST',
]

export const bombThemes = [
  { id: 'animaux', label: 'Animaux' },
  { id: 'villes', label: 'Villes ou pays' },
  { id: 'prenoms', label: 'Prénoms' },
  { id: 'cuisine', label: 'Nourriture & boissons' },
  { id: 'metiers', label: 'Métiers' },
  { id: 'sports', label: 'Sports' },
  { id: 'objets', label: 'Objets du quotidien' },
  { id: 'nature', label: 'Nature & plantes' },
  { id: 'musique', label: 'Musique & instruments' },
  { id: 'couleurs', label: 'Couleurs & matières' },
  { id: 'vetements', label: 'Vêtements & accessoires' },
  { id: 'cinema', label: 'Films, séries ou jeux' },
]

// Dictionnaire léger intégré pour les bots (et pour le feedback immédiat).
const sampleWords = [
  'maison', 'maman', 'marche', 'matin', 'magie', 'marine', 'marteau', 'masque', 'malin', 'manteau',
  'papa', 'paris', 'parler', 'partir', 'papier', 'parfum', 'pardon', 'patate', 'paille', 'palais',
  'lapin', 'lavage', 'lampe', 'large', 'lacets', 'laine', 'langue', 'lancer', 'larme', 'laver',
  'table', 'tapis', 'tasse', 'tarte', 'talon', 'tambour', 'tante', 'taureau', 'tabac', 'tache',
  'cadeau', 'cafe', 'cahier', 'caillou', 'caisse', 'calme', 'camion', 'canape', 'canard', 'canon',
  'radis', 'radio', 'raison', 'ralentir', 'rameau', 'ramper', 'rapide', 'raquette', 'rasoir', 'rateau',
  'sable', 'sabot', 'sachet', 'salade', 'salon', 'samedi', 'sandale', 'sante', 'sapin', 'savon',
  'ballon', 'banane', 'bande', 'banque', 'barbe', 'barque', 'barrage', 'bassin', 'bateau', 'baton',
  'danser', 'danger', 'datte', 'dauphin', 'debout', 'debut', 'decembre', 'dedans', 'defaut', 'dehors',
  'fable', 'facade', 'facile', 'facteur', 'faim', 'faire', 'falaise', 'famille', 'fanfare', 'fantome',
  'vache', 'vague', 'valise', 'vallee', 'valeur', 'vapeur', 'vase', 'vaste', 'veau', 'velo',
  'garage', 'garcon', 'garde', 'gare', 'gâteau', 'gauche', 'gazelle', 'gazon', 'geant', 'gel',
  'nappe', 'nature', 'navire', 'neige', 'nerf', 'neveu', 'nez', 'niche', 'niveau', 'noel',
  'melon', 'menu', 'mer', 'merci', 'merle', 'merveille', 'message', 'mesure', 'metal', 'meteo',
  'renard', 'repas', 'repos', 'requin', 'reseau', 'reserve', 'respect', 'reste', 'retard', 'retour',
  'temps', 'tendre', 'tenir', 'tennis', 'tente', 'tenue', 'terme', 'terrain', 'terre', 'terrible',
  'lecon', 'lecture', 'leger', 'legume', 'lenteur', 'lessive', 'lettre', 'levier', 'levre', 'lezard',
  'demain', 'demande', 'dent', 'depart', 'depuis', 'dernier', 'derriere', 'desir', 'dessert', 'dessin',
  'semaine', 'sembler', 'semelle', 'semer', 'sens', 'sentier', 'sentir', 'separer', 'septembre', 'serpent',
  'peche', 'pedale', 'peigne', 'peindre', 'peine', 'peinture', 'pelle', 'peluche', 'pencher', 'pendant',
  'neige', 'nerveux', 'nettoyer', 'neuf', 'neutre', 'neveu', 'nez', 'niche', 'nid', 'niece',
  'velo', 'velours', 'vendre', 'vendredi', 'venir', 'vent', 'vente', 'ventre', 'veranda', 'verbe',
  'cerise', 'cerveau', 'cercle', 'cerf', 'certain', 'chagrin', 'chaine', 'chair', 'chaise', 'chaleur',
  'gel', 'geler', 'gemme', 'gendarme', 'gener', 'genie', 'genou', 'genre', 'gentil', 'geographie',
  'midi', 'miel', 'mieux', 'mignon', 'milieu', 'mille', 'mime', 'mince', 'mine', 'minuit',
  'tigre', 'tige', 'timbre', 'timide', 'tirer', 'tiroir', 'tissu', 'titre', 'toast', 'toile',
  'libre', 'licorne', 'lierre', 'lieu', 'lievre', 'ligne', 'lilas', 'limace', 'limite', 'limon',
  'riche', 'rideau', 'rien', 'rigolo', 'rincer', 'rire', 'risque', 'rivage', 'riviere', 'riz',
  'sieste', 'siffler', 'signal', 'signe', 'silence', 'singe', 'sinon', 'sirop', 'site', 'situation',
  'piano', 'picnic', 'piece', 'pied', 'pierre', 'pigeon', 'pile', 'pilote', 'piment', 'pin',
  'dinde', 'diner', 'dinosaure', 'diplome', 'dire', 'direct', 'diriger', 'disque', 'distance', 'divan',
  'vie', 'vieux', 'vigne', 'village', 'ville', 'vin', 'vinaigre', 'violet', 'violon', 'vipere',
  'fierte', 'fievre', 'figue', 'figure', 'fil', 'filet', 'fille', 'film', 'fils', 'filtre',
  'nid', 'niveau', 'nuit', 'nuage', 'nuire', 'nul', 'numero', 'nymphe',
  'biche', 'bidon', 'bien', 'bientot', 'biere', 'bijou', 'bille', 'billet', 'biscuit', 'bison',
  'cible', 'cicatrice', 'cidre', 'ciel', 'cigale', 'cigare', 'cigogne', 'cil', 'cime', 'ciment',
  'mobile', 'mode', 'modele', 'moderne', 'moineau', 'moins', 'mois', 'moitie', 'moment', 'monde',
  'poche', 'poeme', 'poete', 'poids', 'poignee', 'poil', 'poing', 'point', 'poire', 'poisson',
  'loup', 'lourd', 'louche', 'loupe', 'loutre', 'loyal', 'loyer', 'lumiere', 'lundi', 'lune',
  'tomate', 'tombe', 'tomber', 'tome', 'tondre', 'tonne', 'tonnerre', 'torche', 'tordre', 'tortue',
  'robot', 'roche', 'rocher', 'rode', 'roi', 'role', 'roman', 'rond', 'ronfler', 'rose',
  'soleil', 'solide', 'sombre', 'somme', 'sommeil', 'sommet', 'son', 'sondage', 'songe', 'sonner',
  'cochon', 'coco', 'cocotte', 'code', 'coeur', 'coffre', 'coiffer', 'coin', 'colere', 'colis',
  'bois', 'boisson', 'boite', 'bol', 'bombe', 'bon', 'bonbon', 'bond', 'bonheur', 'bonjour',
  'doigt', 'domaine', 'domino', 'donc', 'donjon', 'donner', 'dormir', 'dos', 'dossier', 'douane',
  'foin', 'foire', 'fois', 'folie', 'foncer', 'fond', 'fonder', 'fontaine', 'force', 'foret',
  'noir', 'noix', 'nom', 'nombre', 'nord', 'normal', 'note', 'nouer', 'nourrir', 'nouveau',
  'voile', 'voir', 'voisin', 'voiture', 'voix', 'vol', 'volant', 'volcan', 'voler', 'volet',
  'chapeau', 'chaque', 'charbon', 'charge', 'charme', 'chasse', 'chat', 'chateau', 'chaud', 'chaussure',
  'train', 'traite', 'tranche', 'tranquille', 'travail', 'travers', 'trefle', 'treize', 'trembler', 'trente',
  'bras', 'bravo', 'brebis', 'bref', 'bricole', 'bride', 'brie', 'briller', 'brin', 'brique',
  'prairie', 'praline', 'pratique', 'pre', 'precis', 'preferer', 'premier', 'prendre', 'prenom', 'preparer',
  'crabe', 'craie', 'crainte', 'crampe', 'cran', 'crane', 'crapaud', 'cravate', 'crayon', 'creer',
  'graine', 'graisse', 'gramme', 'grand', 'grange', 'granit', 'grappe', 'gras', 'gratter', 'gratuit',
  'fraise', 'franc', 'frapper', 'frere', 'frigo', 'frire', 'frisson', 'frite', 'froid', 'fromage',
  'dragon', 'drap', 'drapeau', 'dresser', 'droit', 'drole', 'druide',
  'blague', 'blanc', 'blason', 'blatte', 'ble', 'blesser', 'bleu', 'bloc', 'blond', 'bloquer',
  'place', 'plage', 'plaie', 'plainte', 'plaire', 'plaisir', 'plan', 'planche', 'planete', 'plante',
  'claire', 'clameur', 'claquer', 'classe', 'clavier', 'cle', 'client', 'climat', 'cloche', 'clou',
  'flacon', 'flamme', 'flan', 'flaque', 'fleche', 'fleur', 'fleuve', 'flocon', 'flotte', 'flute',
  'glace', 'glacier', 'gland', 'glisser', 'globe', 'gloire', 'glouton', 'glu',
  'stade', 'stage', 'stand', 'star', 'station', 'statue', 'steak', 'steppe', 'sticker', 'stylo',
  'sport', 'spaghetti', 'spatule', 'spectacle', 'sphere', 'spirale', 'sponsor',
  'avion', 'avril', 'amour', 'amande', 'ananas', 'ancien', 'ange', 'animal', 'annee', 'antenne',
  'enfant', 'enfer', 'enfin', 'engager', 'enigme', 'enjeu', 'ennemi', 'enorme', 'ensemble', 'entendre',
  'oiseau', 'olive', 'ombre', 'oncle', 'onde', 'ongle', 'orange', 'orage', 'oreille', 'orgue',
  'ours', 'outil', 'ouvert', 'ouvrir', 'ouest', 'oubli', 'ouragan',
  'auteur', 'automne', 'autour', 'autre', 'autruche', 'europe', 'euro', 'etoile', 'etude', 'etage',
  'arbre', 'arc', 'argent', 'argile', 'armee', 'armoire', 'arome', 'arret', 'arriver', 'article',
  'ecole', 'ecran', 'ecrire', 'ecureuil', 'eglise', 'elan', 'elephant', 'eleve', 'emeraude', 'emotion',
  'histoire', 'hiver', 'homme', 'honneur', 'hopital', 'horloge', 'hotel', 'huile', 'huit', 'humour',
  'bateau', 'chateau', 'cadeau', 'gateau', 'marteau', 'plateau', 'couteau', 'drapeau', 'morceau', 'nouveau',
  'chien', 'chat', 'cheval', 'mouton', 'oiseau', 'poisson', 'tortue', 'lapin', 'tigre', 'girafe',
]

const themeSampleWords = {
  animaux: ['chat', 'chien', 'tigre', 'lion', 'lapin', 'renard', 'loup', 'ours', 'dauphin', 'tortue', 'cheval', 'aigle', 'hibou', 'bison', 'panda', 'zebre', 'girafe', 'requin', 'pieuvre', 'faucon'],
  villes: ['paris', 'lyon', 'marseille', 'bordeaux', 'lille', 'nantes', 'toulouse', 'nice', 'rome', 'madrid', 'lisbonne', 'londres', 'berlin', 'tokyo', 'seoul', 'canada', 'japon', 'france', 'italie', 'espagne'],
  prenoms: ['lucas', 'emma', 'leo', 'chloe', 'louis', 'jade', 'hugo', 'lea', 'nathan', 'manon', 'theo', 'camille', 'paul', 'sarah', 'arthur', 'alice', 'julien', 'claire', 'thomas', 'marie'],
  cuisine: ['pizza', 'pates', 'fromage', 'salade', 'fraise', 'banane', 'pomme', 'poulet', 'gateau', 'chocolat', 'cafe', 'the', 'jus', 'soupe', 'pain', 'croissant', 'tarte', 'glace', 'miel', 'citron'],
  metiers: ['medecin', 'pompier', 'boulanger', 'pilote', 'professeur', 'avocat', 'peintre', 'cuisinier', 'architecte', 'musicien', 'jardinier', 'dentiste', 'policier', 'facteur', 'boucher', 'coiffeur', 'journaliste', 'acteur', 'artisan', 'mecanicien'],
  sports: ['football', 'tennis', 'basket', 'rugby', 'natation', 'judo', 'boxe', 'cyclisme', 'ski', 'golf', 'volley', 'handball', 'escalade', 'athletisme', 'escrime', 'surf', 'karate', 'aviron', 'hockey', 'padel'],
  objets: ['table', 'chaise', 'lampe', 'stylo', 'cahier', 'cle', 'montre', 'telephone', 'verre', 'assiette', 'couteau', 'fourchette', 'valise', 'miroir', 'coussin', 'clavier', 'souris', 'casque', 'sac', 'parapluie'],
  nature: ['arbre', 'fleur', 'foret', 'riviere', 'montagne', 'ocean', 'nuage', 'soleil', 'lune', 'etoile', 'rose', 'tulipe', 'chene', 'sapin', 'cactus', 'prairie', 'volcan', 'cascade', 'plage', 'desert'],
  musique: ['piano', 'guitare', 'violon', 'batterie', 'flute', 'trompette', 'saxophone', 'harpe', 'accordeon', 'rock', 'jazz', 'rap', 'pop', 'electro', 'chanson', 'melodie', 'rythme', 'micro', 'concert', 'album'],
  couleurs: ['rouge', 'bleu', 'vert', 'jaune', 'noir', 'blanc', 'gris', 'orange', 'violet', 'rose', 'marron', 'beige', 'bois', 'metal', 'verre', 'cuir', 'coton', 'laine', 'or', 'argent'],
  vetements: ['pantalon', 'chemise', 'pull', 'veste', 'manteau', 'robe', 'jupe', 'chaussure', 'basket', 'chaussette', 'bonnet', 'echarpe', 'gant', 'ceinture', 'casquette', 'chapeau', 'lunettes', 'montre', 'cravate', 'short'],
  cinema: ['avatar', 'titanic', 'inception', 'matrix', 'gladiator', 'shrek', 'mario', 'zelda', 'pokemon', 'minecraft', 'fortnite', 'batman', 'spiderman', 'joker', 'dune', 'interstellar', 'frozen', 'naruto', 'friends', 'arcane'],
}

function normalize(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function validWordFormat(word) {
  const clean = String(word ?? '').trim()
  if (clean.length < 2 || clean.length > 32) return false
  return /^[\p{L}][\p{L}\p{M}\s'’-]*$/u.test(clean)
}

function matchesPrompt(word, prompt) {
  const norm = normalize(word).replace(/[^a-z]/g, '')
  if (norm.length < 2) return false
  if (prompt.kind === 'syllable') {
    return norm.includes(normalize(prompt.value))
  }
  return true
}

function pickPrompt(session) {
  const kind = session.mode === 'syllable'
    ? 'syllable'
    : session.mode === 'theme'
      ? 'theme'
      : (session.turn % 2 === 0 ? 'syllable' : 'theme')
  if (kind === 'syllable') {
    const value = bombSyllables[Math.floor(Math.random() * bombSyllables.length)]
    return { kind: 'syllable', value, label: value }
  }
  const theme = bombThemes[Math.floor(Math.random() * bombThemes.length)]
  return { kind: 'theme', value: theme.id, label: theme.label }
}

function botWordFor(prompt, usedWords) {
  const pool = prompt.kind === 'syllable'
    ? sampleWords.filter((w) => w.includes(normalize(prompt.value)))
    : (themeSampleWords[prompt.value] ?? sampleWords)
  const fresh = pool.filter((w) => !usedWords.has(normalize(w)))
  if (!fresh.length) return null
  return fresh[Math.floor(Math.random() * fresh.length)]
}

function alivePlayers(room) {
  return [...room.players.values()].filter((p) => p.connected && !p.eliminated)
}

function resetBombPlayer(player, lives) {
  Object.assign(player, {
    score: 0,
    correctCount: 0,
    wrongCount: 0,
    timedOut: 0,
    streak: 0,
    bestStreak: 0,
    lives,
    eliminated: false,
    wordsCount: 0,
  })
}

function bombRanking(room) {
  return [...room.players.values()].sort((a, b) =>
    Number(Boolean(a.eliminated)) - Number(Boolean(b.eliminated)) ||
    (b.lives ?? 0) - (a.lives ?? 0) ||
    (b.score ?? 0) - (a.score ?? 0) ||
    (b.wordsCount ?? 0) - (a.wordsCount ?? 0) ||
    a.name.localeCompare(b.name, 'fr'),
  )
}

// Recalcule les points à partir des réponses encore validées par l'hôte.
// Les vies et l'ordre de jeu ne bougent pas : seule la notation est corrigée.
function recomputeBombScores(room) {
  const session = room.bomb
  const answers = session?.answers ?? []
  for (const player of room.players.values()) {
    const accepted = answers.filter((answer) => answer.playerId === player.id && !answer.rejected)
    player.score = accepted.reduce((sum, answer) => sum + (answer.points ?? 0), 0)
    player.wordsCount = accepted.length
    player.correctCount = accepted.length
    player.wrongCount = answers.filter((answer) => answer.playerId === player.id && answer.rejected).length
  }
  room.ranking = bombRanking(room)
}

function openBombVerification(room) {
  recomputeBombScores(room)
  room.phase = 'bomb-verify'
}

export function createBombState({ mode = bombDefaults.mode, lives = bombDefaults.lives, duration = bombDefaults.duration } = {}) {
  return {
    mode: bombModes.some((m) => m.id === mode) ? mode : bombDefaults.mode,
    lives: bombLivesOptions.includes(lives) ? lives : bombDefaults.lives,
    duration: bombDurationOptions.includes(duration) ? duration : bombDefaults.duration,
    run: 0,
    turn: 0,
    turnPlayerId: null,
    prompt: null,
    openedAt: 0,
    deadline: 0,
    usedWords: [],
    answers: [],
    feed: [],
    lastEvent: null,
    botAt: 0,
    botWord: null,
  }
}

function startTurn(room, nextPlayerId, now) {
  const session = room.bomb
  const prompt = pickPrompt(session)
  // Plus la manche avance, plus la mèche raccourcit légèrement (plancher à 5 s).
  const speedUp = Math.min(3, Math.floor(session.turn / 6))
  const durationMs = Math.max(5, session.duration - speedUp) * 1000
  session.turn += 1
  session.turnPlayerId = nextPlayerId
  session.prompt = prompt
  session.openedAt = now
  session.deadline = now + durationMs
  const active = room.players.get(nextPlayerId)
  if (active?.bot) {
    const usedSet = new Set(session.usedWords.map(normalize))
    const word = botWordFor(prompt, usedSet)
    const explodes = !word || Math.random() < 0.18
    session.botWord = explodes ? null : word
    session.botAt = explodes ? now + durationMs + 500 : now + Math.round(Math.min(durationMs - 1000, 1400 + Math.random() * 3400))
  } else {
    session.botAt = 0
    session.botWord = null
  }
}

function nextAliveAfter(room, currentId) {
  const all = [...room.players.values()].filter((p) => p.connected)
  const idx = all.findIndex((p) => p.id === currentId)
  for (let offset = 1; offset <= all.length; offset += 1) {
    const candidate = all[(Math.max(0, idx) + offset) % all.length]
    if (candidate && !candidate.eliminated) return candidate.id
  }
  return null
}

function explodeCurrent(room, now) {
  const session = room.bomb
  const victim = room.players.get(session.turnPlayerId)
  if (victim && !victim.eliminated) {
    victim.lives = Math.max(0, (victim.lives ?? 1) - 1)
    victim.timedOut += 1
    victim.streak = 0
    if (victim.lives === 0) victim.eliminated = true
    session.lastEvent = {
      type: 'boom',
      playerId: victim.id,
      playerName: victim.name,
      prompt: session.prompt?.label ?? '',
      eliminated: victim.eliminated,
      at: now,
    }
    session.feed = [{ type: 'boom', playerName: victim.name, word: session.prompt?.label ?? '', eliminated: victim.eliminated, at: now }, ...session.feed].slice(0, 8)
  }
  const alive = alivePlayers(room)
  room.ranking = bombRanking(room)
  if (alive.length <= 1) {
    openBombVerification(room)
    return
  }
  const nextId = nextAliveAfter(room, session.turnPlayerId) ?? alive[0].id
  startTurn(room, nextId, now)
}

export function actBomb(room, id, action, now = Date.now()) {
  const session = room.bomb
  if (!Array.isArray(session.answers)) session.answers = []
  const type = action?.type

  if (type === 'start' && room.phase === 'lobby') {
    const active = [...room.players.values()].filter((p) => p.connected)
    if (!room.local && active.length < 2) throw new Error('Attends qu’un autre joueur rejoigne le salon.')
    for (const p of room.players.values()) if (!p.connected) room.players.delete(p.id)
    for (const p of active) resetBombPlayer(p, session.lives)
    session.run += 1
    session.turn = 0
    session.usedWords = []
    session.answers = []
    session.feed = []
    session.lastEvent = null
    room.ranking = bombRanking(room)
    room.phase = 'bomb'
    startTurn(room, active[0].id, now)
    return
  }

  if (type === 'rematch' && room.phase === 'bomb-final') {
    session.turn = 0
    session.turnPlayerId = null
    session.prompt = null
    session.usedWords = []
    session.answers = []
    session.feed = []
    session.lastEvent = null
    for (const p of room.players.values()) {
      if (!p.connected) room.players.delete(p.id)
      else resetBombPlayer(p, session.lives)
    }
    room.ranking = []
    room.phase = 'lobby'
    return
  }

  if (type === 'bomb-answer' && room.phase === 'bomb') {
    if (id !== session.turnPlayerId) throw new Error('Ce n’est pas ton tour !')
    if (now >= session.deadline) {
      explodeCurrent(room, now)
      return
    }
    const raw = String(action.word ?? '').trim()
    if (!validWordFormat(raw)) throw new Error('Écris un mot valide (lettres uniquement, 2 caractères min).')
    const normWord = normalize(raw)
    if (session.usedWords.some((w) => normalize(w) === normWord)) {
      throw new Error('Ce mot a déjà été joué dans cette partie !')
    }
    if (!matchesPrompt(raw, session.prompt)) {
      throw new Error(`Le mot doit contenir « ${session.prompt.label} » !`)
    }
    const player = room.players.get(id)
    const remainingRatio = Math.max(0, Math.min(1, (session.deadline - now) / Math.max(1, session.deadline - session.openedAt)))
    const points = 100 + Math.round(remainingRatio * 50)
    player.score += points
    player.correctCount += 1
    player.wordsCount += 1
    player.streak += 1
    player.bestStreak = Math.max(player.bestStreak, player.streak)
    session.usedWords.push(raw)
    const answerId = `answer-${session.turn}-${id}-${now}`
    const answer = {
      id: answerId,
      turn: session.turn,
      playerId: id,
      playerName: player.name,
      word: raw,
      promptLabel: session.prompt?.label ?? '',
      promptKind: session.prompt?.kind ?? 'theme',
      points,
      rejected: false,
      at: now,
    }
    session.answers.push(answer)
    session.lastEvent = { type: 'pass', ...answer }
    session.feed = [{ ...answer, type: 'pass', validated: false }, ...session.feed].slice(0, 8)
    room.ranking = bombRanking(room)
    const nextId = nextAliveAfter(room, id)
    if (!nextId) {
      openBombVerification(room)
      return
    }
    startTurn(room, nextId, now)
    return
  }

  if (type === 'bomb-verdict' && (room.phase === 'bomb' || room.phase === 'bomb-verify')) {
    if (!room.local && id !== room.hostId) throw new Error('Seul l’hôte peut valider ou refuser un mot.')
    const item = session.answers.find((x) => x.id === action.itemId)
    if (!item) return
    const target = room.players.get(item.playerId)
    if (!target) return
    const reject = action.accepted === false

    // Fin de partie : la correction ne touche qu'aux points, pas aux vies,
    // pour ne pas réécrire l'ordre dans lequel les tours ont été joués.
    if (room.phase === 'bomb-verify') {
      item.rejected = reject
      const feedItem = session.feed.find((x) => x.id === item.id)
      if (feedItem) feedItem.rejected = reject
      recomputeBombScores(room)
      return
    }

    if (reject && !item.rejected) {
      item.rejected = true
      const feedItem = session.feed.find((x) => x.id === item.id)
      if (feedItem) feedItem.rejected = true
      target.score = Math.max(0, (target.score ?? 0) - (item.points ?? 0))
      target.wordsCount = Math.max(0, (target.wordsCount ?? 0) - 1)
      target.correctCount = Math.max(0, (target.correctCount ?? 0) - 1)
      target.lives = Math.max(0, (target.lives ?? 1) - 1)
      target.streak = 0
      if (target.lives === 0) target.eliminated = true
      session.lastEvent = {
        type: 'boom',
        playerId: target.id,
        playerName: target.name,
        prompt: item.word,
        eliminated: target.eliminated,
        at: now,
      }
      room.ranking = bombRanking(room)
      const alive = alivePlayers(room)
      if (alive.length <= 1) {
        openBombVerification(room)
        return
      }
      if (session.turnPlayerId === target.id && target.eliminated) {
        const nextId = nextAliveAfter(room, target.id) ?? alive[0].id
        startTurn(room, nextId, now)
      }
    } else if (!reject) {
      if (item.rejected) {
        item.rejected = false
        const feedItem = session.feed.find((x) => x.id === item.id)
        if (feedItem) feedItem.rejected = false
        target.score = (target.score ?? 0) + (item.points ?? 0)
        target.wordsCount = (target.wordsCount ?? 0) + 1
        target.correctCount = (target.correctCount ?? 0) + 1
        target.lives = Math.min(session.lives, (target.lives ?? 0) + 1)
        if (target.lives > 0) target.eliminated = false
        room.ranking = bombRanking(room)
      }
    }
    return
  }

  if (type === 'bomb-finish' && room.phase === 'bomb-verify') {
    if (!room.local && id !== room.hostId) throw new Error('Seul l’hôte peut clôturer la validation.')
    recomputeBombScores(room)
    room.phase = 'bomb-final'
    return
  }

  throw new Error('Cette action est indisponible à ce stade.')
}

export function tickBomb(room, now = Date.now()) {
  const session = room.bomb
  if (!session || room.phase !== 'bomb') return false
  const active = room.players.get(session.turnPlayerId)
  if (active?.bot && session.botWord && now >= session.botAt && now < session.deadline) {
    actBomb(room, active.id, { type: 'bomb-answer', word: session.botWord }, now)
    return true
  }
  if (now >= session.deadline) {
    explodeCurrent(room, now)
    return true
  }
  return false
}

export function bombView(room, id) {
  const session = room.bomb
  const modeMeta = bombModes.find((m) => m.id === session.mode) ?? bombModes[0]
  return {
    mode: modeMeta,
    livesMax: session.lives,
    duration: session.duration,
    run: session.run,
    turn: session.turn,
    turnPlayerId: session.turnPlayerId,
    prompt: session.prompt,
    openedAt: session.openedAt,
    deadline: session.deadline,
    feed: session.feed,
    lastEvent: session.lastEvent,
    usedCount: session.usedWords.length,
    phase: room.phase,
    canFinish: room.local || room.hostId === id,
    answers: (session.answers ?? []).map(({ id: answerId, playerId, playerName, word, promptLabel, promptKind, points, rejected, at, turn }) => ({
      id: answerId, playerId, playerName, word, promptLabel, promptKind, points, rejected: rejected === true, at, turn,
    })),
    players: [...room.players.values()].map((p) => ({
      id: p.id,
      lives: p.lives ?? session.lives,
      eliminated: p.eliminated === true,
      wordsCount: p.wordsCount ?? 0,
      score: p.score ?? 0,
    })),
    isMyTurn: id === session.turnPlayerId,
  }
}

