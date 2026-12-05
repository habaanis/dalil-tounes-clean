# CI — cache npm du smoke navigateur public

5 décembre 2026. Lot complémentaire à la PR #597. Base 9df227664c5c08278323d1ed31eed7005e6e1e8a.

Le workflow public-browser-smoke.yml installe npm et Playwright à chaque test. Les dépendances npm sont verrouillées par package-lock.json ; setup-node dispose désormais du cache npm natif (pas de réutilisation de node_modules). Aucun changement des tests, des déclencheurs PR/push/cron/manual, du navigateur ou des permissions. Le smoke reste dirigé vers dalil-tounes.com en lecture seule et conserve les captures en cas d'échec.

Validation : confirmer la recette PR et l'état du déploiement avant fusion. Comparer les temps npm ci sur plusieurs exécutions avec cache chaud, ne pas relancer uniquement pour mesurer. Aucun gain facturé garanti.
