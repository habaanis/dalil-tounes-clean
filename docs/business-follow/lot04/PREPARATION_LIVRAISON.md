
## État du noyau OTP partagé — 15 décembre 2026

Le préparateur copie `emailOtpCore.mjs` dans le runtime Edge du suivi. Le module est partagé avec Mes communications pour la génération, la durée, la limite de tentatives et l'empreinte HMAC; marque et finalité sont séparées cryptographiquement. Les registres SQL de consentement, challenge et retrait restent dédiés à leur finalité et ne sont pas fusionnés.

Les graphes Edge candidats ont été compilés avec Deno sur les clones locaux. Aucun SQL n'a été appliqué sur Supabase, aucune dépense/CI distante/envoi réel/fusion/déploiement n'a eu lieu. Les verrous de livraison restent fermés.


## Formalisation Lot 04 — 15 décembre 2026

Les lecteurs et gardes sont formalisés dans deux migrations locales ordonnées, avec fichiers de retour arrière et empreintes dans `MIGRATIONS_LOT04.md`. Le test différentiel PostgreSQL reste en attente : l'environnement courant ne fournit ni Docker ni PostgreSQL, et le runner interdit tout téléchargement d'image. Aucune validation SQL dynamique n'est revendiquée. Le socle acquis n'a pas été rejoué comme recette.

Des protections candidates ciblent uniquement `candidate/otp-r2-local-review` : règle `git.deploymentEnabled` Vercel et condition d'exclusion des quatre jobs du workflow CI communications. Elles sont locales au dépôt et ne changent aucun réglage hébergé. Leur effet opérationnel reste à confirmer après publication autorisée, notamment pour le projet Lienora dont le Root Directory Vercel n'est pas vérifié.
