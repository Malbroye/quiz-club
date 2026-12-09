// Banque du mode « L'Intrus » : quatre éléments, un seul n'appartient pas à la série.
// La bonne réponse (l'intrus) est toujours en PREMIÈRE position de chaque ligne.
//
// Format d'une ligne :
//   ['Question', intrus, élément 2, élément 3, élément 4, source?, image?, options]
//
// options :
//   { intrus: true, explanation: 'Pourquoi c'est l'intrus…' }
//   { intrus: true, explanation: '…', images: ['clé1', 'clé2', 'clé3', 'clé4'] }
//     → « images » affiche une photo pour chaque élément, dans l'ordre des choix.
//       Les clés viennent du catalogue (voir images.js et media-library.js).
export default [
  // ---------- En texte ----------
  ['Trouve l’intrus parmi ces animaux :', 'Aigle', 'Gorille', 'Chimpanzé', 'Orang-outan', undefined, undefined, { intrus: true, explanation: 'L’aigle est un oiseau ; les trois autres sont des primates.' }],
  ['Trouve l’intrus parmi ces sports :', 'Marathon', 'Football', 'Rugby', 'Basket', undefined, undefined, { intrus: true, explanation: 'Le marathon est un sport individuel, les trois autres sont des sports collectifs.' }],
  ['Trouve l’intrus parmi ces villes :', 'Lisbonne', 'Paris', 'Lyon', 'Marseille', undefined, undefined, { intrus: true, explanation: 'Lisbonne est portugaise ; les trois autres sont des villes françaises.' }],
  ['Trouve l’intrus parmi ces fruits :', 'Carotte', 'Pomme', 'Poire', 'Banane', undefined, undefined, { intrus: true, explanation: 'La carotte est un légume, les trois autres sont des fruits.' }],
  ['Trouve l’intrus parmi ces couleurs :', 'Grand', 'Rouge', 'Bleu', 'Vert', undefined, undefined, { intrus: true, explanation: '« Grand » décrit une taille, ce n’est pas une couleur.' }],
  ['Trouve l’intrus parmi ces films :', 'Avatar', 'Inception', 'Interstellar', 'Dunkerque', undefined, undefined, { intrus: true, explanation: 'Avatar est de James Cameron ; les trois autres sont signés Christopher Nolan.' }],
  ['Trouve l’intrus parmi ces super-héros :', 'Batman', 'Iron Man', 'Captain America', 'Thor', undefined, undefined, { intrus: true, explanation: 'Batman appartient à DC Comics ; les trois autres sont des héros Marvel.' }],
  ['Trouve l’intrus parmi ces artistes :', 'Picasso', 'Mozart', 'Beethoven', 'Bach', undefined, undefined, { intrus: true, explanation: 'Picasso était peintre ; les trois autres sont des compositeurs de musique.' }],
  ['Trouve l’intrus parmi ces astres :', 'La Lune', 'Mercure', 'Vénus', 'Terre', undefined, undefined, { intrus: true, explanation: 'La Lune est un satellite ; les trois autres sont des planètes.' }],
  ['Trouve l’intrus parmi ces nombres :', '8', '1', '3', '5', undefined, undefined, { intrus: true, explanation: '8 est le seul nombre pair de la série.' }],
  ['Trouve l’intrus parmi ces objets d’école :', 'Règle', 'Stylo', 'Crayon', 'Feutre', undefined, undefined, { intrus: true, explanation: 'La règle ne sert pas à écrire ; les trois autres sont des instruments d’écriture.' }],
  ['Trouve l’intrus parmi ces activités :', 'Lecture', 'Escalade', 'Natation', 'Ski', undefined, undefined, { intrus: true, explanation: 'La lecture n’est pas un sport.' }],
  ['Trouve l’intrus parmi ces pièces de théâtre :', 'Les Misérables', 'Roméo et Juliette', 'Hamlet', 'Macbeth', undefined, undefined, { intrus: true, explanation: 'Les Misérables est de Victor Hugo ; les trois autres sont des pièces de Shakespeare.' }],
  ['Trouve l’intrus parmi ces boissons :', 'Evian', 'Coca-Cola', 'Pepsi', 'Fanta', undefined, undefined, { intrus: true, explanation: 'Evian est une eau minérale, pas un soda.' }],
  ['Trouve l’intrus parmi ces aliments :', 'Fraise', 'Tomate', 'Concombre', 'Courgette', undefined, undefined, { intrus: true, explanation: 'La fraise est un fruit sucré ; les trois autres sont des légumes.' }],
  ['Trouve l’intrus parmi ces transports en commun :', 'Vélo', 'Bus', 'Train', 'Métro', undefined, undefined, { intrus: true, explanation: 'Le vélo est individuel ; les trois autres sont des transports collectifs.' }],
  ['Trouve l’intrus parmi ces animaux de compagnie :', 'Loup', 'Chat', 'Chien', 'Hamster', undefined, undefined, { intrus: true, explanation: 'Le loup est un animal sauvage ; les trois autres sont domestiques.' }],
  ['Trouve l’intrus parmi ces plats :', 'Fourchette', 'Pizza', 'Sushi', 'Tacos', undefined, undefined, { intrus: true, explanation: 'La fourchette est un couvert, pas un plat.' }],
  ['Trouve l’intrus parmi ces lieux :', 'Europe', 'France', 'Espagne', 'Italie', undefined, undefined, { intrus: true, explanation: 'L’Europe est un continent ; les trois autres sont des pays.' }],
  ['Trouve l’intrus parmi ces mots :', 'Arc-en-ciel', 'Rouge', 'Bleu', 'Vert', undefined, undefined, { intrus: true, explanation: 'L’arc-en-ciel est un phénomène météo qui rassemble plusieurs couleurs, pas une couleur unique.' }],
  ['Trouve l’intrus parmi ces jeux vidéo :', 'Word', 'Minecraft', 'Fortnite', 'GTA', undefined, undefined, { intrus: true, explanation: 'Word est un logiciel de traitement de texte ; les trois autres sont des jeux vidéo.' }],
  ['Trouve l’intrus parmi ces personnages :', 'Bowser', 'Mario', 'Luigi', 'Toad', undefined, undefined, { intrus: true, explanation: 'Bowser est le méchant de la saga ; les trois autres sont des héros.' }],
  ['Trouve l’intrus parmi ces instruments :', 'Batterie', 'Guitare', 'Piano', 'Violon', undefined, undefined, { intrus: true, explanation: 'La batterie est une percussion ; les trois autres produisent des notes mélodiques.' }],
  ['Trouve l’intrus parmi ces lettres :', 'B', 'A', 'E', 'I', undefined, undefined, { intrus: true, explanation: 'B est une consonne ; A, E et I sont des voyelles.' }],
  ['Trouve l’intrus parmi ces métiers de la santé :', 'Boulanger', 'Médecin', 'Infirmier', 'Dentiste', undefined, undefined, { intrus: true, explanation: 'Le boulanger ne soigne pas ; les trois autres sont des métiers de santé.' }],
  ['Trouve l’intrus parmi ces pays d’Asie :', 'Maroc', 'Japon', 'Chine', 'Inde', undefined, undefined, { intrus: true, explanation: 'Le Maroc est en Afrique du Nord ; les trois autres sont en Asie.' }],
  ['Trouve l’intrus parmi ces pièces d’échecs :', 'Dé', 'Roi', 'Fou', 'Pion', undefined, undefined, { intrus: true, explanation: 'Le dé sert dans les jeux de hasard ; les trois autres sont des pièces du jeu d’échecs.' }],
  ['Trouve l’intrus parmi ces séries :', 'Top Chef', 'Stranger Things', 'Squid Game', 'Breaking Bad', undefined, undefined, { intrus: true, explanation: 'Top Chef est une émission de téléréalité culinaire ; les trois autres sont des séries de fiction.' }],
  ['Trouve l’intrus parmi ces rapaces :', 'Pingouin', 'Aigle', 'Faucon', 'Vautour', undefined, undefined, { intrus: true, explanation: 'Le pingouin est un oiseau marin qui ne vole pas ; les trois autres sont des rapaces.' }],
  ['Trouve l’intrus parmi ces océans :', 'Méditerranée', 'Atlantique', 'Pacifique', 'Indien', undefined, undefined, { intrus: true, explanation: 'La Méditerranée est une mer ; les trois autres sont des océans.' }],

  // ---------- Avec images ----------
  ['Trouve l’intrus parmi ces photos d’animaux :', 'Un guépard', 'Doge', 'Grumpy Cat', 'Keyboard Cat', undefined, undefined, { intrus: true, explanation: 'Le guépard est un animal sauvage ; les trois autres sont des mèmes avec des animaux domestiques.', images: ['guepard', 'doge', 'grumpy-cat', 'keyboard-cat'] }],
  ['Trouve l’intrus parmi ces photos de lieux :', 'Un hoverboard', 'Le Colisée', 'La tour Eiffel', 'Le Taj Mahal', undefined, undefined, { intrus: true, explanation: 'Le hoverboard est un accessoire de film ; les trois autres sont des monuments réels.', images: ['retour-vers-le-futur-2', 'colisee', 'tour-eiffel', 'taj-mahal'] }],
  ['Trouve l’intrus parmi ces photos d’objets :', 'LeBron James', 'La NES', 'La Game Boy', 'La GameCube', undefined, undefined, { intrus: true, explanation: 'LeBron James est un sportif ; les trois autres sont des consoles Nintendo.', images: ['lebron', 'nes', 'game-boy', 'gamecube'] }],
  ['Trouve l’intrus parmi ces photos de célébrités :', 'La Joconde', 'Squeezie', 'Inoxtag', 'Joueur du Grenier', undefined, undefined, { intrus: true, explanation: 'La Joconde est un tableau ; les trois autres sont des vidéastes français.', images: ['monalisa', 'squeezie', 'inoxtag', 'joueur-du-grenier'] }],
  ['Trouve l’intrus parmi ces photos de sportifs :', 'Me at the zoo', 'Usain Bolt', 'Rafael Nadal', 'LeBron James', undefined, undefined, { intrus: true, explanation: '« Me at the zoo » est la première vidéo YouTube ; les trois autres sont des sportifs de haut niveau.', images: ['me-at-the-zoo', 'usain-bolt', 'nadal', 'lebron'] }],
  ['Trouve l’intrus parmi ces photos de cinéma :', 'Le Grand Canyon', 'Dark Vador', 'Harry Potter', 'Nosferatu', undefined, undefined, { intrus: true, explanation: 'Le Grand Canyon est un site naturel ; les trois autres sont des personnages de cinéma.', images: ['grand-canyon', 'dark-vador', 'harry-potter', 'nosferatu'] }],
]
