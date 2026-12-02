# Business Connect — carnet de contacts V1

Date : 2 décembre 2026. Branche cible : `release/dalil-tounes-pwa-independent-20261114`. Branche de prévisualisation : `preview/business-connect-pwa-20261202`.

## Décision
Développement commun Dalil Tounes / Lienora France, extension World ultérieure. Conserver les QR, les vitrines et les comptes professionnels existants. Tarifs 39 DT / 59 € à étudier, pas d'activation commerciale.

## Lot 1 — interface de démonstration
- `src/pages/BusinessConnectPreview.tsx` : ajout, modification, suppression confirmée, classement, recherche, notes, date de relance, avertissement doublon, export CSV (échappement des cellules et neutralisation des formules), FR/EN/AR et RTL.
- Route isolée `/preview/business-connect`. Données fictives en mémoire uniquement, aucune persistance, aucune collecte réseau ou base, aucun accès au compte professionnel réel. Ne pas saisir de données personnelles réelles.
- Le QR est décrit comme un prochain lot : aucun échange réellement envoyé. Aucun paiement, droit commercial ou historique de commande simulé comme réel.

## Contrôles
À effectuer : typecheck, lint, build, contrôle navigateur mobile/desktop, RTL, champs invalides, avertissement doublon, modification, suppression, recherche, CSV. Aucun test de production ou déploiement confirmé à la création de ce document. Ne pas fusionner avant recette et validation du propriétaire.

## Prochain lot
Réutiliser les autorisations du compte professionnel par établissement et isoler les bases par marque. Définir un carnet privé durable, export/suppression, durée de conservation et autorisation d'accès serveur. Établir le parcours d'échange volontaire depuis le QR existant, confirmation et protection anti-abus, puis associer les commandes par identifiant stable sans fusion automatique des personnes. Les anciennes PR restent en réserve : notamment Dalil #111 (ajout aux contacts), Lienora #220 (gestion pro), Dalil #353 (fidélité), et les documents de suivi du 2 décembre. Aucune ancienne PR à fusionner automatiquement.
