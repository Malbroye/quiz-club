# La Bande de Quiz

Quiz multijoueur en français. Crée un salon pour jouer à 2-24, ou joue contre Pixel, Mochi et Glitch. La banque couvre huit thèmes et propose un quiz illustré, plus sept modes : Quiz, Blind test, **Petit Bac**, **L'Intrus**, **Pixel**, **Le Pendu**, **Le Juste Prix**, Devine le Loyer, Où suis-je ?, les Tests et l'arcade secrète.

Les règles détaillées des quatre nouveaux modes — **Petit Bac**, **Pixel**, **L'Intrus** et **Le Juste Prix** — avec leur barème et des exemples complets, sont dans [docs/nouveaux-modes.md](docs/nouveaux-modes.md).

## Jouer sans installer quoi que ce soit

1. Décompresse l’archive.
2. Ouvre `Jouer-en-solo.html` dans un navigateur récent.
3. Clique sur **Jouer en solo**, choisis ton pseudo et ton emoji, puis lance la partie. Le navigateur mémorise ton profil.

## Lancer le projet en ligne

1. Installe [Node.js](https://nodejs.org/) 22.13 ou plus récent.
2. Ouvre un terminal dans le dossier du projet et exécute les commandes suivantes.

   ```sh
   npm install
   npm run build
   npm start
   ```

3. Ouvre [http://localhost:3001](http://localhost:3001). Clique sur **Créer un salon**. Pour essayer avec deux joueurs sur la même machine, ouvre le lien du salon dans une fenêtre privée et choisis un autre pseudo.
4. Pour faire jouer d’autres appareils sur le même Wi-Fi, ouvre le site via l’adresse IP locale de l’ordinateur hôte, par exemple `http://192.168.1.42:3001`, puis partage le lien généré depuis cette page. Autorise le port 3001 sur le réseau privé si le pare-feu le demande.

### Inviter des amis à distance gratuitement

1. Garde `npm start` actif.
2. Installe [cloudflared](https://developers.cloudflare.com/tunnel/downloads/).
3. Dans un deuxième terminal, lance `cloudflared tunnel --url http://localhost:3001`.
4. Ouvre l’URL HTTPS en `trycloudflare.com` affichée par le tunnel. Crée le salon depuis cette page et copie le lien d’invitation. Le lien fonctionne pendant que le serveur et le tunnel tournent. [Documentation Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

### Héberger le jeu sur Render Free

1. Publie les fichiers du projet dans un dépôt GitHub. Le dossier `public/media/` contient les images du quiz.
2. Dans [Render](https://dashboard.render.com/), ouvre **New → Blueprint** et sélectionne ce dépôt. Le fichier `render.yaml` configure le site et le serveur multijoueur sur un service gratuit à Francfort.
3. Attends que le service soit prêt, puis ouvre son adresse `onrender.com`. Crée un salon depuis cette adresse et partage le lien d'invitation.

Après une période d'inactivité, le premier chargement peut prendre environ une minute. Les salons en cours sont conservés en mémoire et disparaissent au redémarrage du service.

### Exporter une version jouable sur itch.io

Le build itch produit un ZIP statique, mais il garde les **salons multijoueurs**, le **classement** et le bouton **Soutenir** (dons Stripe/PayPal) en appelant ton serveur Node déployé en HTTPS. Par défaut, ce serveur est `https://www.boulard.site` : les médias et le code restent dans le ZIP (servis par itch.io), seules l’API et Socket.IO passent par Railway. Sur itch, Stripe s’ouvre dans un nouvel onglet et le retour après paiement se fait sur `https://www.boulard.site/?don=merci`.

```sh
npm run build:itch
```

La commande compile le site, prépare les médias, crée `release/quiz-club-itch.zip`, puis vérifie l’archive avec `check:itch`. Le fichier `index.html` est à la racine de l’archive.

> **N’envoie pas `Quiz-Club.zip`** (à la racine du projet) : c’est l’archive des sources, pas le jeu. Le bon fichier est `release/quiz-club-itch.zip` (environ 43 Mo).

**Avant de publier**, déploie la dernière version du serveur sur Railway : `server/index.js` autorise désormais les origines itch.io (CORS pour `/api` et Socket.IO). Sans ce déploiement, les appels réseau du ZIP seront bloqués par le navigateur.

Sur itch.io, crée un jeu puis :

1. **Kind of game** : choisis **HTML**.
2. **Uploads** : envoie `release/quiz-club-itch.zip`, puis coche **« This file will be played in the browser »**. C’est l’étape indispensable : sans cette case, itch.io traite le ZIP comme un simple téléchargement et affiche « Failed to find index.html ».
3. **Embed options** : choisis **Embed in page** (1280 × 720) ou **Click to launch in fullscreen**, puis **Save & view page**.

**Connexion Google** : dans la console Google Cloud (client OAuth utilisé par le site), ajoute `https://html-classic.itch.zone` et `https://html.itch.zone` aux **Authorized JavaScript origins**. Sans ça, le bouton « Connexion » affiche une erreur dans l’iframe et les joueurs itch ne peuvent pas envoyer leurs scores. Les salons et le classement en lecture fonctionnent sans compte.

Pour produire une version **100 % solo** (sans backend), force une origine vide :

```sh
# PowerShell
$env:VITE_ONLINE_ORIGIN=''; npm run build:itch
# Bash / zsh
VITE_ONLINE_ORIGIN='' npm run build:itch
```

Pour tester le rendu localement, lance le serveur puis sers le dossier (ne double-clique pas `index.html`, les modules ES sont bloqués en `file://`) :

```sh
npm start            # API + Socket.IO sur http://localhost:3001
npm run preview:itch # ZIP itch sur http://localhost:4173
```

`npm run check:itch` peut être relancé seul pour vérifier un ZIP existant : index.html à la racine, moins de 1 000 fichiers, chemins de moins de 240 caractères, moins de 500 Mo et chemins relatifs.

Pour respecter la limite d’itch.io de 1 000 fichiers, seules 80 annonces de **Devine le Loyer** et leurs photos sont incluses dans cette version. Tous les autres modes restent disponibles.

### Enregistrer les salons dans SQLite

Par défaut, Socket.IO synchronise les salons en mémoire. Pour retrouver les salons et les scores après un redémarrage, indique un fichier SQLite sur un disque persistant. Node crée le fichier et la table au premier démarrage. Aucun compte requis.

| Terminal | Commande |
| --- | --- |
| PowerShell | `$env:QUIZ_DB = './quiz.sqlite'`, puis `npm start` |
| Bash / zsh | `QUIZ_DB=./quiz.sqlite npm start` |

Garde un seul processus Node par fichier. Les salons entièrement déconnectés expirent au bout de deux minutes dans le lobby, ou trente minutes après le début de la partie. Si un redémarrage intervient pendant une question, son échéance reste valable.

### Développer avec rechargement automatique

Exécute `npm install` si tu viens d'ouvrir le projet, puis `npm run dev` et ouvre [http://localhost:3000](http://localhost:3000). Cette commande lance le site et les salons multijoueurs. Vite actualise l'interface quand tu modifies les fichiers. Relance la commande après une modification du serveur ou des règles et questions utilisées par le multijoueur.

Si Socket.IO manque et que les autres dépendances sont déjà installées, le serveur de développement démarre en solo. Termine `npm install`, puis redémarre le serveur pour activer les salons.

## Règles

- **Lecture vocale** dans l’en-tête permet d’activer la lecture automatique et de régler la voix, la vitesse et le volume sur ton appareil. Le bouton **Lire la question** permet aussi de lancer une lecture à la demande.

- L’hôte choisit les thèmes, le nombre de questions, la durée et de zéro à trois exemplaires de chaque joker par joueur. Le nombre de questions proposé dépend des thèmes retenus pour éviter les doublons.
- Les réglages indiquent le nombre de questions par thème et le total de la sélection. Le navigateur de l’hôte mémorise les questions affichées en solo et en ligne, y compris d’un salon à l’autre et en changeant de thème. Le tirage épuise les questions inédites de la sélection, puis reprend les plus anciennes.
- Une bonne réponse rapporte 600 points et 75 points par bonne réponse consécutive après la première, dans la limite de 375 points de série. Le **bonus de rapidité** peut ajouter jusqu’à 400 points selon le temps de réponse. Il est activé par défaut et l’hôte peut le couper avant de lancer la partie. Le joker de temps prolonge le délai personnel de dix secondes. Le bonus reste calculé sur le délai de départ.
- Le mode **Réponse libre** (activé dans les paramètres par l’hôte) remplace le QCM par une saisie écrite. La saisie tolère les fautes de frappe, les accents et l’inversion de deux lettres, et rapporte 200 points de bonus en plus. Valider verrouille la réponse, qu’elle soit juste ou fausse. Seul le joker +10 secondes est disponible dans ce mode.
- Le sondage utilise les réponses des autres joueurs humains dès que deux d’entre eux ont voté. Les pourcentages simulés sont signalés. Le bilan de manche compte le dernier choix de chaque participant qui a répondu, bots compris.
- Après chaque question, l’hôte fait avancer la partie. S’il perd la connexion, un autre joueur connecté récupère la main. Le mode en ligne permet une reconnexion depuis le même onglet.
- En solo, le résultat s’affiche dès que ta réponse est validée ou que ton chrono expire. Les bots reçoivent leurs résultats simulés immédiatement. La manche suivante attend ton clic. Le joker Double chance te laisse tenter une seconde réponse après un premier choix incorrect.
- **Devine le Loyer** se joue en solo contre trois bots ou entre potes. Une annonce réelle s’affiche avec ses photos, sa surface et sa position sur Google Maps. Chaque joueur estime le loyer au curseur, puis la correction révèle le loyer réel et classe les estimations. La précision rapporte jusqu’à 1000 points, la rapidité jusqu’à 200, et un écart inférieur à 10 % compte comme une bonne estimation. En **Battle**, chacun démarre avec 100 PV : le plus proche ne perd rien, les autres perdent leur écart en PV (80 max par manche) jusqu’à l’élimination.

## Questions avec images et vidéos

Le [guide des médias](public/media/README.md) indique les dossiers par sujet. Un même lot d’images peut illustrer plusieurs questions, par exemple avec `media: 'stranger-things'` dans [shared/mes-questions.js](shared/mes-questions.js).

Pour ajouter des questions en lot, ouvre le fichier du thème dans [shared/questions/themes](shared/questions/themes) : un seul fichier par thème, une ligne par question (question, bonne réponse, puis trois distracteurs ; une source, une image et des options peuvent suivre). Le format est rappelé en tête de chaque fichier.

Pour les gros ajouts, [illustrer.js](shared/questions/themes/illustrer.js) accepte des **blocs** `{ theme: [...] }` que tu peux coller à la suite, **même plusieurs fois le même thème** : tout se combine automatiquement au chargement du jeu, avec ou sans image. Le jeu mélange les choix et affiche les nouveaux compteurs au prochain chargement.

Après un gros ajout, lance `node scripts/resolve-illustrated-images.mjs` : il attache l'image réelle de chaque lien (URL directe, Wikimedia Commons ou aperçu `og:image` de la page) et déplace les questions sans image vers leur fichier de thème, pour que le thème **Illustré** ne contienne que des questions avec une vraie image.

Depuis l’accueil, clique sur **Quiz illustré** pour jouer uniquement avec des images et des vidéos. L’ordre varie à chaque partie. Tu peux aussi choisir un thème comme les mèmes ou le cinéma dans **Jouer par thème**.

Les quatre photos de Stranger Things proviennent de [Netflix Tudum](https://www.netflix.com/tudum/galleries/millie-bobby-brown-eleven-photos-stranger-things). Le lot du *Voyage dans la Lune* et les images Doge, Grumpy Cat et du hoverboard viennent de Wikimedia Commons. Keyboard Cat et Nyan Cat affichent la vignette de leur vidéo dans le jeu. Les extraits et bandes-annonces sont lus depuis Wikimedia ou YouTube.

### Importer les images originales

Avec Python 3.10 ou plus récent et une connexion à Wikimedia :

```sh
python -m pip install "scrapling[fetchers]==0.4.2"
npm run media:scrape
```

Scrapling récupère les images du catalogue. Il lit le lien de l’original sur Wikimedia et charge les photos Netflix et les vignettes YouTube depuis leurs URL. Il crée les sous-dossiers dans `public/media/` et conserve les fichiers déjà présents. La commande `npm run media:download` propose le même import par URL directe avec Node. Le serveur de développement voit les fichiers immédiatement. Relance `npm run build` pour les inclure dans le site de production.

### Catégorie « Acteur / Actrice X » (+18 ans)

La catégorie porte uniquement sur des personnalités du cinéma pour adultes, sans aucune image explicite : chaque question consiste à reconnaître une personnalité d’après son portrait biographique public (Wikidata / Wikimedia Commons). Un pop-up de vérification d’âge s’affiche avant de démarrer ou de voir la première question, et sa validation est mémorisée pour la session en cours. La catégorie est exclue de « Tous les thèmes » et du « Quiz illustré » : elle n’apparaît que lorsqu’on la choisit explicitement.

Dans les **Paramètres**, une fois la catégorie choisie, un sélecteur **Pays** permet de filtrer les personnalités par nationalité (France en premier, puis ordre alphabétique) ou de garder « Tous les pays ». L'hôte peut aussi activer **« Uniquement les plus connus »** pour ne piocher que parmi les ~500 personnalités les plus célèbres (triées par notoriété Wikidata), ou laisser désactivé pour jouer avec tout le catalogue.

Plus de 2500 personnalités sont déjà fournies dans `shared/questions/adult/persons.js` (les portraits sont chargés depuis leurs URL Wikimedia). Pour régénérer le catalogue depuis Wikidata :

```sh
# Sans dépendance (Node 22+) — recommandé
node scripts/fetch-adult-catalog.mjs

# Ou avec Scrapling (Python 3.10+)
python -m pip install "scrapling[fetchers]==0.4.2"
python scripts/scrape_x_category.py --limit 1000 --download-images
```

Les deux scripts interrogent Wikidata, ne conservent que le nom et le portrait public, puis écrivent `data/quiz_x_category.json` et régénèrent `shared/questions/adult/persons.js`. L’option de téléchargement enregistre les portraits dans `public/quiz-assets/x-category/` pour le hors-ligne.

## Devine le Loyer

Le mode **Devine le Loyer** affiche les photos d’une annonce de location, son nombre de pièces, sa surface et sa position sur une carte Google Maps. Chaque joueur estime le loyer mensuel avec un curseur, puis découvre le loyer réel et l’écart de son estimation. Les points récompensent la précision (jusqu’à 1000 points, nulle au-delà de 50 % d’écart) et la rapidité (jusqu’à 200 points). Un loyer à moins de 10 % du réel compte comme une bonne estimation.

Deux variantes sont disponibles dans les réglages : **Classique** et **Battle**. En Battle, chaque joueur commence avec 100 PV. À chaque manche, le joueur le plus proche du loyer réel ne perd rien ; les autres perdent des PV proportionnels à leur écart, dans la limite de 80 PV par manche. Le dernier survivant gagne, ou le joueur avec la meilleure réserve de PV si la partie se termine avant. Le mode est jouable en solo contre les bots ou entre potes, avec les barres de vie affichées à droite.

À la correction, le loyer réel s’affiche en grand au-dessus du bouton de manche suivante, avec ta réponse et ton écart juste à côté. Un tableau réunit ensuite toutes les réponses des joueurs (loyer proposé, écart, points ou PV perdus), triées du plus proche au plus éloigné.

L’interface utilise toute la largeur de l’écran : les photos et la carte sont côte à côte, et la carte zoome au survol. La carte s’ouvre sur une vue France/région et affiche la ville, le département et la région dans la ligne « Localisation » ; la correction passe en vue rue. Sur mobile, la carte passe sous les photos et le formulaire d’estimation s’empile.

Les annonces viennent de l’API publique utilisée par [rentguessr](https://www.rentguessr.fun/game), alimentée par SeLoger. L’import télécharge les photos dans `public/media/rents/` et écrit le catalogue `data/rent-guess.json` ainsi que la banque `shared/questions/rents.js`. Il conserve les annonces et les fichiers déjà présents, et supprime uniquement les dossiers d’annonces devenus inutiles.

Avec Python 3.10 ou plus récent et [Scrapling](https://github.com/d4vinci/Scrapling) :

```sh
py -m pip install "scrapling[fetchers]==0.4.8"
npm run rents:scrape
```

Sans option, la commande conserve le catalogue existant et importe au moins 30 annonces françaises (4 photos maximum par annonce). Le dépôt en contient déjà 300, avec 3 photos par annonce (environ 52 Mo). Pour changer la quantité ou vider le catalogue :

```sh
npm run rents:scrape -- --count=50
npm run rents:scrape -- --count=50 --photos=6
npm run rents:scrape -- --fresh
npm run rents:scrape -- --enrich
```

`--enrich` complète uniquement les villes et régions manquantes (géocodage inverse) sans importer de nouvelles annonces. L’import normal le fait aussi automatiquement pour les nouvelles annonces.

Le script interroge aussi les marchés suisse, belge et britannique avec `--market=ch`, `--market=be` ou `--market=uk` ; l’interface les affichera automatiquement s’ils sont importés. Sans Python, les fichiers déjà générés restent utilisables. La carte est un iframe Google Maps (`output=embed`) qui ne demande pas de clé API ; pour un usage public à fort trafic, prévois une clé et l’API Embed autorisée par Google. Les photos appartiennent à leurs agences et à SeLoger : elles sont conservées ici pour un usage privé et sont créditées « Annonce SeLoger » dans le jeu. Pour publier le projet, vérifie les conditions d’utilisation de ces sources ou remplace les annonces par tes propres photos.

## Accueil et préparation

L’accueil est volontairement court : **Préparer une partie**, **Inviter des gens**, **Salons ouverts** et le panneau **Rejoindre par code**. Le bouton de préparation ouvre un sélecteur de jeu (Quiz, Blind Test, Devine le Loyer, Tests de personnalité) avec les options propres à chaque mode. Pour un groupe en ligne, l’hôte peut rouvrir ce sélecteur depuis **Paramètres → Jeu de la partie → Changer de jeu**, ce qui évite de recréer un salon pour passer au mode loyers. Une fenêtre **Nouveautés** s’affiche au premier lancement et reste accessible depuis le pied de page.

## Classement et statistiques

Le classement et la fiche d’un joueur comptent les parties terminées par mode : **Quiz**, **Blind test**, **Devine le Loyer**, **Questionnaires de personnalité** et **Arcade**. Le total « Parties jouées » additionne tous les modes ; les points et la précision restent calculés sur les modes quiz et blind test pour ne pas mélanger les échelles. En solo, le navigateur envoie le résultat à la fin de la partie ; en ligne, le serveur l’enregistre automatiquement. Les colonnes `quiz_games`, `rent_games`, `personality_games` et `arcade_games` sont ajoutées par [supabase/schema.sql](supabase/schema.sql) et par la migration SQLite automatique.

Les points sont également répartis par mode (`quiz_points`, `blind_points`, `rent_points`, `arcade_points`) et le classement peut être filtré sur **Général**, **Quiz**, **Blind test**, **Loyers** ou **Arcade**. Le gagnant d’une partie de Devine le Loyer reçoit **500 points de bonus** pour le classement Loyers. Clique sur un joueur pour ouvrir sa fiche complète : les pastilles de points par mode et chaque statistique expliquent leur calcul au survol.


## Organisation du code

| Emplacement | Contenu |
| --- | --- |
| `src/` | Écrans React et styles Tailwind CSS |
| `shared/game.js` | Règles utilisées par le serveur et la simulation |
| `shared/rents.js` | Règles du mode Devine le Loyer (score, manches, vues) |
| `shared/questions/rents.js` | Catalogue d’annonces généré par l’import |
| `shared/questions.js` | Assemble les questions et les images par sujet |
| `shared/questions/themes/` | Un fichier de questions par thème |
| `shared/questions/themes/illustrer.js` | Questions illustrées + ajouts en masse : des blocs `{ theme: [...] }` répétables, combinés automatiquement |
| `shared/questions/images.js` | Catalogue d'images (clés utilisées par les questions) |
| `shared/mes-questions.js` | Tes questions et images personnalisées |
| `server/index.js` | Salons, sessions et diffusion des états personnalisés par Socket.IO |
| `server/storage.js` | Sauvegarde SQLite facultative |
| `scripts/scrape-rents.py` | Import Scrapling des annonces et des photos |

Le serveur valide les actions, fixe les délais et calcule les scores. Il transmet à chaque joueur ses propres jokers et ses réponses. La bonne réponse est incluse dans l’état partagé à partir du bilan de la question. L’aperçu solo exécute le même moteur dans le navigateur.

Sources de quelques questions récentes : [TwitchCon Europe 2026](https://blog.twitch.tv/en/2026/05/30/everything-we-announced-at-twitchcon-rotterdam-2026/), [YouTube FIFA Creator Cup](https://blog.youtube/news-and-events/youtube-fifa-world-cup-lineup/), [Great Meme Reset](https://knowyourmeme.com/memes/the-great-meme-reset-of-2026), [GP Explorer 3](https://www.lemans.org/fr/actualites/aco/comment-suivre-gp-explorer-the-last-race-60002), [20 ans de YouTube](https://blog.youtube/culture-and-trends/youtube-20-birthday-quiz-trivia/), [Italian brainrot](https://knowyourmeme.com/memes/italian-brainrot-ai-italian-animals), [100 hommes contre un gorille](https://knowyourmeme.com/memes/100-men-vs-1-gorilla).
