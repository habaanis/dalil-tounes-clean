# Autonomie opérationnelle — Dalil Tounes

État vérifié le 8 novembre 2026. Le chantier visuel est préservé : aucune page, composant ou route n’est modifié dans cette intervention.

## Suivi transmissible
Dans Suivi clients — Dalil Tounes, les champs Responsable du dossier, Prochaine action et Échéance prochaine action servent à organiser la reprise. Ils ne contactent personne et n’autorisent pas la publication. Les champs restent vides jusqu’à une décision vérifiée.

1. Rapprocher la demande reçue de sa fiche entreprise avant création pour éviter les doublons.
2. Vérifier coordonnées, modèle et offre ; garder la proposition en aperçu privé.
3. Enregistrer une acceptation explicite et vérifier le paiement à sa source avant confirmation de mise en ligne.
4. Les automatisations Airtable de création et de modification appellent sync-airtable. Un HTTP 200 seul ne suffit pas : le résultat doit confirmer synced=true, une fiche traitée et aucune erreur.
5. Les correctifs des deux scripts sont enregistrés uniquement en brouillon Airtable. Les versions actives restent inchangées jusqu’à validation puis application des changements.
6. Après synchronisation autorisée, vérifier le résultat public puis dater la livraison et attribuer la prochaine action.
7. Une erreur partielle, une réponse non JSON, un conflit ou un doublon imposent une relecture avant réessai.

## Surveillance
Le workflow public-browser-smoke.yml est programmé quotidiennement à 04:25 UTC (05:25 en Tunisie), avec un déclenchement manuel disponible. GitHub peut retarder un démarrage planifié. Le planning s’exécute sur la branche par défaut : sa remise en état effective restera à vérifier après fusion autorisée.

Cause confirmée sur main : la référence actions/setup-node était introuvable pendant la préparation du job. La PR utilise le SHA du tag officiel v4 (49933ea5288caeca8642d1e84afbd3f7d6820020) et Ubuntu 24.04. Le workflow ne dispose que de contents:read, le checkout ne conserve pas ses identifiants et aucun secret personnalisé n’est requis. SMOKE_BASE_URL est explicitement défini sur le domaine public de production. Le script accepte aussi cette variable pour vérifier une prévisualisation en lecture seule.

Validation du 9 novembre 2026 :
- Relance manuelle GitHub du code initial 280ec4b : 16/16 contrôles réussis, y compris l’initialisation : https://github.com/habaanis/dalil-tounes-clean/actions/runs/42484193235/job/129143307467 .
- Contrôles renforcés au commit 608e81b : 16/16 réussis : https://github.com/habaanis/dalil-tounes-clean/actions/runs/42612674157/job/129144783005 . Les routes exigent désormais un contenu principal avec titre, la suggestion doit conserver le nom choisi et le détail doit afficher le titre Academy Arrachida Group. Le bilan exige exactement 16 succès.
- HTTP public : 16/16 routes réussies sur la production et 16/16 sur la prévisualisation du commit initial.
- Build local : réussi. TypeScript et lint échouent avec des résultats identiques sur main et la PR (368 erreurs et 44 avertissements lint). Ces défauts préexistants, dont des chaînes italiennes non échappées dans CitizensServices.tsx, ne sont pas corrigés ici pour préserver le périmètre sans modification de page.
- Le téléchargement Chromium local a échoué dans cet environnement ; les contrôles navigateur attestés ci-dessus ont été exécutés sur les runners GitHub.
Aucune demande, réservation, publication ou synchronisation de fiche n’est soumise par ces contrôles.

Après fusion autorisée :
1. Lancer manuellement ce workflow sur main et confirmer le SHA fusionné, le domaine cible et 16/16 contrôles.
2. Vérifier la prochaine exécution dont event=schedule, avec le nouveau code sur main, une initialisation réussie et 16/16 contrôles. Une réussite sur PR ne suffit pas à valider le planning.
3. En cas d’échec, conserver les logs et les captures smoke-artifacts, identifier la cause puis corriger sans intervention automatique sur les données.
4. Vérifier que les éventuelles notifications d’échec GitHub sont reçues par le responsable. Aucun canal de notification externe n’est configuré par cette PR.

## File à réconcilier
Constat historique du 8 novembre, à revérifier avant toute reprise : l’audit constate huit suggestions en attente non marquées synchronisées dans Supabase, trois demandes Nouveau dans Airtable et un dossier client En attente du paiement. Ces nombres ne prouvent ni trois demandes distinctes des huit suggestions ni un paiement dû confirmé. Avant reprise : vérifier les identifiants, les doublons, la pertinence et les traces d’envoi. Ne pas publier automatiquement ce stock.

## CENTS en pratique
- Contrôle : identité unique entre bases, journal et gestion des erreurs confirmées.
- Entrée : dossiers vérifiés, pertinents localement, puis priorité aux professionnels avec CV existant et avis fiables.
- Besoin : mesurer demandes, acceptations et paiements confirmés ; traiter les retours des professionnels.
- Temps : transmettre les dossiers avec responsable, action et échéance ; limiter les validations du fondateur aux exceptions.
- Échelle : traiter par lots avec la même règle qualité et mesurer le temps réel de traitement, sans diminuer les contrôles.

Aucune fonction Supabase, donnée entreprise, page ou règle de publication n’est changée par cette proposition GitHub.


## 2 décembre 2026 — Examen des anciennes PR

509 PR recensées dans le dépôt. 60 ouvertes au début, 7 fermées pendant cet examen, 53 ouvertes au contrôle final. Comparaison des modifications, des branches cibles, des branches de production et des reprises dans l’historique GitHub. Les décisions portent sur le code et son historique. Aucune fusion, suppression de branche ou modification fonctionnelle. Pas de nouvelle recette sur téléphone.

### PR fermées

| PR | Motif vérifié |
|---|---|
| [#24](https://github.com/habaanis/dalil-tounes-clean/pull/24) | Les trois fichiers d’aperçu et de QR ont exactement les mêmes modifications dans la PR #25 fusionnée sur main. | 
| [#26](https://github.com/habaanis/dalil-tounes-clean/pull/26) | Les sept fichiers des cartes et du badge ont exactement les mêmes modifications dans la PR #27 fusionnée sur main. | 
| [#110](https://github.com/habaanis/dalil-tounes-clean/pull/110) | Les deux fichiers du Portfolio ont exactement les mêmes modifications dans la PR #111 fusionnée sur main. | 
| [#119](https://github.com/habaanis/dalil-tounes-clean/pull/119) | Les neuf blocs de modifications de la page partenaire, de ses liens et de sa configuration sont repris dans la PR #120 fusionnée sur main. | 
| [#202](https://github.com/habaanis/dalil-tounes-clean/pull/202) | Le dernier commit du brouillon PWA est déjà dans l’historique de la branche PWA indépendante. La comparaison y trouve zéro commit supplémentaire. | 
| [#225](https://github.com/habaanis/dalil-tounes-clean/pull/225) | La PR #226 fusionnée reprend la détection de version, le cache et le message de mise à jour. L’écart restant sur le bouton concerne sa classe de style. | 
| [#385](https://github.com/habaanis/dalil-tounes-clean/pull/385) | Les ajouts de la page Pros figurent dans le composant PWA actuel et l’ancien panneau intermédiaire a disparu. La PR #386 a repris les rubriques. | 

### PR conservées

Le dernier champ indique un fichier de la proposition à consulter lors de la reprise. Chaque motif précise le point réutilisable ou encore incertain.

| PR | Motif de conservation | Fichier repère |
|---|---|---|
| [#124](https://github.com/habaanis/dalil-tounes-clean/pull/124) | La capture de démonstration et son intégration peuvent servir de référence visuelle. L’équivalence du visuel actuel reste indéterminée. | `public/images/cv-business-professionnel-carte-claire.png` |
| [#127](https://github.com/habaanis/dalil-tounes-clean/pull/127) | Les #126 et #129 recouvrent une partie des changements. Les différences du parcours de demande de création restent à isoler. | `src/components/BusinessDetail.tsx` |
| [#136](https://github.com/habaanis/dalil-tounes-clean/pull/136) | Les aperçus privés et la protection des fiches combinent routage et accès. Une équivalence superficielle ne suffit pas pour ces droits. | `src/App.tsx` |
| [#150](https://github.com/habaanis/dalil-tounes-clean/pull/150) | Le diagnostic interactif et sa recette sont réutilisables comme parcours de vérification. | `docs/diagnostic-cv-recette.md` |
| [#186](https://github.com/habaanis/dalil-tounes-clean/pull/186) | Le déplacement des liens dans un accordéon accompagne les changements d’espacement. La comparaison de style seule ne tranche pas. | `src/pages/DalilMobileHome.css` |
| [#187](https://github.com/habaanis/dalil-tounes-clean/pull/187) | La proposition touche le routage et plusieurs blocs de présentation. Les correspondances avec #197 et #199 restent partielles. | `src/AppRouter.tsx` |
| [#208](https://github.com/habaanis/dalil-tounes-clean/pull/208) | Le document de conception de l’espace professionnel peut servir de référence sur les rôles et les commandes. | `docs/espace-professionnel-boutique-v1.md` |
| [#213](https://github.com/habaanis/dalil-tounes-clean/pull/213) | Le regroupement des avis porte sur le nombre d’accès, la note et le nombre d’avis. Il faut vérifier ces trois éléments ensemble. | `src/components/BusinessShowcaseLienoraDetail.tsx` |
| [#215](https://github.com/habaanis/dalil-tounes-clean/pull/215) | Le repli en cas de médias absents et la présentation de Coin Bio couvrent deux composants. La couverture des deux cas reste incertaine. | `src/components/BusinessShowcaseLienoraDetail.tsx` |
| [#232](https://github.com/habaanis/dalil-tounes-clean/pull/232) | Cette reprise de #222 associe la page Éducation et la largeur du bouton des cartes. Les anciennes fermetures ne soldent pas ces deux différences. | `src/components/GratuitCard.tsx` |
| [#240](https://github.com/habaanis/dalil-tounes-clean/pull/240) | L’accès Mon compte est propre au menu de la PWA. Vérifier sa destination et le profil utilisateur concerné. | `src/components/PlatformAppShell.tsx` |
| [#253](https://github.com/habaanis/dalil-tounes-clean/pull/253) | Les corrections de chaînes sont réparties entre plusieurs composants. Leur remplacement intégral dans toutes les langues reste incertain. | `src/components/AlerteRechercheForm.tsx` |
| [#258](https://github.com/habaanis/dalil-tounes-clean/pull/258) | Les actions rouges concernent plusieurs rubriques du shell. Une correspondance sur une seule page serait insuffisante. | `src/components/PlatformAppSectionHub.tsx` |
| [#260](https://github.com/habaanis/dalil-tounes-clean/pull/260) | Le changement couvre le vocabulaire public, les deux modèles et l’entretien. Les conditions commerciales actuelles doivent être préservées à toute reprise. | `src/components/PlatformAppSectionHub.tsx` |
| [#262](https://github.com/habaanis/dalil-tounes-clean/pull/262) | La navigation par une seule section ouverte constitue une interaction distincte du simple raccourcissement des textes. | `src/pages/Subscription.tsx` |
| [#263](https://github.com/habaanis/dalil-tounes-clean/pull/263) | La variante compacte du concept concerne les pages Concept et Abonnement. Les deux rendus restent à rapprocher. | `src/pages/Concept.tsx` |
| [#265](https://github.com/habaanis/dalil-tounes-clean/pull/265) | L’affichage du parcours sur une page modifie aussi le routage du shell. L’équivalence de navigation reste à confirmer. | `src/components/PlatformAppShell.tsx` |
| [#267](https://github.com/habaanis/dalil-tounes-clean/pull/267) | La compacité des offres et des informations secondaires dépend du composant et de son CSS. | `src/pages/Subscription.tsx` |
| [#268](https://github.com/habaanis/dalil-tounes-clean/pull/268) | La présentation mobile des avantages sur deux colonnes dépend aussi d’une feuille de styles. Son équivalence visuelle reste incertaine. | `src/pages/Subscription.tsx` |
| [#270](https://github.com/habaanis/dalil-tounes-clean/pull/270) | La #390 recoupe un bloc. Restent les différences de présentation des modèles et des trois étapes. | `src/components/CvPresentationModelSelector.tsx` |
| [#272](https://github.com/habaanis/dalil-tounes-clean/pull/272) | Les démonstrations interactives des modèles et l’argumentaire Maison Dalil constituent deux modifications distinctes. | `src/components/CvPresentationModelSelector.tsx` |
| [#273](https://github.com/habaanis/dalil-tounes-clean/pull/273) | L’agrandissement de Maison Dalil comprend une disposition mobile spécifique à comparer visuellement. | `src/components/PlatformAppHome.tsx` |
| [#274](https://github.com/habaanis/dalil-tounes-clean/pull/274) | Les textes commerciaux concernent deux écrans. Leur remplacement complet sur les deux n’est pas établi. | `src/components/PlatformAppHome.tsx` |
| [#275](https://github.com/habaanis/dalil-tounes-clean/pull/275) | Le regroupement des accès Boutique et Compte garde un intérêt pour vérifier les destinations de ces boutons. | `src/components/PlatformAppSectionHub.tsx` |
| [#276](https://github.com/habaanis/dalil-tounes-clean/pull/276) | La proposition relie Maison Dalil et la page Pros. Son comportement dépend de la navigation entre les deux écrans. | `src/components/PlatformAppSectionHub.tsx` |
| [#277](https://github.com/habaanis/dalil-tounes-clean/pull/277) | Le retrait du bloc commercial Mon compte visait la page Pros d’une branche intermédiaire. Son équivalent actuel reste à confirmer sur cette page. | `src/components/PlatformAppSectionHub.tsx` |
| [#278](https://github.com/habaanis/dalil-tounes-clean/pull/278) | Les #205 et #378 reprennent certaines modifications. L’ensemble catalogue et simulation traverse les deux modèles. | `src/components/BusinessShowcaseLienoraDetail.tsx` |
| [#281](https://github.com/habaanis/dalil-tounes-clean/pull/281) | La simulation WhatsApp et les commandes à prix variables donnent des cas de recette distincts. | `src/components/boutique/BoutiqueInteractive.tsx` |
| [#282](https://github.com/habaanis/dalil-tounes-clean/pull/282) | Le schéma du registre privé et de la limitation des demandes mérite une correspondance avec les migrations utilisées avant tout réemploi. | `supabase/migrations/20261115223000_dalil_boutique_customer_orders.sql` |
| [#283](https://github.com/habaanis/dalil-tounes-clean/pull/283) | Une partie de l’API apparaît sur main. La correspondance complète des contrôles d’accès et de la configuration reste à établir. | `supabase/config.toml` |
| [#284](https://github.com/habaanis/dalil-tounes-clean/pull/284) | La boîte de réception combine commandes et devis, avec un branchement sur le tableau de bord. La #315 n’en reprend qu’un bloc identique. | `src/components/boutique/BoutiqueCustomerOrders.tsx` |
| [#285](https://github.com/habaanis/dalil-tounes-clean/pull/285) | Le moment de l’enregistrement avant WhatsApp est une règle métier. Les écarts de parcours demandent une vérification par scénario. | `src/components/boutique/BoutiqueInteractive.tsx` |
| [#286](https://github.com/habaanis/dalil-tounes-clean/pull/286) | Le lot contient une recette, des tests de transitions et des contrôles de déploiement réutilisables même si la Boutique a évolué. | `docs/recette-boutique-aux-saveurs-anis-fetes-2026.md` |
| [#288](https://github.com/habaanis/dalil-tounes-clean/pull/288) | L’entrée d’installation depuis le site concerne le shell PWA et son écran d’accueil. L’équivalence complète reste incertaine. | `src/App.tsx` |
| [#289](https://github.com/habaanis/dalil-tounes-clean/pull/289) | La #271 reprend deux blocs. Les contrôles de palette et de retour couvrent trois thèmes. | `scripts/test-pwa-qr-cv-palette-consistency.mjs` |
| [#298](https://github.com/habaanis/dalil-tounes-clean/pull/298) | La branche relie deux parcours du pilote, Boutique et Mes commandes. La reprise retrouvée dans #238 reste partielle. | `scripts/test-pwa-boutique-integration.mjs` |
| [#299](https://github.com/habaanis/dalil-tounes-clean/pull/299) | La navigation QR, vitrine et compte possède un test de retour dédié, intéressant pour les régressions mobiles. | `scripts/test-client-qr-account-navigation-preview.mjs` |
| [#300](https://github.com/habaanis/dalil-tounes-clean/pull/300) | Les #301 et #302 recouvrent des parties du changement. Le rattachement du compte et les modifications de navigation exigent des vérifications distinctes. | `index.html` |
| [#303](https://github.com/habaanis/dalil-tounes-clean/pull/303) | La recette du catalogue vérifie ensemble catégories, palette et conditions commerciales. | `scripts/test-boutique-a-catalogue-qa.mjs` |
| [#304](https://github.com/habaanis/dalil-tounes-clean/pull/304) | La #315 ne recouvre qu’une partie des changements. Les alertes réservées au professionnel ont leur propre test. | `scripts/test-boutique-merchant-alerts.mjs` |
| [#305](https://github.com/habaanis/dalil-tounes-clean/pull/305) | La lecture de l’acompte, du solde et du statut comporte des contrôles réutilisables pour Business Pay. | `scripts/test-boutique-payment-readiness.mjs` |
| [#307](https://github.com/habaanis/dalil-tounes-clean/pull/307) | Le parcours d’intermédiaire documente les libellés de commande et les contrôles qui évitent de présenter Dalil comme encaisseur. | `scripts/test-boutique-payment-readiness.mjs` |
| [#308](https://github.com/habaanis/dalil-tounes-clean/pull/308) | Le scénario simulé de bout en bout permet de vérifier le parcours sans créer de commande réelle. | `scripts/test-boutique-intermediary-end-to-end.mjs` |
| [#309](https://github.com/habaanis/dalil-tounes-clean/pull/309) | Le contrôle de disponibilité avant saisie et son test couvrent les boutiques fermées aux demandes. | `scripts/test-boutique-public-availability.mjs` |
| [#310](https://github.com/habaanis/dalil-tounes-clean/pull/310) | Le test d’actualisation de Mes commandes et les changements de la boîte de réception forment un cas de test réutilisable. | `scripts/test-boutique-inbox-autorefresh.mjs` |
| [#311](https://github.com/habaanis/dalil-tounes-clean/pull/311) | Le pilote Aux Saveurs d’Anis et ses tests de disponibilité et d’alertes peuvent servir à une recette ciblée. | `scripts/test-boutique-inbox-autorefresh.mjs` |
| [#314](https://github.com/habaanis/dalil-tounes-clean/pull/314) | La #319 reprend deux blocs. Le test du passage mini-appli → enregistrement → WhatsApp reste une référence. | `scripts/test-client-app-boutique-order-bridge.mjs` |
| [#338](https://github.com/habaanis/dalil-tounes-clean/pull/338) | Le document éditorial Ventes et fidélité reste une source pour les publications. Son contenu complet n’a pas été retrouvé au même chemin. | `docs/ventes-fidelite-publications.md` |
| [#353](https://github.com/habaanis/dalil-tounes-clean/pull/353) | La #354 livre le partage natif et la copie. Le bouton WhatsApp explicite et le contenu du message de cette variante méritent une décision distincte. | `src/components/boutique/SalesLoyaltyManagement.tsx` |
| [#374](https://github.com/habaanis/dalil-tounes-clean/pull/374) | Le positionnement des liens Site web et Réseaux dans le Portfolio comporte des écarts de composant et de CSS. | `src/components/CvPortfolioPresentation.tsx` |
| [#379](https://github.com/habaanis/dalil-tounes-clean/pull/379) | La #378 reprend cinq blocs de présentation. Les modifications des modèles et de Boutique sur le site dépassent cette reprise. | `src/components/BusinessShowcaseLienoraDetail.tsx` |
| [#393](https://github.com/habaanis/dalil-tounes-clean/pull/393) | Les PR #436 et #437 reprennent une partie du formulaire. Le récapitulatif et sa documentation présentent des écarts. | `docs/dalil-miniapp-order-journey.md` |
| [#419](https://github.com/habaanis/dalil-tounes-clean/pull/419) | La PR #420 reprend le parcours dans la PWA. La #419 cible le site et seuls 24 de ses 30 blocs de modifications correspondent à #420. | `src/components/CvBusinessJourney.tsx` |

### Réserves pour la Phase 2 et travaux restants

- **Fidélité.** #338 contient le dossier de publications et #353 une variante de partage WhatsApp. Le partage natif et la copie ont déjà été intégrés par #354. Comparer les messages avant de reprendre une variante.
- **Paiement marchand.** #305 fournit une lecture de l’acompte et du solde. #286 contient des tests de transitions et de doublons. Ces éléments peuvent servir à la conception et à la recette. Ils ne démontrent aucun encaissement marchand actif.
- **Prestations.** #283 à #285 et #314 fournissent des morceaux du parcours demande, devis, réception professionnelle et enregistrement avant contact.
- **Rendez-vous et réseau.** Aucun agenda complet ni échange mutuel de coordonnées identifié dans les PR ouvertes examinées. La #110, désormais soldée par #111, concerne l’ajout unilatéral aux contacts.
