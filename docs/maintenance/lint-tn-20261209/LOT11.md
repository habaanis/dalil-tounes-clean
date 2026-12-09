# Lot 11 — correction des consommateurs TypeScript, 2026-12-09

Parent : e73c9d1617512078a13009f5ec8916294a6c61b9. Recette réelle DIAGNOSTICS(1).zip du propriétaire : commit, arbre et lock vérifiés ; ESLint code 0, 0 erreur, 68 avertissements ; TypeScript code 2, 12 diagnostics dans 6 fichiers ; Vite code 125 (non relancé). Le candidat précédent avait compilé Vite en 3,76 s. Les 272 erreurs historiques ESLint sont éliminées sur le candidat du lot 10 (mesure, non estimation).

- src/components/BusinessCardWithActivity.tsx : 1 diagnostic(s)
- src/components/TeacherSignupModal.tsx : 1 diagnostic(s)
- src/hooks/useSuggest.ts : 1 diagnostic(s)
- src/pages/Businesses.tsx : 1 diagnostic(s)
- src/pages/BusinessNeeds.tsx : 4 diagnostic(s)
- src/pages/JobDetail.tsx : 4 diagnostic(s)

Ancres exactes contrôlées : 11 ; blobs parent épinglés. Les types des libellés issus de données dynamiques acceptent leurs clés et gardent les fallbacks existants ; les listes statiques gardent leurs valeurs et leur ordre. Le type du résultat RPC des villes correspond à VilleItem[], sans changement de requête, temporisation ou résultat. Le libellé de chargement conserve le fallback historique (la clé businesses.searching n'existe dans aucun des dictionnaires). Les deux anciens usages d'un objet common.error comme texte sont remplacés par des messages déjà traduits. JobDetail utilise les libellés contact et date de publication déjà présents dans jobs.details dans les cinq langues ; le bouton de candidature conserve son texte français historique et reçoit son équivalent ar/en/it/ru, car common.apply n'existe pas. Aucun changement de lien, de règle métier, de visibilité, de requête, de donnée, d'action de candidature, de carte entreprise, de design ou de métadonnée SEO.

Aucun changement i18n central, Supabase serveur, permissions, migration, dépendances ou ESLint. Aucun push de branche ni CI distante. Aucun déploiement. 12 correctifs préparés ; le nouveau lint/typecheck et la compilation doivent confirmer le résultat. Les 68 avertissements restent à examiner selon le risque ; aucun contrôle obligatoire ne doit être supprimé. Les 206 contrôles Distribution acquis ne sont pas relancés mécaniquement. Les vérifications de non-régression des fichiers modifiés (notamment erreurs affichées et filtres), les couches serveur modifiées aux lots précédents, le build SEO complet et l'intégration restent à valider avant publication.
