# Dette ESLint historique TN — lot 5, types de recherche et données

Parent exact 03b5070f41fb9b4cfdf20ee1a9afbc976b5c11e2. Base main 9df227664c5c08278323d1ed31eed7005e6e1e8a. Candidat indépendant sans déplacement de branche, ouverture de PR ni CI demandée.

31 diagnostics historiques ciblés dans 11 fichiers : 30 annotations any et un paramètre volontairement inutilisé. 49 occurrences d'ancres exactes contrôlées. Chaque blob parent a été vérifié avant édition. Les modifications portent sur les formes de données déjà utilisées, les paramètres de fonctions, les retours des suggestions, les types génériques, le diagnostic de recherche et les objets SEO. Les assertions aux frontières des données dynamiques ne valident pas leur contenu à l'exécution; elles préservent les conventions de retour existantes. La variable locale row remplace l'accès direct au même objet dans databaseI18n. Le paramètre de langue de getLocationSuggestions est conservé sans changement de requête. 

- src/components/DebugSearchPanel.tsx: 4 diagnostic(s)
- src/hooks/useSectorCategories.ts: 2 diagnostic(s)
- src/lib/databaseI18n.ts: 5 diagnostic(s)
- src/lib/useTranslationExtended.ts: 3 diagnostic(s)
- src/lib/services/searchService.ts: 9 diagnostic(s)
- src/hooks/useSearch.ts: 3 diagnostic(s)
- src/lib/seo/index.ts: 1 diagnostic(s)
- src/lib/structuredDataSchemas.ts: 1 diagnostic(s)
- src/pages/blog/BlogPost.tsx: 1 diagnostic(s)
- src/pages/Entreprisespage.OLD.tsx: 1 diagnostic(s)
- src/components/Layout.tsx: 1 diagnostic(s)

Impact SEO : ajout de description facultative au type LocalBusinessSchema et suppression du cast; propriété et affectation déjà présentes à l'exécution. Typage du tableau JSON-LD du blog et des options de génération des métadonnées uniquement. Aucun changement de title, description émise, canonical, hreflang, URL, rendu ou contenu. Aucune modification des composants BusinessCard/BusinessDetail, du classement, des requêtes, des permissions, des fichiers serveur, du module Distribution, de la facturation ni de Mes communications.

Cumul théorique 112 erreurs et 5 avertissements ciblés sur le rapport initial (272 erreurs, 81 avertissements). Certains anciens diagnostics sont déjà absents du candidat de base et ne sont pas recomptés ici. Aucun eslint-disable ajouté. Pas de modification de configuration. Le dépôt complet et les dépendances ne sont pas accessibles à l'environnement local de ce chat; lint, typecheck, compilation et navigateur non exécutés. Ne pas considérer les compteurs théoriques comme mesurés. Recette groupée et contrôle des consommateurs des nouveaux types avant intégration; ne pas fusionner automatiquement.
