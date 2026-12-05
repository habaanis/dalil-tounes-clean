# Contrat de sécurité — partages et communications
Lot 4 · 5 décembre 2026 · proposition technique, non activée.

## Partage de contenus
- Réutiliser la source approuvée Business Services/Boutique ; refuser toute fiche non publiée, tout identifiant ambigu, publication future, monnaie d'un autre marché et lien externe fourni librement. Contrôler le propriétaire et le pilote actif avant et après lecture.
- France : vitrine publique par slug, paramètre boutique=1 / boutiqueProduct déjà utilisé par BoutiqueInteractive. Pour une prestation, lien vers vitrine tant que le lien profond spécifique n'est pas vérifié.
- Tunisie : URL permanente de la mini-appli telle que BusinessQr la construit, catalogue/produit/prestation renvoyant à la vitrine (pas de faux lien profond).
- Préparation du lien uniquement, sélection manuelle du texte. Réactualiser la source avant de préparer. Aucun envoi ni ouverture externe. Vérifier l'accès anonyme et le contenu visible avant activation.
- Invitations privées : accès au parcours Agenda déjà autorisé ; aucun jeton de capacité dans le catalogue, les campagnes, les liens courts, les statistiques ni l'historique.

## Autorisations et historique — modèle à valider avant migration
Pas de table supplémentaire de contacts. Référence au contact existant et au périmètre professionnel. Les données restent dans le projet de chaque marque.
- Événement d'autorisation par canal, finalité et coordonnée normalisée : identifiant, périmètre, contact, canal, état (autorisé/refusé/révoqué), source de preuve, version de la notice, horodatage serveur, référence privée de preuve. La source et l'horodatage sont établis par le serveur, pas par le formulaire client. Aucune autorisation marketing déduite d'un échange QR, d'un achat, d'un import ou d'un rendez-vous.
- Un refus prévaut pour la même destination et le même canal y compris pour les doublons. Une réautorisation exige une nouvelle preuve explicite, distincte et postérieure, et un contrôle de cohérence. Changement de coordonnée = nouvelle vérification. Pas d'envoi à partir d'une preuve absente, périmée ou contradictoire. SMS désactivé.
- Historique : brouillon, préparation, rappel manuel, action effectuée par le professionnel, confirmation prestataire vérifiée si elle existe. Jamais un lien copié ou une app ouverte ne prouve un envoi ou une livraison. Pas de numéro, adresse ou jeton d'invitation dans les journaux techniques. Historique par identifiant de contact ; droits d'accès, export et suppression à définir. Les justificatifs restent privés.
- Avant toute activation : valider droits serveur par établissement, transactions atomiques contre concurrence et doublons, portée du désabonnement, quotas, rétention, conformité locale FR/TN/AE, essais négatifs et révocation. Aucune migration, RLS ou Edge Function dans ce lot. World reste désactivé.
