// Nettoie les titres extraits et génère shared/questions/blindtest.js
import { readFileSync, writeFileSync } from 'node:fs'

const raw = JSON.parse(readFileSync(new URL('./playlists-raw.json', import.meta.url), 'utf8'))

// ——— Artistes connus (minuscules) pour détecter les titres inversés « Titre - Artiste » ———
const KNOWN = `
queen ac/dc acdc metallica pink floyd nirvana guns n' roses guns n roses bon jovi scorpions judas priest van halen creedence clearwater revival ccr red hot chili peppers the who u2 rush green day meat loaf thin lizzy t.rex t rex status quo santana deep purple def leppard dio gary moore led zeppelin europe nazareth alice cooper aerosmith dire straits rainbow iggy pop bad company r.e.m. rem kansas survivor tom petty the police iron maiden toto zz top sex pistols journey the kinks ozzy osbourne queensryche derek and the dominos the rolling stones rolling stones inxs bob seger frank zappa billy idol kiss slade megadeth run dmc steppenwolf black sabbath motley crue fleetwood mac the doors the beatles the eagles creed
edith piaf édith piaf jacques brel charles aznavour joe dassin claude françois claude francois france gall michel sardou daniel balavoine jean-jacques goldman jean jacques goldman francis cabrel renaud charles trenet johnny hallyday georges brassens serge gainsbourg michel berger barbara dalida dave patrick bruel garou céline dion celine dion florent pagny natasha st-pier helene segara hélène ségara gilbert montagné gilbert montagne
indila stromae gims maitre gims maître gims soprano kendji girac sexion d'assaut sexion d assaut vianney louane mika amel bent julien doré christophe maé christophe mae indochine amir hoshi kids united slimane danakil claudio capéo claudio capeo keen'v keen v noir désir noir desir zaho zaz zazie shym
the weeknd dua lipa harry styles miley cyrus david guetta bebe rexha doja cat ed sheeran lady gaga beyoncé beyonce rihanna britney spears black eyed peas luis fonsi pharrell williams daft punk grand corps malade camille lellouche lewis capaldi purple disco machine benjamin biolay sia zoe wees mylène farmer mylene farmer jason derulo imen es m. pokora sam smith les enfoirés freya ridings calogero tibz ava max shaed jenifer céphaz céphaz the faim kylie minogue hatik ray dalton patrick fiori camélia jordana camelia jordana topic tom walker
nia niska gazo sdm tiakola ninho leto plk damso damso booba pnl orelsan jul lacrim kaaris ziak hamza rk franglish guy2bezbar djaja djaja dinaz kalash rim'k rimk sch naps kofs soso maness elams solda houari mauvais djo la rvfleuze uzi gambi bello&dallas nooche la hasba22 kts yorssy og velli guizmo sale monnaie ven1 timal lib dalso la mano 1.9 timar r2 la fouine wixo la2s favé fave le crime genezio aya nakamura saïf said gradur bayadis 3robi tawsen jolagreen23 nina zilli bouss rnboi nono la grinta djaksparo la fève la feve rambo goyard mous-k himra zaho la fouine siaka
linkin park gorillaz fools garden fool's garden santana steppenwolf thin lizzy t.rex deep purple joe dassin mike brant jean-jacques goldman jean jacques goldman corona eiffel 65 ray & anita basshunter spice girls indochine sean paul bob sinclar alanis morissette eminem hanson meja natalie imbruglia no doubt fatboy slim fugees oasis kyo destiny's child hoobastank nickelback linkin park da hool the cardigans metallica patrick sébastien patrick sebastien milow marc lavoine billy crawford gorillaz t.a.t.u. one-t + cool-t starsailor the rasmus crazy frog moby najoua belyzel shakira marilyn manson jennifer lopez max boublil gwen stefani fountains of wayne avril lavigne gavin degraw gerald depalmas gérald de palmas mickael miro yannick noah anaïs anais renan luce raphaël raphael tryo stanislas calogero phil collins vengaboys cookie dingler stomy bugsy louise attaque gold eve angeli wallen atomic kitten helene segara
`.split(/\s+/).filter(Boolean)
const KNOWN_SET = new Set(KNOWN)

// Noms d'artistes multi-mots (pour la détection d'inversion), en minuscules
const MULTIWORD_ARTISTS = [
  'linkin park', 'fools garden', "fool's garden", 'red hot chili peppers', 'guns n roses', "guns n' roses",
  'black eyed peas', 'the rolling stones', 'rolling stones', 'the beatles', 'thin lizzy', 'deep purple',
  'pink floyd', 'led zeppelin', 'van halen', 'bon jovi', 'def leppard', 'alice cooper', 'iggy pop',
  'dire straits', 'iron maiden', 'zz top', 'the police', 'the who', 'the kinks', 'judas priest', 'ac/dc', 'ac dc',
  'meat loaf', 'bad company', 'gary moore', 'bob seger', 'frank zappa', 'billy idol', 'ozzy osbourne',
  'alice in chains', 'nine inch nails', 'joe cocker', 'the offspring', 'black sabbath', 'motley crue', 'mötley crüe',
  'steppenwolf', 'fleetwood mac', 'the doors', 'the eagles', 'pearl jam', 'foo fighters', 'velvet revolver',
  'dream theater', 'soundgarden', 'peter gabriel', 'robert plant', 'the rasmus', 'the cardigans', 'crazy frog',
  'marilyn manson', 'jennifer lopez', 'gwen stefani', 'creedence clearwater revival', 'the sex pistols',
  'tom petty and the heartbreakers', 'derek and the dominos', 'run dmc', 'run-d.m.c.', 'status quo', 'green day',
  'scorpions', 'europe', 'aerosmith', 'rainbow', 'kansas', 'survivor', 'tom petty',
  'natasha st-pier', 'natasha st pier', 'helene segara', 'hélène ségara', 'édith piaf', 'edith piaf', 'gilbert montagné', 'gilbert montagne',
  'jacques brel', 'charles aznavour', 'joe dassin', 'claude françois', 'claude francois', 'france gall',
  'michel sardou', 'daniel balavoine', 'jean-jacques goldman', 'jean jacques goldman', 'francis cabrel',
  'charles trenet', 'johnny hallyday', 'georges brassens', 'serge gainsbourg', 'michel berger', 'patrick bruel',
  'céline dion', 'celine dion', 'florent pagny', 'mike brant', 'daniel guichard',
  'kendji girac', "sexion d'assaut", 'amel bent', 'julien doré', 'christophe maé', 'christophe mae', 'kids united',
  'claudio capéo', 'claudio capeo', 'noir désir', 'noir desir',
  'the weeknd', 'dua lipa', 'harry styles', 'miley cyrus', 'david guetta', 'bebe rexha', 'doja cat', 'ed sheeran',
  'lady gaga', 'britney spears', 'luis fonsi', 'pharrell williams', 'daft punk', 'grand corps malade',
  'camille lellouche', 'lewis capaldi', 'purple disco machine', 'benjamin biolay', 'zoe wees', 'mylène farmer',
  'mylene farmer', 'jason derulo', 'imen es', 'm. pokora', 'sam smith', 'les enfoirés', 'freya ridings', 'ava max',
  'kylie minogue', 'ray dalton', 'patrick fiori', 'camélia jordana', 'camelia jordana', 'tom walker',
  'mauvais djo', 'la rvfleuze', 'la hasba22', 'og velli', 'sale monnaie', 'la mano 1.9', 'la fouine', 'le crime',
  'aya nakamura', 'nina zilli', 'nono la grinta', 'la fève', 'la feve', 'rambo goyard', 'guy2bezbar',
  'djadja & dinaz', 'mous-k', 'bob sinclar', 'alanis morissette', 'natalie imbruglia', 'no doubt', 'fatboy slim',
  "destiny's child", 'da hool', 'patrick sébastien', 'patrick sebastien', 'marc lavoine', 'billy crawford',
  't.a.t.u.', 'tatu', 'one-t + cool-t', 'starsailor', 'najoua belyzel', 'max boublil', 'fountains of wayne',
  'avril lavigne', 'gavin degraw', 'gérald de palmas', 'gerald de palmas', 'mickael miro', 'yannick noah',
  'renan luce', 'phil collins', 'cookie dingler', 'stomy bugsy', 'louise attaque', 'eve angeli', 'atomic kitten',
  'spice girls', 'sean paul', 'savage garden', 'sixpence none the richer', 'the verve', 'ophélie winter',
  'mc solaar', 'william sheller', 'luz casal', 'whitney houston', 'cheb khaled', "regg'lyss", 'alain souchon',
  'laurent voulzy', 'enzo enzo', 'elton john', "youssou n'dour", 'axelle red', 'véronique sanson',
  'veronique sanson', 'bruce springsteen', 'bernard lavilliers', 'jimmy cliff', 'edwyn collins', 'the cranberries',
  'ini kamoze', 'soldat louis', 'shaka ponk', 'eiffel 65', 'ray & anita', 'michael jackson', 'nat king cole',
]
const MULTIWORD_SET = new Set(MULTIWORD_ARTISTS)

// ——— Motifs "hors-sujet" (instrumentaux, compilations, génériques…) ———
const JUNK = [
  /beat\b.*instrumental/i, /instrumental/i, /freestyle\b/i, /type beat/i, /beat \|/i,
  /tribute/i, /compilation/i, /playlist/i, /dessins?-animés/i, /dessins animés/i,
  /années 90/i, /dans les annees/i, /les 50 meilleurs/i, /top 50/i, /top 500/i,
  /mix\b.*[0-9]{4}/i, /karaoke/i, /reaction/i, /parodie/i, /version karaok/i,
]

function cleanTitle(raw) {
  let t = String(raw ?? '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2B00}-\u{2BFF}]/gu, '').trim()
  t = t.replace(/^[•▶►▸|·\s]+/, '').trim()
  // suffixes entre crochets/parenthèses (clip, audio, video, official, lyrics, live, remaster, …)
  t = t.replace(/\s*[\[(][^\])]*(?:clip|audio|vidéo|video|official|officiel|lyrics|paroles|cover|remaster|live|version|officielle|visualizer|explicit|remix|radio edit|acoustique|acoustic|performance|hq|hd|4k|upgrade|long version|promo|from|colours|a colors show|audio officiel|officiel hd|lyric video|studio music video|officiel clip|clip officiel)[^\])]*[\]\)]/gi, '').trim()
  t = t.replace(/\s*[\[(][^\])]*[\]\)]\s*$/g, '').trim()
  t = t.replace(/^\s*[-–—:]\s*/, '').trim()
  t = t.replace(/\s*\|\s*[^|]*$/g, '').trim() // retire « | A COLORS SHOW »
  t = t.replace(/\s*-\s*(Visualizer|Official Music Video|Official Video|Audio|Clip officiel|en Français|Disney|Paroles|Hq!?|Les Années Bonheur)\s*$/i, '').trim()
  t = t.replace(/\s*-\s*\(\d{4}\)\s*(?:-\s*Hq!?)?$/i, '').trim()
  t = t.replace(/@/g, '').trim() // retire les « @handle » des noms d'artistes
  // séparateur artiste/titre : « Artiste - Titre » (espaces de part et d'autre) ou « Artiste : Titre »
  let m = t.match(/^(.*?)\s+[-–—]\s+(.+)$/)
  if (!m) m = t.match(/^(.*?)\s*:\s+(.+)$/)
  if (!m) return null
  let artist = m[1].trim()
  let title = m[2].trim()
  if (!artist || !title) return null
  // retire « feat. X » / « ft. X » du titre
  title = title.replace(/\s+(?:feat\.?|ft\.?|featuring|avec)\s+.*$/i, '').trim()
  title = title.replace(/\s*[+/|]\s*(?:paroles|lyrics|avec paroles|official)\s*$/i, '').trim()
  title = title.replace(/\s+[-–—]\s+\d{4}\s*$/, '').trim() // retire « - 1975 »
  // détection titre inversé : le côté droit est un artiste connu, le gauche non
  const aKey = artist.toLowerCase().replace(/[’']/g, ' ').trim()
  const tKey = title.toLowerCase().replace(/[’']/g, ' ').trim()
  const rightIsArtist = KNOWN_SET.has(tKey) || MULTIWORD_SET.has(tKey)
  if (rightIsArtist && !KNOWN_SET.has(aKey) && !MULTIWORD_SET.has(aKey)) {
    ;[artist, title] = [title, artist]
  }
  return { artist: titleCase(artist), title: titleCase(title) }
}

function titleCase(s) {
  const small = new Set(['de', 'du', 'des', 'le', 'la', 'les', 'un', 'une', 'et', 'à', 'au', 'aux', 'en', 'sur', 'dans', 'the', 'of', 'and', 'for', 'to', 'a', 'in', 'on', 'ft', 'feat', 'avec', 'sans'])
  return s.split(/\s+/).map((w, i) => {
    const low = w.toLowerCase()
    if (small.has(low) && i > 0) return low
    // majuscule après tiret uniquement (« Jean-Jacques ») ; on laisse les apostrophes tranquilles (« Don't », « J't'emmène »)
    return low.replace(/(^|-)([a-zà-ÿ])/g, (_, p, c) => p + c.toUpperCase())
  }).join(' ')
}

const GENRE_ORDER = [
  'blind-francais', 'blind-80s', 'blind-90-2000', 'blind-fr-2000', 'blind-2020s',
  'blind-pop', 'blind-rap', 'blind-rap-us', 'blind-rnb', 'blind-rock', 'blind-metal',
  'blind-electro', 'blind-latino', 'blind-reggae', 'blind-kpop',
  'blind-cine', 'blind-disney', 'blind-anime', 'blind-gaming',
]
const blindGenres = [
  { id: 'blind-francais', name: 'Classique Français', icon: 'music', tag: 'Variété · chanson française culte' },
  { id: 'blind-80s', name: 'Années 80', icon: 'music', tag: 'Hits 80’s français & internationaux' },
  { id: 'blind-90-2000', name: 'Années 1990-2000', icon: 'music', tag: 'Hits 90’s & 2000' },
  { id: 'blind-fr-2000', name: 'Chanson française 2000-2016', icon: 'music', tag: 'Pop & variété française' },
  { id: 'blind-2020s', name: 'Années 2020', icon: 'music', tag: 'Hits récents' },
  { id: 'blind-pop', name: 'Pop Internationale', icon: 'music', tag: 'Tubes pop US & UK' },
  { id: 'blind-rap', name: 'Rap Français', icon: 'music', tag: 'Classiques & hits actuels' },
  { id: 'blind-rap-us', name: 'Rap US', icon: 'music', tag: 'Hip-hop américain culte & 90’s' },
  { id: 'blind-rnb', name: 'R&B & Soul', icon: 'music', tag: 'Classiques soul, funk & R&B' },
  { id: 'blind-rock', name: 'Rock', icon: 'music', tag: 'Classiques internationaux & français' },
  { id: 'blind-metal', name: 'Metal', icon: 'music', tag: 'Heavy, thrash & riffs cultes' },
  { id: 'blind-electro', name: 'Électro & Dance', icon: 'music', tag: 'French Touch, club & dance' },
  { id: 'blind-latino', name: 'Latino & Reggaeton', icon: 'music', tag: 'Hits latinos, salsa & reggaeton' },
  { id: 'blind-reggae', name: 'Reggae & Dancehall', icon: 'music', tag: 'Roots reggae & classiques jamaïcains' },
  { id: 'blind-kpop', name: 'K-Pop', icon: 'music', tag: 'Tubes coréens & chorés cultes' },
  { id: 'blind-cine', name: 'Cinéma & BO', icon: 'music', tag: 'Musiques & bandes originales cultes' },
  { id: 'blind-disney', name: 'Disney & Dessins Animés', icon: 'music', tag: 'Chansons cultes en français' },
  { id: 'blind-anime', name: 'Anime & Openings', icon: 'music', tag: 'Génériques & OST d’animes' },
  { id: 'blind-gaming', name: 'Jeux Vidéo (OST)', icon: 'music', tag: 'Thèmes & musiques de jeux cultes' },
]

// Corrections manuelles (titre sans tiret, artiste inversé, etc.) — clé = youtubeId
const OVERRIDES = {
  // Rock
  p8FTmkTIL88: ['Steppenwolf', 'Born to Be Wild'],
  hQo1HIcSVtg: ['Thin Lizzy', 'The Boys Are Back in Town'],
  'WdoXZf-FZyA': ['Megadeth', 'Symphony of Destruction'],
  TVEhDrJzM8E: ['T.Rex', 'Bang a Gong (Get It On)'],
  'soDZBW-1P04': ['Nazareth', 'Love Hurts'],
  ztYWE_Ns4d8: ['Mötley Crüe', 'Shout at the Devil'],
  'xje-1sw3T0s': ['Led Zeppelin', "D'yer Mak'er"],
  'PE1vGT-hlLI': ['Alice Cooper', 'No More Mr. Nice Guy'],
  NhsK5WExrnE: ['AC/DC', 'T.N.T.'],
  LQUXuQ6Zd9w: ['Black Sabbath', 'War Pigs'],
  lFbnQQ6t98Q: ['Motörhead', 'Born to Raise Hell'],
  n9QqkcDRYFw: ['Megadeth', 'À tout le monde'],
  PbHz9p7Z4OU: ['Nine Inch Nails', 'Hurt'],
  rUVEFkjqiEE: ['Joe Cocker', 'With a Little Help from My Friends'],
  '2nX6qGeyaGM': ['Ozzy Osbourne', "I Don't Wanna Stop"],
  l3RsOxKHr6k: ['Megadeth', 'Angry Again'],
  // Années 1990-2000
  ayfKGo5SzoM: ['Wallen', 'Donna'],
  nuGSwushBoE: ['Gold', 'Capitaine abandonné'],
  T_owc6AfSOw: ["Fool's Garden", 'Lemon Tree'],
  'H_8mrECBU-M': ['Marc Lavoine & Christina Marocco', "J'ai tout oublié"],
  '1N4rdRKNpRY': ['Marc Lavoine', "Dis-moi que l'amour"],
  '0O8lW5hDplE': ['Najoua Belyzel', 'Gabriel'],
  NNOokkRiY4A: ['Gérald de Palmas', "J'en rêve encore"],
  Y3iz1dp6Lj4: ['Nat King Cole & Natalie Cole', 'Unforgettable'],
  '0RuAlyNclck': ['Michael Jackson', 'Black or White'],
  PjELabiPItw: ['MC Solaar', 'Caroline'],
  vmFAwzpLbGw: ['Iggy Pop', 'In the Death Car'],
  'Bo16qG-a9WM': ['Enzo Enzo', 'Juste quelqu’un de bien'],
  fjoXquCk5U8: ['Bernard Lavilliers & Jimmy Cliff', 'Melody Tempo Harmony'],
  L83Za9QLPwA: ['Soldat Louis', 'Du rhum des femmes'],
  // Chanson française 2000-2016
  'ryjZjI-E024': ['Bonnie Tyler & Kareen Antonn', 'Si demain… (Turn Around)'],
  AlCL4bAqois: ["Diam's", 'Confessions nocturnes'],
  LQUzXjGpERc: ['Cœur de Pirate', 'Comme des enfants'],
  FCgLxgD3zVI: ['Garou & Michel Sardou', 'La rivière de notre enfance'],
  iSisOy3CQHQ: ['Charlotte Gainsbourg', "L'un part, l'autre reste"],
  EEepFX0gZTQ: ['Thomas Fersen', 'Chauve-souris'],
  NHwiFTPomx0: ['Jeanne Moreau', 'Le tourbillon de la vie'],
  xIJ46_OXtx8: ['Grand Corps Malade & Louane', 'Derrière le brouillard'],
  oVB92jV9za0: ['Grand Corps Malade & Kimberose', 'Nos plus belles années'],
  // Années 2020
  '7ss-xmvLGFw': ['Grand Corps Malade & Camille Lellouche', "Mais je t'aime"],
  // Classique
  ly2IHt74Xhg: ['Jean-Jacques Goldman', 'Puisque tu pars'],
  // Titres sans espace autour du tiret (« Artiste-Titre »)
  PfAWReBmxEs: ['Deep Purple', 'Child in Time'],
  Bl4dEAtxo0M: ['Van Halen', "Runnin' with the Devil"],
  FQ2yXWi0ppw: ['R.E.M.', 'Losing My Religion'],
  '4FN_8L7dSBc': ['Mike Brant', 'Qui saura'],
  BT_ZQdY0h8o: ['Joe Dassin', "L'été indien"],
  '3khH9ih2XJg': ['Bob Seger', 'Turn the Page'],
  de4kBxXyKJ0: ['Kiss', 'I Was Made for Lovin’ You'],
  ZUq_T_Bhau8: ['Frank Zappa', 'Bobby Brown'],
  'sp-4S3SoH9g': ['AC/DC', 'Let There Be Rock'],
  'r1DX3fkDPc8': ['Renan Luce', 'Repenti'],
  // Inversions/titres restants (titre - artiste ou sans espace)
  m4ejJSUB_Vc: ['Roch Voisine', 'Tant pis'],
  '-i_f3cWQs3o': ["Sexion d'Assaut", 'Désolé'],
  '-kDSn9-1GDw': ['Chimène Badi', 'Je viens du sud'],
  xyzWGm3GYJ0: ['Cali', "C'est quand le bonheur ?"],
  UDiV3KpymQM: ['Laurent Voulzy', 'Le pouvoir des fleurs'],
  oYLr9FtYtME: ['Bruce Springsteen', 'Streets of Philadelphia'],
}

// Vidéos à écarter (compilations, instrumentaux, hors-sujet, artiste inconnu)
const SKIP = new Set([
  '8sjjygFInXg', '7GxjAB-1McQ', 'Z5raoGevYXk', '4-S8py203wg', 'qqlHmu2ZNIs',
  'K2ms7RLBqQQ', '5MOlpHjbwZw', 'PEl11ueGza4', '_IVyPi5-t1s',
  'XNWCDDfvkj4', 'RaEg4KVz2sE', '5pHO7XFu9QI',
])

// Complément « Classique Français » (IDs vérifiés)
const TOPUP = [
  ['Édith Piaf', 'Milord', 'nZcdI1u_9o8'],
  ['Édith Piaf', "L'Hymne à l'amour", 'sgBldNsK-xw'],
  ['Jacques Brel', 'Amsterdam', 'V3BSj1cHX-M'],
  ['Jacques Brel', "Quand on n'a que l'amour", 'Vl3k5cwQ94Y'],
  ['Charles Aznavour', 'Hier encore', 'dbxyKR1P8vA'],
  ['Charles Aznavour', 'For me formidable', 'ImMxtsbyVi0'],
  ['Georges Brassens', "Les Copains d'abord", 'PT7U_GzRIv0'],
  ['Georges Brassens', "Chanson pour l'Auvergnat", 'df8SYHs4X94'],
  ['Serge Gainsbourg', "Je t'aime… moi non plus", 'JIQiGN-vO-g'],
  ['Joe Dassin', "Et si tu n'existais pas", 'fVCAFvIq_F8'],
  ['Claude François', "Comme d'habitude", 'qjpRSREHX1Y'],
  ['France Gall', "Ella, elle l'a", 'lgHGU8gqz9U'],
  ['Renaud', 'Mistral gagnant', '_YqzuE-5RE8'],
  ['Renaud', 'Morgane de toi', 'GYcTUfniPiU'],
  ['Jean-Jacques Goldman', 'Quand la musique est bonne', '-boDeijWuOY'],
  ['Jean-Jacques Goldman & Michael Jones', 'Je te donne', '493R05ifNsI'],
  ['Michel Berger', 'Le Paradis blanc', 'Z2OawuAcIF4'],
  ['Charles Trenet', 'La Mer', 'PXQh9jTwwoA'],
  ['Johnny Hallyday', "Que je t'aime", 'V_o05vQEpQE'],
  ['Francis Cabrel', 'Petite Marie', 'B3wkEGXJ1SM'],
  ['Daniel Balavoine', "L'Aziza", 'O4ACXQxCgc8'],
  ['Édith Piaf', 'La Vie en rose', '-0KvBnIvTFs'],
  ['Joe Dassin', 'Les Champs-Élysées', '1JhYYUWOBBs'],
  ['Claude François', 'Alexandrie Alexandra', 'kt3r3KdGQ90'],
]

const tracks = []
const stats = {}
for (const genre of GENRE_ORDER) {
  const entry = raw[genre]
  if (!entry) continue
  const seen = new Set()
  let kept = 0
  let junked = 0
  let skipped = 0
  let overridden = 0
  for (const item of entry.items) {
    if (seen.has(item.id) || SKIP.has(item.id)) continue
    let artist, title
    if (OVERRIDES[item.id]) {
      ;[artist, title] = OVERRIDES[item.id]
      overridden += 1
    } else {
      const cleaned = cleanTitle(item.title)
      if (!cleaned) { skipped += 1; continue }
      if (JUNK.some((re) => re.test(item.title))) { junked += 1; continue }
      artist = cleaned.artist
      title = cleaned.title
    }
    seen.add(item.id)
    tracks.push({ genre, title, artist, startTime: 0, youtubeId: item.id })
    kept += 1
  }
  if (genre === 'blind-francais') {
    for (const [artist, title, youtubeId] of TOPUP) {
      if (seen.has(youtubeId)) continue
      seen.add(youtubeId)
      tracks.push({ genre, title, artist, startTime: 0, youtubeId })
      kept += 1
    }
  }
  stats[genre] = { name: entry.name, total: entry.count, kept, junked, skipped, overridden }
}

const blindGenreIds = blindGenres.map((g) => g.id)

// Normalise la casse des acronymes/sigles courants (AC/DC, R.E.M., INXS…)
const CASE_FIX = {
  'Ac/dc': 'AC/DC', 'Ac Dc': 'AC/DC', 'R.e.m.': 'R.E.M.', 'Inxs': 'INXS', 'T.a.t.u.': 't.A.T.u.',
  Sdm: 'SDM', Plk: 'PLK', Gims: 'GIMS', Rk: 'RK', Kts: 'KTS', L2b: 'L2B', 'Zz Top': 'ZZ Top',
  'Run Dmc': 'Run-D.M.C.', 'B.b. Brunes': 'BB Brunes', 'Zz & Timar': 'ZZ & Timar',
}
for (const t of tracks) {
  t.artist = CASE_FIX[t.artist] ?? t.artist
  t.title = CASE_FIX[t.title] ?? t.title
}

const out = `// Blind Test Musical — catalogue généré depuis des playlists YouTube (IDs réels vérifiés via l'extraction).
// Chaque entrée : youtubeId, title, artist, genre, startTime (lecture dès le début du morceau).
// ${tracks.length} morceaux au total.
export const blindGenres = ${JSON.stringify(blindGenres, null, 2)}

export const blindGenreIds = blindGenres.map(({ id }) => id)

export const blindTracks = ${JSON.stringify(tracks, null, 2)}
`

writeFileSync(new URL('../shared/questions/blindtest.js', import.meta.url), out)
console.log('Stats par catégorie :')
for (const genre of GENRE_ORDER) {
  const s = stats[genre]
  console.log(`  ${s.name}: ${s.kept} conservés (${s.junked} hors-sujet, ${s.skipped} sans artiste) sur ${s.total}`)
}
console.log(`\nTotal : ${tracks.length} morceaux → shared/questions/blindtest.js`)
