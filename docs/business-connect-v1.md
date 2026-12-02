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

## 2 décembre 2026 — correction accès direct et lot échange QR (simulation)

- Signalement propriétaire : deux liens Dalil renvoyaient une page introuvable. Cause : route React présente, mais réécriture Vercel absente. Correction ciblée dans vercel.json sur les deux branches Dalil, en-tête noindex/no-store. Aucun changement de routage public existant.
- Composant partagé enrichi, commit f181542bdd3a2d0290c431ff054e026827d0c9f3 : formulaire visiteur fictif, accord explicite non publicitaire, demandes entrantes en mémoire, examiner puis enregistrer ou refuser, vérification des doublons conservée. Aucun scan, envoi réseau, stockage réel, intégration QR ni droit serveur activé.
- Correction Vercel 44038847762f17077535d8ebbac8988bdd06d37e. Preview du code READY, réponse HTTP 200 : https://dalil-tounes-2hick1ww6-haba-anis-projects.vercel.app/preview/business-connect.
- La réponse HTTP ne valide pas le rendu React ni les interactions. Recette navigateur/mobile et validation propriétaire à faire. PR existantes #522, #523, #279 ; aucune nouvelle PR ni fusion. Prochain lot : stockage durable privé, droits serveur par établissement/profil, tests d'isolation, transmission réelle et confirmation via QR existant.

## 2 décembre 2026 — import/export de contacts
- Import CSV UTF-8 (virgule, point-virgule, tabulation), en-têtes FR/EN/AR et correspondance manuelle des colonnes. Limite de 2 Mo, 5 000 lignes et 100 colonnes. Prénom/nom, société, téléphone, e-mail, catégorie, note et date de relance. Aperçu paginé, sélection, validation des lignes et dédoublonnage par téléphone/e-mail contre le carnet et le fichier. Aucun écrasement automatique ; aucun envoi réseau.
- Export vCard 3.0 (.vcf) pour le répertoire du téléphone : coordonnées seulement, sans notes privées ni date de relance ; échappement et repliement UTF-8. Export CSV existant conservé.
- 16 contrôles unitaires des fonctions de transfert exécutés et réussis dans l'environnement de travail. Script reproductible : `node scripts/test-business-connect-transfer.mjs`. Build complet et recette dans le navigateur à vérifier. Import/export uniquement dans la démonstration temporaire ; aucune donnée réelle, base ou production modifiée. Les formats non UTF-8, les colonnes non mappées et les coordonnées multiples nécessitent une préparation ou une sélection manuelle ; pas de rapprochement automatique des formats nationaux/internationaux.

## 2 décembre 2026 — carnet privé (préparation)
Réutilisation du composant et du schéma candidat de la PR #522. Intégration dans le tableau de bord PWA, derrière VITE_BUSINESS_CONNECT_PILOT=true et autorisation par établissement. Aucune base modifiée ; schéma dans docs/business-connect/schema-candidate.sql non appliqué. Validation SQL, compilation et recette à faire. Les carnets suspendus restent consultables/exportables/supprimables, sans création ni modification. QR réel et historique commandes restent à faire.

## Lot réception QR — préparation du 2 décembre 2026
Composants communs repris de #522 : demandes privées en attente par établissement, acceptation atomique comme prospect, refus, doublon conservé sans écrasement. Schéma candidat qr-inbox-candidate.sql NON appliqué. Réception exclusivement serveur, quota provisoire 50/24h et 200 demandes en attente, accord de recontact et pas de consentement publicitaire, anti-rejeu et expiration 30 jours. Tests PostgreSQL fictifs étendus. Prévoir passerelle publique avec validation de la vitrine publiée, défi anti-abus, purge automatique et preuve de la notice avant activation. Aucun QR existant modifié, aucun endpoint ouvert, aucune production modifiée.

## Lot design compact et raccordement public — 2 décembre 2026
Composants communs repris de #522. Petits cadres, titres 15 px, textes 12–13 px, zones tactiles 44 px, champs mobiles 16 px pour éviter le zoom iOS, import/export repliable, pagination à 10. Rubrique Transmettre mes coordonnées sur les vitrines Business/Portfolio existantes, aucun changement de QR ni SEO. Formulaire FR/EN/AR avec accord explicite de recontact et Turnstile ; affichage conditionné par VITE_BUSINESS_CONNECT_PUBLIC=true, clé publique du widget et disponibilité confirmée par le serveur. Aucun endpoint ni stockage déployé, aucune variable modifiée. Recette et CSP à vérifier.

Passerelle publique candidate commune avec #522 : origine HTTPS explicite, profil publié et pilote activé, données et accord contrôlés, Turnstile vérifié côté serveur (hostname, action, cdata, expiration), anti-rejeu avec identifiant déterministe, réponses sans données personnelles, tests HTTP isolés. Non installée. Avant ouverture : configurer seulement les origines/hostnames exacts et la fonction publique sans JWT, CSP, limites réseau, purge et preuve de la notice après acceptation. Aucune base ni variable de production modifiée.

## Lot fiabilisation — 2 décembre 2026
Composants communs repris de #522 : UUID stable par soumission malgré un nouveau défi après perte de réponse, nouvelle vérification obligatoire à chaque envoi. Provenance minimale conservée avec le contact accepté (demande, date, notice), sans copie de coordonnées ni accord marketing ; RLS vérifie la correspondance avec une demande réelle et le contact, aucune modification directe, suppression en cascade. Tests HTTP et PostgreSQL étendus, résultats à confirmer. Aucune migration appliquée ni production modifiée.

## Recette intégrée isolée — 2 décembre 2026
Même banc navigateur/REST/PostgreSQL que #522 : composants réels, Supabase JS, PostgREST local 12.2.3 et base PostgreSQL éphémère. Auth getUser et Turnstile simulés, JWT fictifs vérifiés par PostgREST. Tests perte de réponse, rejeu, isolation, acceptation, persistance autre navigateur, import CSV/pagination, vCard, RTL, suppression. Aucun accès extérieur ni donnée réelle, entrée test hors build et limitée à la boucle locale. Exécution CI à confirmer ; aucun déploiement hébergé ni activation commerciale.

## Pilote privé Aux Saveurs d'Anis — 2 décembre 2026
Autorisation du propriétaire pour les essais. Fiche publiée retrouvée en lecture dans la base de cette marque (deux accès professionnels existants). Le bouton du compte pro est limité à cette fiche par une condition d'interface et une vérification authentifiée de la ligne pilote sous RLS. Aucun autre compte ne voit le module ; le serveur reste seul juge des droits. Une table absente ou un échec de vérification masque le module. VITE_BUSINESS_CONNECT_PILOT=false permet l'arrêt côté build. Aucun formulaire QR public activé. Corrections du banc de test : injection explicite des variables Vite, ciblage du sélecteur de langue sans ambiguïté. La recette précédente a réussi les dix contrôles jusqu'à la vCard et a échoué sur le sélecteur de langue ; nouvelle recette à confirmer. Aucune migration ni fusion au moment de ce commit. Avant activation : vérifier tous les tests, schéma et droits des deux bases, ne créer qu'une ligne pilote par marque, puis contrôler la version déployée et le parcours de connexion réel. Aucun tarif modifié.

## 2 décembre 2026 — navigation du pilote
Le propriétaire confirme avoir trouvé Business Connect dans les deux comptes. Demande : rubrique indépendante Mes contacts dans Lienora, alignement du bouton Dalil avec les rubriques existantes. Réutilisation des styles et comportements existants, accès pilote inchangé, aucune modification de données, tarifs ou QR public. Preview et contrôles à confirmer avant fusion.

## QR pilote — 2 décembre 2026
Composants et tests communs repris de la PR #526, version du 2 décembre. Transmission volontaire sur le QR existant, fiche Aux Saveurs uniquement, serveur fermé sans vraies clés Turnstile, clé publique fournie après validation, origine et projet exacts. Informations confidentialité, droit de rectification/suppression, reprise du défi, contrôle de publication pendant l'écriture et purge horaire préparée. Aucun déploiement public ni modification des données. Tests à confirmer et widget à configurer avant ouverture.
Verrou supplémentaire QR : colonne qr_enabled=false par défaut, indépendante du carnet privé. Le serveur et la transaction exigent ce deuxième accord ; test de refus si seul le carnet privé est actif.


## 2 décembre 2026 — correction du formulaire QR sur téléphone
Signalement du propriétaire après scan sur un autre téléphone : formulaire visible mais impossible à faire défiler. Le bouton existant conserve son emplacement et son style ; le formulaire existant s'ouvre dans un dialogue natif indépendant du cadre QR, avec défilement vertical, hauteur adaptée au viewport visible et au clavier, fermeture explicite et FR/EN/AR. Aucun changement de passerelle, de droits, de QR, de profil pilote ou de consentement. Test navigateur mis à jour pour le bouton actuel, fenêtre de 360 × 420, défilement, accès à l'envoi, confirmation et fermeture, en conservant les tests de réception et dédoublonnage. Branche `fix/business-connect-mobile-share-pwa-20261202`. CI, preview et essai réel Android/iOS à confirmer avant fusion ; aucune production modifiée. Prochain lot : scanner QR/vCard avec confirmation et import du répertoire compatible, sans écrasement ni ouverture automatique des liens.

## 2 décembre 2026 — scanner et répertoire, lot initial
Ajout dans le carnet existant : scanner caméra locale via BarcodeDetector si disponible, saisie/collage de vCard simple (FN/ORG/TEL/EMAIL) ou d'un lien HTTP(S) conservé dans les notes privées, sélection d'un contact via Contact Picker si disponible. FR/EN/AR. Aucune navigation automatique, aucun transfert d'image, aucun accès global au répertoire, aucun enregistrement avant vérification et confirmation dans le formulaire existant. Les liens seuls nécessitent toujours nom et téléphone/e-mail (schéma existant conservé). La caméra est arrêtée lors de la fermeture, du changement d'action ou du démontage. CSV et export vCard existants préservés. Le navigateur doit prendre en charge les API ; fallback collage/CSV/saisie manuelle. Premier numéro/e-mail uniquement, vCard simple ; formats avancés et compatibilité iOS à approfondir. Recette isolée enrichie : QR vCard, protocole interdit, URL en note, confirmation et doublon. CI et essais caméra/répertoire réels non confirmés ; aucune fusion ni mise en production.
