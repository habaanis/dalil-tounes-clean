
## État du noyau OTP partagé — 15 décembre 2026

Le préparateur copie `emailOtpCore.mjs` dans le runtime Edge du suivi. Le module est partagé avec Mes communications pour la génération, la durée, la limite de tentatives et l'empreinte HMAC; marque et finalité sont séparées cryptographiquement. Les registres SQL de consentement, challenge et retrait restent dédiés à leur finalité et ne sont pas fusionnés.

Les graphes Edge candidats ont été compilés avec Deno sur les clones locaux. Aucun SQL n'a été appliqué sur Supabase, aucune dépense/CI distante/envoi réel/fusion/déploiement n'a eu lieu. Les verrous de livraison restent fermés.
