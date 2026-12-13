# 🏢 Studio des agents IA

Un petit monde en pixel art où une équipe d'agents IA **quasi autonomes** collabore pour mener à bien des missions. Vous observez tout en direct, comme dans un jeu vidéo : les agents se déplacent de pièce en pièce, se parlent, prennent des tâches, rendent du vrai travail, se relisent entre eux… et vont en **salle de réflexion** pour tirer des leçons et s'améliorer.

## Démarrage rapide

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

```bash
npm install
npm run demo        # mode démo gratuit, sans IA (comportements scriptés)
```

Puis ouvrez **http://localhost:3000**.

### Avec de vrais agents Claude

1. Créez une clé API sur https://console.anthropic.com.
2. Copiez `.env.example` en `.env` et mettez votre clé dans `ANTHROPIC_API_KEY`.
3. Lancez :

```bash
npm start           # reprend le monde sauvegardé
npm run reset       # repart d'un monde neuf
```

La clé reste dans `.env`, qui est ignoré par Git : elle ne part jamais dans le dépôt.

## Ce que vous voyez

| Pièce | À quoi elle sert |
|---|---|
| Bureau de direction | Vision, stratégie, création de nouvelles missions |
| Open space technique | Conception et développement |
| Bibliothèque | Recherche et rédaction |
| Salle de réunion | Tableau des missions, découpage en tâches, relectures |
| Cuisine | Pause café pour recharger l'énergie |
| **Salle de réflexion** | L'agent relit ses souvenirs et les retours reçus, puis réécrit ses « leçons ». Ces leçons guident toutes ses décisions suivantes |
| Hall | Passage et tableau d'affichage |

L'équipe : **Ada** (directrice), **Noé** (chercheur), **Téo** (développeur), **Mira** (designer), **Lina** (rédactrice) et **Oskar** (relecteur qualité). Vous pouvez les modifier dans `server/agents.js`.

### Interactions

- **Cliquer sur un agent** (ou sur son nom à droite) : la caméra le suit et le panneau montre sa pensée, son plan, ses leçons et sa mémoire.
- **Glisser** pour se déplacer, **molette** pour zoomer, **double-clic** pour revoir tout le bureau.
- **＋ Mission** : confiez une nouvelle mission à l'équipe.
- **Barre du bas** : parlez à toute l'équipe (vous êtes « le client »).
- Onglet **Missions** : les tâches, leur statut, le contenu rendu par les agents et les retours de relecture.
- **Espace** : pause / reprise. Le sélecteur règle la vitesse du temps.

## Comment ça marche

```
server/
  index.js         serveur HTTP + flux temps réel (SSE) + ordonnanceur des décisions
  world.js         règles du monde : pièces, missions, tâches, revues, mémoire, réflexion
  map.js           plan du bureau et mobilier
  pathfind.js      déplacements (A*)
  agents.js        l'équipe
  brain-claude.js  le "cerveau" Claude : perception -> décision JSON structurée
  brain-demo.js    un cerveau scripté pour le mode démo
public/            le jeu dans le navigateur (canvas, tout le pixel art est dessiné en code)
test/              tests (npm test)
```

À chaque fois qu'un agent a fini ce qu'il faisait, le serveur lui envoie sa **perception** (où il est, son énergie, les missions, ce que font les autres, ses souvenirs, ses leçons, les messages reçus) et Claude répond par **une décision** : une action, une pensée, éventuellement une phrase à dire et le contenu de son travail. Le monde valide l'action et l'exécute (déplacement, rendu, relecture…). Le monde est sauvegardé dans `data/world.json` toutes les 20 secondes.

## Coût et garde-fous

Chaque décision est un appel à l'API Claude. Par défaut le modèle est `claude-opus-5-5` avec un effort de réflexion `low`. Pour essayer à moindre coût, mettez `CLAUDE_MODEL=claude-haiku-5-5` dans `.env`.

Le coût estimé s'affiche en haut de l'écran. La simulation se met **en pause automatiquement** quand une limite est atteinte :

- `MAX_COST_USD` (5 $ par défaut)
- `MAX_DECISIONS_PER_HOUR` (600 par défaut)
- `MAX_CONCURRENT` : nombre d'agents qui réfléchissent en même temps (3)

## Idées pour la suite

- Laisser les agents écrire de vrais fichiers (code, documents) dans un dossier de livrables.
- Ajouter des outils (recherche web, exécution de code) aux agents.
- Mémoire à long terme résumée automatiquement.
- Recruter de nouveaux agents en cours de partie.
