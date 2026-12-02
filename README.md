# 🎯 Jeux entre potes

Mini-jeux multijoueurs en temps réel, à jouer entre potes, par exemple en vocal sur Discord.
Un joueur choisit un jeu, crée un salon et partage le code ou le lien.

| Jeu | Principe |
|---|---|
| 🧠 **Quiz** | Culture G (14 thèmes dont France, Gastronomie, Animaux, Mangas, Logique et Vrai ou faux), géographie, LoL, blind test : le plus rapide marque le plus |
| 🎵 **Blind test** | Que de la musique, rangée par famille et par décennie (Rap FR 2000s, Pop 80s…) : trouve le titre ou l'artiste |
| ✏️ **Dessin** | Un joueur dessine un mot choisi parmi 3 ou 5, les autres devinent dans le fil de discussion |
| 🃏 **Boum !** | Jeu de cartes de défausse (2 à 8 joueurs) : même couleur ou même valeur, cartes spéciales, carte Échange, et crie « Boum ! » à une carte |

**Site en ligne :** https://quiz-night-rho.vercel.app

## Fonctionnalités du Quiz et du Blind test

- **Sans compte** : pseudo et avatar, mémorisés dans le navigateur
- **Salons** de 2 à 12 joueurs, avec un code à 5 lettres ou un lien direct `/salon/CODE`
- **Reconnexion automatique** si on rafraîchit la page : on garde son score, même en pleine question
- **Configuration par le maître du salon** :
  - nombre de questions (10 à 100), temps par question (10 à 30 s) et difficulté ;
  - thèmes et mini-jeux à cocher, qui reçoivent chacun une part égale des questions, mélangées.
- **Contenu** :
  - **Culture G** : 10 thèmes (dont **Logique** : suites, intrus, énigmes) et près de 600 questions écrites,
    dont certaines avec une image (tableaux, monuments, animaux, instruments…) ;
  - **Géographie** : drapeaux, capitales et pays des 196 pays ;
  - **Blind test** : 9 genres, avec des extraits Deezer de 30 s lancés en même temps chez tout le monde ;
  - **League of Legends** : splash art flou qui se défloute, sort → champion.
- **Questions enchaînées sans temps mort** : la suivante est préparée pendant la révélation.
- **Réponses en saisie libre**, avec des essais illimités et un bouton **Passer** :
  - accents, majuscules et articles sont ignorés, et les fautes de frappe tolérées ;
  - les nombres doivent être exacts.
- **Points selon la rapidité et l'ordre d'arrivée** : 100 points pour toute bonne réponse, jusqu'à 600 de plus selon la vitesse, et un bonus de 300 / 200 / 100 pour les 3 premiers.
  - Exemples sur une question de 20 s : 1er en 3 s → 910 ; 2e en 5 s → 750 ; 4e en 18 s → 160.
- **Timer arrêté** dès que tout le monde a trouvé ou passé.
- **Scores en direct** à droite de l'écran : on voit qui a trouvé (sans voir sa réponse), qui a passé, et le classement évoluer.
- **Classements** : un classement intermédiaire toutes les 10 questions, puis un **podium** et le classement complet, avec un bouton « Rejouer »
- **Sons** : compte à rebours, bonne et mauvaise réponse, avec un bouton muet et un réglage du volume
- **Responsive** sur PC et mobile, en mode sombre

### Anti-triche

Le serveur gère le timer, la validation des réponses et les scores.
- La bonne réponse n'est envoyée aux joueurs qu'à la fin de la question.
- Les images et les extraits passent par le serveur sous une adresse anonyme (`/media/<jeton>`). Une adresse comme `flagcdn.com/w640/be.png` ou `Ahri_0.jpg` aurait donné la réponse.

## Dessin

- Chacun dessine une fois par manche ; le dessinateur choisit parmi 3 ou 5 mots (`server/data/dessin/mots.json`, 3 niveaux).
- Dessin partagé en direct (couleurs, tailles, gomme, pot de peinture, annuler, effacer ; souris et tactile).
- Mot masqué avec lettres dévoilées en indice ; « presque » en privé ; les messages de ceux qui ont trouvé sont cachés aux autres.
- Points selon la rapidité et l'ordre, +150 pour le dessinateur par joueur qui trouve.

## Boum ! (jeu de cartes)

- 110 cartes : 4 familles (🔥 Feu, 💧 Eau, 🌿 Plante, ⚡ Éclair) de 0 à 9, +2, ⛔ Saute, 🔄 Demi-tour ; jokers 🌈 Joker, 🌈 +4 et 🔀 Échange.
- Chaque joueur ne reçoit que ses propres cartes ; 30 s par tour (sinon pioche automatique).
- À une carte sans avoir crié « 💥 Boum ! », les autres peuvent t'attraper (+2 cartes) jusqu'à ce que le joueur suivant joue.
- Le vainqueur d'une manche marque les points des cartes restantes des autres.

## Structure

```
client/   React + Vite + TailwindCSS (déployé sur Vercel)
server/   Node.js + Express + Socket.IO, parties en mémoire (déployé sur Render)
  src/game/     moteur du quiz et du blind test
  src/draw/     moteur du jeu de dessin
  src/cards/    moteur de « Boum ! »
  data/culture/<thème>.json   questions écrites
  data/geo/countries.json     pays, capitales, variantes, niveaux
  data/blindtest/genres.json  playlists Deezer par genre
shared/   types TypeScript communs au client et au serveur
```

## Lancer en local

Prérequis : Node.js 20 ou plus.

```bash
npm install
npm run dev
```

- Client : http://localhost:5173
- Serveur : http://localhost:3001 (`/health` répond `{"ok":true}`)

### Tester à plusieurs

- Chaque **nouvel onglet** est un joueur différent, et un rafraîchissement (F5) garde le même joueur.
- N'utilise pas « Dupliquer l'onglet » : le navigateur copierait l'identité du joueur.
- Depuis ton téléphone, sur le même Wi-Fi, ouvre `http://IP-DE-TON-PC:5173`.
- Pour accélérer les pauses entre les questions pendant les tests : `GAME_SPEED=3 npm run dev`.

### Vérifier la banque de questions

```bash
npm run check -w server
```

Ce script vérifie :
- le format des questions, les doublons et que chaque réponse est bien acceptée ;
- les données des pays ;
- environ 50 cas de validation de réponses (fautes de frappe, Gambie ≠ Zambie, Louis XIV ≠ Louis XVI…).

## Ajouter ou modifier du contenu

- **Questions** : `server/data/culture/<thème>.json`

  ```json
  { "d": "facile", "q": "Quelle est la capitale de la Belgique ?", "a": ["Bruxelles", "Brussel"] }
  ```

  - `d` vaut `facile`, `moyen` ou `difficile` ;
  - dans `a`, la première réponse est celle affichée, les suivantes sont des variantes acceptées ;
  - `img` (facultatif) : adresse d'une image sur `upload.wikimedia.org`, téléchargée et servie par le serveur.

- **Logique** : en plus des questions écrites, le serveur génère des suites de nombres au hasard à chaque partie.

- **Pays** : `server/data/geo/countries.json`, un pays par ligne.
  - `alias` liste les autres noms acceptés.
  - `drapeau` et `niveauCapitale` donnent les niveaux de difficulté.

- **Blind test** : `server/data/blindtest/genres.json` associe chaque catégorie (famille × décennie, ex. `rap-fr-2000`, ou bonus : Disney, films, latino, K-pop) à des playlists Deezer ; la liste des catégories est dans `shared/types.ts` (`BLINDTEST_GENRES`).
  - L'identifiant d'une playlist est le nombre à la fin de `deezer.com/playlist/…`.
  - Juste avant chaque question, le serveur redemande à Deezer une URL d'extrait fraîche (elles expirent), télécharge l'extrait et le sert lui-même.

- **League of Legends** : les données (splash arts, sorts) viennent de Data Dragon, les données publiques de Riot, en français. Le serveur prend la dernière version du jeu et la recharge toutes les 12 h.

## Déploiement gratuit

### 1. Serveur sur Render

1. Sur https://render.com, connecte-toi avec GitHub.
2. Clique sur **New**, puis **Blueprint**, et choisis ce dépôt. Si tu ne le vois pas, passe par **Configure account** pour l'autoriser.
3. Clique sur **Apply** : la configuration vient de `render.yaml` (Node, région Francfort, offre gratuite).
4. Note l'adresse du service, par exemple `https://quiz-night-xxxx.onrender.com`, et vérifie que `/health` répond.

### 2. Site sur Vercel

1. Sur https://vercel.com, connecte-toi avec GitHub.
2. Clique sur **Add New**, puis **Project**, et importe ce dépôt.
3. Vercel détecte deux applications : choisis **Import single project** sur `client` (préréglage Vite).
4. Ajoute la variable d'environnement `VITE_SERVER_URL` avec l'adresse Render, de type **Config** (non secrète), puis clique sur **Deploy**.

Chaque `git push` sur `main` redéploie automatiquement les deux services.

### Variables d'environnement

| Où | Variable | Rôle |
|---|---|---|
| Vercel | `VITE_SERVER_URL` | Adresse du serveur Render. Sans elle, le client utilise l'adresse écrite dans `client/src/lib/socket.ts` (`PROD_SERVER_URL`), à changer si tu déploies ton propre serveur. |
| Render | `CLIENT_ORIGIN` | (Optionnel) Autres adresses autorisées à se connecter, séparées par des virgules. `localhost` et `*.vercel.app` sont déjà autorisés. |
| Render | `PORT` | Fourni automatiquement par Render. |
| Local | `GAME_SPEED` | (Tests uniquement) Accélère les pauses entre les questions. |

### Limites de l'offre gratuite

- **Mise en veille** : le serveur Render s'endort après 15 min sans activité. La première connexion peut prendre jusqu'à une minute, et le site affiche un bandeau pendant ce temps.
- **Parties en mémoire** : un redémarrage du serveur (mise à jour, veille) efface les parties en cours.
