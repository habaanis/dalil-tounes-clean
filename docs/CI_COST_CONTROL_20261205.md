# Pilotage des coûts GitHub Actions — 5 décembre 2026

Statut : proposition en branche, non fusionnée et non testée en CI. Base : 084a7fe8c04c40a33a6aea2dabade310a4427fba.

Audit : 637 exécutions recensées du 1 au 5 décembre ; 11 workflows sur main. Le compte a atteint 5 USD nets selon la capture de facturation. La ventilation des minutes facturées reste à confirmer.

Lot 1 : concurrence par workflow et ref de PR pour app-legal-links, business-agenda-isolated, business-connect-security, business-services-isolated, merchant-archive-removal. Annulation uniquement des exécutions de PR devenues obsolètes. Les déclencheurs, permissions, scripts et contrôles sont inchangés ; les autres événements ont un groupe unique par exécution. Aucun changement de production, Supabase, paiement ou tâches planifiées.

Validation avant fusion : vérifier règles et checks requis ; actionlint/YAML ; comparer les fichiers ; tester une PR avec deux commits rapprochés, vérifier que le dernier passe et que les autres workflows ne sont pas annulés ; vérifier les automatisations planifiées. Confirmer le plafond de facturation avant de déclencher les tests. Mesurer minutes nettes par workflow sur 7 jours comparables. Cible indicative -50 %, non garantie.

Règles proposées : regrouper les modifications cohérentes, vérifier localement typecheck/lint/build et parcours concernés avant push, ne relancer que les jobs échoués si pertinent ; ne pas neutraliser les contrôles requis. Seuils budget 50/75/90 %, suivi hebdomadaire. Lot 2 : mutualisation compilations et filtres de chemins après preuve de couverture.

## Diagnostic du 5 décembre — test Business Connect

Les deux dépôts ont reproduit le même échec navigateur : locator exact Notes privées, scripts/test-business-connect-browser.mjs:210. Les contrôles RLS et de confidentialité ne sont pas modifiés. Reproduction locale Chromium/Playwright sur formulaire minimal prérempli : 0 correspondance avec label implicite, 1 avec aria-label explicite ; valeur URL inchangée. Correction ciblée dans BusinessConnectPreview.tsx (aria-label={t.note}). Le test complet reste requis sur le nouveau commit. Le propriétaire a confirmé l'augmentation temporaire à 15 USD pour décembre ; garder le blocage et ne pas augmenter davantage.
