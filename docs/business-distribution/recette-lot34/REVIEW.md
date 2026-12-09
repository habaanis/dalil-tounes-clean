# Lot 34 — préparation de livraison fermée Tunisie

Candidat applicatif testé `c3e9e4770bdf28d4ed3ffc1faf8a80bc8194cfff`. Reprise du générateur natif `3d53f9a90cf2946ff0a328fde04879358cbfc3ef` et du lot 22, sans modifier la logique métier, les dépendances, les fichiers de migration ou les branches publiées.

## Revue avant installation

`node docs/business-distribution/recette-lot34/build-hosted-rollback.mjs --rollback-only > /tmp/distribution-tn-review.sql` génère du SQL sans connexion à une base. Ce SQL conserve le verrou de revue du projet existant (non fourni automatiquement), une seule transaction et finit obligatoirement par ROLLBACK. Ne pas appliquer ce fichier comme une migration. Le projet exact doit être vérifié indépendamment ; le verrou de revue n'est pas une authentification. Le contrôle transactionnel en environnement hébergé n'est pas autorisé par la recette V7.

Vérifications ajoutées : 19 tables privées, 15 déclarations RPC publiques, seul accès/lecture/commande du premier pilote et projection publique vide peuvent être exécutés par authenticated ; seul outlet_public par anon ; aucun EXECUTE pour PUBLIC/service_role, aucune permission table aux rôles API ; wrappers publics invoker, search_path explicite vide, RLS sur toutes les tables privées ; toutes les tables nouvelles vides sauf le verrou fermé. Aucune inscription et aucune publication. Comparaison des métadonnées des cinq tables sources avant/après (colonnes, politiques, droits, triggers personnalisés, contraintes et index), sans lecture de lignes métier. Les contrôles sont destinés à la revue rollback ; aucune exécution PostgreSQL réalisée ici.

16/16 vérifications de génération structurelle réussies dans l'environnement de préparation à partir des sources exactes, 106183 caractères SQL générés, aucun COMMIT, aucune fixture réseau, aucun DML source. Ne pas les comptabiliser comme tests serveur supplémentaires. Aucun nouvel abonnement ni CI.

## Suite

- Revue transactionnelle hébergée avec annulation seulement, après autorisation explicite, puis contrôle de l'absence de schéma/RPC. Ne pas substituer une application persistante à cette revue.
- Le lint global historique est toujours non valide ; ne pas contourner les règles obligatoires. Traiter le périmètre et les conflits avec PR #592/#600 avant intégration. Vérifier la version réellement servie et les variables Vercel ; ne pas modifier la PWA nationale. Revue du SQL définitif distincte, migration fermée après accord et après contrôles de sécurité.
- Ouverture catalogue/stock uniquement après identification du propriétaire par session confirmée et accord distinct. Les modules avancés restent fermés jusqu'à source réelle de maintenance et revue de production distincte. Ne pas installer les fixtures du lot 31.
- Alertes Supabase existantes et lint global restent à arbitrer ; aucune modification d'un autre chantier. Changelog fournisseur non accessible durant la préparation, aucune nouvelle fonctionnalité Supabase introduite.

Statut : recette locale acquise, revue fermée prête à être exécutée après accord. Aucune modification hébergée.
