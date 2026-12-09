# Lot 31B — recette serveur groupée TN

Candidat uniquement, sans changement hébergé. Correction : le latch de revue reste obligatoire à l'installation, mais n'est plus exigé dans le contrôle de maintenance fictive lors des transactions HTTP suivantes. Ce contrôle reste fermé par défaut, réservé à la base jetable, avec ACL privées. Le générateur accepte un dernier étage de recette pour éviter d'installer des fonctions inutiles dans un scénario antérieur.

179 assertions HTTP prévues, sept suites dérivées des sources France suivantes. Les montants numériques minor restent inchangés et sont lus en millimes; le prix saisi 8,00 EUR devient 0,800 TND pour conserver les valeurs de vérification. Les scopes producteurs/revendeurs/agents utilisent des identifiants texte non UUID. Deux assertions TN supplémentaires couvrent l'identité textuelle et l'absence de maintenance fictive. Les sources réelles ne sont pas modifiées.

- `test-bilateral-http.mjs`: 28 assertions prévues; source `4c0f26dc9eedabfcb5387213a712f91fd0bf957d`.
- `test-fulfillment-http.mjs`: 46 assertions prévues; source `258e0c3d0151d644de983a49148bfb1db8554cf1`.
- `test-closed-reconciliation-http.mjs`: 30 assertions prévues; source `7cabba92638c8b45122d01e4b273fb5f69cf1925`.
- `test-emergency-close-http.mjs`: 12 assertions prévues; source `afc61fc76ea38a6a8cde19f7b50af8198e1127cb`.
- `test-agency-pilot-http.mjs`: 22 assertions prévues; source `f4078576a25644dc7b0e47b2dcdbd8a951caa60e`.
- `test-private-outlet-http.mjs`: 20 assertions prévues; source `64d7722a1ccba7f4e201cb60139ab863d5cacf65`.
- `test-referral-pilot-http.mjs`: 21 assertions prévues; source `cc5fe3fd8a667dc682268934b39d07562e4e2c99`.

Validation réalisée : transformation des sept suites, comptage des assertions et analyse syntaxique JavaScript en isolat, sans exécution des suites. Aucun PostgreSQL, Docker ni GoTrue disponible dans l'environnement assistant actuel. Ne pas considérer les 179 assertions comme réussies. Le lanceur local `bash docs/business-distribution/recette-lot31/run-advanced-local.sh` utilise uniquement les images locales épinglées, un réseau Docker temporaire, des ports loopback, des bases dédiées, des utilisateurs fictifs et une suppression des conteneurs de recette après chaque suite. Il s'arrête sur le premier échec; pas de compilation ni CI distante. Le script shell n'a pas encore été exécuté. La règle de maintenance réelle et les interfaces FR/AR restent à finaliser.
