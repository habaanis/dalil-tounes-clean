# Pilotes Mes communications — plan de recette à 0 € (7 décembre 2026)

- Deux productions restent séparées : Dalil Tounes et Lienora France. Pilote exclusif Aux Saveurs d'Anis, drapeaux désactivés jusqu'à validation.
- Recette CI : Auth, PostgreSQL, PostgREST et navigateur sur données fictives. Les deux anciens projets Supabase restent en pause. Aucun changement de plan, branche payante, restauration ou achat sans accord explicite.
- Rappel : reprendre les dates Mes contacts, les tâches et opportunités de Mes communications, les appels France. Un rappel générique privé, par appareil et jour, n'est pas une communication au prospect. Réutiliser les contrôles d'URL et résultats Web Push d'Agenda, sans réutiliser son consentement. Les nouvelles transitions sont testées avec transport simulé, pas réception physique.
- Préparation de la recette hébergée : vérifier un environnement indépendant autorisé et gratuit ; créer uniquement comptes et données fictifs ; relier une inscription d'appareil vérifiée par le serveur à l'opt-in distinct et à une session active ; établir le lecteur privé de l'inscription existante et le transport sécurisé ; appliquer le schéma validé exclusivement sur cette cible ; vérifier RLS et droits ; ne pas copier les secrets ou clients de production.
- Essais indispensables avant ouverture : accès propriétaire, refus tiers, déconnexion/suspension, retrait des autorisations, sauvegarde et relecture, report/clôture, appel et opposition France, QR et statistiques réelles, rappel avec application fermée, ouverture du bon espace privé, absence de doublons et de notification client. Tester Android et ordinateur, iPhone si disponible.
- Production : aucune fusion, migration ou activation tant que les essais hébergés et la validation propriétaire ne sont pas obtenus. Aucun nouveau cron ou fournisseur installé. La fermeture du chantier exige aussi la confirmation des routes et du serveur, les journaux et le contrôle après déploiement.

## Clôture de la phase de recette — état vérifié du 7 décembre
- Dalil Tounes : [47875347063](https://github.com/habaanis/dalil-tounes-clean/actions/runs/47875347063), 4 groupes success et 40 assertions runtime, après relance du seul job npm en échec.
- Lienora France : [47876964468](https://github.com/habaanis/vitrine-business-france-mvp/actions/runs/47876964468), 4 groupes success, 51 assertions runtime et 27 moteur téléphone. Les communications manuelles n'effacent pas les refus d'appel.
- Transport candidat : utiliser createHostedReminderTransport (provider Web Push épinglé comme Agenda), passer sa fonction dans send du runtime privé. Activer le worker seulement lorsque le transport, le périmètre et la cible de recette sont vérifiés. Utiliser uniquement la paire VAPID correspondant à l'inscription du dispositif de recette ; ne pas copier les secrets clients. Aucun cron ou endpoint worker n'est créé ici.
- Test local distinct : le nouvel adaptateur a passé 22 contrôles Node avec un fournisseur simulé et des clés éphémères ; pas de fournisseur réellement contacté. Le résultat CI du dernier commit reste à confirmer.
- Le serveur de recette Docker existant run-auth-fixture.sh est exclusivement destiné à un environnement Linux jetable et ferme Auth/PostgREST à la fin ; il ne constitue PAS un installateur de pilote persistant pour Android. Ne pas l'exécuter sur une base liée, ni exposer ses ports en ligne.
- Voie gratuite retenue : préparer un environnement local indépendant sur l'ordinateur du propriétaire, vérifier la disponibilité du moteur Docker (docker version), l'espace/RAM, puis adapter l'installation avec des ports locaux, des comptes fictifs, un vrai serveur HTTP, des clés VAPID de test et un appareil volontaire. Documentation officielle : https://supabase.com/docs/guides/local-development . Pour l'essai Android, vérifier les outils USB/ADB et la compatibilité du navigateur, sans exposer la base. Il faut encore adapter les origines de recette et les gardes de navigation ; ne pas remplacer les contrôles de production par des exceptions générales.
- Conditions BLOQUANTES : installation indépendante et driver/pools réels, droits et migrations, acquisition positive du consentement initiée et vérifiée par le destinataire, retrait durable, routes réellement installées, programmation serveur, réception sur téléphone, validation propriétaire. Les réponses transactionnelles et les SMS/envois groupés restent fermés. Une recette simulée, un preview frontend ou un statut HTTP 2xx ne valent pas une livraison physique. La validation réelle et le déploiement ne sont PAS acquis.
- Aucun projet, abonnement, secret, règle de production ou plafond de dépenses modifié. Ne pas fusionner avant satisfaction des conditions et accord du propriétaire.

## Déclenchement automatique — candidat Dalil
La recette Android locale a réussi (réception réelle et ouverture au clic confirmées par le propriétaire le 7 décembre). Ne pas refaire ce contrôle sans changement significatif. Le runtime possède désormais un ordonnanceur privé :

```js
// Exemple de configuration de recette seulement, non activé au démarrage.
const schedule = runtime.reminderSchedule({
  enabled: true, start: '08:00', end: '10:00', intervalMs: 300000
});
// Processus privé persistant : schedule.start(), puis schedule.stop() à l'arrêt.
// Un ordonnanceur durable externe peut appeler schedule.tick() directement.
```

Le créneau est exprimé en heure de Tunis (début inclus, fin exclue). La plage est à valider avant production ; 08:00–10:00 n'est qu'un exemple. Pilot, worker et scheduler doivent tous être explicitement activés. Un tick traite au plus cinq appareils ; les appels suivants reprennent les seuls appareils encore éligibles grâce au verrou SQL quotidien. Aucune réémission d'une tentative ambiguë, aucun envoi client. Le timer ne garantit pas la persistance du processus hôte et n'est pas à utiliser dans une fonction serverless éphémère. Aucun cron hébergé ni route publique n'est installé par ce changement. Les compteurs ne prouvent pas l'affichage.
 
Avant activation : installer le runtime et l'ordonnanceur durable isolés, valider le créneau et l'exécution sans commande manuelle, tester le refus de tiers et l'arrêt/retrait, inspecter les artefacts compilés et nettoyer les ressources fictives après conservation des preuves. Ne jamais exposer le worker ni ses clés, ne pas effacer l'historique anti-doublon ou les données réelles. Aucun changement de coût.
