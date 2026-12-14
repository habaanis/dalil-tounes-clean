# Ma fidélisation — PWA Dalil Tounes

14 décembre 2026 — correctif ciblé préparé pour la branche officielle `release/dalil-tounes-pwa-independent-20261114`. Projet Vercel existant `dalil-tounes-pwa`; aucun projet créé.

## Diagnostic
- La route `/api/loyalty/page` répondait 404 sur `appli.dalil-tounes.com` parce que le projet PWA n'incluait ni la fonction API ni ses dépendances.
- Le code API existant du site est réutilisé sans toucher au projet site. Seule l'origine exacte `https://appli.dalil-tounes.com` est ajoutée aux deux listes d'origines serveur, avec l'égalité Origin/Host existante.
- Le code API attend une configuration explicite. L'inventaire du projet site ne fournit pas de valeur à `DALIL_LOYALTY_SECRET_KEY`; aucune valeur source exploitable n'a été confirmée. Ne pas inventer, afficher ou remplacer une clé Supabase. Aucun environnement n'a été changé.

## Changement candidat
- Ajouter la route Vercel `api/loyalty/[operation].mjs`, l'adaptateur serveur, la passerelle et les quatre validateurs partagés utilisés par cette fonction.
- Conserver POST uniquement, validation stricte Origin/Host, limites de corps, authentification utilisateur pour opérations professionnelles, projet Supabase explicite, erreurs fermées et protections ASA du backend existant.
- L'endpoint reste fermé/indisponible tant que les variables requises ne sont pas configurées dans le projet PWA existant. Ne pas activer d'émission réelle.

## Contrôle ciblé et suite
- Test isolé sans réseau : origines officielles app/site/PWA, refus d'origine usurpée et Host discordant, GET refusé, feature fermée en 404, configuration serveur incomplète en 503, zéro appel amont.
- Ne pas rejouer les 1 117 contrôles acquis.
- Après fusion et déploiement, vérifier route et session avec Android USB; relever Service Worker et HTTP sans exporter de jeton. Confirmer l'affichage du bouton et la lecture ASA avant clôture. Aucune émission d'avantage, aucun achat, aucune modification Supabase.

## 14 décembre 2026 — diagnostic après publication de #618

- PR #618 fusionnée et nouveau déploiement PWA de production confirmé actif. Les cinq paramètres requis ont été renseignés par le propriétaire ; aucune valeur secrète n'a été lue ni copiée dans le journal.
- Recette HTTP réelle sans session : GET -> 405, POST de type text/plain -> 400, POST JSON vide -> 404. L'activation et les premiers contrôles sont franchis. Le format brut exact transmis par le routage dynamique n'a pas été observé ; le contrôle trop strict de l'URL est la piste principale.
- Candidat : normaliser uniquement le chemin de l'opération autorisée, avec contrôle de concordance du paramètre dynamique Vercel. Rejeter les paramètres supplémentaires, doublons, opérations inconnues, discordances et origines étrangères. Ne pas modifier le gateway, les autorisations, les variables, le site ni Supabase.
- Normalisation isolée : 30 cas vérifiés localement. Recette intégrée préparée : 46 assertions ciblées (8 acquises, 38 ajoutées) et aucun appel amont attendu ; exécution intégrée à confirmer avant fusion. Pas de relance des 1 117 contrôles acquis sans justification.
- État : candidat non fusionné, non déployé. Prochaine validation : recette intégrée, revue, accord propriétaire, publication PWA, POST JSON vide attendu en 400, requête professionnelle sans session attendue en 401, puis lecture Android pilote réelle. Aucune émission d'avantage.
