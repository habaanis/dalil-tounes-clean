# Dalil — réception fiable des demandes de création

## Portée

Le formulaire existant conserve ses trois étapes et les tarifs validés : Artisan 30 TND, Premium 59 TND, création de logo facultative 20 TND, première année incluse puis entretien facultatif 50 TND/an. L’enregistrement d’une demande ne confirme ni paiement, ni droits achetés, ni publication.

Le point d’entrée reste `submit-company-registration`. Sa base est le code déployé v11. La notification part de `notify-form` v7, la synchronisation Airtable de `sync-suggestion-to-airtable` v26. Les règles Emploi déjà présentes dans le helper Airtable déployé sont conservées. Aucun dossier historique n’est transformé en formule supposée.

## Reçu et dossier structuré

Le client accepte la réussite seulement si la réponse contient `success: true` et l’UUID du dossier réellement enregistré. Il affiche cette référence. Le serveur refuse explicitement les soumissions antispam (`422 submission_rejected`), la limite de fréquence (`429 rate_limited`, `Retry-After: 600`) et la réutilisation d’une tentative avec un contenu différent (`409 request_conflict`).

Le client garde un ID de tentative pendant les reprises. `request_id` est unique, distinct de l’ID du dossier. Les anciens identifiants textuels sont convertis en UUID déterministe. Une empreinte du contenu normalisé, sans le temps écoulé, empêche de confirmer un autre dossier sous la même tentative. L’ancienne déduplication approximative par titre/contact est remplacée : elle pouvait masquer un dossier différent.

`creation_dossier` conserve le snapshot v1 normalisé : identité, formule demandée, assistance, modèle/palette/ouverture, adresse et horaires, liens Maps/avis/logo/photos, prestations, description, notes et préférences. Les montants sont calculés au serveur. Les quotas de cinq/dix photos et deux réseaux Artisan sont contrôlés au serveur. Le texte historique est conservé ; Airtable accepte désormais 20 000 caractères pour inclure un dossier de 10 000 caractères et ses en-têtes.

Les anciens clients sans JSON structuré restent recevables avec `creation_dossier = null`. Leur traitement exige une révision explicite. `requester_user_id` provient exclusivement de `auth.getUser` sur le JWT reçu, jamais du corps de la requête. Le transport de preview transmet aussi le JWT utilisateur et applique la limite de 65 536 octets de l’Edge.

## Transmission et reprise

La RPC privée `dalil_registration_store` enregistre le dossier et deux jobs (Airtable, notification) dans une seule transaction. Une concurrence sur la même tentative donne un seul dossier. La limite de trois demandes par contact/source sur dix minutes est sérialisée également.

Chaque canal possède son propre statut dans `integration_status` : `pending`, `running`, `ok`, `failed` ou `unknown`, avec compteur de tentatives, date et code d’erreur. Les RPC privées `claim_delivery` et `finish_delivery` utilisent une lease de deux minutes et un jeton unique. Un ancien jeton ne peut écraser un résultat plus récent.

La reprise administrateur utilise `POST /functions/v1/retry-company-registration-integrations`, corps `{ "id": "UUID-du-dossier" }`, avec le JWT d’un administrateur. Le handler vérifie l’utilisateur puis `dalil_registration_is_admin()`. Seuls les jobs `pending` ou `failed` sont repris ; les canaux déjà réussis et les notifications inconnues sont ignorés. Le résultat contient `integration_status` pour rafraîchir l’interface.

`dalil_registration_refresh_delivery_status` ne fait aucun envoi. Elle expire les leases interrompues : Airtable devient `failed`, une notification devient `unknown`. Elle peut être appelée depuis la liste administrative protégée. Les anciens dossiers sans jobs gardent leur historique inconnu et ne sont pas rejoués.

Pour les demandes de création, `notify-form` n’accepte qu’un jeton de job privé valide, puis relit le payload figé en base. Le contenu et la date du mail restent identiques entre les tentatives, avec la clé fournisseur `dalil-registration/<id>/admin-v1`. Les autres utilisateurs existants de `notify-form` conservent leur chemin.

Resend conserve ses clés d’idempotence pendant 24 heures et exige un payload identique : [documentation fournisseur](https://resend.com/changelog/idempotency-keys). Le code ne considère pas cette fenêtre comme une garantie permanente : un résultat incertain (timeout, conflit ou réponse fournisseur sans confirmation) devient `unknown` et n’est pas renvoyé automatiquement. Il faut contrôler l’acceptation chez le fournisseur avant de décider d’un nouvel envoi. Un rejet certain peut être repris.

Les échecs secondaires ne font pas disparaître le reçu déjà enregistré. L’utilisateur reçoit sa référence et le dossier reste récupérable côté administration. Une réponse fournisseur sans identifiant de confirmation ne suffit jamais à marquer une transmission `ok`.

## Déploiement et vérification

Appliquer `20261126111211_dalil_registration_receipt_integrations.sql` avec les migrations du circuit administratif avant de déployer les handlers. Déployer `submit-company-registration`, `notify-form`, `retry-company-registration-integrations` et `sync-suggestion-to-airtable` avec leurs helpers, en conservant `verify_jwt = true`.

Les nouvelles colonnes et les jobs ne sont pas insérables par `anon`/`authenticated`. Le droit d’insertion sur les anciennes colonnes est conservé pour les autres formulaires publics. Les RPC de réception/transmission sont accessibles uniquement à `service_role` ; la reprise publique requiert un administrateur vérifié.

Tests sans effet externe :

```sh
node scripts/test-registration-receipts.mjs
PGLITE_MODULE=/chemin/@electric-sql/pglite/dist/index.js node scripts/test-registration-receipts-sql.mjs
```

La première suite exécute les vrais adaptateurs clients et handlers transpilés, en simulant chaque accès externe. La seconde applique la vraie migration dans PostgreSQL PGlite isolé et vérifie permissions, idempotence, rollback atomique, leases et conservation des résultats incertains. Aucune demande réelle, aucun paiement, aucun email et aucune modification de données de production ne sont nécessaires pour ces tests.


## 2026-12-12 — Incident Airtable et récupération automatique (candidat)

Une inscription a été sauvegardée et notifiée, mais la recherche préalable Airtable a expiré (HTTP 502). La fiche a été récupérée et la liaison Supabase régularisée. Les trois demandes historiques sans jobs et les erreurs des automatisations inverses de novembre restent à rapprocher ; aucune réémission automatique.

Le candidat ajoute un worker dédié au canal Airtable : trois jobs maximum par passage, délais de 5/15/30/60 minutes après échec, cinq tentatives automatiques au total, contrôle de la lease et du marqueur Airtable, refus des recherches invalides ou ambiguës. Aucune reprise automatique des notifications originales. Alerte administrative distincte via le fournisseur existant après épuisement, sous interrupteur dédié ; envoi incertain non rejoué. Les anciennes demandes sans jobs ne sont pas intégrées automatiquement. Les délais plus longs sont réservés au worker.

Branche : fix/registration-airtable-recovery-20261212. Les précédents comptes rendus mentionnent 79 assertions simulées ; le script de recette ciblée joint doit être exécuté et les résultats confirmés pour le commit livré. Aucune validation hébergée ni compilation globale confirmée. Aucune fusion ou activation dans cette livraison.

### Mise en service — non exécutée

1. Vérifier la compatibilité des fonctions effectivement hébergées, des appels historiques et des permissions. Déployer le helper mis à jour avec submit-company-registration et retry-company-registration-integrations, puis le connecteur compatible ; garder le worker désactivé. Prévoir retour arrière coordonné. Aucun secret dans Git.
2. Préparer un secret aléatoire dédié dans Vault et la même valeur dans DALIL_REGISTRATION_AIRTABLE_RETRY_SECRET côté Edge. Garder DALIL_REGISTRATION_AIRTABLE_RETRY_ENABLED et DALIL_REGISTRATION_AIRTABLE_RETRY_ALERTS_ENABLED à false. Conserver verify_jwt=true et utiliser un JWT passerelle valide conservé dans Vault, jamais dans la commande cron en clair.
3. Après autorisation, planifier une tâche toutes les cinq minutes via pg_cron et pg_net, avec lecture des secrets depuis Vault, uniquement si un job Airtable est éligible. Ne pas modifier les autres tâches. Contrôler le nom unique, le résultat HTTP et le journal cron. Tester le worker désactivé et les refus d'accès. Arrêt : désactiver les deux interrupteurs puis la tâche cron dédiée.
4. Recette isolée : dossier fictif, échec de recherche, reprise sans doublon, leases concurrentes, rejet et résultat inconnu de l'alerte, absence de renvoi client. Valider le transfert uniquement dans un périmètre de test autorisé, puis nettoyage. Vérifier quotas et coût avant activation ; aucun changement d'abonnement.
5. Clôturer seulement après preuve de fusion, versions hébergées, relance planifiée effective, rapprochement historique, journal et validation propriétaire.


### Rapprochement historique du 12 décembre 2026

Les trois demandes anciennes ont déjà été prises en charge le 8 novembre. Les deux demandes KBK correspondent à un seul candidat dans la table entreprise a verifier (recB0hp1Mv5CcLe3h), dont les notes contiennent les deux références originales. Bouzidi Fathi figure dans Suivi clients (recfkE1vShI8vMWK4), référence originale présente. Ne pas recréer ni marquer ces sources comme livrées dans la table Demande d'inscription : il s'agit d'un traitement manuel distinct. Wahid est synchronisé dans cette dernière table. Aucun contact client ou publication déclenché par le rapprochement.

Historique disponible des deux automatisations inverses : 63 échecs de création et 100 de modification renvoyés par Airtable, dont 51 créations le 5 novembre, 6 le 3 novembre, 39 modifications le 3 novembre et 1 le 6 novembre. Les 71 notifications initiales ne représentent donc pas l'intégralité des échecs disponibles. Les détails d'erreur sont limités aux dernières exécutions et ne suffisent pas à identifier chaque fiche. Le rapprochement fiche par fiche reste ouvert.

Le script scripts/sql/install-registration-airtable-retry-cron.sql installe uniquement une tâche inactive dans une transaction. Il ne contient aucun secret et ne fait aucun appel HTTP à l'installation. Il doit être testé en environnement isolé avant toute exécution hébergée. Activation distincte après recette, avec les secrets Vault et les deux interrupteurs Edge. Les contrôles Vercel du premier commit ont réussi, mais ne valident pas ce script ni les fonctions Edge.


### Recette et rapprochement — 12 décembre 2026

- Le propriétaire a exécuté la recette locale du SQL exact dbd5e13 (blob 3558eb4d3d8155ee78e51dbbf80759375fdb98dc) sur PostgreSQL 17.12 : 46/46 contrôles réussis selon le journal Terminal communiqué. Cron, Vault et HTTP simulés ; aucun réseau, aucun déploiement, conteneur nettoyé. Les 79 assertions JS annoncées antérieurement ne disposent pas toutes de journaux reproductibles dans ce suivi ; ne pas assimiler cette mention à une recette hébergée.
- Vercel : les deux previews du commit dbd5e13 sont réussies. PR 603 brouillon, fusion possible, non fusionnée. Table des jobs : RLS activée, lecture et modification refusées aux rôles anon/authenticated, modification service_role autorisée. Aucun cron de reprise installé.
- Comparaison intégrale des identifiants : 2800 fiches Airtable entreprise, 2838 lignes Supabase entreprise dont 2804 identifiants Airtable valides et distincts. 2793 correspondances exactes ; 7 uniquement Airtable, 11 uniquement Supabase. 34 lignes Supabase sans identifiant Airtable valide ne constituent pas automatiquement des erreurs. Les 163 exécutions historiques échouées ne sont pas 163 fiches distinctes ; les journaux disponibles ne permettent pas de les associer toutes individuellement.
- Airtable seul : recfQMCuKcJ3uEAYu, rechY8E5ayv9ANt30, rect6JuqgVYMqwTl4, recvJzRMgFudOAxxK, recx0qYcMKvCK8MVW sont marquées publiées dans Airtable. Aucun résultat Supabase par nom ni par téléphone normalisé pour ces cinq et recjehOIjw9YzZHcw (saisie à terminer). recC9lOUkcdSHb7uk est vide pour les champs examinés. Ne pas publier la fiche incomplète ou vide ; vérifier règles d'éligibilité et mapping exact avant reprise des cinq autres.
- Supabase seul : recZuJ5x3mo5raUoz est archivée ; une autre fiche Clinique les Violettes est approuvée avec un identifiant différent. Conserver l'archive. recVpdhFXxYAb4jCw est approuvée ; préserver sa publication. Les neuf autres références ne sont pas approuvées explicitement (rec1zcMNIEDlRWwFK, recbhF2GYXqgmAtCB, reckmNzrOlsIHZCgO, recqyR3oAXrqejsSq, recr23RyZ9d93NcEG, recRPEWlwuC4KEOCZ, recuc8IWvSa7vBFxW, recuSzuIQkaLNJGRG, recw0OARh2vg39hxw). Conserver sans recréation, suppression ni modification aveugle.
- Mise en service encore soumise à autorisation : vérifier disponibilité des secrets et du quota fournisseur sans afficher leurs valeurs ; déployer les deux appelants avec helper compatible avant le nouveau connecteur ; worker désactivé ; installation cron inactive ; recette contrôlée sans message client ni modification de données réelles non autorisée ; activation séparée et preuve de livraison. Ne pas confondre succès Vercel avec déploiement Edge.


### Preuves reproductibles du candidat

Recette Node locale effectivement exécutée sur les blobs identiques au candidat : 44/44 scénarios worker (scripts/test-registration-airtable-retry-worker.cjs) et 30/30 scénarios connecteur/helper (scripts/test-registration-airtable-recovery.mjs). Transpilation TypeScript, contrôle strict du worker avec déclaration Deno simulée, aucune requête réseau. Les scénarios se recouvrent en partie ; ce ne sont pas 74 propriétés indépendantes. Avec la recette SQL 46/46 rapportée par le propriétaire, 120 exécutions de scénarios réussies. Les anciennes affirmations 79/79 ne sont pas retenues comme preuve distincte. Exécution depuis la racine du dépôt avec les dépendances existantes : node scripts/test-registration-airtable-retry-worker.cjs puis node scripts/test-registration-airtable-recovery.mjs. Les API REST, Airtable, Resend, Vault et cron restent simulées dans ces recettes.

Vérification en lecture seule : les entrées hébergées submit-company-registration v21, retry-company-registration-integrations v10 et sync-suggestion-to-airtable v36, ainsi que le helper partagé des deux appelants, correspondent à main 9083c0d. Les dépendances non modifiées n'ont pas toutes été comparées à cette étape. JWT activé sur les trois. Déployer les appelants compatibles en premier, puis le connecteur, puis le worker fermé, après autorisation. Ne pas modifier le canal notification. Aucun appel hébergé de recette, aucun secret créé, aucun cron installé.


### 13 décembre 2026 — Préparation de la mise en service hébergée

- Planificateur `dalil-registration-airtable-retry-v1` installé dans Supabase, tâche 6, toutes les cinq minutes, volontairement inactive. SQL identique au blob 3558eb4d3d8155ee78e51dbbf80759375fdb98dc. Les deux secrets Vault existent ; les valeurs ne sont pas publiées.
- Authentification hébergée : requête 4687 HTTP 200 (`enabled:false`), requête 4688 HTTP 401 avec clé incorrecte, requête 4689 HTTP 403 avec origine web. Les deux premiers essais légitimes avaient été refusés à cause d'une erreur de configuration manuelle, corrigée. Aucun envoi de relance ou d'alerte lors de ces essais.
- Recette SQL transactionnelle hébergée : résultat rapporté 12/12 avec rollback, en complément des 46 contrôles locaux exécutés par le propriétaire. Le worker v14 actif au sens du déploiement Edge, JWT activé, correspond exactement au blob d797c550ad2350511193ba25d3d3f116303ae153 ; cela ne signifie pas que son interrupteur métier est activé. Dernier état de la file : deux jobs réussis, aucun job non terminal.
- PR 603 : main a avancé jusqu'à fcfc55a3 (quatre commits Mes communications, 205 fichiers). Seul chevauchement avec les huit fichiers de la PR : supabase/config.toml, ajouts en fin de fichier. Résolution préparée en conservant toutes les sections de main et la section du worker JWT=true ; les six autres fichiers de code et tests sont inchangés. Aucun push ni CI pour la seule préparation de cette résolution.
- Reste à valider : worker en fonctionnement, reprise réelle et idempotence Airtable dans un périmètre de test contrôlé, alertes et quota fournisseur, rapprochement historique distinct, vérification des contrôles de fusion. Garder cron inactif pendant les essais, alertes désactivées tant que le quota n'est pas confirmé. Aucun nouvel abonnement ni modification des fiches clients pour la préparation.


### 13 décembre 2026 — Recette fonctionnelle hébergée et validation propriétaire

- Requête 4694 HTTP 200 : worker activé, file vide, aucun appel Airtable ni alerte. Requête 4696 HTTP 200 : deux dossiers synthétiques sélectionnés, une reprise de statut réussie (référence fictive déjà marquée synchronisée), un refus 409 de recréer une fiche dont le lien était absent ; troisième dossier non éligible ignoré. Notification inconnue intacte, verrous libérés. Le succès simulé du lien n'est pas une preuve de création réelle ou de rapprochement du marqueur Airtable sur une nouvelle fiche.
- Requête 4699 HTTP 200 : cinquième tentative atteinte, état retry_exhausted:airtable_rejected_409 conservé, aucune sixième tentative automatique. Quota Resend gratuit constaté par capture du propriétaire : 0/100 quotidien et 0/3000 mensuel, dépassements payants désactivés dans le tableau de bord. Aucun changement de plan.
- Requête 4702 HTTP 200 : alertsSent=1, accepté par Resend ; propriétaire confirme avoir reçu le texte exact de l'alerte du dossier fictif. Requête 4704 HTTP 200 : alertsSent=0, aucune nouvelle tentative ; protection contre le double envoi vérifiée. Aucune notification client. Trois dossiers synthétiques nettoyés après contrôle des dépendances ; contrôle final : zéro dossier de recette, deux jobs réels ok, zéro job non terminal. Cron encore inactif au moment de ce contrôle.
- Main a avancé à 5b8eb99e (#608), six fichiers supplémentaires sans chevauchement avec les huit fichiers de la PR 603. Consolidation sur main actuel, conservation intégrale des autres chantiers. Les tests de code déjà acquis ne sont pas répétés ; vérifier les contrôles requis du nouveau candidat avant fusion.
- Limites : le circuit historique sans job de sync-suggestion-to-airtable conserve ses autorisations antérieures ; pas d'extension de ce chemin. Le test du lien déjà traité ne constitue pas un test de création d'une fiche réelle. Les 18 écarts historiques Airtable/Supabase demeurent documentés séparément ; aucune publication ni suppression automatique. Surveiller les résultats d'alerte incertains (pas de renvoi aveugle) et les quotas des fournisseurs.


### 13 décembre 2026 — Bilan de clôture opérationnelle

- PR #603 fusionnée : dbaaa5064bb3353b761a8b6ab78bd84d1c0ca6e5. Site Vercel production READY, déploiement dpl_6pNUGopHakGJVe7wNwAfrbsfLnDa. PWA indépendante conservée ; aucune reconstruction nécessaire pour cette correction serveur. Worker hébergé v17 vérifié identique au code fusionné, JWT actif.
- Cron 6 activé, fréquence cinq minutes. Contrôle du 13 décembre à 12 h 30 (Paris) : 115 exécutions réussies, zéro échec, zéro job non terminal. File vide : aucun appel externe nécessaire. Alerte administrative réelle et absence de double envoi vérifiées (4702, 4704), réception confirmée par le propriétaire.
- Rapprochement historique : cinq fiches récupérées dans entreprise en conservant leurs identifiants Airtable et les données de source disponibles, sans approbation ni publication (approved=false, statut_validation=terminer la saisi, statut_publication=Brouillon). Contrôle des doublons par identifiant, nom, slug, adresse et téléphones : zéro correspondance exacte avant insertion. Contrôle post-insertion : cinq brouillons, zéro fiche visible sous le rôle anon.
- Correspondances récupérées : recfQMCuKcJ3uEAYu → 7edd72ae-437d-425b-99f5-ea0e20b2a668 ; rechY8E5ayv9ANt30 → 56ca1c23-ddb3-4a85-a1c6-897471fc116e ; rect6JuqgVYMqwTl4 → dd57e587-8cb1-4ddd-814a-b1e54641dae9 ; recvJzRMgFudOAxxK → 0cec8918-8ea4-4190-ad77-7c2ffbecde0b ; recx0qYcMKvCK8MVW → 7424971c-9c13-4c9e-9b5e-853ba5a9abbc.
- Deux fiches Airtable incomplètes conservées en réserve ; onze références Supabase seules conservées (dont deux publiées, huit non publiées, une archivée). Aucun effacement de fiche réelle, aucune modification Airtable, aucun message client. Les anciennes notes Google ne constituent pas une vérification actuelle ; Place ID absent, validation éditoriale et éventuelle publication reportées au chantier annuaire. Les statuts source publiés divergent volontairement du brouillon Supabase : ne pas resynchroniser aveuglément ces cinq références. Le chemin historique sans job et les limites de la recette réelle de création restent documentés ci-dessus.
- Clôture de la récupération technique ; maintenance normale : surveiller quotas, alertes incertaines, compatibilité JWT et file de relances. Ne pas rejouer les anciennes recettes acquises. Aucun nouvel abonnement ni augmentation de budget.
