# Préparation inactive — garde individuelle du pilote ASA

13 décembre 2026. **Brouillon de recette, non applicable en production.** Ne pas exécuter ce SQL sur une base hébergée. Aucun déploiement, aucun nouveau fournisseur, aucun changement des accès aux autres modules.

## Constat
- Base Git fcfc55a (#607), candidat finitions 23f697a, aucun PR communications ouvert au contrôle.
- Contrôles hébergés en lecture seule : Connect ASA actif, deux comptes autorisés par professional_profile_access, contact de test et adresse autorisée concordants, zéro ligne pilote communications, zéro rappel planifié actif. RLS de la table pilote active ; anon et authenticated sans écriture.
- Les six RPC e-mail et les six RPC de rappels vérifiés sont SECURITY INVOKER, non exécutables par anon/authenticated, accessibles au rôle service_role selon les droits existants.
- campaign_eligible vérifie le rattachement et les deux pilotes ; pilot_session_active vérifie en plus la session. Les politiques de brouillons et opportunités consultent la table pilote sous RLS. Les politiques de destinataires et historique consultent les brouillons. Le worker vérifie reminder_device_allowed et reminder_due_count avant réservation et livraison ; ces fonctions dépendent de campaign_eligible. Conserver les protections et l'indépendance du retrait de consentement.

## Proposition à tester sur fixture uniquement
Ajouter une identité de pilote distincte des droits professionnels existants ; politique SELECT restrictive sur la table pilote, en plus de la politique actuelle ; aucun droit supplémentaire ; garder la fonction SECURITY INVOKER et ses ACL. Le verrou absolu communications_release_hold demeure intact. Aucune valeur d'identité réelle, aucune ligne créée, aucune activation.

```sql
alter table public.dalil_communications_pilots add column pilot_owner_id uuid;
alter table public.dalil_communications_pilots add constraint communications_asa_scope_owner_guard check (not enabled or (scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and pilot_owner_id is not null));
create policy communications_pilot_owner_guard on public.dalil_communications_pilots as restrictive for select to authenticated using (scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and pilot_owner_id=(select auth.uid()));
create or replace function dalil_communications_internal.campaign_eligible(p_owner uuid,p_scope text) returns boolean language sql stable security invoker set search_path='' as $f$
 select exists(select 1 from public.professional_profile_access a where a.user_id=p_owner and a.entreprise_id=p_scope)
 and exists(select 1 from public.dalil_business_connect_pilots p where p.scope_id=p_scope and p.enabled)
 and exists(select 1 from public.dalil_communications_pilots p where p.scope_id=p_scope and p.scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and p.enabled and p.pilot_owner_id=p_owner);
$f$;
```

## Recette
Script recette_pilote_asa_garde.sh, SHA-256 3dc7d8ecc3316da313476778e0aef2c1d7023079992e7f6d30b00072f794a90a. Syntaxe Bash vérifiée. 30 assertions préparées, **pas encore exécutées** : PostgreSQL 17.12 déjà présent sur le Mac du propriétaire, Docker jetable --network none --pull=never, rôles et données fictives, aucune connexion hébergée, annulation de la transaction et suppression du conteneur. Le retrait temporaire du verrou pour tester un scénario d'ouverture concerne uniquement la fixture ; rétablissement du verrou et contrôle de fermeture dans cette même fixture. Ce test ciblé ne rejoue pas les neuf migrations réelles ni GoTrue, REST, Storage ou les transports ; ne pas présenter cette preuve comme une recette complète.

## Suite conditionnelle
1. Obtenir la preuve de la recette locale, vérifier le schéma complet et les régressions concernées avant de générer une migration versionnée via la CLI Supabase. Vérifier les advisors et les privilèges ; ne pas appliquer un brouillon comme migration.
2. Identifier explicitement le compte propriétaire du test, parmi les comptes ASA autorisés, par authentification et contrôle serveur. Ne pas déduire son identité de l'adresse du destinataire de test ; aucune collecte de mot de passe, jeton ou secret.
3. Préparer une livraison Edge bornée au pilote, avec les finitions CSS, contrôle exact de la ressource empaquetée et preuve de fermeture par défaut. Ne pas ouvrir les campagnes ni le transport commercial. Les deux verrous hébergés et fournisseur demeurent fermés à ce stade. Publication et activation après validations et autorisation appropriées.
4. Recette réelle avec confirmation et retrait effectués explicitement par le propriétaire, puis rappel privé opt-in et nettoyage ciblé. Garder la preuve du retrait ; ne pas supprimer un historique réel. Regrouper avec les finitions déjà préparées, sans compilation manuelle répétitive.


## Résultat de la recette — 13 décembre 2026
Le propriétaire a exécuté le script : « RECETTE GARDE ASA : controle cible PostgreSQL termine sans erreur. Fixture synthetique uniquement. Aucun reseau, aucun appel heberge, aucun envoi, aucun deploiement. » Le fichier de recette a été relu, SHA256 3dc7d8ecc3316da313476778e0aef2c1d7023079992e7f6d30b00072f794a90a, exactement 30 appels d'assertion avec ON_ERROR_STOP=1. Les quatre DDL testés sont extraits sans modification dans pilot_owner_guard_inactive.sql (fichier de revue, pas une migration versionnée). La réussite est celle d'une fixture ciblée ; pas de nouveau test du schéma complet, de l'Auth hébergée ou des transports.
- Contrôle actuel : zéro ligne pilote, zéro cron actif, zéro invitation/challenge, RLS intacte, aucun droit d'écriture authentifié ni accès anonyme ; verrou CHECK ((NOT enabled)) validé. Fonction campaign_eligible invoker, search_path fixé, exécution service_role seulement parmi les trois rôles contrôlés. Aucun changement de production.
- Version Edge relevée V23, contre V21 au relevé précédent : 22/22 fichiers identiques au dépôt, deux verrous vrais. Candidat embarque maintenant le CSS exact validé (blob source 8730756), JS identique à la ressource source 25a514d ; seul l'export CSS du bundle change. Pas de modification d'index.ts ni du moteur.
- Advisors : absence de politique sur des tables internes RLS volontairement privées (INFO) ; avertissement search_path sur run_hosted_reminders_direct, procédure invoker (prokind p), COMMIT et deux appels pg_catalog.set_config('search_path','',true) vérifiés, noms qualifiés dans le SQL d'origine. Ne pas ajouter de clause SET qui empêcherait le contrôle transactionnel de la procédure. Aucune activation du cron.
- Publication proposée : installer la garde inactive par migration versionnée après contrôle final et accord ; publier les finitions site/Edge en mode preuve sans ouverture. Vérifier les verrous et les réponses HTTP après chaque opération, conserver preuve et retour arrière. La sélection du compte propriétaire et une ouverture strictement limitée à ce compte et au contact autorisé restent distinctes. Pas de sélection implicite à partir de l'adresse de test destinataire.
