# Business Services — phase 2, lot 1 (2 décembre 2026)

Décision propriétaire : module facultatif, selon la profession et à la demande du professionnel. Désactivé par défaut ; aucune activation automatique par métier. Le bouton public « Mes prestations » ne doit apparaître que sur une vitrine dont le propriétaire a activé le module et publié au moins une prestation. Garder la Boutique pour les vendeurs de produits. Pour les métiers mixtes, ne pas dupliquer les entrées : définir le mode d'affichage et les catégories avant intégration réelle. Ne pas modifier les offres commerciales, les QR ou les composants Business Contact validés.

## Lot 1 — aperçu isolé
Route /preview/business-services, page BusinessServicesPreview.tsx et CSS dédiée, ajout au routeur. Réutilise BoutiqueInteractive existant avec demoMode=true, sans profileId, téléphone ou paiement, avec prestations créées en mémoire par le testeur. Pas de base, requête réelle, stockage persistant ni profil réel. Formulaire : intitulé, description, prix fixe (positif), sur devis, ajout/suppression, bascule d'activation, aperçu du bouton conditionnel. Devise TND. Traductions FR/EN/AR de l'éditeur et du bouton ; le contenu et la langue du dialogue Boutique restent régis par le composant existant. Branche feat/business-services-preview-site-20261202. Contrôles de code réalisés ; compilation et essais navigateur à confirmer.

## Lot 2 — intégration réelle à préparer
Identifier le modèle de catalogue, les droits et le flux de publication existants. Prévoir un réglage persistant par profil, isolé par marque, désactivé par défaut et accessible au seul propriétaire ; valider côté serveur avant affichage. Ne pas changer le schéma, RLS ou fonctions sans autorisation explicite. Réutiliser les identifiants réels de prestations, demandes, tarifs, statuts et notifications existants ; France : réception espace pro ; Tunisie : flux existant avec WhatsApp et enregistrement. Aucun paiement à la livraison ajouté. Lier aux contacts uniquement sur confirmation explicite, jamais par rapprochement automatique d'un nom. Pas de nouvelle table Airtable. Essais de non-régression Boutique, droits, module désactivé, catalogue vide, activation/désactivation, demande réelle, tarifs, palettes, mobile, RTL. Ne pas déployer en production avant validation du propriétaire.

## Décision commerciale — formulaire de création et choix des modules (2 décembre 2026)
À reprendre après stabilisation des modules : compléter le formulaire existant « Créer ma vitrine » (Lienora France) / « Créer ma mini-appli » (Dalil Tounes), sans créer un second formulaire ni allonger inutilement le parcours. Ajouter une rubrique compacte, repliable, « Quels outils souhaitez-vous utiliser ? », avec choix multiples et une option « À définir ensemble ». Cette liste sert de support à la discussion avec le client ; une sélection exprime un souhait, pas une activation automatique ni un achat supplémentaire. Ne pas imposer un module selon le métier.

Liste de travail :
- QR Business et présentation : socle existant, ne pas présenter comme option payante supplémentaire.
- Boutique / catalogue : produits, prix, commandes (existant).
- Business Services / Mes prestations : prestations à prix fixe ou sur devis (en développement).
- Business Connect / Mes contacts : carnet, échange de coordonnées, import/export (pilote validé ; disponibilité à contrôler avant ouverture à d'autres clients).
- Business Agenda : rendez-vous (à développer).
- Business Pay : paiement (évolution à définir ; ne pas confondre avec les paiements existants).
- Business Fidélité : fidélisation (évolution à définir selon les fonctionnalités existantes de chaque marque).

N'afficher comme sélectionnable que ce qui est réellement disponible pour l'offre et la marque ; les projets futurs restent des pistes de discussion, non des promesses de livraison. Prévoir un commentaire libre, enregistrer les souhaits dans la demande existante, les afficher dans le récapitulatif et les transmettre à l'administrateur. Confirmer les choix avec le client avant activation ; permettre les modifications ultérieures dans son compte selon ses droits. Garder les boutons publics conditionnels et alignés, les modules privés dans l'espace professionnel, et ne jamais activer ni facturer un module sans accord. Aucune modification des tarifs, des formulaires en production ou des données à ce stade. Validation des libellés, des droits et des modalités commerciales avant intégration.
