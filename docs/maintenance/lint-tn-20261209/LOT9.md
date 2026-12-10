# Lot 9 — annotations historiques serveur, accord du propriétaire

Parent exact : a80abd972d59a121144c7d4bc097498b523e4369. Le propriétaire a explicitement autorisé les corrections d'annotations dans les couches Supabase et les scripts de recette associés, sans modification des droits, données, permissions, règles de sécurité ou fonctionnalités.

Le rapport DIAGNOSTICS.zip du candidat combiné a identifié 44 erreurs ESLint et 5 TypeScript; le lot 8 a préparé 18 corrections ESLint et les 5 corrections TS. Le lot 9 cible 24 diagnostics supplémentaires dans 12 fichiers, 30 ancres exactes contrôlées :
- docs/business-agenda/hosted-worker-entry.ts: 1
- docs/business-agenda/push-worker-entry.ts: 1
- docs/business-services/customer-submit-proposed.ts: 3
- docs/recette/opportunites-commerciales-hosted-worker.ts: 1
- docs/recette/opportunites-commerciales-private-transport-worker.ts: 1
- docs/recette/opportunites-commerciales-release-worker.ts: 1
- src/lib/supabaseClient.ts: 5
- supabase/functions/admin-avis/index.ts: 1
- supabase/functions/dalil-boutique-customer-submit/index.ts: 3
- supabase/functions/dalil-boutique-merchant-orders/index.ts: 5
- supabase/functions/dalil-emploi-alerts/index.ts: 1
- supabase/functions/notify-business-need/index.ts: 1

Les 5 scripts de transport reprennent la forme existante de leurs payloads (subscription, notification, options). Les deux variantes du dépôt de commande gardent les validations HTTP, CORS, publication, catalogue, idempotence, quantité, données privées et notifications existantes; l'argument de compatibilité est conservé. Le traitement marchand conserve la vérification d'identité, l'accès professionnel, la pagination, les transitions, les exclusions de paiement et la logique des RPC; les 4 variables volontairement exclues par destructuration sont explicitement ignorées. Le client de diagnostic utilise des types de frontière unknown. La correction de l'échappement regex conserve la correspondance exacte du guillemet. Aucune nouvelle fonction serveur, aucun appel réseau métier, aucun déploiement, aucune migration, aucun changement des clés, de l'authentification, des politiques RLS, du SQL ou des dépendances.

Reste à mesurer : 2 diagnostics ESLint estimés, concernant les deux retours dynamiques du moteur i18n. Le contrat global consommé par l'ensemble du frontend est conservé pour éviter de remplacer 2 diagnostics par de nombreuses régressions non vérifiées. Une recette TypeScript complète sera nécessaire avant son typage définitif. Les modifications du lot 8 et du présent lot doivent être vérifiées sur le candidat exact; les tests de transport réels ne sont pas exécutés. Aucun push de branche ni CI demandé. Aucun script SEO distant lancé.
