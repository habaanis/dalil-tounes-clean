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
