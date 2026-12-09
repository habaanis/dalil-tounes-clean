# Lot 20 — pilote exclusif TN

Candidat détaché. Aucune fusion, aucun déploiement, aucune migration, aucun ajout de droit. Les fixtures SQL précédentes restent protégées par leur nom de base jetable.

## Précontrôle réel du 8 décembre 2026
- 41/41 contrôles de compatibilité en lecture seule : colonnes, types, RLS existantes, rôles, fonctions Auth, absence de collisions de schéma, RPC et triggers. Voir preflight.sql. Ce contrôle ne remplace ni une recette sur une base structurellement identique à la production, ni les advisors après installation.
- Aux Saveurs d'Anis : vitrine publiée, pilote Mes contacts déjà actif, 2 produits approuvés éligibles, aucun contact existant, deux comptes autorisés non anonymes et non suspendus. Le propriétaire exact doit être identifié et validé par sa session authentifiée avant toute inscription individuelle; ne jamais activer les deux comptes automatiquement. Les identifiants réels ne sont pas ajoutés à ce document.
- L'hôte doit maintenant vérifier le scope strict du pilote existant et connectAvailable avant de monter ConnectedDistribution. Le contrôle serveur owner/scope/session/pilot est conservé. Cette modification du point de montage reste à compiler lors du lot d'intégration final; elle n'invalide pas les 193 tests du moteur déjà réalisés.

## Mes communications (contrat de navigation à intégrer, NON activé)
Dernier brouillon contrôlé : 393e40ae6367c5096b779d71d4a6c285f7139ec5. Ne pas modifier ce chantier parallèle ni appeler son serveur avant validation. Une fois les deux développements regroupés et validés, ajouter uniquement cette destination à destinations, dans l'hôte qui possède déjà communicationsAvailable :

```tsx
communications:communicationsAvailable&&pilotScope===accountId?()=>openProfessionalTab("communications"):undefined
````

Le contrôle d'accès de DistributionTools vérifie à nouveau la session et l'identité avant navigation. Ne transmettre ni coordonnées ni identifiants de contacts, ni brouillon ni envoi automatique. Si le module n'est pas disponible, la destination doit rester absente. Revoir l'ancre après toute fusion; ne pas écraser le composant hôte.

## Ordre du futur pilote (à autoriser séparément)
1. Identifier le propriétaire réel sur chaque marché; confirmer qu'il s'agit du compte authentifié du propriétaire, sans modifier les droits existants. Préparer une seule inscription par marché, initialement désactivée; aucune inscription d'un autre compte.
2. Rejouer l'installation structurelle sur une base jetable conforme, avec contrôles RLS/ACL/trigger et tests de non-régression des tables existantes. Établir la migration et son retour arrière après cette validation. Les fichiers fixture, checks, et scripts de création de comptes fictifs ne doivent jamais être appliqués aux bases en ligne.
3. Déployer uniquement après autorisation explicite. Laisser VITE_BUSINESS_DISTRIBUTION_PUBLIC_PILOT désactivé et garder le pilote serveur désactivé tant que le module installé n'est pas vérifié. Contrôler qu'un compte non autorisé ne voit rien.
4. Activer le compte propriétaire seulement après validation; tester les vrais produits, les tarifs B2B et le stock à l'aide d'un scénario autorisé (pas de changement commercial réel sans accord). Les transactions bilatérales, mandats et points de vente exigent un second professionnel volontaire et vérifié; ne pas inventer de relation ou de point réel.
5. Vérifier la carte OpenStreetMap sur un point public neutre, via une ouverture volontaire; pas de préchargement, pas de données confidentielles. Les tests précédents simulaient le fournisseur. En cas d'indisponibilité, garder l'adresse textuelle et le module cartographique public désactivé. Conditions: https://operations.osmfoundation.org/policies/tiles/.
6. Arrêt du pilote : désactiver son inscription serveur, retirer la publication par les procédures contrôlées si elle a été ouverte, conserver historique et réservations. Pas de suppression de données ou de tables à l'aveugle.
