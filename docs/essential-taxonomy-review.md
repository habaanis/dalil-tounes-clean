# Essentiel — référentiel FR/AR, candidat de revue
Date : 14 décembre 2026. Lot isolé sur la branche de travail. Ne pas installer le SQL sur le projet hébergé.
- Trois tables de référence et une zone d'import brut ; identifiants stables, statuts brouillon/publié/archivé, contraintes par parent, version de modification, clés héritées immuables, intégrité des parents publiés.
- RLS sur les quatre tables, lectures publiques des seules références publiées ; édition par administrateurs existants. Aucun droit de suppression, aucun nouveau SECURITY DEFINER, retrait ciblé des droits par défaut sur les seules nouvelles tables.
- Interface FR/AR dans Inscriptions Essentielles, accessible après contrôle admin ; gestion de références, import JSON de choix Airtable, revue et préparation manuelle. Les entrées non traduites restent en brouillon. Aucune fusion sémantique ou déduction automatique de parent.
- L'import préserve les variantes exactes (espaces, langues, valeurs malformées) en préparation. Le slug et le libellé normalisé par parent bloquent les doublons ordinaires ; les synonymes et variantes d'accents exigent une revue humaine. Ne pas importer de fiches, de coordonnées ni de clés.
- Le SQL est volontairement hors supabase/migrations. Une fois la recette locale approuvée, créer la migration via le CLI et vérifier le schéma complet, les grants/RLS, les intégrations historiques et les tests navigateur.
- Le gestionnaire n'est PAS branché au formulaire d'approbation, au worker ou aux annuaires publics. Le passage au référentiel dynamique exige une adaptation coordonnée du contrat serveur, des valeurs Airtable exactes et des règles SQL existantes, puis recette FR/AR. Préserver les cinq langues et les routes existantes.
- Format d'import : JSON contenant pages, categories et subcategories, trois tableaux de chaînes. Exemple fictif : {"pages":["entreprises "],"categories":["Exemple"],"subcategories":["Exemple de sous-catégorie"]}. Les 631 choix annoncés lors de l'inventaire doivent être repris depuis la source réelle et revus, jamais publiés en masse.
- Recette : node scripts/test-essential-taxonomy-model.mjs ; puis SQL sur base de recette isolée et typecheck/lint/build ciblés. 24 assertions de modèle et structure exécutées lors de la préparation ; aucune validation PostgreSQL, TypeScript ou navigateur de bout en bout n'est revendiquée.
- Aucun changement des fiches existantes, aucune émission, aucun déclencheur activé, aucun secret consulté. Le pilote reste en attente.


## Lot correctif du 14 décembre 2026
- Génération du slug mise à jour pendant la saisie, sauf identifiant personnalisé. La sélection du parent conserve désormais la valeur historique et le brouillon en cours.
- Ajout du chargement d'un fichier JSON de choix et de propositions FR/AR uniquement par correspondance non ambiguë avec le dictionnaire existant. 20 correspondances sur les valeurs distinctes; aucune traduction inventée ou publiée automatiquement.
- Les placeholders et valeurs techniques de rubriques restent en revue seulement. Un contrôle SQL supplémentaire interdit leur publication comme référence. Une valeur historique complexe nécessite une revue de correspondance séparée.
- Le fichier de préparation `supabase/review/airtable-taxonomy-choices.json` contient uniquement les libellés de choix, sans identifiant Airtable, fiche entreprise, coordonnées, ni secret. 631 choix bruts, 628 lignes distinctes par type et libellé exact après import idempotent. Les variantes normalisées restent visibles pour revue. 46 valeurs techniques de rubrique ne deviennent pas des rubriques.
- 35 assertions du modèle et 10 assertions du fichier source exécutées sur le code candidat dans un environnement JS isolé. Les scripts Node sont `node scripts/test-essential-taxonomy-model.mjs` et `node scripts/test-essential-taxonomy-source.mjs`. Recettes SQL, typecheck/lint/build complets et navigateur encore requises. Aucun SQL hébergé exécuté, aucun changement des dossiers, aucun envoi.


## Recette ciblée complémentaire — 14 décembre 2026

- Exécution locale sous Node 22.16 sur quatre modules serveur, copies dont les empreintes Git correspondent au candidat : 52 scénarios réussis. Vérifications : authentification interne, arrêt par défaut, sélection d'un seul dossier, messages FR/AR simulés, erreurs du fournisseur sans renvoi aveugle, refus des entrées invalides et exclusion des dossiers gérés par le synchroniseur historique. Aucun appel réseau réel.
- Les quatre modules testés correspondent également aux sources hébergées consultées en lecture seule. Cela ne constitue pas un test de transport réel ou de livraison des e-mails.
- Un banc de recette SQL autonome de 43 scénarios a été préparé avec comptes fictifs, simulation des droits par défaut, isolation Docker sans réseau et vérification de l'empreinte du SQL candidat. La syntaxe du lanceur shell a été vérifiée. Le moteur PostgreSQL étant absent de l'environnement courant, ces scénarios SQL ne sont pas déclarés réussis. Exécution requise sur une installation Docker locale disposant déjà de l'image PostgreSQL 17.6.
- Restent également le typecheck complet, le lint, les essais navigateur et l'adaptation coordonnée des consommateurs du référentiel. Ne pas fusionner ni installer le schéma avant recette et autorisation. Aucune donnée réelle modifiée, aucun secret consulté, aucun e-mail émis.


## Résultat de la recette SQL locale — 14 décembre 2026

Le propriétaire a exécuté le lanceur isolé sur Docker et transmis la ligne terminal « FIN RECETTE ESSENTIEL SQL 43/43 ». Résultat de fixture rapporté : 43/43. Le lanceur préparé contrôle l'empreinte Git du SQL candidat avant exécution. Le BILAN.txt détaillé reste sur son Mac et n'a pas été consulté ici. Les 45 contrôles de modèle/inventaire et les 52 scénarios serveur simulés précédents ne sont pas rejoués. Total de scénarios des trois recettes : 140/140 selon leurs résultats respectifs, sans preuve de transport hébergé.

La prochaine recette groupée utilise le candidat exact, une installation npm locale en mode hors ligne, le typecheck complet, le lint ciblé, une compilation Vite sans génération SEO et une interface navigateur avec API et comptes fictifs. Le lanceur a passé bash -n et les huit fichiers de harnais ont été vérifiés syntaxiquement ; la recette complète n'est pas encore exécutée. Elle ne modifie ni le référentiel hébergé ni les fiches. Le raccordement au contrat de validation Essentiel, les traductions restantes et la recette hébergée du pilote restent distincts.


## Résultat de la recette interface V3 — 14 décembre 2026

Le propriétaire a transmis le résultat terminal « FIN RECETTE INTERFACE code=0 controles=4/4 » après correction du lanceur (fichiers de configuration npm distincts et chemins macOS équivalents). Les quatre contrôles prévus — typecheck, lint ciblé, compilation Vite sans SEO et navigateur simulé FR/AR — sont déclarés réussis par cette recette. Le candidat testé est le commit de référence du lanceur; la comparaison avec la branche actuelle avant consignation ne montre que deux modifications documentaires. Le rapport détaillé BILAN.txt est conservé sur le Mac et n'a pas été consulté ici.

Bilan cumulé des recettes ciblées : modèle/inventaire 45/45, workers simulés 52/52, SQL sur fixture 43/43, interface 4/4, soit 144/144 scénarios rapportés ou vérifiés. Ne pas rejouer les contrôles acquis sans régression justifiée. Le socle administratif candidat est validé localement; restent l'intégration du référentiel dans les consommateurs, la revue des correspondances et traductions, les contrôles hébergés du pilote, puis l'autorisation de fusion, migration et déploiement. Aucun envoi réel, aucune modification de production et aucune activation générale.


## Pont de compatibilité des libellés — 14 décembre 2026

Le formulaire conserve strictement ses douze couples historiques. Le référentiel fournit uniquement des libellés bilingues de présentation pour les correspondances exactes, uniques et publiées, avec les deux alias historiques documentés (Alimentation et entreprises, espace final Airtable). Le couple réellement envoyé au serveur reste visible et inchangé. Lecture mutualisée au niveau de la liste d'administration, avec contrôle du nombre de résultats et refus des réponses incomplètes. Absence, ambiguïté ou erreur : retour aux libellés historiques; aucune extension des couples autorisés.

32/32 assertions JS du nouveau pont exécutées isolément; 36 vérifications de concordance textuelle des 12 couples avec le serveur, SQL et l'adaptateur Airtable réussies. Les 144 scénarios acquis concernent le socle précédent et ne sont pas rejoués. Nouveau contrôle TypeScript/navigateur ciblé encore requis. Aucun changement de SQL, de worker, des données, des catégories historiques ou de production. L'ouverture de nouveaux couples/sous-catégories reste une phase distincte, nécessitant l'adaptation coordonnée des contrats serveur et des correspondances Airtable.
