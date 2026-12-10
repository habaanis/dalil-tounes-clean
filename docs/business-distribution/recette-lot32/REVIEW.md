# Lot 32A — fond tunisien et carte privée FR/AR

Réutilisation des composants France (`0badc19c7d835363fb485a969fca221283573573`, `a8e7b2cda90e6d8da05496bf5f99dd3fb500bc40`), adaptation locale des 24 gouvernorats. Géométrie open data séparée sous ODbL 1.0. Affichage uniquement après consentement exact revérifié; effacement au changement de version/adresse, au masquage, au blocage, à la perte de focus et après 60 secondes. Aucun fournisseur externe, aucune géolocalisation. Zoom/déplacement/recentrage; hors couverture coordonnées texte. Les interfaces sont candidates et ne sont pas encore montées. Licence et disponibilité du jeu de données dérivé à finaliser avant livraison. Aucun déploiement.

40 contrôles de géométrie, projection, couverture et structure exécutés en JavaScript sur les données et le code candidats. Le fichier `test-regional-map.mjs` permet de reproduire les contrôles géographiques. Pas de typecheck, lint, compilation, essai navigateur ou Auth/REST exécutés. Docker, psql et socket Docker absents du conteneur assistant; Node 22 disponible. Les 179 essais du lot 31B restent à réaliser dans un environnement isolé.

- PASS 24 unique governorates
- PASS bilingual names
- PASS valid closed geometry TN-11
- PASS valid closed geometry TN-12
- PASS valid closed geometry TN-13
- PASS valid closed geometry TN-14
- PASS valid closed geometry TN-21
- PASS valid closed geometry TN-22
- PASS valid closed geometry TN-23
- PASS valid closed geometry TN-31
- PASS valid closed geometry TN-32
- PASS valid closed geometry TN-33
- PASS valid closed geometry TN-34
- PASS valid closed geometry TN-41
- PASS valid closed geometry TN-42
- PASS valid closed geometry TN-43
- PASS valid closed geometry TN-51
- PASS valid closed geometry TN-52
- PASS valid closed geometry TN-53
- PASS valid closed geometry TN-61
- PASS valid closed geometry TN-71
- PASS valid closed geometry TN-72
- PASS valid closed geometry TN-73
- PASS valid closed geometry TN-81
- PASS valid closed geometry TN-82
- PASS valid closed geometry TN-83
- PASS coverage Tunis
- PASS coverage Sousse
- PASS coverage Sfax
- PASS coverage Kairouan
- PASS coverage Tozeur
- PASS coverage Tataouine
- PASS coverage Paris
- PASS coverage Alger
- PASS coverage Sea
- PASS coverage Invalid
- PASS 24 safe numeric SVG paths
- PASS consistent map projection
- PASS TN-only no external map calls
- PASS private consent retained
