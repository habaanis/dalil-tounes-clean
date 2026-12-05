# Dalil Tounes — exploitation permanente de la rubrique Emploi

Validé le 26 novembre 2026. Périmètre : Tunisie exclusivement.

## Règles permanentes
- Reprendre les composants Jobs.tsx, PublishJob.tsx, VerifiedJobCard.tsx et JobPostForm.tsx existants. Conserver les cinq langues, les formulaires, la modération et les parcours talents.
- Vérifier main et release/dalil-tounes-pwa-independent-20261114 séparément. Supprimer le prune des surfaces publiques sans toucher aux palettes clients. Remonter les offres et ajouter la recherche métier et région.
- Vérifier les PR et déploiements avant intervention. Une branche et une PR distinctes par surface si nécessaire. Tester avant fusion.
- Chaque jour, rechercher des offres tunisiennes récentes et vérifiables, vérifier source directe, employeur, lieu, contrat si indiqué, date, moyen de candidature, doublons et validité. Ne jamais inventer.
- Chaque semaine, contrôler les liens existants; recontrôler au plus tard après 30 jours si aucune échéance explicite. Masquer les offres expirées selon le circuit existant.
- Ne pas publier avant validation du circuit de modération et de stockage. Ne contacter aucun employeur ni envoyer de candidature.
- Aucun changement Lienora France ou World.

## Exécution et preuve
Le présent document ne déclenche aucun travail. Utiliser une tâche planifiée indépendante du chat ou un ordonnanceur de production validé. Ne jamais déclarer la tâche active sans preuve de création et de statut. Préférer une exécution quotidienne vers 08h Europe/Paris, sans date de fin, avec alerte si aucun bilan depuis 48h. Aucun accès ou quota ne peut être garanti.
Chaque exécution doit consigner dans le journal durable : date/heure, sources consultées, nombre trouvé, vérifié, publié, rejeté, à contrôler, liens des offres et éventuels blocages. Un échec doit être visible, jamais assimilé à une réussite. Reprendre au dernier lot sans doublons.

## État initial
- PR historiques #91, #92 et #392.
- 8 lignes actives en job_postings (contrôle précédent), 6 offres statiques hors délai de recontrôle.
- Prune confirmé dans Jobs.tsx application et VerifiedJobCard.tsx et JobPostForm.tsx sur les deux branches.
- La tâche quotidienne annoncée n'a pas pu être recontrôlée (erreur 404). Ne pas présumer son fonctionnement.
- Aucun premier lot de 30–50 offres validé ou publié à ce stade.


## Avancement du 26 novembre 2026 — connexion dynamique
- PR #459 et #460 fusionnées et déploiements de production READY (commits 215d22f4 et 5f5b0f02).
- Table publique dédiée `verified_job_offers` créée dans Supabase, distincte de `job_postings` et du circuit des demandes `suggestions_entreprises`.
- RLS activée : SELECT anonyme/authentifié réservé aux lignes published dont verified_at <= jour tunisien <= review_until. Aucun INSERT/UPDATE/DELETE public. Ecriture par service_role ou administrateur SQL uniquement. URL HTTPS unique; statut pending par défaut; validité maximale de 30 jours après vérification.
- Test transactionnel avec trois lignes temporaires (active, expirée, pending) sous rôle anon : seule la ligne active lisible; écriture interdite. ROLLBACK confirmé, zéro ligne de test restante.
- PR #461 site et #462 PWA : lecture dynamique paginée par 200, rafraîchissement toutes les cinq minutes et au focus, messages de chargement/erreur en cinq langues, recherche incluant ville et gouvernorat. Pas de retour aux anciennes annonces statiques en cas d'erreur.
- À vérifier : builds, accès Data API réel depuis navigateur, rendu et filtre avec offres réelles, migration versionnée du schéma, journal administratif, automatisation quotidienne et compteur exact. Les anciens droits de job_postings restent à auditer séparément.
- Aucun lot d'annonces réelles publié à cette date.

## Suite — accueil et suivi administratif
- PR #461 et #462 fusionnées et production READY (2dd95e74, 42b46054).
- Journal privé `emploi_collection_runs` créé; premier bilan partiel enregistré. Cinq pistes pending, zéro publiée.
- Tâche quotidienne existante retrouvée active (27/11/2026 08h Europe/Paris); premier résultat à contrôler. Vérifier réellement le journal et les alertes.
- Compteur accueil : SELECT count exact sur verified_job_offers, filtré explicitement par statut published et date tunisienne, rafraîchissement au focus et toutes les 5 minutes; texte générique si erreur. La PWA ne disposait que de trois univers; ajout du quatrième Emploi dans les cinq langues sans remplacer les autres textes.
- Page site /admin/emploi en lecture seule, contrôle d'identité via Supabase Auth et table admins existante; accès données protégé par RLS. Journal des 30 derniers bilans, 100 dernières offres pending, comptages exacts, alerte visuelle si dernier bilan complet absent ou >48h. Pas de nouvelle authentification.
- Les tests navigateur et la publication de vraies offres restent nécessaires. Aucun changement Lienora.

## Retour utilisateur du 26 novembre — annonces compactes
- 50 pistes enregistrées ; 2 passées au statut published (ANPE et Hamelin) sur preuve éditoriale indexée, ouverture directe HTTP non confirmée, 48 pending. Ne pas assimiler à 50 offres validées.
- Carte VerifiedJobCard existante compactée sur site et PWA : titre, employeur, ville, contrat, bouton détails replié. Expérience, secteur, compétences, source et lien candidature à l’intérieur. Dates verified_at/review_until non affichées aux candidats ; restent inchangées dans Supabase pour contrôle et expiration. Cinq langues conservées.
- Espacement de grille réduit, alignement en haut afin que l’ouverture d’une carte ne dilate pas les autres cartes. Vérifier compilation et rendu mobile avant fusion.

## Pagination des annonces — 26 novembre
- PR #466/#467 fusionnées et productions READY. 50 fiches publiées dans Supabase et lisibles sous rôle anon; contrôle éditorial indexé mais accès HTTP direct non confirmé. 48 nouvelles publications à recontrôler au plus tard sous 7 jours, ou avant échéance réelle.
- Pagination publique par 10 après filtrage intégral du catalogue, et non avant. Recherche multi-mots insensible aux accents et à la casse, inclut métier, entreprise, secteur, ville, gouvernorat, contrat, expérience et compétences. Changement de filtre remet en page 1; réduction du catalogue borne la page; précédent/suivant et intervalle de résultats, 5 langues. Préserver la pagination lors des futurs lots.

## 27 novembre — parcours des demandes
- PR #468/#469 fusionnées, production READY. 56 lignes published, 44 pending, 1 rejected lors du dernier contrôle; les accès directs aux sources restent non confirmés. Reprendre les pending sans les publier sur simple indexation.
- Réutilisation de la fonction existante dalil-employment-intake (active, accepte site et PWA) pour JobPostForm et CandidateForm sur les deux branches. CandidateForm est une demande d'information, ne doit pas fabriquer une ligne candidates. Référence du profil transmis dans la demande de mise en relation. Aucune modification des six profils privés. Charte claire ivoire/or. Vérifier les envois, synchronisation Airtable et notification administrative en bout en bout. Alerte sécurité : policy public_candidates_visible et SELECT table autorisent potentiellement les champs privés des futurs profils publics; ne rendre aucun profil public avant correction dédiée.

## 27 novembre — accès administrateur permanent
- Bouton « Espace administrateur » en pied de page sur site et application (5 langues). Ouvre /admin/emploi, qui conserve le contrôle de la table admins. Si accès refusé, bouton de connexion existante avec retour à /admin/emploi; si autorisé, accès à /jobs pour gérer et tester les alertes. Aucun nouveau mécanisme d'authentification.
- PR #474/#475 fusionnées, production READY; serveur alertes v2, cron 5 minutes, service public désactivé en attente de recette push réelle. Test de suppression non confirmé, abonnement technique suspendu. N'envoyer que des offres réellement reconfirmées.

## 27 novembre — correction menu réel et confidentialité
- Les PR #476/#477 sont fusionnées et READY; le pied de page n'est pas rendu dans PlatformAppShell. Le lien public administrateur est remplacé par une connexion neutre. Le raccourci de gestion Emploi est présent dans le menu réel de l'application et dans la navigation du site uniquement après contrôle de la session et de la table admins. Deux comptes administrateurs actuellement. Aucun changement aux droits de base. Les alertes publiques restent désactivées tant que réception réelle non vérifiée.


## 4 décembre 2026 — recette finale Emploi
- PR #576/#577 et #578/#580 fusionnées ; productions site et PWA vérifiées READY lors du contrôle précédent. Test automatique de navigation site réussi ; recette authentifiée et mobile encore nécessaire.
- Contrôle Supabase : 304 offres enregistrées, dont 286 au statut published, 193 dans leur période de validité lors du contrôle précédent, 93 hors délai de contrôle, 12 expired, 3 pending, 3 rejected. Au 04/12 à 00h24, 184 offres published arrivent à review_until dans les trois jours. Ne renouveler qu'après preuve actuelle sur la source originale. Aucun renouvellement fictif effectué.
- Tâche unique Dalil Tounes – Emploi réactivée, prochain passage 04/12 à 08h Europe/Paris. Dernier bilan SQL disponible : 27/11, partial, 38 publiées. Aucun nouveau bilan confirmé au moment du contrôle.
- CVthèque : 0 profil public et 0 demande de contact au contrôle. Règles d'accès et transitions contrôlées précédemment ; recette réelle avec deux comptes distincts non effectuée. Alertes publiques désactivées, 0 abonnement actif et 0 livraison au contrôle précédent. Ne pas activer sans preuve de réception. Lien candidat : https://dalil-tounes.com/candidate-profile ; PWA : https://appli.dalil-tounes.com/candidate-profile.
- Règle permanente de communication inscrite et relue dans AGENTS.md des deux branches Dalil et de la branche France : terminer chaque bilan par « Ce que je dois faire » et « Ce que tu dois faire ». Aucun changement de fonctionnalité dans cette mise à jour documentaire.
- Clôture suspendue : recontrôle des sources des offres, bilan automatique réel, recette contact et notifications. Aucun faux candidat ni notification à un tiers.


### Recette du 04/12/2026 à 00h36
- Propriétaire : confirmation verte reçue puis validation administrative du profil de test. Supabase : 1 profil public, métier cuisinier à Sousse, 0 demande de mise en relation. Enregistrement et publication confirmés ; test recruteur depuis une session distincte encore requis.
- Echéances : 93 offres published hors délai et 184 arrivant à échéance les 4 (4) et 5 décembre (180). Tentatives d'ouverture des quatre sources du 4 décembre (Tanitjobs 2070127, 2070258, 2070262 et Keejob 249498) : accès impossible via le navigateur de recherche. Aucune validité renouvelée ni suppression effectuée. Les 180 autres restent à contrôler.
- Tâche Emploi active, prochaine exécution 04/12 à 08h ; dernier bilan disponible 27/11, partial. Réception effective des notifications non prouvée, alertes publiques maintenues désactivées. Clôture non validée.


### 4 décembre 2026 — refus recruteur et contrôle des offres
Le POST 403 Android est associé au compte propriétaire du seul profil publié de Sousse. PostgreSQL confirme un refus RLS. Le statut par défaut est approved et le recruteur est déduit de la session. Aucun contact enregistré en production. La règle anti-auto-contact est correcte. Le formulaire précise désormais le refus sur les branches de correction, en cinq langues.

Recette PostgreSQL isolée avec identités locales et règles du dépôt : création, lecture candidat, acceptation, refus, doublon, auto-contact, profil retiré, confidentialité et onzième demande bloquée. Chromium aux largeurs 390 et 1280 : formulaire des deux branches, succès et refus sur réponses simulées. Les builds et le lint du composant passent. TypeScript et lint globaux en échec hors correction. Connexion réelle avec deux comptes de recette et réception physique non validées. Aucun déclencheur de notification identifié sur la table des demandes. Alertes publiques désactivées.

Offres : 304 au total, 286 au statut published dont 193 dans le délai et 93 hors délai ; 184 échéances les 4 et 5 décembre, 12 expired, 3 pending, 3 rejected. Sur 289 URL interrogées par le contrôle groupé, 13 réponses HTTP 200 et 276 sans lecture utilisable. Ce contrôle technique ne valide aucune prolongation. Lecture complémentaire des sources : Tanitjobs 2070258, 2070262 et 2070127 expirent le 04/12. Keejob 249498 retrouvée, prolongation non établie. Les trois arrêtés JORT des dossiers en attente indiquent des clôtures au 21/12 (technicien) et 15/12 (analystes et ingénieurs). Vérifier notice de candidature et doublons avant publication. Aucun renouvellement en lot.

Tâche existante active. Exécution du 03/12 terminée selon le planificateur ; dernier bilan Supabase du 27/11, partiel, 38 offres vérifiées. Prochain passage annoncé le 04/12 à 8 h Paris. Versions publiques observées : index-DSz12wrH.js (site), index-BwqAxYfQ.js (application). Chantier ouvert.


### 4 décembre — contre-épreuve et recette avec connexion réelle
Comparaison des arbres Git 8a2f06e / f7c6e0d (site), 14a6a98 / e23aeb8 (application), dépendances identiques. TypeScript : sorties identiques, 202 diagnostics sur chaque arbre. ESLint : diagnostics comparés par fichier, règle, ligne et message ; identiques, site 383 erreurs / 68 avertissements, application 390 / 62. Les prévisualisations Vercel des deux corrections ont réussi.

Recette locale sans production : vrais comptes créés et connectés par mot de passe via Supabase Auth v2.186.0, PostgREST 16.6 et PostgreSQL. Demandes croisées, lecture dans chaque session, acceptation, refus, réponse lisible par le recruteur, refus de doublon et d’auto-contact, invisibilité pour un troisième compte. Proposition SQL privée docs/emploi_contact_notifications_recette.sql testée sur ces événements : quatre événements pour deux demandes, destinataires validés, aucun doublon. Aucune inscription des utilisateurs aux alertes publiques. La livraison push de bout en bout avec consentement Emploi par compte et appareil reste ouverte. Aucune preuve de réception physique.

Offres : le catalogue actif Inetum à Tunis (API SmartRecruiters, filtre pays tn et ville Tunis, 10 entrées) contient 744000163259034 et 744000163267529. Deux enregistrements Supabase reconfirmés le 04/12, prochain contrôle le 18/12. Trois anciennes fiches de stage ont encore une page de détail mais leur référence manque dans ce catalogue ; aucune prolongation. Tâche active, dernière exécution terminée le 03/12 ; dernier bilan en base le 27/11, 38 vérifiées et publiées, statut partial. Le 04/12 à 8 h Paris est encore à venir au contrôle.

### 4 décembre — production et notifications privées

PR #583 fusionnée (b691475f411d), PR #584 fusionnée (db87a2e39a0f). Vercel READY sur les deux domaines avec les SHA correspondants. Accueils servis : index-CfyBxMUB.js et index-BhRNy5fm.js. La correction du refus d’auto-contact est en production.

Maintenance distincte : les 202 diagnostics TypeScript sur chaque branche et les 383 erreurs / 68 avertissements ESLint site, 390 / 62 application, sont strictement identiques avant/après les PR, par fichier, ligne, règle et message. Reproduire sur les bases 8a2f06e et 14a6a98 avec npm ci, npm run typecheck et npm run lint. Hors du chantier Emploi.

Notifications privées : schéma événementiel et livraison par appareil installés via migrations emploi_private_contact_events et emploi_private_contact_device_delivery. Essai isolé avec les vraies sessions de recette : 4 livraisons pour 2 demandes et 2 réponses, aucun destinataire tiers, deuxième réservation vide, confirmation des quatre livraisons en base simulée. La fonction de production précédente est v4. La revue automatique a refusé son remplacement direct en production avant validation de la réception. Le bouton et le transport sont en prévisualisation de code. Aucune réception physique confirmée, aucune alerte publique activée. Le texte sur l’écran verrouillé ne contient ni nom, ni adresse, ni contenu de la demande, ni décision.

Routine unique de 8 h Paris : consigne de relecture de la ligne du passage et de restitution de son identifiant ajoutée. Dernier bilan en base à la vérification : 27 novembre. Le passage du 4 décembre à 8 h était à venir. ONTT réf. 366 : source indisponible au contrôle complémentaire, aucune date renouvelée. Chantier ouvert.

PR de recette #585 (site et transport) et #586 (application). Les deux compilations finales réussissent. Test Chromium sans page Emploi ouverte : deux événements push de test observés dans le service worker du site, mais aucune notification retournée par getNotifications. Le test d’affichage échoue ; ne pas assimiler réception d’événement et réception sur téléphone. Précondition pour la clôture : essai réel du transport en environnement privé, candidat et recruteur, appareil fermé ou application fermée selon le scénario. La revue automatique a refusé le déploiement direct du transport en production ; aucun contournement. La consigne de relecture du bilan de la tâche de 8 h a été vérifiée sur la tâche enregistrée.


### 5 décembre — affichage Android et passage quotidien
Dans le navigateur de recette, capture du rejet de showNotification sur les deux événements : permission effective denied dans le service worker. La session Chromium ne reproduit pas les réglages Android du propriétaire. La PWA lit data.url et le site data.path ; le transport en PR transmet désormais les deux. Essai matériel isolé préparé sur la branche recette/emploi-android-20261205 (952b743), déploiement Vercel FAmf8BrvJKn8gKrPH6g9P8XzBmmj READY, accès protégé. Aucun accès aux comptes ni à la base depuis cette page de test. Attente du consentement local et de la réception sur appareil. PR #585/#586 en brouillon.

Bilan de la routine du 04/12 retrouvé : bf60592b-6710-4d2b-993f-4dfbc3eb99d4, partiel, 0 vérifiée et 0 publiée. Le 05/12, tâche trouvée en pause, sans exécution à 8 h ; routine existante réactivée, prochaine occurrence annoncée le 06/12 à 8 h Paris. Contrôle manuel distinct : Tanitjobs 2050245 (clôture 10/12), 2055930 et 2066138 (26/12), 2066943 (25/12), candidature proposée sur les quatre fiches sources. Quatre relectures enregistrées, contrôles plafonnés au 19/12 ou à la clôture antérieure. 304 fiches dont 191 publiées dans leur délai, 95 publiées hors délai. Chantier ouvert.

Recette physique du 5 décembre : deux envois Web Push individuels acceptés (201). Android : capture candidat « Présenter mon profil », capture recruteur « Sélection de talents / Les profils les plus complets ». Les deux destinations sont confirmées sur la prévisualisation. Le banc de test a envoyé directement vers un abonnement consenti ; la livraison automatique par la fonction Supabase sur une demande et sa réponse reste à démontrer. Aucun code d’appareil ni identifiant personnel consigné.

### 5 décembre — enchaînement automatique en recette locale
La fonction Edge des PR a été exercée sur la file PostgreSQL locale avec deux demandeurs et un troisième compte. Le fournisseur Web Push était simulé. Deux demandes et leurs réponses (acceptation et refus) ont produit quatre envois aux bons appareils, avec le texte générique et la destination attendue. Un deuxième passage n’a pas répété les envois et la réservation directe par un compte authentifié a été refusée. Le test Android antérieur valide la réception et les destinations avec des envois directs. La validation automatique sur un environnement Supabase hébergé isolé reste en attente. L’inventaire des projets ne montre qu’un projet actif, la production. Les deux PR restent en brouillon. Prochain passage de la tâche Emploi : dimanche 6 décembre à 8 h Paris.

5 décembre — Livraison réelle validée en recette isolée sans frais. Une demande et une réponse en PostgreSQL local ont déclenché les événements de la PR et leur traitement par le code de dispatch. Deux abonnements temporaires Mozilla Web Push ont reçu et déchiffré le texte générique. Destinations vérifiées /candidate-profile et /candidats, HTTP 201 et confirmation en base pour chacun. Les appels Supabase du banc local étaient adaptés à PostgreSQL et le dispatch était invoqué en recette. Aucune répétition des essais Android. Le contrôle de persistance du bilan du 6 décembre à 8 h Paris est confié à la routine quotidienne existante.


### 5 décembre — contrôle complémentaire de clôture
Vercel : application READY en production au commit d7eef53329653e8dbae984f92a37ef83e11312fa (PR #586 fusionnée) ; site précédemment vérifié au commit b691475 (PR #583). PR #585 toujours en brouillon. Inventaire Supabase : dalil-emploi-alerts ACTIVE version 5 ; cette seule métadonnée ne prouve ni la conformité du code déployé ni la livraison automatique réelle. Ne pas fusionner #585 avant validation. Tests Android directs et tests automatiques simulés déjà réalisés : ne pas les recommencer inutilement.
Routine unique active, prochain passage 06/12 à 08h Paris ; dernier bilan confirmé en base 04/12, bf60592b-6710-4d2b-993f-4dfbc3eb99d4, partial, 0 vérifiée et 0 publiée. Six nouvelles tentatives de consultation directe des échéances du 05/12 : Keejob 249889, 249890, 250327, 250296, 250295 ; Tanitjobs 2079065. Sources inaccessibles via outil de recherche, aucune prolongation ni suppression. Clôture suspendue au contrôle du transport automatique réel et au prochain bilan. Aucun coût supplémentaire engagé.


### 5 décembre — comparaison du transport déployé
Comparaison intégrale du fichier index.ts de la fonction dalil-emploi-alerts version 5 récupérée depuis Supabase avec le fichier de la PR #585 au commit cf331a3c38862bcd81fb2833c52e5f4143e58e80 : contenu strictement identique (13 656 caractères). La conformité du fichier déployé est confirmée, mais aucun nouvel essai de livraison automatique réelle n'a été exécuté. PR #585 maintenue en brouillon. Nouvelle consultation directe des six URL prioritaires déjà consignées : toutes inaccessibles via l'outil web ; aucune modification d'offre. Routine unique active, consigne spécifique du bilan du 06/12 à 08h Paris et de relecture de son identifiant vérifiée. Le passage est encore futur au 05/12. Clôture non validée.


### 5 décembre — PR #585 fusionnée et publiée
Contrôle en lecture seule : tâche serveur dalil-emploi-alert-dispatch-v1 active toutes les 5 minutes, dernière exécution réussie à 13:25 UTC, aucun échec recensé dans la requête ; les réponses HTTP 200 observées correspondent au format attendu avec alertes publiques désactivées. Déclencheurs de création et de réponse et planification des livraisons actifs. Fonction dalil-emploi-alerts v5 strictement identique au code de la PR ; accès aux RPC privées réservé au service serveur, ni anon ni authenticated. Tests Android directs et livraison Web Push réelle en recette PostgreSQL isolée acquis. Deux contrôles Vercel réussis, aucune revue GitHub bloquante recensée. PR #585 fusionnée sur main au commit 62ebc9f8e750ef92fe7953ccc99b24c5bb9ecaae. Vercel dpl_Hd6rVN8XmrUrHnBUtpmic6Ewewo4 READY, domaine dalil-tounes.com vérifié au même commit. Application #586 déjà déployée. Le contrôle précédent des compteurs de production donnait zéro appareil et zéro livraison : aucune réception effective liée à une demande réelle en production ne peut être affirmée. Ne pas répéter les tests Android directs. Pas de redéploiement de la fonction serveur, ni activation des alertes publiques, ni dépense supplémentaire. Reste le contrôle du bilan du 06/12 à 08h Paris et le suivi de la première livraison réelle en production.
