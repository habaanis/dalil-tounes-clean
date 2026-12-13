# Harmonisation espaces professionnels — application nationale Dalil, lot 1
Base cb50f083013a3cecc282cf96a7f4f0aad83226f3. Candidat isolé, non publié.
Réutilise le sélecteur vérifié du candidat site, remplace les liens UUID génériques, garde de session explicite et remontage sur changement de compte, mise en page mobile sans largeur fixe. Les anciens outils Emploi, contacts, agenda et prestations sont conservés sans changement de droits, dans l'attente de leur transfert sécurisé. Le catalogue des candidats n'est plus présenté comme vide sans lecture.
Tests d'ancrage et comparaison Git uniquement. Recette typecheck/lint/build et navigateur requise. Aucun changement de production, de base, d'administration ou d'abonnement.

## Lot 2
Port exact du compte personnel et du sélecteur partagé depuis le candidat site 7c5aa92f39c773d1edd18fc2be8ab5e4b4e98bfc. Route générale /dashboard/entreprise conservée; outils métier déplacés vers la mini-appli individuelle; services publics Emploi conservés. Les liens tab existants sont transmis à la destination qui vérifie ses propres droits. Recette obligatoire de navigation inter-domaines, notification et réauthentification; aucun transfert de jeton. Pas de suppression des composants métier ni de changement de base. Compilation non exécutée.
