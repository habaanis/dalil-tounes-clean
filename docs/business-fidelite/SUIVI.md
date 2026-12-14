# Ma fidélisation — Dalil Tounes

12 décembre 2026 — candidat de publication en brouillon. Base exacte `9083c0d5a307037114882d374639317d6fdcaba4`.

1 117 contrôles ciblés cumulés selon le suivi des recettes (dont simulations et régressions). Lot 8 complet, clôture ciblée, raccordement FR, verrou classique et transition consolidée confirmés localement par le propriétaire. Compilation Vite, typecheck et lint des deux candidats validés sur Mac ; prébuild complet, CI et navigateur/Android encore distincts.

Le pilote Aux Saveurs d’Anis reste fermé. Les nouvelles émissions d’avantages sont verrouillées ; les parcours historiques restent conservés. Le SQL de revue est intentionnellement non exécutable et hors des migrations automatiques. Ne pas supprimer sa garde ni le ROLLBACK sans revue distincte.

Avant fusion : valider les usages de synchronisation et le cloisonnement des droits, les migrations définitives et leur retour arrière, les contrôles requis, le navigateur et Android. Aucune opération financière ou campagne réelle, aucun changement de production autorisé par cette PR. Aucune modification du budget. Référence commerciale : « Moins d’abonnements, moins de logiciels et davantage de fonctionnalités réunies au même endroit. »

## Repetition hebergee annulee - 13 decembre 2026

Candidat local ayant servi a la preparation : `4d2e35d7fcf29ceb07bcb202701f8c769cf780e9`. Rapports locaux deja lus : 17/17 controles supplementaires PostgreSQL, restauration synthetique et ROLLBACK. Le rapport terminal commun transmis par Anis le 13/12/2026 a 19h04 confirme les deux sauvegardes ciblees validees, les repetitions hebergees annulees et le code 0. Le fichier complet du dernier rapport reste sur son Mac. Controle independant Supabase en lecture seule apres les essais : 11/11 tables natives avec RLS, aucune session de repetition ni verrou en attente, aucun nouveau schema de fidelite detecte.

Le document `proposition-transition-validee.sql.txt` conserve exactement le SQL prepare, avec garde volontaire et ROLLBACK. SHA256 : `74764e8193cb90e304b1f70af0ef7a4edc977112c0950c0ac7217baccba79d1d`. Le document historique `assemblage-revue.sql.txt` reste intact. Aucun fichier executable ajoute dans supabase/migrations pour ce chantier. Les sauvegardes reelles restent privees; la restauration complete Supabase/Auth/Storage n a pas ete testee.

Preparation locale de livraison : base `9266dc10a055af6b1eecfd649f3971acf4d3c4f3`, PR #604 (tete distante revue `75c1eff4ad873349f4960415e5fb97cf908f7ca5`). Aucune publication, migration definitive, activation, operation financiere ou augmentation de budget autorisee par ce document. Ne pas reexecuter les sauvegardes ou les recettes acquises sans changement pertinent. Verifier les tests requis du futur commit, la fraicheur des sauvegardes au moment de la migration, les droits du pilote et le parcours Android. Les nouvelles emissions restent verrouillees.


## Navigation professionnelle — correctif ciblé du 13 décembre 2026

- Baseline Dalil Tounes : PR #612 est déjà fusionnée; 1 117 contrôles antérieurs restent acquis selon le journal maître. Le bouton « Ma fidélisation » est déplacé dans les rubriques principales du compte professionnel ASA et ouvre directement le panneau, sans retirer le panneau « Ventes & Fidélité » ni ses cartes, offres et historiques.
- Contrôle lecture seule : propriétaire ASA lié au scope `36f84b99-2c37-47d1-91ba-4c35cda8c1af` ; les 12 fonctions `dalil_loyalty_pilot_*` sont présentes. Les fonctions métier sont réservées au rôle authentifié, pas au rôle `anon`. Les deux variables de lancement Vercel de production sont présentes et à `true`. L’URL de production répond à un `GET` en 405 comme attendu pour une route `POST` ; cela confirme la route et le verrou de lancement, pas une session Auth/RPC réelle. La valeur de la clé secrète n’a pas été exposée ni validée par l’outil.
- Aucun SQL, accès, donnée, variable d’environnement, droit, programme ou avantage n’a été modifié. Les nouvelles émissions restent soumises au verrou existant.
- Branche de préparation `fix/business-loyalty-primary-navigation-20261213`. Typecheck, lint, compilation, tests ciblés, preview et recette Android restent à valider avant toute fusion ou publication.


## 14 décembre 2026 — raccordement du site professionnel

Le correctif PWA #619 a été fusionné, publié et le POST JSON vide retourne désormais 400. La mini-application professionnelle utilise une route de même origine sur un autre projet ; son adaptateur conservait le contrôle brut du chemin. Transposition de la normalisation déjà validée, en conservant uniquement les deux origines du site. Les cinq noms de variables de production sont présents ; aucune valeur secrète consultée. Test isolé sous Node 22 : 38/38 cas de routage et de garde avec passerelle simulée ; empreinte du fichier candidat vérifiée. Recette intégrée préparée, non exécutée ici. Pas de modification SQL, de configuration ni d'émission d'avantages. La lecture authentifiée réelle reste à valider ; la cause exacte de son refus n'est pas encore confirmée. Ne pas rejouer les contrôles historiques sans justification.
