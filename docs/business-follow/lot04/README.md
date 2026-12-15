
## Noyau OTP commun — rapprochement lot 04 (15 décembre 2026)

Le candidat Mes communications et « Suivre cet établissement » réutilisent le même module serveur `emailOtpCore.mjs` pour générer des codes CSPRNG à six chiffres, appliquer la politique 15 minutes / cinq essais / usage unique, puis calculer une empreinte HMAC à finalité isolée. Les codes ne sont pas persistés en clair.

Les lignes de consentement, challenges et compteurs atomiques SQL restent séparés entre les deux finalités; les jetons et pages de retrait sont indépendants. Deno compile les graphes Edge des deux marques; le contrôle ciblé de confirmation/retrait utilise des transports simulés. Les tests Lot 04 et PostgreSQL précédemment acquis ne sont pas à rejouer. Aucun SQL hébergé, envoi réel, déploiement ou déverrouillage d'acquisition n'est inclus.


Formalisation des migrations candidates : voir `MIGRATIONS_LOT04.md`. Validation PostgreSQL différentielle toujours en attente si le runner n’a pas accès à Docker et à l’image locale.
