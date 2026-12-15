# Lot 04 — migrations Dalil Tounes

État : candidate locale, non appliquée. Ordre déterministe après le socle SQL Suivre déjà acquis et les migrations OTP R2 : lecteurs en premier, gardes/wrappers ensuite. Les fixtures/tests restent dans `docs/business-follow/lot04/sql-delta/`; seuls les deux fichiers `supabase/migrations/` sont candidats à l'installation.

| Ordre | Migration | SHA-256 | Retour arrière local |
|---|---|---|---|
| 1 | `supabase/migrations/20261215170000_dalil_follow_lot04_readers.sql` | `48252b312b3a8fa716d3d8b4591d92bcad131349641afeb502ec52010086ca92` | `docs/business-follow/lot04/migrations/dalil-readers-rollback.sql` |
| 2 | `supabase/migrations/20261215170100_dalil_follow_lot04_hosted_gates.sql` | `87f3c2089f918ae30e0b5f13dac05a64df483813d73246ab9b7e3e7b75e9783a` | `docs/business-follow/lot04/migrations/dalil-hosted-gates-rollback.sql` |

Chaque migration correspond octet pour octet à son SQL candidat de `sql-delta/`. Les rollbacks retirent les RPC ajoutées et ferment la capacité correspondante sans effacer les consentements ni les retraits. Le registre de release historique est conservé.

## Validation

- Socle et recettes antérieurs : réutilisés comme prérequis, anciennes suites non rejouées.
- Contrôle local différentiel PostgreSQL : **non exécuté dans cet environnement** (Docker, image locale PostgreSQL et `psql` absents). Le script dédié refuse de télécharger l'image; aucun contournement réseau n'a été tenté.
- Fichiers et dépendances vérifiés statiquement; hashes calculés. Cela ne remplace pas l'exécution PostgreSQL.
- Aucun SQL hébergé, aucune migration, aucun consentement, aucune donnée ou configuration de production modifiés.
