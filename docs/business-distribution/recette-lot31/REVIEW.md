# Lot 31 — grand lot SQL tunisien, candidat de recette uniquement

Base `86234f68a911caeaed1dd2f27378eb21fe5970fa`, France source `c27fb35c819998318019918ef7d9d8c96a5ad103`. Sept scripts des lots 26–28 adaptés au schéma TN réel. Aucune migration hébergée. Chaque fichier conserve le verrou de base jetable et le latch `fixture-tn`. Premier pilote natif du lot 22 conservé; les protections des trois lectures historiques et du réenrôlement sont reprises du générateur France. Scope text, propriétaires/sessions/produits/relations UUID, noms commerciaux `entreprise.nom`, droits `professional_profile_access`, publication tunisienne, TND et millimes. Les fonctions de commande, régularisation, retrait et apports à trois consentements restent celles du modèle validé.

La maintenance réelle tunisienne n'est pas encore confirmée : `fixture_maintenance` est un interrupteur privé réservé à la recette, fermé sans ligne autorisée, avec garde de base et latch. Ce n'est pas une nouvelle règle d'abonnement ni une table à installer en production. Une future migration doit l'exclure et utiliser une source métier TN confirmée. Aucune activation ni dépense.

## Vérification statique

336 assertions mécaniques et assemblage natif avaient réussi dans la session précédente, interrompue avant l'enregistrement. Le présent enregistrement a reproduit la transformation des sept blobs exacts et confirmé 308 assertions mécaniques ciblées, dont des vérifications répétées des signatures, sans compter ces vérifications une deuxième fois comme des tests fonctionnels. 38 signatures de scope adaptées. Les 26 tables privées du candidat assemblé comprennent une exclusivement fictive. Aucun SQL PostgreSQL exécuté. Les contrôles statiques ne prouvent pas les droits effectifs, la compilation PL/pgSQL, les transactions ni la non-régression. Aucun test historique France ou TN rejoué.

Sources :
- `recette-lot26/bilateral_core_fr.sql` — blob `b60c38918de614bc699a604ca4ea362c82d0593f`
- `recette-lot26/bilateral_ui_fr.sql` — blob `bb279e5548f4f807c2dcd1e963c15c508582e10d`
- `recette-lot26/bilateral_fulfillment_fr.sql` — blob `0877fe35154e2355f3e2e313e8f502f4caad0fb4`
- `recette-lot26/bilateral_reconciliation_fr.sql` — blob `c1c7306cbf2a55383bce7eda2e60cbe92045ac58`
- `recette-lot27/agency_pilot_fr.sql` — blob `e869e78b625dcee3a5917df3560cfc9cadc03abc`
- `recette-lot27/private_outlet_fr.sql` — blob `518ac3cd4214a950ce33fbf8569374c071ee332d`
- `recette-lot28/referral_pilot_fr.sql` — blob `cce69c15dd4f3dea0ce8ac5a7c7435083dbe9602`

## Étapes suivantes

Recette PostgreSQL/GoTrue ciblée des nouvelles fonctions, vérification des ACL effectives, des refus avant ouverture et des consentements. Les tables `public` réelles et la production restent inchangées. Préparer interface FR/AR et fond géographique TN local. Ne pas traiter ces scripts comme prêts pour hébergement.
