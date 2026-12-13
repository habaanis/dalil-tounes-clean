# Dalil Tounes - livraison Essentiel

Base : 9266dc10a055af6b1eecfd649f3971acf4d3c4f3.

620 assertions cumulees (tests simules, PostgreSQL sur fixtures, DOM local). Resultats des 16 dernieres assertions et des 62 controles de sources rapportes par le proprietaire. Ce n'est pas une validation du schema heberge complet.

Migration candidate testee sur fixture; fichier historise cree par le CLI, non applique. Les nouvelles fonctions Edge imposent le JWT; verrous de fonctionnement fermes par defaut. Pas de cron ni de deploiement.

Avant mise en service : securiser la selection du dossier pilote (les workers generaux ne doivent pas traiter les files reelles lors de la recette), verifier le schema complet et les droits, sauvegarder, valider la livraison reelle des courriels et le retour vers le synchroniseur payant. Fusion, migration hebergee, deploiement et activation soumis a autorisation.

## Perimetre de recette hebergee
Le verrou SQL release_scope commence en mode closed. Les 13 nouveaux controles de fixture du perimetre pilote sont reussis. Seul un administrateur de base peut choisir un UUID de demande autorisee (mode pilot); les workers et la reservation ne peuvent pas selectionner les autres dossiers. Le passage au mode general necessite une autorisation distincte. Un changement de mode n'annule pas un appel externe deja parti : arreter les ticks et attendre la fin des traitements en cours avant modification du perimetre. Aucune activation, aucun cron et aucune emission reelle par cette recette.

## Livraison hebergee — 13 decembre 2026

- PR #610 fusionnee apres accord du proprietaire, commit 7265f99cd91324377dc33e591e0568ae0352d935. Six fonctions JWT deployees : admin-essential-preflight, admin-essential-reserve, essential-publication-tick, essential-receipt-tick v1; sync-airtable v56; submit-company-registration v54.
- Sauvegarde ciblee des cinq tables restauree localement, SHA256 OK; compteurs 2/2843/8/0/2. Pas de restauration complete Auth/Storage.
- Migration distante 20261213183812, SQL strictement identique au fichier Git. Renommage du fichier uniquement pour aligner les historiques; aucun rejeu SQL.
- Site Vercel READY, dpl_8s61nwm4Q1yDTBqMsgfTsNVY2vVG, domaine dalil-tounes.com. Retour dpl_Gfm1Lbp8hJq5QJqnmU938NKqGWz4. Versions Edge precedentes : sync v55, submit v53. Branche PWA non modifiee. Aucun log error/fatal retourne au controle 30 min; aucun drain configure.
- SQL closed, RLS et droits controles, 2843 entreprises dont 1371 approved, 4 demandes Essentiel existantes preservees, workflow et files vides, aucun cron Essentiel. Aucun envoi commercial ni nouvelle depense.
- Statut : livraison technique hebergee; recette operationnelle a terminer. Aucun dossier pilote nominativement autorise; ne pas reutiliser les quatre demandes existantes. Restent les secrets et interrupteurs des workers, verification des automatismes Airtable, preuve UI publique, reception Resend, retour Artisan/Premium et nettoyage. Activation generale et cron soumis a accord distinct. Ne pas supprimer le schema ni les nouvelles inscriptions lors d'un retour arriere.
