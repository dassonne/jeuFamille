# Jeu de familles

Des jeux de soirée pour 2 à 20 personnes, dans le navigateur, sans rien installer.
On crée une partie, les autres scannent le QR code ou tapent le code à 4 lettres.

- **Chacun sur son téléphone** : Téléphone dessiné, La bombe, Panique !, Loup-garou (dès 5 joueurs), L'imposteur, Dessine !, Blind test, Quiz des familles
- **Un seul téléphone** : Mimes, L'imposteur
- **Écran de contrôle** : une tablette pilote la partie et l'affiche pour tous, sans jouer. Elle crée la partie elle-même, ou s'y relie depuis Réglages admin → Relier une tablette
- **Trois publics** : Enfants 8–16 ans, Tous ensemble, Adultes
- **Admin** (👑, la personne qui crée la partie) : pause, rythme, points, familles, joueurs, transfert du rôle, animation sans jouer, blagues personnalisées

## Mettre en ligne avec GitHub Pages

Le site est entièrement dans `docs/`, sans compilation ni serveur.

1. Le dépôt doit être public (ou le compte en GitHub Pro).
2. Settings → Pages → *Deploy from a branch* → `main`, dossier `/docs` → Save.
3. Après une minute environ : https://dassonne.github.io/jeuFamille/

## Comment ça marche

Le téléphone qui crée la partie fait tourner le jeu ; les autres s'y connectent en WebRTC.
Le service public gratuit de PeerJS met les téléphones en relation.
Si la liaison directe échoue (4G/5G, Wi-Fi d'invités), les messages chiffrés passent par un relais MQTT public (shiftr.io, puis EMQX). Le chiffrement dépend du code à 4 lettres : il décourage les curieux, sans plus.
Le téléphone hôte doit donc garder la page ouverte. S'il recharge, joueurs et scores sont conservés, mais le jeu en cours s'arrête.

## Développer

```sh
npm install
npm start     # http://localhost:3000
npm test      # règles des jeux
npm run e2e   # vrais navigateurs reliés entre eux (nécessite Playwright)
```

## Ajouter du contenu

Tout est dans `public/content.js`.
