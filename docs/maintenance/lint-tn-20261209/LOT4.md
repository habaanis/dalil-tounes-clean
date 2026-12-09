# Dette ESLint historique TN — lot 4, traductions et hooks

Parent exact 7a6a69f3c14439dfe3edb4b74ed1b14bb4b154fd, base main historique 9df227664c5c08278323d1ed31eed7005e6e1e8a. Candidat indépendant, commit sans déplacement de branche ni PR. Aucun déploiement ou lancement CI demandé.

11 annotations no-explicit-any ciblées dans 10 dictionnaires de traduction. Les objets gardent leur contenu intégral et leurs cinq langues; l'inférence TypeScript est conservée via satisfies Record<Language, object>. Contrôles d'ancres uniques, présence des cinq langues par dictionnaire et égalité exacte après inversion des seules annotations. Aucun texte ni comportement d'exécution modifié. Les consommateurs des types devront être vérifiés au typecheck réel.

- src/lib/businessEventsPageTranslations.ts: 1 diagnostic(s)
- src/lib/businessNeedFormTranslations.ts: 1 diagnostic(s)
- src/lib/businessNeedsPublicTranslations.ts: 1 diagnostic(s)
- src/lib/businessesPageTranslations.ts: 1 diagnostic(s)
- src/lib/footerRequestTranslations.ts: 1 diagnostic(s)
- src/lib/homeJobsResidualTranslations.ts: 1 diagnostic(s)
- src/lib/jobMatchPageTranslations.ts: 2 diagnostic(s)
- src/lib/layoutPublicTranslations.ts: 1 diagnostic(s)
- src/lib/partnerSearchOfferTranslations.ts: 1 diagnostic(s)
- src/lib/publicComponentTranslations.ts: 1 diagnostic(s)

SearchBar.tsx : cible les 20 diagnostics rules-of-hooks du rapport initial. Composant enveloppe sans hook, qui ne monte la recherche active que si enabled le permet. Tous les hooks et le corps métier de SearchBarEnabled, à partir de useLanguage, sont strictement identiques au parent. Aucun changement de requête, route, filtre, classement, texte, cache volontairement désactivé ou protection Supabase. L'état local est neuf lors d'une réactivation; vérifier en navigateur le montage, la désactivation, la réactivation, les filtres, les recherches en cours et les nettoyages. Les autres diagnostics any et dépendances de SearchBar restent à traiter.

Cumul théorique : 81 erreurs ciblées (50 + 11 + 20) et 5 avertissements. Aucun véritable lint, typecheck, build ou test navigateur exécuté pour ce lot. Les 206 contrôles Distribution acquis n'ont pas été relancés. Ne pas assimiler le cumul à un résultat de lint. Pas de modification de main, des branches Distribution, facturation, communications, ni de Supabase. Recette groupée avant toute intégration; ne pas fusionner automatiquement.
