# Dette ESLint historique TN — candidat indépendant, lot 1

Base main exacte `9df227664c5c08278323d1ed31eed7005e6e1e8a`. Aucun rattachement à la branche Distribution, aucun déploiement, aucune CI demandée.

La recette initiale du lot 33 a signalé 272 erreurs et 81 avertissements. Le correctif V4 a traité les diagnostics supplémentaires du module ; le lint global n'est pas déclaré valide. Le rapport antérieur complet (recette Dalil lot 28, 271 erreurs/73 avertissements) a notamment 227 erreurs no-explicit-any, 20 rules-of-hooks, 12 no-unused-vars, 5 no-useless-escape, 3 no-constant-binary-expression, 2 prefer-const, 1 no-constant-condition et 1 no-empty-pattern. Ce rapport historique sert à orienter le travail, il ne remplace pas le rapport exact actuel.

Premier lot : 10 annotations de catch any remplacées par unknown quand l'objet n'est utilisé que comme argument de console.error, et un catch inutilisé supprimé (any + no-unused-vars). 9 fichiers et 12 diagnostics ciblés au total. Ancres exactes, corps de catch contrôlés. Aucun message, appel métier, route, SEO, permission, Supabase, dépendance ou configuration ESLint modifié. Aucun accès aux propriétés des erreurs changé. Les corrections de types ne modifient pas le JavaScript émis ; la suppression du binding inutilisé ne modifie pas le traitement de l'exception.

- src/components/AlerteRechercheForm.tsx:250 — type only, 1 diagnostic(s) ciblé(s)
- src/components/AnnouncementDetail.tsx:344 — type only, 1 diagnostic(s) ciblé(s)
- src/components/AnnouncementDetail.tsx:385 — type only, 1 diagnostic(s) ciblé(s)
- src/components/AvisForm.tsx:201 — type only, 1 diagnostic(s) ciblé(s)
- src/components/NegotiationModal.tsx:171 — type only, 1 diagnostic(s) ciblé(s)
- src/components/ReportModal.tsx:190 — type only, 1 diagnostic(s) ciblé(s)
- src/pages/LocalMarketplace.tsx:280 — type only, 1 diagnostic(s) ciblé(s)
- src/pages/LocalMarketplace.tsx:324 — type only, 1 diagnostic(s) ciblé(s)
- src/pages/CandidateJobMatches.tsx:123 — type only, 1 diagnostic(s) ciblé(s)
- src/pages/CultureEvents.tsx:262 — type only, 1 diagnostic(s) ciblé(s)
- src/components/SuggestionEntrepriseModal.tsx:148 — unused binding, 2 diagnostic(s) ciblé(s)

**Non validé par le véritable lint ni TypeScript du dépôt.** Candidat de préparation, à grouper avec les corrections suivantes puis valider dans la copie locale isolée avec les dépendances verrouillées. Ne pas annoncer une réduction effective du compteur avant le lint.

La cause des 20 erreurs rules-of-hooks historiques a été identifiée dans SearchBar.tsx (blob aa90f0b14d6e6f46a4eeb4dfb921349513d46a5c) : retour conditionnel if (!enabled) return null avant les hooks. Solution envisagée séparément : composant enveloppe sans hook qui retourne null quand désactivé et composant actif avec hooks inconditionnels. Conserver l'état frais à la réactivation, les effets de montage/nettoyage, la recherche, les filtres et le comportement de la version désactivée. Tester sur navigateur avant modification du composant public. Ne pas simplement déplacer le retour après les hooks, car cela déclencherait des effets même lorsque la recherche est désactivée. L'ancienne branche cache false && ... doit également être étudiée, sans réactiver le cache.

Hors périmètre : corrections aveugles des types métier, accès error.message, hooks à effets réseau, fichiers Supabase/Edge Functions et filtrage de données sensibles. Aucun eslint-disable ajouté. Pas de modification des contrôles obligatoires.
