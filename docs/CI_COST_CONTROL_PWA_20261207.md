# Dalil Tounes PWA indépendante — continuité du chantier CI

7 décembre 2026. Base 77c3ff0b52975337ef3cf667ee0b3a0eb0540d29. Report ciblé des règles et corrections de la PR site #597, sans fusion globale du site dans la PWA.

Constat : les 4 workflows de recette applicative n'avaient pas la concurrence PR ; BusinessConnectPreview.tsx était identique à la version avant correction des notes privées. Quatre journaux historiques des branches preview opportunités (runs 47546679382, 47546661459, 47545810142, 47545711501) reproduisent exactement le timeout de scripts/test-business-connect-browser.mjs:210. Le site main contient la correction, validée par run 47568311001. La PWA et les anciennes branches preview ne la contiennent pas.

Lot : 4 blocs concurrency identiques au site (annulation seulement de PR obsolètes), correction aria-label identique au site et ajout de la section AGENTS.md déjà validée. Aucun changement de déclencheur, test, permission, Supabase, paiement ou autre fonctionnalité. Branches preview historiques non modifiées ; intégrer la correction lors de leur reprise si nécessaire. PR existantes #532/#533 non fusionnées ni modifiées.

Validation requise : 4 workflows concernés, prévisualisation PWA, puis fusion uniquement après réussite et contrôle du déploiement. Mesure hebdomadaire du 7 décembre : 1699 runs contre 452 semaine précédente, non assimilables à des minutes facturées. Suivi hebdomadaire actif ; budget temporaire 15 USD, aucun relèvement.
