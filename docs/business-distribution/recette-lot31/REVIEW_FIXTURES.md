# Lot 33 — correction des fixtures SQL de la recette serveur

Candidat initial `bd2e69f684749491d75a5aba4d75c1c40abb6a31`. Journal Mac RepriseV4 du 9 décembre : lint différentiel et TypeScript franchis, Vite terminé en 3,86 s, SEO complet non testé. Premier scénario HTTP : comptes fictifs créés, base et REST préparés, transaction d'installation arrêtée avec `syntax error at or near VALUES` sur `INSERT INTO public.entreprise(id,nom VALUES ...`. Il s'agit d'une erreur de portage de la fixture, pas d'un problème de Docker ni d'une migration hébergée.

Correction de la parenthèse manquante dans les sept suites, sans modification du schéma, des autorisations, des ports clients, de la logique métier, des assertions ni des composants applicatifs. Exécution isolée des expressions JavaScript de préparation avec des identités fictives, vérification de la forme de chaque INSERT, correspondance colonnes/valeurs et casts scope text / UUID entité. Analyse syntaxique JS des sept fichiers. Ces contrôles ne sont pas une exécution PostgreSQL. Aucun ancien test rejoué. Les 179 tests serveur et 27 navigateur restent à exécuter, reprise au serveur uniquement. Aucun déploiement, CI distante ni modification hébergée.

- test-bilateral-http.mjs: 1 parenthèse(s) corrigée(s), 5 INSERT générés et contrôlés.
- test-fulfillment-http.mjs: 1 parenthèse(s) corrigée(s), 5 INSERT générés et contrôlés.
- test-closed-reconciliation-http.mjs: 1 parenthèse(s) corrigée(s), 5 INSERT générés et contrôlés.
- test-emergency-close-http.mjs: 1 parenthèse(s) corrigée(s), 5 INSERT générés et contrôlés.
- test-agency-pilot-http.mjs: 2 parenthèse(s) corrigée(s), 9 INSERT générés et contrôlés.
- test-private-outlet-http.mjs: 2 parenthèse(s) corrigée(s), 11 INSERT générés et contrôlés.
- test-referral-pilot-http.mjs: 2 parenthèse(s) corrigée(s), 11 INSERT générés et contrôlés.
