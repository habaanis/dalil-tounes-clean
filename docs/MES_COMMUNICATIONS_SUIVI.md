# Mes communications et assistant commercial — suivi commun
5 décembre 2026 — concept validé par le propriétaire ; développement en prévisualisation isolée.
Marché : Tunisie. Branche de travail : `feat/business-communications-preview-20261205`. Base contrôlée : `main`, `6695b7a52aa69c502839b6d8d4b622f49158535d`.
Compte professionnel de la mini-appli ; ne pas ajouter d'agenda ni de module dans l'application nationale sans décision.
Aucune fusion ou mise en production autorisée à ce stade. Aucun envoi réel, aucun nouveau fournisseur, aucun changement de tarif ni dépense supplémentaire.

## Périmètre et décisions validées
- Réunir la prospection, les communications, la fidélisation et les relances dans le compte professionnel. Destinataires libres de consulter les contenus publics sans application ni compte obligatoire.
- Réutiliser QR Business, Mes contacts (Business Connect), Boutique, Business Services, Agenda, devis/commandes et moteur de notifications. Aucun deuxième carnet. Ne pas dupliquer les outils multimarques ni les opportunités commerciales.
- Premier lot : préparer des messages WhatsApp/e-mail individuels, avec confirmation manuelle et modèles, partage de contenus existants, prévisualisation, brouillons, historique honnête. Les rappels programmés sont des actions du professionnel, pas des envois automatiques.
- Évolutions : segmentation clients/prospects/partenaires/fournisseurs et groupes par marque/intérêt, préférences par canal et langue, pipeline commercial, suivi de plusieurs opportunités, assistant quotidien et rappels, liens courts propriétaires et QR, statistiques vérifiables, abonnement push volontaire, envois groupés officiels, programmation, SMS payants sur autorisation seulement, crédits et quotas, collaborateurs et administration.
- Assistant : calculer en priorité les dates de relance déjà enregistrées, distinguer échéances et retards ; ajouter ensuite devis et rendez-vous réellement rattachés au contact. Ne pas inventer une relation ou un rendez-vous. Aucune suggestion ne constitue une autorisation d'envoyer.
- Marchés : TN FR/AR, WhatsApp prioritaire ; FR FR/EN, e-mail/WhatsApp ; World EN/AR, étude juridique et adaptation future ; fuseaux Africa/Tunis, Europe/Paris, Asia/Dubai. Code commun, données et clés séparées, aucun partage inter-marque.
- Protection : autorisation serveur par professionnel, preuve spécifique par canal, refus/désabonnement prioritaire, aucune inférence marketing depuis QR, import ou coordonnées. Prospection B2B selon conditions légales à examiner ; règle conservatrice du lot 1 : autorisation explicite. Suivi d'une demande distinct, individuel et lié à une demande vérifiée. Push commerciaux distincts des notifications de commande/agenda. Pas de SMS activé ni envoi automatique.
- Modèle économique : manuel sans nouvelle API ; avancer avec ressources actuelles si disponibles ; étudier options, quotas, crédits et coûts réels par marché ; ne modifier aucun tarif. Pas de nouveau projet Supabase ni migration dans ce lot.
- Pilote exclusif Aux Saveurs d'Anis après validation de la prévisualisation, puis second pilote métier commercial. Recette des droits, confidentialité, régression, appareils, et consentement avant activation.

## Audit ciblé du 5 décembre
- AGENTS.md relu sur chaque branche cible. Aucun doublon de PR « Mes communications » retrouvé avant création. Dalil : branche de travail initialement 15 commits derrière main, 0 commit propre, avance non forcée au SHA actuel (préserve Agenda et notices). France : branche à la même base.
- `src/lib/businessConnectStore.mjs` commun, blob 56a784afd552f3a1b8ade8ec80c82f4b976b28bd. Charge les contacts sous identité vérifiée et périmètre, relances `followUp`, pas de préférences marketing. Les demandes QR ne sont pas un consentement publicitaire. Les documents `docs/business-connect-v1.md` et `docs/business-agenda-v1.md` restent les références.
- `src/components/boutique/BoutiquePushFollow.tsx` comporte déjà abonnement/désabonnement et vérification serveur ; Dalil distingue aussi promotion. Ne pas assimiler abonnés boutique ou agenda à permission pour toutes campagnes. Audit complet du transport, version déployée et protections serveur à faire avant envoi.
- Agenda : les journaux confirment les tests professionnels et le parcours invitation privée, mais l'ouverture client réelle reste conditionnée à ses propres validations. Ne pas réactiver les anciens tests ou contourner ces conditions.

## Lot 1 — réalisé sur les branches, non fusionné
- `docs/business-communications/apercu.html` : prévisualisation autonome FR, 3 métiers, deux styles de démonstration ; hors dossier public/build. Données fictives en mémoire, CSP interdisant réseau et soumission, aucune requête ni service payant. Première recette locale de la conversation : 30/30 annoncés, à reproduire sur le fichier commité. Pas de preview hébergée encore vérifiée.
- `src/lib/businessCommunications.mjs` : règles pures de sélection, refus, preuve marketing, demande individuelle, dédoublonnage des destinataires, canaux désactivés (SMS toujours bloqué), tri des relances, fuseaux marchés et statut préparé/brouillon/rappel manuel. Aucun transport. Ne pas traiter des données non vérifiées comme fiables : les paramètres scope, preuves et demandes devront être construits côté serveur à partir de la session et des données autorisées, et contrôlés de nouveau avant chaque envoi. Limites de 50 par défaut, 100 maximum dans le code candidat, non définitives.
- `src/lib/businessCommunicationsContacts.mjs` : adaptateur lecture seule candidat vers `createBusinessConnectStore`, réutilise authentification et périmètre existants, expose uniquement champs minimaux (pas de téléphone, email, note ni demandes entrantes), calcule les relances de Mes contacts, n'infère jamais un consentement. Pas encore importé dans l'interface pro. Les tests isolés ne prouvent pas les droits de la base réelle.
- `scripts/test-business-communications.mjs`, `scripts/test-business-communications-contacts.mjs` : 37 + 20 assertions exécutées dans un moteur JavaScript isolé sur le contenu exact des fichiers récupérés des deux dépôts, adaptateur d'assertions et client simulé ; les blobs sont identiques. Node réel, CI, typecheck/lint/build, tests navigateur du commit et tests de production restent non vérifiés. Ne pas qualifier de fonctionnalité live.
- `AGENTS.md` : ajout de la règle de suivi en 3 rubriques sur les branches de travail, à conserver après validation.
- Prochain lot : connecter la maquette à la logique partagée en simulation ; traductions FR/AR/EN et RTL ; tests Node et navigateur reproductibles ; définir le contrat de lecture du carnet et le stockage privé des seules métadonnées de communication/rappels, sans créer de nouveau carnet ni modifier la base avant accord. Identifier la source canonique des devis/rendez-vous liés au contact. Vérifier la prévisualisation en ligne, puis préparer le pilote.

## Avancement des 37 jalons
[x] terminé et validé pour le jalon concerné ; [~] entamé ou préparé, non finalisé ; [ ] à réaliser. Pour un jalon fonctionnel, maquette ou test isolé ne vaut pas validation réelle.
1. [x] Validation du concept général
2. [x] Lecture des fichiers AGENTS.md
3. [x] Audit préliminaire de l'existant
4. [x] Validation des premières maquettes conceptuelles
5. [x] Enregistrement dans les documents principaux
6. [~] Audit technique complet
7. [~] Architecture commune aux marques
8. [~] Rubrique Mes communications
9. [~] Création des communications
10. [~] Raccordement à Mes contacts
11. [~] Communications WhatsApp
12. [~] Communications e-mail
13. [~] Notifications push commerciales
14. [~] Étude des SMS
15. [~] Groupes de destinataires
16. [~] Modèles de messages
17. [~] Partage des produits et catalogues
18. [~] Raccordement à Business Services
19. [~] Raccordement à Mon agenda
20. [~] Assistant commercial quotidien
21. [ ] Suivi de la relation commerciale
22. [ ] Programmation des communications
23. [~] Historique par contact
24. [ ] Liens courts et QR commerciaux
25. [ ] Statistiques et résultats
26. [ ] Gestion multimarque
27. [ ] Gestion des équipes commerciales
28. [~] Sécurité et confidentialité
29. [~] Consentements et désabonnements
30. [~] Prévention des abus
31. [ ] Modèle économique définitif
32. [ ] Gestion administrative du module
33. [ ] Pilote Aux Saveurs d'Anis — Dalil Tounes
34. [ ] Pilote Aux Saveurs d'Anis — Lienora France
35. [~] Tests Android, iPhone et ordinateur
36. [~] Adaptation Lienora World
37. [ ] Validation finale et déploiement

## Suivi obligatoire
Ce que je dois faire : continuer les lots isolés, tests, documentation, puis demander l'autorisation avant toute fusion/production.
Ce que tu dois faire : rien pour le moment ; validation de la preview lorsqu'elle sera testable.
Avancement des fonctionnalités : conserver les 37 lignes, actualiser les états et ne jamais confondre code, recette, fusion, déploiement et validation.

## Mise à jour du suivi — 5 décembre 2026
- PR brouillon #592 ouverte : https://github.com/habaanis/dalil-tounes-clean/pull/592. Comparaison avant ouverture : 7 fichiers ciblés, aucune modification de route publique ni de fichier de base de données. Les deux documents maîtres de la bibliothèque ChatGPT ont été actualisés dans leurs dossiers respectifs en ajoutant une section, sans supprimer leur historique. La version concurrente du document Dalil a été préservée. Aucun workflow pull_request retourné pour le SHA d'ouverture au premier contrôle ; ne pas assimiler les 57 assertions isolées à une CI réussie. Prochain lot : tests Node/navigateur, traduction et intégration de la maquette. Aucune fusion ni activation.

## Lot 2 — 5 décembre 2026 : moteur commun raccordé à l'aperçu
- PR #592 conservée en brouillon. Base de production avancée en parallèle : comparaison à la clôture, 13 commits de retard et 15 propres à la branche, 11 fichiers ciblés. Ne pas forcer de ref ni fusionner. La recette PR utilise la fusion de test GitHub ; vérifier de nouveau la base et la version réellement déployée avant toute activation.
- Maquette V2 `docs/business-communications/apercu.html` : bloc embarqué généré depuis les règles existantes et `src/lib/businessCommunicationsDemo.mjs`, dont l'identité exacte est contrôlée par le test. Même blob 42ad3034085f9f4ff511dac8faa07ea52667b383 dans les deux dépôts ; mêmes scripts et logique. Traductions FR/EN/AR, sens RTL, conservation du texte personnalisé lors d'un changement de langue. Noms propres fictifs inchangés. Relances échues et du jour calculées par le moteur ; rendez-vous/devis du scénario restent des données fictives.
- Préparation individuelle WhatsApp/e-mail (texte seulement, aucun lancement d'application), partage illustratif de catalogue/produit/prestation/vitrine/invitation, brouillon et rappel manuel. Aucun vrai lien, aucune programmation d'envoi. Désabonnement simulé par canal et périmètre, refus immédiat, prévisualisation obsolète effacée. Suivi d'une demande : sélection individuelle, référence fictive correspondante, confirmation explicite ; confirmation annulée lors de la modification du canal, du texte, du destinataire ou du contenu. Historique filtrable par contact. Push fictif uniquement ; SMS bloqué. Pas de persistance ni d'accès réel.
- Recette : `scripts/test-business-communications-demo.mjs` (23 assertions) et `scripts/test-business-communications-browser.mjs` (30 contrôles navigateur/statiques) ajoutés. Workflow dédié `.github/workflows/business-communications-isolated.yml`, sur PR, droits lecture seule, exécute Node 22 et Chromium sur boucle locale avec Playwright installé temporairement. Ne requiert pas de secrets, données réelles ou fournisseur payant.
- Premier essai navigateur : erreur du script de navigation, sélection du métier depuis l'onglet Historique où le champ est masqué. Correction du script uniquement : retour à Ma journée avant le changement de métier. Ne pas contourner les contrôles de visibilité.
- **Recette confirmée** sur commit fonctionnel `b3a1fabe6bb4b722f4db1b4458325009fe2e2395`, [GitHub Actions 47546403362](https://github.com/habaanis/dalil-tounes-clean/actions/runs/47546403362) : job success, 37 assertions moteur + 20 adaptateur contacts + 23 parcours fictifs = 80 assertions Node ; 30 contrôles navigateur/statiques réussis. Vérification FR/EN/AR, RTL, 320/390/1280 px, refus, séparation des marques, brouillon, relance, historique, zéro erreur JS, zéro requête externe, zéro popup. Ce résultat valide le lot isolé, non les droits serveur en production ni les téléphones physiques. Les scripts ne lancent ni typecheck, ni lint, ni build complet de l'application.
- Documents maîtres Dalil et Lienora actualisés, sans supprimer l'historique. Jalons définitivement achevés : 1 à 5. Les 37 jalons restent identiques. Les fonctions simulées restent entamées (non cochées). Pas de création de nouveau carnet, table, compte réel, fournisseur ou hébergement. Aucun tarif modifié ; aucune fusion, aucun envoi réel.
- Prochain lot : prévisualisation hébergée protégée sans frais additionnels si possible, raccordement UI au carnet privé vérifié, modèle de consentement et historique serveur à autoriser, partage des véritables contenus publiés et invitations sécurisées, test du pilote. Ne pas activer la prospection sans validation juridique et contrôle serveur par canal.

## Lot 3 — 5 décembre 2026 : intégration privée en lecture seule
- PR #592 maintenue en brouillon. Base évoluée en parallèle (121 commits de retard au relevé). Les ancres exactes du tableau de bord ont été comparées à la base actuelle avant modification ; seules les insertions prévues ont été effectuées. Aucun remplacement du tableau de bord par une ancienne version, aucune réécriture forcée. Contrôler la fusion de test et la base finale avant toute livraison.
- `src/components/business-communications/BusinessCommunicationsAccount.tsx` et CSS : composant React commun FR/EN/AR/RTL, compact, lecture seule. Utilise `loadCommunicationsContactContext` existant et le contrat typé `src/lib/businessCommunicationsContacts.d.mts`. Compte et établissement vérifiés via le pilote Business Connect ; requêtes authentifiées existantes, aucun nouveau carnet ni migration. Le composant affiche les noms, entreprises et dates des relances échues, jusqu'à 100 lignes, jamais les numéros, emails, notes ou demandes entrantes. Aucune permission marketing inférée. État réinitialisé lors d'un changement d'identité/périmètre ; refus, absence d'accès, pause et erreur masquent les données ; retour à Mes contacts, actualisation. Aucun envoi, lien actif, édition, stockage nouveau ni accès à la production réalisé pour ce lot.
- Rubrique séparée : Dalil `CompanyDashboard.tsx` dans la mini-appli pro app.dalil-tounes.com seulement, compte lié au pilote et statistiques disponibles, jamais application nationale. Lienora `ClientSpacePage.tsx` : domaine France validé, hors démo/World, accès chargé, maintenance non bloquée, profil pilote vérifié. Drapeau build `VITE_BUSINESS_COMMUNICATIONS_PILOT === 'true'`, faux par défaut ; pas activé dans aucun environnement réel. La vérification d'accès existante côté serveur reste indispensable.
- Recette React sur Vite/Chromium, comptes et contacts fictifs, vrai composant et vrai adaptateur avec client simulé ; scripts `test-business-communications-account-browser.mjs`, workflow commun complété (Node, TypeScript isolé, Chromium). Pas de requête externe ni d'écriture. Commit de recette fonctionnel `8002af4081e036875530147e44d35e0d3dbe98fd`, [exécution 47548550942](https://github.com/habaanis/dalil-tounes-clean/actions/runs/47548550942). Recette dédiée SUCCESS : 110 contrôles antérieurs et 13 nouveaux contrôles Chromium sur le composant professionnel (123 au total), TypeScript isolé réussi. App legal links isolated checks #47548551036 réussi, incluant la compilation. Les contrôles Agenda restent distincts. Statuts Vercel success de prévisualisation automatique, sans activation du module et sans preuve d'un aperçu hébergé utilisable.
- Audit des partages : `src/lib/businessServicesPublic.ts` fournit déjà catalogue approuvé/visible avec distinction produit/prestation et monnaie locale, à réutiliser après vérification publication et propriétaire. Vitrine Dalil : URL de la mini-appli professionnelle existante ; Lienora : vitrine publique par slug, `BoutiqueInteractive.tsx` accepte les paramètres boutique/boutiqueProduct pour articles présents. Vérifier les liens publics exacts et la visibilité réelle avant raccordement ; ne pas inventer un lien profond Dalil ou prestation. `BusinessAgendaGuestLinks.tsx` produit déjà une invitation privée à durée limitée et révocable. Ne pas copier le secret de capacité dans l'historique, une URL publique, un QR générique ou une campagne de groupe ; garder le parcours Agenda actuel et son autorisation serveur. Les invitations réelles restent conditionnées à l'ouverture propre à Agenda. Aucun partage réel ajouté.
- Preview protégée en ligne non validée. La maquette HTML V2 reste disponible dans le dépôt ; accès à un fichier ne vaut pas hébergement de recette. Ne pas créer un service payant ni ouvrir publiquement le compte pilote.
- Avancement : 37 jalons inchangés, 1 à 5 définitivement validés ; intégration du carnet et assistant à l'état développé / tests isolés, en attente d'activation et recette réelle. Prochain lot : terminer build et contrôles Lienora, établir preview de démonstration isolée sans nouvelle dépense, préparer les autorisations marketing et l'historique privé (conception et accord avant toute évolution de base), raccorder les contenus publiés et invitations existantes. Aucune fusion, modification tarifaire, activation d'envoi ou nouvelle ressource payante.

## Lot 4 — 5 décembre 2026 : partage des contenus approuvés
- PR #592 conservée en brouillon. Tous les contrôles du lot 3 étaient verts au début de cette intervention, notamment la compilation Lienora corrigée. Commit fonctionnel `78a835ea6c201d8bbe01938457ad35c5628254fd`, [recette 47549819012](https://github.com/habaanis/dalil-tounes-clean/actions/runs/47549819012). 166 contrôles isolés réussis (119 Node + 30 navigateur/statiques + 17 compte professionnel), TypeScript isolé réussi.
- Nouveau panneau « Contenus à partager » dans le composant professionnel pilote, FR/EN/AR/RTL. Lecture volontaire après accès vérifié ; utilise le catalogue public Business Services existant sans nouvelle table ni duplication des produits. Garde spécifique au marché et au périmètre pilote, session vérifiée avant et après lecture, contrôle de publication de la vitrine et nouvelle vérification au moment de préparer le lien. Données de test fictives. Les droits réels et l'accès anonyme aux URL doivent encore être vérifiés avant activation.
- Règles communes `businessCommunicationsSharing.mjs`, adaptateur spécifique au marché `businessCommunicationsPublished.ts`. France : vitrine par slug et paramètres boutique/boutiqueProduct existants ; prestation vers la vitrine. Dalil : URL permanente de la mini-appli professionnelle, sans inventer de lien profond. Aucun lien externe fourni librement, publication future, monnaie étrangère, identifiant ambigu ou contenu retiré accepté. Le professionnel sélectionne le lien ; aucun envoi, lancement de messagerie ni conservation du lien. L'invitation Agenda renvoie exclusivement à la rubrique existante si l'accès est éligible ; aucune capacité privée recopiée dans les communications.
- `docs/business-communications/contrat-partage-autorisations.md` : proposition de contrat pour autorisations, refus, preuve par canal et coordonnée, historique par contact et protection des invitations. Ce contrat n'est ni une migration ni un stockage opérationnel. Validation des droits serveur, de la conservation et conformité locale avant envoi réel.
- Nouvelle recette : 39 assertions de partage (publication/identité, périmètre, liens, monnaie, doublons, retrait et revalidation), 4 essais navigateur supplémentaires dans le compte (lecture explicite, lien vérifié, navigation Agenda, retrait). Client et données simulés ; pas de test réel du pilote ni d'activation. Pas de modification Supabase/RLS, tarif, fournisseur ou hébergement. Pas de fusion. Première écriture groupée bloquée par format de métadonnées GitHub, résolue via le SHA exact de l'arbre et mise à jour non forcée.
- Les 37 jalons restent inchangés : 1–5 terminés, rubrique/carnet/assistant en recette isolée, partage produits/services et accès Agenda intégrés en code avec contrôles isolés ; validation complète après recette réelle. Prochaines actions : preview protégée sans frais additionnels, accès pilote et vérification des liens publics sans compte, préparation de la persistance privée des consentements/historique après accord, communications manuelles puis autres évolutions. Aucun envoi réel.
