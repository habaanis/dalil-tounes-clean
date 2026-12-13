# Dalil Tounes - livraison Essentiel

Base : 9266dc10a055af6b1eecfd649f3971acf4d3c4f3.

620 assertions cumulees (tests simules, PostgreSQL sur fixtures, DOM local). Resultats des 16 dernieres assertions et des 62 controles de sources rapportes par le proprietaire. Ce n'est pas une validation du schema heberge complet.

Migration candidate testee sur fixture; fichier historise cree par le CLI, non applique. Les nouvelles fonctions Edge imposent le JWT; verrous de fonctionnement fermes par defaut. Pas de cron ni de deploiement.

Avant mise en service : securiser la selection du dossier pilote (les workers generaux ne doivent pas traiter les files reelles lors de la recette), verifier le schema complet et les droits, sauvegarder, valider la livraison reelle des courriels et le retour vers le synchroniseur payant. Fusion, migration hebergee, deploiement et activation soumis a autorisation.

## Perimetre de recette hebergee
Le verrou SQL release_scope commence en mode closed. Les 13 nouveaux controles de fixture du perimetre pilote sont reussis. Seul un administrateur de base peut choisir un UUID de demande autorisee (mode pilot); les workers et la reservation ne peuvent pas selectionner les autres dossiers. Le passage au mode general necessite une autorisation distincte. Un changement de mode n'annule pas un appel externe deja parti : arreter les ticks et attendre la fin des traitements en cours avant modification du perimetre. Aucune activation, aucun cron et aucune emission reelle par cette recette.
