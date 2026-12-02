# Business Connect — carnet de contacts V1

Date : 2 décembre 2026. Branche cible : `main`. Branche de prévisualisation : `preview/business-connect-site-20261202`.

## Décision
Développement commun Dalil Tounes / Lienora France, extension World ultérieure. Conserver les QR, les vitrines et les comptes professionnels existants. Tarifs 39 DT / 59 € à étudier, pas d'activation commerciale.

## Lot 1 — interface de démonstration
- `src/pages/BusinessConnectPreview.tsx` : ajout, modification, suppression confirmée, classement, recherche, notes, date de relance, avertissement doublon, export CSV (échappement des cellules et neutralisation des formules), FR/EN/AR et RTL.
- Route isolée `/preview/business-connect`. Données fictives en mémoire uniquement, aucune persistance, aucune collecte réseau ou base, aucun accès au compte professionnel réel. Ne pas saisir de données personnelles réelles.
- Le QR est décrit comme un prochain lot : aucun échange réellement envoyé. Aucun paiement, droit commercial ou historique de commande simulé comme réel.

## Contrôles
À effectuer : typecheck, lint, build, contrôle navigateur mobile/desktop, RTL, champs invalides, avertissement doublon, modification, suppression, recherche, CSV. Aucun test de production ou déploiement confirmé à la création de ce document. Ne pas fusionner avant recette et validation du propriétaire.

## Prochain lot
Réutiliser les autorisations du compte professionnel par établissement et isoler les bases par marque. Définir un carnet privé durable, export/suppression, durée de conservation et autorisation d'accès serveur. Établir le parcours d'échange volontaire depuis le QR existant, confirmation et protection anti-abus, puis associer les commandes par identifiant stable sans fusion automatique des personnes. Les anciennes PR restent en réserve : notamment Dalil #111 (ajout aux contacts), Lienora #220 (gestion pro), Dalil #353 (fidélité), et les documents de suivi du 2 décembre. Aucune ancienne PR à fusionner automatiquement.

## 2 décembre 2026 — correction accès direct et lot échange QR (simulation)

- Signalement propriétaire : deux liens Dalil renvoyaient une page introuvable. Cause : route React présente, mais réécriture Vercel absente. Correction ciblée dans vercel.json sur les deux branches Dalil, en-tête noindex/no-store. Aucun changement de routage public existant.
- Composant partagé enrichi, commit 992ea739cddec27e99acd3cb14c2fc1758d3a8bc : formulaire visiteur fictif, accord explicite non publicitaire, demandes entrantes en mémoire, examiner puis enregistrer ou refuser, vérification des doublons conservée. Aucun scan, envoi réseau, stockage réel, intégration QR ni droit serveur activé.
- Correction Vercel bf0de2abd9b70d8ddbf7aebbe2e4b8bb14e8c99d. Preview du code READY, réponse HTTP 200 : https://dalil-tounes-clean-luzjzbexs-haba-anis-projects.vercel.app/preview/business-connect.
- La réponse HTTP ne valide pas le rendu React ni les interactions. Recette navigateur/mobile et validation propriétaire à faire. PR existantes #522, #523, #279 ; aucune nouvelle PR ni fusion. Prochain lot : stockage durable privé, droits serveur par établissement/profil, tests d'isolation, transmission réelle et confirmation via QR existant.

## 2 décembre 2026 — import/export de contacts
- Import CSV UTF-8 (virgule, point-virgule, tabulation), en-têtes FR/EN/AR et correspondance manuelle des colonnes. Limite de 2 Mo, 5 000 lignes et 100 colonnes. Prénom/nom, société, téléphone, e-mail, catégorie, note et date de relance. Aperçu paginé, sélection, validation des lignes et dédoublonnage par téléphone/e-mail contre le carnet et le fichier. Aucun écrasement automatique ; aucun envoi réseau.
- Export vCard 3.0 (.vcf) pour le répertoire du téléphone : coordonnées seulement, sans notes privées ni date de relance ; échappement et repliement UTF-8. Export CSV existant conservé.
- 16 contrôles unitaires des fonctions de transfert exécutés et réussis dans l'environnement de travail. Script reproductible : `node scripts/test-business-connect-transfer.mjs`. Build complet et recette dans le navigateur à vérifier. Import/export uniquement dans la démonstration temporaire ; aucune donnée réelle, base ou production modifiée. Les formats non UTF-8, les colonnes non mappées et les coordonnées multiples nécessitent une préparation ou une sélection manuelle ; pas de rapprochement automatique des formats nationaux/internationaux.

## 2 décembre 2026 — carnet privé, lot stockage (préparation)
- Les bases actives ont été contrôlées uniquement en lecture : entreprise.id texte, professional_profile_access ; les droits existants sont limités à l'utilisateur authentifié. Aucun environnement Supabase de test distinct disponible.
- Interface existante réutilisée en mode privé. Composant BusinessConnectAccount intégré au tableau de bord, activable uniquement avec VITE_BUSINESS_CONNECT_PILOT=true et une autorisation serveur de l'établissement. Les données de démonstration et la simulation QR restent séparées. Lecture paginée, création, modification, suppression et import atomique sans upsert. Pas de stockage local du carnet. Les opérations non confirmées ne sont pas présentées comme réussies.
- Schéma SQL candidat dans docs/business-connect/schema-candidate.sql : **non appliqué, pas encore une migration**. Politiques RLS distinctes pour lecture, création, modification, suppression ; accès limité aux membres vérifiés de l'établissement et à un pilote attribué côté serveur. Les pilotes suspendus restent consultables/exportables/supprimables, sans création ni modification. Index uniques téléphone/e-mail par établissement, droits de colonnes (pas de transfert de contact entre établissements). Aucun compte activé, aucun tarif changé.
- Validation restante : créer/utiliser une base isolée autorisée, générer la migration avec Supabase CLI, tester accès anonymes et entre établissements, retrait des droits, suspension, import et concurrence, recettes multi-appareils et contrôles de protection des données. Vérifier les règles de maintenance et droits acquis avant activation commerciale. Aucun changement de production. QR réel, historique de commandes et activation pilote à poursuivre après les tests.

Tests : scripts/test-business-connect-rls.sql et workflow Business Connect isolated security checks ajoutés. Base PostgreSQL 17 éphémère, identités fictives, aucune connexion de production. Vérifie lecture/écriture anonyme, isolation, refus d'autoactivation et de transfert, doublons, import atomique, suspension et retrait des droits. Le résultat CI reste à vérifier. Le schéma candidat empêche la suppression du pilote tant que des contacts existent (éviter la perte accidentelle ; prévoir export/suppression explicites avant retrait définitif d'un établissement).
