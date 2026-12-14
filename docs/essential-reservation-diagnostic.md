# Diagnostic de la réservation Essentiel

13 décembre 2026 : deux réponses HTTP 503 de `admin-essential-reserve` (21:12 et 21:26 UTC) après prévalidation réussie. Le périmètre SQL est limité au pilote Wahid Tayari, aucun workflow, aucune publication. La version 13 démarre; aucun motif applicatif précis n'était journalisé. L'interrupteur de réservation est déclaré true par l'administrateur, non lisible via le connecteur.

Instrumentation seule : démarrage (booléen), étape de vérification, statut HTTP de lecture Airtable/Supabase et code SQL normalisé, motif de refus. Aucun jeton, nom, adresse, corps de requête/réponse ou identifiant de client enregistré. Le comportement, JWT, contrôle d'origine, vérification d'administration et verrou SQL restent inchangés. Aucun nouveau point d'entrée, aucun appel de publication, aucun changement de données. Le diagnostic doit être confirmé par une seule tentative administrative après contrôle de l'absence de réservation. Ne pas répéter les tentatives en cas de réponse inconnue.

## Cause confirmée et correctif

Les diagnostics des versions 14 et 15 indiquent `reservation_disabled`. Le tableau de bord affiche encore l'empreinte SHA-256 de `true` suivi d'un saut de ligne (préfixe a17fcf0a2f50e2d4). Le parseur de ce seul interrupteur accepte les espaces périphériques en comparant strictement la valeur normalisée à `true`. Douze cas de valeurs contrôlés, dont faux, absent et invalide. Tous les contrôles d'administration, JWT, origine et périmètre pilote SQL restent inchangés. Aucun autre interrupteur modifié. La réservation réelle reste à vérifier par l'administrateur.


## Bouton temporaire de diagnostic administratif

Le propriétaire autorise le bouton temporaire de lecture seule dans la page existante des inscriptions essentielles, exclusivement sur le site officiel. La branche de recette est basée sur le site actuellement publié et ne contient pas le référentiel FR/AR en préparation. Le contrôle utilise le client authentifié existant, vérifie l'identité et les droits avant et après l'appel, refuse une origine différente et n'affiche qu'un rapport à champs autorisés. Aucun jeton ni réponse brute du fournisseur n'est affiché. L'expiration reprend celle du diagnostic serveur. Le bouton n'appelle ni réservation ni publication ni envoi; la PWA indépendante et les données restent inchangées.

Recette ciblée du modèle : 29/29 assertions JS sur ports simulés; 9/9 contrôles de raccordement source. Les vérifications de compilation, preview et usage administrateur réel restent à confirmer par la livraison. Aucun nouveau budget ou service. Retirer le bouton et le diagnostic après vérification. La cause de l'échec Airtable n'est pas encore confirmée.


## Validation réelle du diagnostic — 14 décembre 2026

Le propriétaire a exécuté le bouton administratif en production. Le diagnostic en lecture seule confirme les connexions à Supabase et Airtable, avec réponse HTTP 200 d'Airtable. Le journal serveur corrobore cette réussite. La normalisation des espaces n'a pas modifié le jeton : la cause unique de l'erreur antérieure n'est pas isolée, plusieurs paramètres du transport ayant été ajustés simultanément. Ne pas renouveler le jeton sur cette seule base.

La réservation pilote demeure approuvée, sans création de brouillon, de fiche publiée ou d'envoi. La publication réelle, les automatisations, la preuve d'annuaire et le traitement des notifications restent des validations distinctes. Ne pas les déduire du succès du diagnostic de lecture.

Candidat de convergence des trois adaptateurs de lecture : URL HTTPS fixe sous forme de chaîne, normalisation de la configuration du transport, refus explicite des redirections et conservation des validations et de la pagination. 81 assertions ciblées exécutées sur les méthodes modifiées avec transport fictif. Compilation native et livraison du candidat non encore validées. Aucun changement de worker hébergé ni activation de publication dans cette préparation.


## Préparation du pilote avec confirmation manuelle

La lecture de contrôle confirme la réservation unique approuvée, la source inchangée, les droits administratifs toujours valides, l'absence de doublon dans l'annuaire et l'absence de preuve d'autorisation d'envoi automatique. Le worker actuel exige néanmoins l'activation du canal e-mail avant de traiter une inscription. Le candidat sépare le mode automatique inchangé et un mode manuel explicitement limité à une seule demande désignée côté serveur. Les trois verrous de publication, d'automatisations et de preuve d'annuaire, la validation des clés et les contrôles de bail SQL restent obligatoires. Le mode manuel refuse toute autre demande, toute configuration e-mail contradictoire et tout changement d'autorisation e-mail. Il ne fabrique pas de consentement ni de preuve d'envoi. Le plan de notification existant peut aboutir à l'absence de canal autorisé; aucun message n'est envoyé automatiquement. La confirmation client reste une action humaine distincte.

La politique pure a réussi 30 assertions Node et un typecheck strict isolé; la composition complète du runtime doit encore être testée. Ce candidat n'est ni fusionné, ni déployé, ni activé. Aucun interrupteur de production ni enregistrement client modifié. La revue des scripts d'automatisation déployés et la recette de visibilité restent nécessaires avant toute publication.


## Recette ciblée du déclenchement du pilote manuel

Recette Node 22 isolée sur les sources du candidat vérifiées par empreintes Git : 30/30 assertions de politique et 67/67 assertions de composition du runtime et du planificateur avec worker aval et entrées/sorties simulés. Le test a reproduit le refus erroné d'un flux HTTP de zéro octet. Le correctif inspecte le flux après authentification, avec délai et nombre de blocs bornés, et refuse tout contenu non vide. Le contrôle TypeScript strict de la politique et du planificateur a réussi avec des types de dépendances isolés. Le mode manuel refuse un autre dossier ou une autorisation e-mail nouvelle; le mode historique conserve ses conditions. Ces recettes ne constituent pas une publication réelle ni un test complet des effets des automatisations Airtable. Aucun secret modifié, aucun envoi, aucun appel de mutation en production.
