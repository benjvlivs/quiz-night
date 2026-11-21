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

## Déploiement

Le guide complet (Vercel + Render) arrive à l'étape 5.
