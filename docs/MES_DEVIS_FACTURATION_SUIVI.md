# Business Devis & Facturation — suivi pilote

## 7 décembre 2026 — lot 6, intégration candidate

- Base : `main` / `9df227664c5c08278323d1ed31eed7005e6e1e8a`. Écran existant : `src/pages/CompanyDashboard.tsx`.
- Ajout des fichiers du prototype lot 5 dans `src/components/business-billing/`, et insertion ciblée dans l'écran pro existant. Aucun changement de route, de catalogue, de compte, de Mes communications, de World, de tarifs, de Supabase ou de workflow.
- Aperçu fictif uniquement, fermé initialement. Flag `VITE_BUSINESS_BILLING_PREVIEW=true` requis, autorisation existante Mes contacts, profil pilote exact, compte individuel ; France limitée aux hôtes France autorisés. Aucune persistance, émission, transmission fiscale, paiement, envoi ou connexion opérateur. La garde client n'est pas une autorisation serveur de facturation réelle.
- Recette antérieure du lot 5 : 178/178 tests locaux et 152/152 contrôles navigateur dans harnais isolé, pas de compilation complète des applications. Quatre suites métier incluses : `node --test src/components/business-billing/*.test.mjs`. Typecheck, lint, build et recette applicative complète requis avant PR/fusion/activation. Les autres tests restent dans l'archive lot 5.
- Commit candidat créé sans déplacement de branche ni ouverture de PR afin de ne pas déclencher la CI tant que le budget disponible n'est pas vérifié. Aucun déploiement, aucun nouveau frais autorisé. Ne pas activer le flag en production.
- Suite : vérifier le diff exact et l'intégration complète, rattacher à une branche feature après confirmation de la capacité CI, ouvrir PR brouillon, recette et validation du propriétaire. Autorisation spécifique requise avant modifications Supabase/RLS/Edge. Facturation et e-reporting réels bloqués jusqu'à conformité et raccordements validés.
