# Dette ESLint historique TN — lot 6, composants publics et classement

Parent exact 6236686c4464914dfa84ce34ed59948d1c40e90d. Base main historique 9df227664c5c08278323d1ed31eed7005e6e1e8a. Candidat indépendant sans déplacement de branche, PR ni lancement CI demandé.

41 diagnostics historiques ciblés dans 14 fichiers : 36 annotations explicites any, 2 diagnostics sur le même bloc cache inactif (condition constante et expression booléenne constante), 3 paramètres conservés pour compatibilité. 59 occurrences d'ancres exactes contrôlées, blobs parents vérifiés. Les 20 diagnostics hooks du lot 4 ne sont pas recomptés.

- src/components/SearchBar.tsx: 12 diagnostic(s)
- src/pages/Businesses.tsx: 7 diagnostic(s)
- src/pages/Home.tsx: 7 diagnostic(s)
- src/components/HomeFeedbackWidget.tsx: 1 diagnostic(s)
- src/components/Layout.tsx: 1 diagnostic(s)
- src/pages/blog/Blog.tsx: 1 diagnostic(s)
- src/pages/blog/BlogPost.tsx: 1 diagnostic(s)
- src/lib/ratingUtils.ts: 3 diagnostic(s)
- src/lib/searchSynonyms.ts: 1 diagnostic(s)
- src/components/LocalBusinessesSection.tsx: 1 diagnostic(s)
- src/pages/CertifiedBusinesses.tsx: 1 diagnostic(s)
- src/lib/schemaTypeMapping.ts: 2 diagnostic(s)
- src/lib/imageUtils.ts: 2 diagnostic(s)
- src/components/StarNavigation.tsx: 1 diagnostic(s)

SearchBar : les données de recherche sont typées selon les champs déjà sélectionnés et utilisés. Le contrat public onResultSelect reste inchangé. Le bloc de lecture de cache inaccessible (false && ...) est supprimé ; aucune réactivation du cache, aucun changement des écritures existantes, temporisations, requêtes, filtres, priorité de confiance, navigation ni règles de certification. La forme minimale de l'événement utilisée lors du focus est typée explicitement. Les fonctions de classement et de normalisation gardent leurs expressions ; les assertions aux frontières des données ne constituent pas une validation à l'exécution.

SEO : typage des horaires déjà analysés et des textes dynamiques déjà consultés ; pas de changement des expressions de fallback, textes, métadonnées, URLs, balises structurées ni de BusinessCard/BusinessDetail. Les paramètres historiques d'images et de navigation restent acceptés sans changer la résolution des liens ou images. Aucun changement de Supabase serveur, Distribution, facturation ou Mes communications.

Cumul théorique : 153 erreurs (112 + 41) et 5 avertissements ciblés sur le rapport initial (272 erreurs et 81 avertissements). Aucun eslint-disable ni changement de configuration. Lint, TypeScript, build et navigateur non exécutés ; les nouveaux types et comportements de recherche doivent être confirmés en recette groupée. Les 206 contrôles Distribution acquis n'ont pas été relancés. Ne pas fusionner automatiquement. Aucun déploiement.
