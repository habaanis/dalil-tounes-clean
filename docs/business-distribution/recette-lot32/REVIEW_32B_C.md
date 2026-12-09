# Lot 32B/C — interfaces et préparation de recette

Candidat initial 8d416c6f8fb73a4f5fc26112250915f044add529; aucune activation. Partenariats, commandes et dépôts, mandats, points privés et apports, avec carte et traductions FR/AR. Montages indépendants uniquement dans la mini-app du professionnel vérifié; les cinq flags restent absents/false par défaut, le pilote historique inchangé. Derniers libellés de pertes, annulation et partage du tarif corrigés. Context/hook séparés du provider pour Fast Refresh. Montants exacts au format TND, commissions en points de base. Jeu de données géographiques autonome ODbL, sans coordonnées professionnelles, prêt à être distribué avec licence. Lanceur 31B durci : Docker local seulement, ports libres, arrêt immédiat en cas d'échec de démarrage, suppression des volumes temporaires.

28 contrôles ciblés exécutés dans l'isolat JS :
- PASS bilateral TN-only market and currency
- PASS fulfillment TN-only market and currency
- PASS network TN-only market and currency
- PASS all direct translation keys exist []
- PASS all dictionary values Arabic
- PASS three decimal formatting fr 0
- PASS three decimal formatting fr 1
- PASS three decimal formatting fr 1001
- PASS three decimal formatting fr 12345
- PASS three decimal formatting fr 100000000
- PASS three decimal formatting fr 10000000000000
- PASS three decimal formatting ar 0
- PASS three decimal formatting ar 1
- PASS three decimal formatting ar 1001
- PASS three decimal formatting ar 12345
- PASS three decimal formatting ar 100000000
- PASS three decimal formatting ar 10000000000000
- PASS reject invalid amount -1
- PASS reject invalid amount 0.5
- PASS reject invalid amount NaN
- PASS reject invalid amount Infinity
- PASS commission independent scale
- PASS settlement uses millimes
- PASS standalone public dataset contains only 24 governorates
- PASS no private professional data in geometry
- PASS distributed coordinates equal bundled dataset
- PASS runner aborts at setup failure
- PASS local daemon and port preflight

Contrôle de syntaxe TypeScript/ESLint/Vite, test navigateur et 179 essais PostgreSQL/Auth/REST non exécutés. Conteneur assistant : Node/tsc disponibles, Docker/psql/socket absents, réseau git indisponible (DNS). Aucun historique rejoué. Vérifier les dépendances, les flags, le téléchargement public du seul fond ODbL et la règle métier maintenance TN avant livraison. Aucune modification hébergée ou dépense.
