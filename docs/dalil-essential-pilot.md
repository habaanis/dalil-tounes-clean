# Dalil Tounes — inscriptions Essentielles : état du pilote réel

**Date :** 13 décembre 2026  
**Branche :** `docs/essential-pilot-status-20261213`  
**Portée :** diagnostic et documentation uniquement. Aucune nouvelle validation administrative, publication, notification, activation ou modification de données n’a été effectuée pendant ce contrôle.

## Acquis conservés

- PR #603 : réception sécurisée des inscriptions et synchronisation Airtable.
- PR #610 : parcours administratif Essentiel.
- PR #611 : classification architecture.
- PR #614 : normalisation du paramètre de réservation, commit `1f52b3c96cdf6d71e2eff12e2a008eef726b7c08`.
- Fonctions actives : `admin-essential-reserve` v16, `essential-publication-tick` v14, `essential-receipt-tick` v13 et `sync-airtable` v68. Les appels `sync-airtable` conservent `verify_jwt=true`.
- Les automatisations Airtable existantes restent activées et inchangées.

## Contrôles du pilote

L’identité de l’agence d’architecture à Sfax et sa fiche Google correspondent aux données administratives déjà enregistrées : 5,0/5 et 55 avis lors de la consultation. La validation administrative, déjà acceptée en HTTP 201, n’a pas été répétée.

Le workflow Supabase est toujours privé, phase `approved`, version 0. Aucun identifiant de fiche Airtable ou d’entreprise Supabase n’est enregistré dans le workflow. Aucun événement de publication, reçu transactionnel ou clôture n’est présent. La demande source reste non clôturée; aucune fiche n’a été créée, synchronisée ou rendue publique. Aucune notification n’a été soumise à Resend. Aucune mutation n’a été réalisée sur les trois autres demandes.

## Raccordements et services

- Les deux automatisations Airtable (mise à jour et création d’entreprise) pointent vers `sync-airtable` et restent déployées. Leur dernière exécution réussie visible remonte respectivement au 3 décembre et au 27 novembre 2026. Aucune invocation récente de ces automatisations n’établit leur compatibilité opérationnelle avec `sync-airtable` v68.
- Aucun job Supabase Cron actif lié à la publication Essentielle n’a été trouvé. Aucun appel récent au worker de publication ou au worker de reçu n’est visible dans les journaux de fonctions consultés.
- Les noms des variables et interrupteurs attendus sont présents dans la configuration. Les valeurs sont masquées dans le tableau de bord; leur exactitude n’a donc pas été confirmée. L’accès disponible ne permet pas d’invoquer le worker de façon sûre.
- Resend indique l’offre gratuite, sans consommation affichée, avec une limite de 3 000 e-mails transactionnels par mois et 100 par jour, sans moyen de paiement renseigné. Aucun domaine d’envoi n’est configuré dans le compte. Le sender déclaré dans le code n’est donc pas vérifié ni prêt à l’envoi. Aucun e-mail de pilote n’a été envoyé.
- L’automatisation OMNI existante contient des références à des identifiants d’accès intégrés. Les valeurs n’ont pas été copiées dans ce document. Le traitement de ces identifiants est séparé du pilote : les déplacer vers des secrets adaptés après cartographie des dépendances, puis coordonner toute rotation pour ne pas interrompre les services.

## Automatisations et catégories

L’automatisation OMNI surveille les onze champs de contenu/traduction déjà configurés. Les automatisations historiques de publication gratuite et Essentielle restent conservées avec leurs préconditions de saisie complète, d’approbation et de publication prête. Le nouveau parcours doit conserver le worker et ses protections, et rester limité au seul pilote.

Les catégories et sous-catégories FR/AR ne sont pas encore administrables dynamiquement : les listes du parcours de revue et du backend sont statiques. Les champs Airtable existants sont des multi-sélections. Cette gestion dynamique, avec prévention des doublons et sans modification inutile des anciennes fiches, demeure un préalable à l’ouverture générale.

## Conclusion

**Le pilote n’est pas terminé et l’ouverture générale reste bloquée.** Les blocages concrets sont l’absence de domaine Resend vérifié, l’absence d’ordonnanceur Supabase actif, les valeurs des interrupteurs/secrets qui ne peuvent pas être vérifiées par l’accès actuel, l’absence de test récent des deux raccordements Airtable sur la version v68, et l’absence de preuve de publication publique et de notification.

## Suite nécessaire

1. Vérifier les valeurs des interrupteurs et les secrets dans l’interface Supabase sans les afficher ni les recopier; établir un ordonnanceur sécurisé du worker sans modifier les autres tâches.
2. Vérifier gratuitement le domaine d’envoi dans Resend. Les changements DNS éventuels doivent être faits sur le domaine du propriétaire; aucun paiement ou changement de plan.
3. Confirmer les deux raccordements Airtable sur `sync-airtable` v68, en préservant `verify_jwt=true` et les garde-fous.
4. Exécuter le worker contrôlé uniquement pour le dossier pilote : création Airtable privée, synchronisation Supabase, publication publique, soumission Resend, vérification de l’acceptation/livraison et clôture de la demande. Vérifier les doublons après chaque mutation et laisser les trois autres demandes intactes.
5. Achever le gestionnaire dynamique de catégories FR/AR, puis les seules recettes ciblées manquantes. Ne pas annoncer la clôture avant les preuves réelles du parcours complet.


## Reprise du 14 décembre — candidat de référentiel (non installé)

Le compte d'envoi historique est conservé ; le domaine vérifié n'est pas transféré. La présence du secret manquant dans Vault a été vérifiée uniquement par son nom ; la création côté Edge a été confirmée par le propriétaire. L'identité des deux valeurs et l'envoi transactionnel restent à valider. Le synchroniseur hébergé a été contrôlé en lecture seule : son fichier principal correspond au dépôt, son JWT et son garde des dossiers gérés sont conservés. Une simulation authentifiée reste nécessaire. Aucune ancienne automatisation n'a été modifiée.

Le socle de référentiel et l'administration sont préparés dans ce candidat isolé. Voir [la note de recette](essential-taxonomy-review.md). La validation administrative acquise n'est pas rejouée, les autres demandes restent hors périmètre, aucune activation ni publication n'est effectuée. Le passage au référentiel dynamique et la clôture du pilote restent soumis aux contrôles complets et à l'autorisation de production.


## Complément — référentiel, correction et inventaire

Le candidat de référentiel conserve les choix Airtable bruts en préparation, sans modifier les entreprises ni les inscriptions. Le gestionnaire corrige la génération du slug et conserve les données lors du choix d'un parent. Les traductions proposées sont issues du dictionnaire existant, non validées automatiquement. Contrôles de modèle et d'inventaire exécutés isolément. L'installation du schéma, les recettes d'intégration et le raccordement opérationnel du pilote restent à valider. Aucune activation, notification ni nouvelle validation administrative.


## Reprise — validation locale des protections des workers

Les quatre modules serveur sélectionnés ont été vérifiés contre les sources du candidat et les sources hébergées. Les 52 scénarios locaux avec ports et fournisseur fictifs passent ; aucun accès réseau réel, aucune émission et aucune modification du projet hébergé. Les protections JWT existantes sont conservées. Le périmètre pilote reste limité, avec un seul workflow réservé et aucune publication ou notification accomplie par cette recette. Aucun déclencheur Essentiel n'a été activé. La vérification des secrets par présence ne prouve pas l'égalité de leurs valeurs ni la livraison réelle. La recette SQL isolée de référentiel est préparée mais reste à exécuter. Ne pas rejouer la validation administrative acquise. Le raccordement authentifié hébergé, les vérifications des intégrations historiques et la clôture du pilote restent des étapes distinctes.


## Validation SQL du référentiel rapportée par le propriétaire

Le lanceur SQL isolé a retourné 43/43 scénarios réussis selon le terminal du propriétaire. Cette preuve concerne le schéma candidat de référentiel sur fixture, pas le schéma complet de production. Le rapport détaillé reste local. Conserver les acquis sans rejeu; compléter la recette de compilation et d'interface. Le pilote réel reste en attente de raccordement sécurisé et de validation des automatismes de synchronisation et de notification. Aucun changement de production, aucun déploiement, aucune activation et aucun envoi par ce lot.


## Recette interface du socle FR/AR — résultat rapporté

Le lanceur V3 a terminé avec code 0 et 4/4 contrôles réussis, selon le terminal du propriétaire. La correction concernait le lanceur npm, pas les fichiers applicatifs. Le rapport détaillé reste local. Cumul des dernières recettes ciblées : 144/144, dont 43 scénarios SQL sur fixture et 4 contrôles d'interface simulée. La branche ne doit pas être confondue avec une livraison opérationnelle : le référentiel reste indépendant du formulaire d'approbation et le pilote réservé n'est pas encore publié. Poursuivre les contrôles hébergés et l'adaptation coordonnée sans répéter la validation administrative. Aucune activation, fusion ou notification réelle par cette étape.


## Raccordement progressif au référentiel

Le formulaire d'approbation récupère les libellés FR/AR de présentation pour les seuls couples déjà autorisés, sans modifier la charge de réservation ou les contrats des workers. Les vérifications ciblées du modèle et la concordance textuelle avec les trois contrôles historiques sont réussies; compilation et interface du nouveau pont restent à confirmer. La réservation existante n'est pas rejouée. Le contrôle hébergé précédent confirme la source inchangée, l'autorité administrative et l'absence de doublon Supabase; la preuve du canal e-mail est absente pour l'ancien dossier. Ne pas créer artificiellement un consentement ni déclencher une notification. Le raccordement authentifié et les automatismes restent à valider avant publication. Aucun changement en production.


## Diagnostic de disponibilité séparé — candidat non déployé

Le connecteur ne permet pas de réaliser l'invocation authentifiée requise des workers. La consultation agrégée des journaux des dernières 24 heures n'a pas fourni de preuve de transport. Ne pas contourner les restrictions d'accès ni lire les valeurs des secrets. Le candidat placé hors du répertoire des fonctions actives permet à un administrateur authentifié d'observer les états des interrupteurs, la présence de configuration et la disponibilité en lecture seule de l'API Supabase et d'Airtable. Il ne prend aucun bail, ne sélectionne aucun dossier, ne publie, ne planifie et n'envoie rien. Les deux RPC appelées sont les contrôles d'administration et les compteurs d'attention existants. Aucune valeur secrète ni donnée de fiche n'est renvoyée.

Le banc de test Node sur ports simulés retourne 45/45, dont refus d'accès, revalidation de l'autorité, bornes de lecture, traitement des erreurs et absence d'appel Resend. Le test ne prouve ni l'identité des deux secrets Edge/Vault, ni la capacité réelle d'envoi, ni l'authentification du planificateur. Le candidat nécessite encore une revue de l'intégration Deno et l'autorisation explicite du propriétaire avant tout déploiement temporaire avec verify_jwt=true, suivi d'une invocation via sa session administrateur autorisée. Aucun changement de production. Aucun accès de lecture étendu pour la clé Resend. Un test du transport de publication et la vérification des automatismes actifs restent indispensables. Les 212 contrôles du socle ne sont pas rejoués.


## Diagnostic temporaire hébergé — 14 décembre 2026

Le propriétaire a autorisé exclusivement le déploiement temporaire du diagnostic de disponibilité en lecture seule. Déploiement distinct confirmé actif, avec vérification JWT obligatoire et contrôle applicatif des droits administrateur. Les workers existants n'ont pas été remplacés. L'entrée hébergée ajoute une expiration qui refuse les requêtes après la fenêtre autorisée. Le projet reste sur l'offre gratuite. Le contrôle SQL après déploiement confirme le périmètre pilote, une réservation toujours approuvée, aucune ligne d'accusé de réception et aucun planificateur Essentiel actif. Aucune publication ou émission effectuée.

L'appel depuis une session administrateur authentifiée reste à réaliser; les résultats de transport hébergé ne sont pas encore acquis. Ne pas demander, afficher ni exporter de jeton de session ou de valeur secrète. Aucun test de livraison Resend ni contrôle d'égalité des secrets Edge/Vault n'est revendiqué. Retirer le diagnostic après recette; l'expiration seule ne supprime pas la fonction. Les 257 contrôles précédemment rapportés ne sont pas rejoués.
