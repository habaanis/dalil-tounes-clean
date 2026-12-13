## Correctif ciblé de classification Essentiel

Le dossier architecte de Sfax est bloqué par la liste fermée de 11 couples. Le couple exact `agence architecture` / `entreprises` existe déjà dans l'annuaire publié (7 établissements) et les options Airtable. Aucun ajout de choix Airtable nécessaire. Ce correctif étend les copies de la validation, le formulaire, les adaptateurs et la fonction SQL de matérialisation sans changer les protections. Les libellés historiques sont conservés.

La mention Profession libérale sert uniquement à rendre le couple sélectionnable; elle ne constitue pas un classement automatique du métier. L'administrateur doit sélectionner explicitement le couple. Avant fusion/déploiement : tester les 11 couples historiques, le nouveau couple, un couple non autorisé, les droits et le mode fermé, puis appliquer le SQL candidat et enregistrer son horodatage réel. Ne pas rejouer la migration #610 ni publier la fiche avant les contrôles. Les interrupteurs restent false. Ne pas activer de cron.

Gestion évolutive des catégories/sous-catégories : chantier complémentaire à intégrer avant ouverture générale, à partir des choix Airtable et des rubriques valides; ne pas autoriser les chaînes libres sans contrôle serveur. Ce correctif ne prétend pas résoudre cette gestion dynamique.

## Livraison serveur — 13 décembre 2026

- Contrôle statique : 12/12 couples concordants UI, prévalidation, adaptateurs et SQL; couple architecture/santé absent des autorisations. Ce contrôle ne constitue pas un test fonctionnel complet.
- SQL hébergé `20261213203049` : texte strictement identique au candidat; ce commit le place dans l'historique Git sans rejouer la migration. Permissions service_role uniquement, security invoker, verrou closed conservés.
- Fonctions hébergées `admin-essential-preflight`, `admin-essential-reserve`, `essential-publication-tick` en v12, JWT actif; fichiers modifiés comparés au candidat exact, autres fichiers hébergés conservés. Le worker de réception inchangé n'utilise pas les modules modifiés.
- Production avant fusion : 2843 entreprises, quatre demandes Essentiel en attente, aucun workflow, aucun accusé Essentiel. Aucun pilote activé ni message envoyé. Recette administrative réelle et publication restent à valider.
