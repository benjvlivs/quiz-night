# 🎯 Quiz entre potes

Quiz multijoueur en temps réel (culture G, blind test, géo) à jouer entre potes, par exemple en vocal sur Discord.

- `client/` : React + Vite + TailwindCSS
- `server/` : Node.js + Express + Socket.IO (parties en mémoire)
- `shared/` : types TypeScript communs au client et au serveur

## Lancer en local

Prérequis : Node.js 20 ou plus.

```bash
npm install
npm run dev
```

- Client : http://localhost:5173
- Serveur : http://localhost:3001 (`/health` pour vérifier qu'il tourne)

### Tester à plusieurs dans le même navigateur

Chaque **nouvel onglet** est un joueur différent, et un rafraîchissement (F5) garde le même joueur.
N'utilise pas « Dupliquer l'onglet » : le navigateur copierait l'identité du joueur.

Pour tester depuis ton téléphone sur le même Wi-Fi, ouvre `http://IP-DE-TON-PC:5173`.

### Questions de culture G

Les questions sont dans `server/data/culture/<thème>.json`, au format :

```json
{ "d": "facile", "q": "Quelle est la capitale de la Belgique ?", "a": ["Bruxelles", "Brussel"] }
```

- `d` : `facile`, `moyen` ou `difficile`
- `a` : la première réponse est celle affichée ; les suivantes sont des variantes acceptées

Après une modification, vérifie la banque (format, doublons, réponses) :

```bash
npm run check -w server
```

## Déploiement (gratuit)

1. **Serveur sur Render** : New → Blueprint → choisir ce dépôt → Apply (utilise `render.yaml`).
   Noter l'URL obtenue, par ex. `https://quiz-night.onrender.com`.
2. **Site sur Vercel** : Add New → Project → importer ce dépôt → « Import single project » sur `client`.
   Dans *Environment Variables*, ajouter `VITE_SERVER_URL` = l'URL Render, puis Deploy.

Le serveur accepte automatiquement les sites `*.vercel.app`. Pour un autre domaine, ajoute-le
dans la variable `CLIENT_ORIGIN` sur Render.
