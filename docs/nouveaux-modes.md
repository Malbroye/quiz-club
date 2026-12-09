# Les 4 nouveaux modes de jeu

Tous les modes se jouent **en solo** (contre Pixel, Mochi et Glitch) ou **entre amis**
(salon avec code). Ils se choisissent dans « Préparer une partie ».

---

## 1. Petit Bac 🖋️

### Règles
- Une **lettre** est tirée au sort pour toute la salle (les lettres piégeuses K, Q, W, X, Y, Z sont écartées).
- Chaque joueur remplit les **6 catégories classiques** avant la fin du chrono :
  **Prénoms · Animaux · Sports · Métiers · Villes · Objets**.
- Un mot par catégorie, qui doit commencer par la lettre tirée.

### Mécanique
- 1, 3 ou 5 lettres par partie ; 60, 90 ou 120 secondes par lettre (au choix de l'hôte).
- Deux fins de manche possibles :
  - **Classique** : tout le monde dispose du chrono complet, la correction attend le dernier joueur.
  - **Coup de sifflet** ⚡ : le premier joueur à rendre sa feuille déclenche un compte à rebours
    de **3 secondes** pour les autres ; leurs feuilles partent ensuite automatiquement.
- Chaque joueur a sa propre feuille de 6 cases. Il peut la « rendre » à tout moment
  — plus vite la feuille est remplie, plus tôt la correction démarre.
- Les accents comptent pour la lettre : **Éléphant** est valide pour E, **Œuf** pour O.

### Validation des réponses
- Valide : commence par la bonne lettre, au moins 2 caractères, uniquement des lettres.
- Vide ou invalide : 0 point.
- **Correction par l'hôte** : à la correction, l'hôte peut cliquer sur n'importe quelle
  réponse pour la forcer **valide**, la forcer **invalide**, puis revenir à la validation
  automatique. Les points et le classement se recalculent instantanément pour tout le monde.

### Points
| Situation | Points |
| --- | --- |
| Mot valide **unique** (personne d'autre ne l'a écrit) | **+20** |
| Mot valide **partagé** (au moins un autre joueur l'a écrit) | **+10** |
| Case vide ou mot invalide | **0** |

Le gagnant est celui qui totalise le plus de points après toutes les lettres.

### Exemple concret
Lettre tirée : **C**
| Catégorie | Réponse de Léa | Réponse de Max |
| --- | --- | --- |
| Prénoms | Camille | Camille → partagé, +10 chacun |
| Animaux | Crocodile → unique, +20 | Chat |
| Sports | Cyclisme → unique, +20 | Canoë |
| Métiers | Cuisinier → partagé, +10 | Cuisinier → +10 |
| Villes | Cannes → unique, +20 | Calais |
| Objets | Casserole → unique, +20 | — (vide, 0) |

**Léa : 100 pts · Max : 40 pts** — c'est le mot unique qui fait la différence.

---

## 2. Mode Pixel 🧩

### Règles
Une image est affichée **très pixélisée** et **se dépixélise progressivement** pendant
tout le chrono. Il faut deviner ce qu'elle représente **le plus vite possible**.
**Aucune question n'est affichée** : seule l'image et les 4 réponses comptent.

### Où sont les images ?
La banque vit dans un **fichier JSON externe : `shared/questions/pixel-bank.json`** — plus
aucune donnée en dur dans le code. Une ligne = une image :

```json
["", "Bonne réponse", "Leurre 2", "Leurre 3", "Leurre 4", "https://…/image.jpg"]
```

Pour ajouter une image : une ligne dans ce JSON (URL directe ou chemin local
`/media-optimized/…`), sans toucher au code. Le chargement se fait via l'import JSON
natif (disponible côté serveur **et** côté client), la banque est validée au démarrage
(les lignes incomplètes sont ignorées), les 4 réponses sont mélangées à l'affichage,
et l'image se dépixélise progressivement sur `<canvas>`. Si une image ne charge pas,
le cadre affiche « Image indisponible » sans casser la manche.

### Mécanique
- L'image passe par 15 paliers de netteté (blocs de 6 px → image nette), répartis sur
  toute la durée de la manche (10, 15 ou 20 s selon le réglage du quiz).
- Quatre propositions s'affichent en permanence : tu peux répondre dès la première seconde
  ou attendre que l'image se précise… à tes risques et périls.

### Barème selon la rapidité
Les points suivent le barème du quiz :
- **600 points** par bonne réponse, quelle que soit la vitesse.
- **Bonus de série** : +75 points par bonne réponse consécutive (max +375).
- **Bonus de rapidité** : jusqu'à **+400 points** proportionnels au temps restant —
  répondre à l'image encore floue au bout de 2 s rapporte le maximum ; répondre à la
  dernière seconde ne rapporte que les 600 points de base.
- Mauvaise réponse ou temps écoulé : 0 point.

### Exemples concrets d'images de la banque
- Doge — les 4 réponses : Doge / Grumpy Cat / Nyan Cat / Keyboard Cat → **Doge**
- Une estampe japonaise — Grande Vague de Kanagawa / mont Fuji / … → **La Grande Vague**
- Un amphithéâtre antique — Colisée / théâtre de Marcellus / arènes de Nîmes / Circus Maximus → **Le Colisée**
- Une console grise — NES / Super Nintendo / Mega Drive / Master System → **La NES**
- Un monument — tour Eiffel / Colisée / Taj Mahal / pyramide du Louvre → **La tour Eiffel**

La banque contient 28 images (animaux, monuments, consoles, sportifs, vidéastes, cinéma…),
toutes hébergées sur Wikimedia Commons.

---

## 3. L'Intrus 🔍

### Règles
Une série de **4 éléments** s'affiche (mots, ou photos accompagnées d'une légende).
**Un seul** n'a rien à faire avec les autres : c'est lui qu'il faut trouver.

### Mécanique
- 4 cartes cliquables par question ; le joueur choisit l'intrus.
- Les séries photo affichent l'image **et** le nom de chaque élément.
- Après la réponse, la correction affiche **l'explication** : pourquoi c'est l'intrus.

### Points
Barème du quiz classique : **600 points** + série (+75 par bonne réponse consécutive)
+ bonus de rapidité jusqu'à **+400 points**.

### Exemples complets (texte)

**Exemple 1** — *Trouve l'intrus parmi ces sports :*
- Marathon ✅ **c'est l'intrus** — les autres (Football, Rugby, Basket) sont des **sports collectifs**, le marathon est individuel.

**Exemple 2** — *Trouve l'intrus parmi ces villes :*
- Lisbonne ✅ — les trois autres (Paris, Lyon, Marseille) sont **françaises**.

**Exemple 3** — *Trouve l'intrus parmi ces films :*
- Avatar ✅ — les trois autres (Inception, Interstellar, Dunkerque) sont de **Christopher Nolan**.

**Exemple 4** — *Trouve l'intrus parmi ces boissons :*
- Evian ✅ — les trois autres (Coca-Cola, Pepsi, Fanta) sont des **sodas**.

### Exemples complets (image)

**Exemple 5** — Quatre photos : *Doge* 🐕, *Grumpy Cat* 🐱, *Keyboard Cat* 🐱 et *un guépard* 🐆.
→ **Le guépard** ✅ : c'est un animal sauvage, les trois autres sont des mèmes d'animaux domestiques.

**Exemple 6** — Quatre photos : *la NES*, *la Game Boy*, *la GameCube* et *LeBron James*.
→ **LeBron James** ✅ : ce n'est pas une console Nintendo.

**Exemple 7** — Quatre photos : *le Colisée*, *la tour Eiffel*, *le Taj Mahal* et *un hoverboard*.
→ **L'hoverboard** ✅ : un accessoire de *Retour vers le futur II*, pas un monument réel.

La banque contient 36 séries (30 en texte, 6 avec photos).

---

## 4. Le Juste Prix 💶

### Règles
Un objet, un véhicule ou un service s'affiche (avec sa photo quand elle existe).
Chaque joueur estime **son prix réel** avec la jauge avant la fin du chrono.

### Mécanique du jeu
- **Tu écris ton prix à la main** (pas de jauge, aucun indice de tranche de prix).
- On ne peut pas valider un montant directement : on **propose** un prix, et le jeu répond
  aussitôt par une grande pop-up : **« C'EST PLUS ! »** 📈 (le vrai prix est au-dessus) ou
  **« C'EST MOINS ! »** 📉 (il est en dessous). On affine autant de fois que nécessaire,
  puis on clique sur **« Valider ce prix »** : c'est ce dernier prix qui compte.
- Trouver le prix exact verrouille immédiatement la réponse.
- **Tentatives** : chaque proposition au-delà de la deuxième réduit la précision d'environ
  6 % (plancher à 25 %). Proposer à l'aveugle coûte donc des points.

### Points selon la proximité
- **1 000 points max de précision**, décroissant avec l'écart :
  prix exact ou quasi exact → 100 % ; à 10 % d'écart → ~80 % ; à 25 % → 50 % ;
  à 50 % d'écart ou plus → 0. Le tout est pondéré par le nombre de tentatives.
- **Jusqu'à 200 points de rapidité** (plus vite tu valides, plus ils sont élevés).
- **Bonus de victoire** : +500 points pour le vainqueur de la partie.

### Exemples concrets

**Exemple 1 (avec image)** — *Renault Clio 4 RS (2016, ~100 000 km)*
- Image : `https://upload.wikimedia.org/wikipedia/commons/2/2a/Geneva_MotorShow_2013_-_Renault_Clio_RS.jpg`
- **Réponse : 14 500 €** (cote occasion 2026 : 12 000 à 17 500 € selon kilométrage, L'Argus / La Centrale).
- Déroulé possible : « 10 000 € » → **C'EST PLUS** ; « 20 000 € » → **C'EST MOINS** ; « 15 000 € » → **C'EST MOINS** ; valider à 14 800 €.

**Exemple 2 (avec image)** — *Nintendo Switch modèle OLED (neuve)*
- Image : `https://upload.wikimedia.org/wikipedia/commons/7/76/Nintendo-Switch-Console-Docked-wJoyConRB.jpg`
- **Réponse : 350 €** (prix conseillé 2025). « 400 € » → C'EST MOINS ; valider à 349 €.

**Exemple 3 (avec image)** — *AirPods Pro (2e génération)*
- Image : `https://upload.wikimedia.org/wikipedia/commons/2/2f/AirPods_Pro_%282nd_generation%29.jpg`
- **Réponse : 250 €**.

**Exemple 4 (avec image)** — *Menu Big Mac (burger + frites + boisson)*
- **Réponse : 11 €** (carte McDonald's France 2025). Les centimes comptent : valider à 11,50 € donne déjà ~5 % d'écart.

**Exemple 5 (avec image)** — *Loyer mensuel d'un T2 de 45 m² à Paris (hors charges)*
- **Réponse : 1 450 €** (loyer médian 2025).

La banque contient **218 articles, tous avec une image** : véhicules, consoles, high-tech, objets du
quotidien, outillage, sport et camping, loisirs, alimentation et dépenses courantes. Les prix sont des
ordres de grandeur du marché français 2025-2026 ; la source de chaque photo est indiquée à la correction.

---

## Sources des images

Les photos des nouveaux modes viennent de **Wikimedia Commons** (liens directs vérifiés)
ou du catalogue local du jeu (`shared/questions/images.js`, `shared/media-library.js`).
L'import des images utilise Scrapling (`npm run media:scrape`) ou le téléchargement direct
(`npm run media:download`), qui conservent les fichiers déjà présents.
