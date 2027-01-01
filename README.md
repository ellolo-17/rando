# Trace

Appli téléphone pour chercher, dessiner et suivre des itinéraires partout en France : https://ellolo-17.github.io/rando/

Données : IGN, INPN, contributeurs OpenStreetMap, Wikidata, Panoramax, Open-Meteo, Hub'Eau, DATAtourisme.

## Dans ce dépôt

- `index.html`, `sw.js`, `version.txt` : l'appli assemblée, celle que le téléphone ouvre. Ne pas les modifier à la main.
- `sources/src/` : le code, un fichier par écran ou par sujet, plus `style.css` et `body.html`.
- `sources/tests/` : les tests des parcours clés (ouverture, GPX, sauvegarde, liens, guidage, lisibilité).
- `officiels/` : la liste officielle des parcours, relue chaque mois par `.github/workflows/parcours.yml`.

## Modifier l'appli

```
cd sources
npm install                 # il faut aussi Playwright et Chromium pour les tests
npm run ranger              # met le code en forme
npm test                    # assemble dans essai/ puis lance les tests
npm run publier             # teste, puis assemble l'appli à la racine si tout passe
```

Les tests n'ont pas besoin de réseau. `node tests/lancer.mjs essai recherche --reseau` lance en plus une vraie recherche.
Après l'envoi sur `main`, les téléphones se mettent à jour tout seuls.
