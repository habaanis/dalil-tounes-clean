# Diagnostic de la réservation Essentiel

13 décembre 2026 : deux réponses HTTP 503 de `admin-essential-reserve` (21:12 et 21:26 UTC) après prévalidation réussie. Le périmètre SQL est limité au pilote Wahid Tayari, aucun workflow, aucune publication. La version 13 démarre; aucun motif applicatif précis n'était journalisé. L'interrupteur de réservation est déclaré true par l'administrateur, non lisible via le connecteur.

Instrumentation seule : démarrage (booléen), étape de vérification, statut HTTP de lecture Airtable/Supabase et code SQL normalisé, motif de refus. Aucun jeton, nom, adresse, corps de requête/réponse ou identifiant de client enregistré. Le comportement, JWT, contrôle d'origine, vérification d'administration et verrou SQL restent inchangés. Aucun nouveau point d'entrée, aucun appel de publication, aucun changement de données. Le diagnostic doit être confirmé par une seule tentative administrative après contrôle de l'absence de réservation. Ne pas répéter les tentatives en cas de réponse inconnue.

## Cause confirmée et correctif

Les diagnostics des versions 14 et 15 indiquent `reservation_disabled`. Le tableau de bord affiche encore l'empreinte SHA-256 de `true` suivi d'un saut de ligne (préfixe a17fcf0a2f50e2d4). Le parseur de ce seul interrupteur accepte les espaces périphériques en comparant strictement la valeur normalisée à `true`. Douze cas de valeurs contrôlés, dont faux, absent et invalide. Tous les contrôles d'administration, JWT, origine et périmètre pilote SQL restent inchangés. Aucun autre interrupteur modifié. La réservation réelle reste à vérifier par l'administrateur.
