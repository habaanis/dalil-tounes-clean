# Carnets — compte voyageur et livraison : preview, 01/12/2026

## Décisions validées
- Site et application générale partagent le même compte Dalil Tounes ; aucun compte professionnel séparé requis pour le futur acheteur. La preview utilise l'authentification existante pour la connexion, sans créer de compte voyageur.
- 4,90 EUR via Stripe Checkout (sous réserve de l'éligibilité du marchand et de la fiscalité) ; 9,90 TND par virement tunisien (coordonnées à confirmer, puis compte professionnel). Achat unique, pas de récurrence.
- L'édition achetée reste acquise ; les éditions publiées pendant les 12 mois suivant le paiement sont incluses. Pas de renouvellement imposé.
- Trois formats : lecture en ligne, fichier HTML autonome téléchargé, PDF. Les fichiers locaux ne se mettent pas automatiquement à jour ; liens externes hors ligne indisponibles. L'ouverture de HTML local sur iOS/Android doit être vérifiée.

## Implémentation de preview
- /carnets-de-voyage/mes-carnets et /carnets-de-voyage/achat, non indexables.
- Choix et statuts simulés uniquement en mémoire React ; aucun enregistrement de vente, aucun appel Stripe, aucun vrai droit. Les fichiers complets restent verrouillés quel que soit le statut simulé.
- Extrait public de démonstration HTML : uniquement deux paragraphes déjà publics et budget fictif. Aucun fichier complet dans public/.
- Compte existant : connexion avec retour à la page d'origine. Le parcours d'inscription d'un voyageur sans profil candidat/entreprise reste à développer et tester.

## Contrat serveur à implémenter avant vente (aucune migration exécutée)
- Catalogue stable avec slug, prix en unités mineures fixes 490 EUR et 9900 TND, statut de vente et identifiant Stripe contrôlé côté serveur.
- Commandes associées à auth.uid() vérifié côté serveur, identifiant opaque, canal, devise, montant, référence de paiement, statut pending/paid/refunded/disputed/cancelled. Pas de mutation de statut côté client. Idempotence des événements Stripe et vérification de signature sur corps brut ; vérifier compte, mode, session, prix, montant, devise et payment_status. Le navigateur ne confirme jamais le paiement.
- Virement : commande en attente avec référence unique, validation par administrateur autorisé après rapprochement bancaire réel ; audit et protection des doublons.
- Droit d'accès par utilisateur et carnet, date d'achat, fin de fenêtre de mises à jour, dernière édition autorisée. Une date de fin ne supprime pas l'édition acquise. Contrôle serveur des publications antérieures à la fin de fenêtre et révocation en cas de remboursement selon conditions légales.
- RLS sur toutes les tables publiques : lecture du propriétaire seulement (auth.uid()); aucun INSERT/UPDATE/DELETE direct pour les clients ; accès service-role limité aux fonctions serveur. Ne jamais utiliser user_metadata pour autoriser l'achat. Stockage privé des fichiers ; autorisation par utilisateur et édition avant téléchargement, URL à courte durée de vie ou flux authentifié, en-têtes no-store. Aucun cache public ni precache service worker du contenu payé. Le fichier téléchargé ne peut pas être techniquement repris.
- Pas de paiement ou de déploiement en production avant validation du propriétaire et vérification fiscale/bancaire.
- Recette obligatoire : refus anonyme et inter-comptes, refus sans paiement ou après remboursement, rejet événement Stripe falsifié/montant différent, doublons, virement en attente, après expiration des mises à jour, PDF/HTML en mode avion sur Android/iOS, pas de fuite du contenu dans bundle, historique et liens directs.
