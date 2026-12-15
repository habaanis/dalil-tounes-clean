# Suivre cet établissement — préparation de livraison, 15 décembre 2026

## Preuves conservées

Recette PostgreSQL isolée, lot 02 révision 2, résultat transmis par Anis :

```text
PASS lienora: concurrent scope cap 100
RECETTE_LIENORA=OK
RECETTE_POSTGRESQL_DEUX_MARQUES=OK
Aucun acces reseau depuis PostgreSQL; aucun port publie.
```

La première lettre du premier marqueur est tronquée dans la copie reçue. Le marqueur final est produit après les recettes des deux marques ; aucun accès au répertoire temporaire Mac ni au journal intégral dans cette session. Les preuves locales ne valent pas exécution hébergée.

- 105 tests Node 22 acquis dans le lot 02 ; 24 nouveaux tests exécutés et réussis dans le lot 03. Ne pas relancer les anciens contrôles sans changement ciblé.
- SQL, anciens fichiers serveur, interface et retrait : comparaison avec la révision 2 identique. Les seules additions fonctionnelles sont les trois modules serveur candidats du lot 03. Le script de préparation et la documentation sont actualisés.
- SHA-256 de `sql/dalil-candidat.sql` : `2790503250af66606407b3b39a7c269fd97d9d841efe7f2cec0618425a87054e`.
- SHA-256 de `sql/lienora-candidat.sql` : `dce7c2f1475e18fdbd2481aa3debfd6783e24f72798e669150c44c00f20cdcf0`.

## Précontrôle hébergé (lecture seule)

| Contrôle | Dalil | Lienora |
|---|---|---|
| Nouveau schéma follow interne et RPC follow | Absents | Absents |
| Pilotes Business Connect QR et Mes communications | Actifs | Actifs |
| Publication annuaire et validation du pilote | Confirmées | Profil publié |
| État CV strict `published` | Condition non satisfaite | Sans objet |
| RPC existantes `communications_reminder_session` et `communications_reminder_access` | Disponibles côté serveur | Disponibles côté serveur |
| Ligne d'entretien vérifiée pour le nouveau module | Non établie (aucune ligne abonnement correspondant au pilote) | Non établie (aucune condition d'entretien non-test correspondant au pilote) |

Aucune donnée de facturation, permission ou statut n'a été changé. Le QR Dalil peut être éligible via le parcours historique de formule, selon `BusinessQr.tsx` et `subscriptionTiers.ts` ; ce n'est pas une preuve d'entretien. Les RPC existantes de session et d'accès vérifient le propriétaire et les pilotes, mais ne prouvent pas à elles seules l'entretien. Le cas historique Lienora doit être traité explicitement conformément à ses règles existantes, sans créer un faux paiement. Ne pas forcer les états de publication ni modifier les droits existants pour rendre le bouton visible. La garde du lot 03 reste fermée tant que les lecteurs faisant autorité ne sont pas raccordés.

Sources de rapprochement :
- [QR Dalil](https://github.com/habaanis/dalil-tounes-clean/blob/main/src/pages/BusinessQr.tsx#L347-L349), [mapping de formules](https://github.com/habaanis/dalil-tounes-clean/blob/main/src/lib/subscriptionTiers.ts).
- [Gestion de l'entretien Lienora](https://github.com/habaanis/vitrine-business-france-mvp/blob/release/pilote-lienora/supabase/functions/_shared/maintenance-state.ts).
- [Transport historique Dalil](https://github.com/habaanis/dalil-tounes-clean/blob/main/docs/business-communications/recette-autorisations/server/recipientEmailIntake.mjs), [transport historique France](https://github.com/habaanis/vitrine-business-france-mvp/blob/release/pilote-lienora/docs/business-communications/recette-autorisations/server/recipientSmtpDelivery.mjs).
- [PR documentaire OTP Dalil #626](https://github.com/habaanis/dalil-tounes-clean/pull/626), [PR documentaire OTP Lienora #316](https://github.com/habaanis/vitrine-business-france-mvp/pull/316).

## Suite de préparation — aucune activation

1. Récupérer le paquet exact `mes-communications-otp-recette-2026-12-15-rev7.zip` (SHA-256 de référence : `26453d999ecae24e39a67fc94c140a641e0f84031245e77b328fac450c2ebe71`). Le fichier exact n'est pas disponible dans cette session. Réutiliser les transports vérifiés, ne pas réimplémenter SMTP/API ni demander de secrets. Contrôler leur contrat d'acceptation et les protections du quota gratuit et de l'anti-abus.
2. Reprendre les branches actuelles, vérifier les différences depuis les bases du candidat et préserver tous les acquis. Le préparateur local refuse les anciennes bases incompatibles ou un lot déjà intégré ; pas de push ni de PR automatique. Préparer la règle permanente dans les guides officiels et préserver les autres instructions.
3. Raccorder le client serveur de la marque, Auth getUser, le lecteur privé de pilote et la preuve d'entretien avec règle explicite du cas historique ASA. Préparer des RPC de lecture strictement réservées au serveur si nécessaire ; toute nouvelle modification SQL nécessite une recette ciblée distincte. Préparer un lecteur des événements historiques et un du registre abonnés ; le contrôle croisé doit être cohérent avec les courses retrait/envoi, revérifié avant tout traitement. Les tests de doubles de ce lot ne prouvent pas ce raccordement ni l'atomicité inter-registres.
4. Préparer la fonction Edge sans activer les options d'acquisition, vérifier les routes de désabonnement autonomes, les origines officielles, la vérification du JWT côté serveur et les droits. Préparer les migrations à partir du SQL déjà validé et les retours arrière conservant preuves, jetons et désabonnement. Aucun déploiement avant autorisation.
5. Typecheck/lint/build ciblés sur les vrais dépôts ; recette Auth/REST isolée sur les nouveaux raccordements, puis pilote ASA réel uniquement après autorisations de migration et de déploiement. Vérifier transport OTP, réception Android, retrait, fermeture de l'acquisition et absence de régression.
6. Push, WhatsApp et SMS fermés. Aucun chemin d'envoi commercial ni automatisation de campagnes activés. Aucun changement Lienora World, dépense, abonnement ou envoi réel.

## Intervention minimale

Joindre au chantier l'archive OTP exacte rev7 si elle est toujours sur le Mac. Aucun nouveau test SQL ni secret à transmettre. Les dossiers officiels, guides et PR ne sont pas modifiés par ce paquet local.
