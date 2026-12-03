# Carnets — protection serveur (branche de validation)

## Statut
Le code serveur est livré derrière des interrupteurs désactivés par défaut. Le SQL est un brouillon reproductible, volontairement hors supabase/migrations, et n'a PAS été exécuté. Aucun changement de la base réelle, aucun encaissement. Le compte Stripe français déclaré et la société tunisienne doivent être rapprochés ; le code fiscal du produit doit être confirmé dans Stripe. Ne pas créer de produit à taux fictif.

## Configuration privée (aucune valeur dans Git)
TRAVEL_BOOKLETS_BACKEND_ENABLED, TRAVEL_BOOKLETS_SUPABASE_URL, TRAVEL_BOOKLETS_SUPABASE_ANON_KEY, TRAVEL_BOOKLETS_SUPABASE_SERVICE_ROLE_KEY : projet de validation isolé, jamais de service-role dans VITE_.
TRAVEL_BOOKLETS_SALES_ENABLED, TRAVEL_BOOKLETS_PREVIEW_TEST_ENABLED (test Stripe uniquement hors production), TRAVEL_BOOKLETS_LIVE_APPROVED, TRAVEL_BOOKLETS_TAX_CONFIRMED.
TRAVEL_BOOKLETS_STRIPE_MODE (test/live), TRAVEL_BOOKLETS_STRIPE_SECRET_KEY, TRAVEL_BOOKLETS_STRIPE_WEBHOOK_SECRET, TRAVEL_BOOKLETS_STRIPE_ACCOUNT_ID, TRAVEL_BOOKLETS_STRIPE_TAX_MODE (inclusive_automatic ou confirmed_manual, après validation comptable), TRAVEL_BOOKLETS_RETURN_ORIGIN.
TRAVEL_BOOKLETS_BANK_BENEFICIARY, TRAVEL_BOOKLETS_BANK_NAME, TRAVEL_BOOKLETS_BANK_RIB (coordonnées validées).
Le webhook dédié /api/travel-booklets-webhook reçoit checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired, charge.refunded, charge.dispute.created. Ne pas réutiliser le secret d'un autre webhook.
Les fichiers complets doivent être téléversés dans le bucket privé dalil-travel-booklets, avec cacheControl court, version immuable et type MIME vérifié. Exemple de chemins: route-des-ksour/2026-12.html et route-des-ksour/2026-12.pdf. Aucun fichier complet dans public/. Le fichier HTML de la preview historique doit être retiré du partage public avant vente; il reste uniquement un prototype.

## Mise en route (après validation)
1. Disposer d'une base de test séparée. Vérifier les migrations/roles, exécuter 01-schema.sql puis 02-security-tests.sql, compléter par tests RLS inter-comptes, concurrence, paiement, remboursement/dispute et livraison, exécuter les advisors. Générer la migration selon le workflow Supabase après réussite.
2. Enregistrer les fichiers privés et une édition disponible, vérifier leurs empreintes et le contenu de sécurité. Vérifier que le catalogue reste fermé. Tester téléchargement et lecture sur Android/iOS.
3. Vérifier l'entité du vendeur, la fiscalité et les coordonnées bancaires. Créer le produit Stripe 4,90 EUR en achat unique, prix final inclusif si applicable, configurer webhook/sandbox. Ne jamais collecter un vrai paiement de test par erreur. Les modes Stripe et virement sont séparés.
4. Recette réelle en sandbox : client A / B, utilisateur anonyme, paiement en attente, événements falsifiés, duplicata, expiration, remboursement, édition acquise après 12 mois. Vérifier le refus de téléchargement direct par Storage, les en-têtes no-store et l'absence de cache API (déjà exclu par le service worker).
5. Activer le catalogue et les flags uniquement après autorisation de mise en production. L'édition achetée est permanente, seuls les nouveaux millésimes hors fenêtre sont exclus. Un remboursement/dispute suspend les accès serveur, sans prétendre effacer les fichiers déjà téléchargés.
6. Rendre les pages publiques indexables, inclure au sitemap et soumettre via Search Console. Mes carnets/achat/administration restent noindex.

## Tests locaux
node scripts/test-carnets-policy.mjs vérifie les règles pures. SQL et webhooks réels exigent une base et un compte Stripe sandbox. Les tests de politique ne constituent pas une recette de bout en bout.

## Interface raccordée
- GET config ferme les achats réels par défaut ; le simulateur n'est jamais une source de droits.
- Le serveur renvoie l'origine Auth publique ; l'interface refuse d'utiliser le compte lorsque les projets diffèrent. La preview utilise une session dédiée et la clé publique du projet de test annoncée par le serveur. Créer deux comptes clients et un administrateur dans ce projet et utiliser uniquement leurs accès de recette. Le client Supabase global n'est pas modifié.
- L'accès réel utilise le compte existant ou un lien de connexion/inscription OTP par e-mail (aucun rôle professionnel attribué). Tester les redirections Auth et la navigation des voyageurs avant ouverture.
- Le serveur refuse explicitement le projet de production dans une preview, et aucun RIB réel n'est affiché dans les previews. Une clé Stripe test n'est jamais utilisée pour vendre en production et une clé live n'est jamais utilisée en preview.
- Les commandes, téléchargements et confirmations administratives passent par le serveur. Le lecteur est isolé dans une iframe sandboxée ; les copies HTML/PDF téléchargées sont autonomes. Le statut payé est relu du serveur.
- 03-business-tests.sql ajoute des cas de montant incorrect, de doublon, d'accès inter-comptes, de fenêtre expirée et de révocation avant confirmation. Ces scénarios utilisent des données fictives et couvrent aussi la persistance de la confirmation de livraison du courriel.

## BIAT, D17 et justificatifs (prévisualisation du 3 décembre)

- La configuration serveur réutilise le bénéficiaire et le RIB BIAT du compte de référence affiché dans l'administration. Renseigner `TRAVEL_BOOKLETS_D17_NUMBER` avec le numéro de ce même écran. Les clients connectés reçoivent ces coordonnées pour une commande tunisienne ouverte. Tarif : 9,90 DT.
- Le justificatif JPEG, PNG ou PDF (1,5 Mo maximum) est lié à une commande en attente. L'API vérifie la propriété, la signature du fichier et le type déclaré. La table privée refuse les accès directs des rôles client. Seul un administrateur vérifié peut télécharger le justificatif. Un second envoi conserve le premier justificatif.
- Le rapprochement exige un justificatif, la confirmation administrative de la réception des fonds et une référence unique. Le justificatif seul ne déverrouille aucun fichier. « Mes carnets » affiche la disponibilité et actualise l'état d'un achat en attente lorsque la page est visible. Le serveur peut envoyer un courriel transactionnel après validation via Resend. Activer explicitement `TRAVEL_BOOKLETS_TRANSFER_EMAIL_ENABLED` avec `TRAVEL_BOOKLETS_EMAIL_API_KEY` et un `TRAVEL_BOOKLETS_EMAIL_FROM` vérifié dans le projet de production. Les brouillons et les previews n'envoient pas de courriel réel. L'adresse provient du compte vérifié. Le courriel ne contient ni justificatif ni coordonnées bancaires. L'état de paiement reste confirmé si le prestataire est indisponible. L'administration peut relancer sous 23 heures avec la même clé d'idempotence. Au-delà, vérifier le journal du prestataire avant toute nouvelle relance.
- Les essais SQL locaux utilisent des tables de test représentant Auth, Storage et les rôles, sans connexion à Supabase. Ils complètent les assertions Node ; ils ne constituent pas une recette avec les vrais comptes de validation.

### Préparation de la recette isolée

- En preview uniquement, `TRAVEL_BOOKLETS_TEST_TRANSFER_ENABLED=true` affiche des instructions fictives BIAT et D17. Les coordonnées réelles ne sont pas lues dans ce mode. Utiliser uniquement des reçus fictifs.
- Pour Stripe, utiliser un bac à sable, un prix unique en EUR de 490 centimes et le compte correspondant à la clé test. Pendant la recette locale, Stripe CLI peut relayer les événements vers `/api/travel-booklets-webhook`. Pour une vraie recette hébergée, enregistrer une destination webhook dans le bac à sable et renseigner son secret en Preview. Ne pas utiliser un secret de relais local sur une destination hébergée. Les URL de retour de preview appartiennent uniquement à la preview configurée.
- Une fois le PDF hébergé dans le bucket privé et le paiement de test confirmé, vérifier sur téléphone : téléchargement, présence dans Fichiers ou Téléchargements, ouverture avec le réseau désactivé, puis refus du lien de téléchargement pour un second compte. Les liens web inclus dans le guide requièrent une connexion.
