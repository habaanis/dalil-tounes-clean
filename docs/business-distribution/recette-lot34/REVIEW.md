# Lot 34 — préparation de livraison fermée Tunisie

Candidat applicatif testé `c3e9e4770bdf28d4ed3ffc1faf8a80bc8194cfff`. Reprise du générateur natif `3d53f9a90cf2946ff0a328fde04879358cbfc3ef` et du lot 22, sans modifier la logique métier, les dépendances, les fichiers de migration ou les branches publiées.

## Revue avant installation

`node docs/business-distribution/recette-lot34/build-hosted-rollback.mjs --rollback-only > /tmp/distribution-tn-review.sql` génère du SQL sans connexion à une base. Ce SQL conserve le verrou de revue du projet existant (non fourni automatiquement), une seule transaction et finit obligatoirement par ROLLBACK. Ne pas appliquer ce fichier comme une migration. Le projet exact doit être vérifié indépendamment ; le verrou de revue n'est pas une authentification. Le contrôle transactionnel en environnement hébergé n'est pas autorisé par la recette V7.

Vérifications ajoutées : 19 tables privées, 15 déclarations RPC publiques, seul accès/lecture/commande du premier pilote et projection publique vide peuvent être exécutés par authenticated ; seul outlet_public par anon ; aucun EXECUTE pour PUBLIC/service_role, aucune permission table aux rôles API ; wrappers publics invoker, search_path explicite vide, RLS sur toutes les tables privées ; toutes les tables nouvelles vides sauf le verrou fermé. Aucune inscription et aucune publication. Comparaison des métadonnées des cinq tables sources avant/après (colonnes, politiques, droits, triggers personnalisés, contraintes et index), sans lecture de lignes métier. Les contrôles sont destinés à la revue rollback ; aucune exécution PostgreSQL réalisée ici.

16/16 vérifications de génération structurelle réussies dans l'environnement de préparation à partir des sources exactes, 106183 caractères SQL générés, aucun COMMIT, aucune fixture réseau, aucun DML source. Ne pas les comptabiliser comme tests serveur supplémentaires. Aucun nouvel abonnement ni CI.

## Suite

- Revue transactionnelle hébergée avec annulation seulement, après autorisation explicite, puis contrôle de l'absence de schéma/RPC. Ne pas substituer une application persistante à cette revue.
- Le lint global historique est toujours non valide ; ne pas contourner les règles obligatoires. Traiter le périmètre et les conflits avec PR #592/#600 avant intégration. Vérifier la version réellement servie et les variables Vercel ; ne pas modifier la PWA nationale. Revue du SQL définitif distincte, migration fermée après accord et après contrôles de sécurité.
- Ouverture catalogue/stock uniquement après identification du propriétaire par session confirmée et accord distinct. Les modules avancés restent fermés jusqu'à source réelle de maintenance et revue de production distincte. Ne pas installer les fixtures du lot 31.
- Alertes Supabase existantes et lint global restent à arbitrer ; aucune modification d'un autre chantier. Changelog fournisseur non accessible durant la préparation, aucune nouvelle fonctionnalité Supabase introduite.

Statut : recette locale acquise, revue fermée prête à être exécutée après accord. Aucune modification hébergée.


## Revue hébergée exécutée et annulée — 9 décembre 2026

Autorisation explicite du propriétaire : revue transactionnelle avec ROLLBACK uniquement. Candidat de préparation `b3ce15333c4aae8e8c5e4fa0dc0f370ee7925402`, candidat applicatif local `c3e9e4770bdf28d4ed3ffc1faf8a80bc8194cfff` inchangé. Projet exact vérifié via le compte Supabase Dalil Tounes, PostgreSQL 17.4, projet actif et sain. Profil pilote publié et pilote Mes contacts existant : 1/1 chacun, sans retourner d'identifiants individuels. Avant revue : schéma Distribution absent, 0 RPC.

Une ambiguïté d'alias du vérificateur de comptage pg_proc (alias f et variable PL/pgSQL f) a été corrigée en proc_row dans le SQL effectivement exécuté. Le générateur rollback est aligné sur cette correction, aucune fonction métier ou ACL changée. 61 routines inventoriées avec search_path vide explicite, 19 tables privées et 15 déclarations RPC publiques. Le verrou de revue a été fourni localement dans la transaction après confirmation du projet. Aucune inscription de pilote, aucun changement des tables métier, aucune ouverture commerciale.

Exécution en une transaction via execute_sql, fin ROLLBACK, suivie d'un SELECT de confirmation. Résultat renvoyé : `{"result":"ROLLBACK COMPLETE","schema_absent":true,"rpc_count":0}`. Contrôle indépendant via une seconde requête : `{"database":"postgres","schema_absent":true,"rpc_count":0,"existing_source_tables":5}`. Les assertions de la transaction contrôlaient notamment les ACL/RLS, les tables vides, le verrou fermé, la projection publique vide et l'égalité des métadonnées des cinq tables sources. Aucune donnée ni structure Distribution conservée ; aucune migration enregistrée. Les données métier n'ont pas fait l'objet d'un nouveau test sur lignes réelles. Advisors après annulation : 9 constats, 1 INFO, 6 WARN, 2 ERROR, mêmes catégories qu'avant et aucun Distribution. Les problèmes historiques restent à traiter dans leur périmètre.

## Candidat de livraison définitive, non exécuté

Le nouveau générateur `build-hosted-closed-delivery.mjs --closed-delivery-review` reprend exactement le SQL de la revue validée, hors message final et remplacement de ROLLBACK par COMMIT. 12/12 contrôles structurels de cette équivalence réussis. Aucun verrou fourni automatiquement, aucun SQL lancé ni migration ajoutée. Il est strictement réservé à la future installation fermée autorisée. Ne pas l'utiliser comme une migration automatique : vérifier de nouveau projet, branche, permissions, état initial et sources, préparer la migration formelle conformément aux outils Supabase et aux contrôles obligatoires. La revue rollback ne vaut pas autorisation de COMMIT. L'index changelog fournisseur a de nouveau été inaccessible ; aucune nouvelle fonctionnalité fournisseur introduite.

Statut : revue hébergée avec annulation **validée**. La livraison persistante reste à autoriser distinctement, sans ouverture du compte pilote. Lint global historique toujours non validé, SEO/intégration hôte et PR concurrentes à contrôler avant fusion/déploiement. Aucun budget supplémentaire.


## Installation définitive du socle fermé — 9 décembre 2026

Autorisation explicite du propriétaire reçue après la revue rollback réussie : installation définitive du socle fermé uniquement, sans activation du pilote, sans fusion ni déploiement applicatif.

Candidat de livraison `47a251e36bf47759a606c478f0011c3ee958e25a`, candidat applicatif de recette V7 `c3e9e4770bdf28d4ed3ffc1faf8a80bc8194cfff` inchangé. Le compte Supabase Dalil Tounes et le projet ciblé par le générateur TN ont été confirmés. PostgreSQL 17.4, projet ACTIVE_HEALTHY. Avant installation : schéma Distribution absent, 0 RPC, 5 tables sources présentes, 158 migrations dont aucune Distribution. 13/13 contrôles préalables structurels réussis. SQL généré (106195 caractères avant ajout du verrou local) identique à la revue annulée, sauf message final et COMMIT. Les dix blobs sources exacts ont été vérifiés avant exécution. Générateur de livraison blob `ff038da7d92a7a55277901dfb20a4287a12e9ecf`, générateur rollback `15fc636f6b397ca2f1c24456191e0910cea89726`. Aucun SQL avancé de fixture, aucune modification du moteur ou des droits par rapport au candidat vérifié. Le verrou de revue a été ajouté dans la transaction après confirmation du projet et de l'autorisation.

Migration appliquée via le mécanisme de migration Supabase : **`20261209181217_dalil_distribution_closed_foundation_lot34`**, réponse success=true. Historique indépendant : 159 migrations, exactement une Distribution, nom et version vérifiés. Ne pas rejouer ce SQL sur cette base ; le générateur documente la provenance et ne constitue pas une migration automatique à réappliquer.

Contrôle indépendant après COMMIT :
- 19 tables privées, toutes RLS activée, 0 table avec ACL excessive ;
- 61 routines dont 15 déclarations RPC publiques, 0 routine avec ACL/search_path invalides ou wrapper public definer ; permissions d'exécution limitées au contrat du premier pilote ; aucun accès direct aux tables accordé aux rôles API ;
- une seule ligne release_gate : mode closed, public_enabled=false, scope_id et owner_id NULL ;
- les 18 autres tables privées sont vides, y compris pilots, offres, inventaire, liens, commandes, dépôts, mandats, apports, points de vente et journaux ;
- 5 tables sources présentes, 0 trigger Distribution personnalisé sur les tables publiques existantes ; les assertions transactionnelles ont vérifié l'égalité de leurs métadonnées avant/après, aucune écriture métier source effectuée ;
- projection publique [].

Advisors sécurité : neuf catégories avant et après (1 INFO, 6 WARN, 2 ERROR). Aucun WARN/ERROR concernant Distribution après installation. L'INFO rls_enabled_no_policy inclut désormais les 19 tables privées Distribution : configuration volontairement fermée, RLS sans policy et aucun accès direct des rôles API. Ne pas créer de policy permissive pour faire disparaître ce constat. Les autres alertes restent à traiter dans leur périmètre ; leur détail n'a pas été corrigé ici. L'index changelog du fournisseur reste inaccessible ; aucune nouvelle fonctionnalité fournisseur introduite.

**Statut : socle TN installé et contrôlé, entièrement fermé.** Pas de pilote inscrit ni d'ouverture réelle. Ni main, ni PWA nationale, ni déploiement applicatif touchés. Pas de nouvelle CI volontaire, de dépense supplémentaire, ni d'intervention sur les chantiers Facturation/Mes communications. Prochaines étapes : intégration hôte avec préservation des PR concurrentes, traitement ou arbitrage explicite du lint global historique (non valide) et des contrôles SEO/déploiement requis, livraison applicative fermée après validation. Les 206 contrôles de recette restent acquis pour les sources inchangées. Ouverture du seul propriétaire Aux Saveurs d'Anis limitée à catalogue/stock après vérification de session et autorisation distincte. Modules avancés : maintenance réelle et revue de production distincte avant installation/ouverture ; fixtures interdites en production.
