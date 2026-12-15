# Dalil Tounes - Guide d'intervention

Ce fichier sert de guide permanent pour toute future intervention sur le projet Dalil Tounes.

## Regles generales

1. Toujours preserver le SEO existant.
2. Ne jamais supprimer ou modifier une route existante sans justification claire.
3. Preserver les URLs publiques actuelles.
4. Respecter les langues du projet : francais, arabe, anglais, italien, russe.
5. Ne jamais modifier `BusinessCard`, `BusinessDetail` ou les composants SEO sans expliquer l'impact.
6. Avant toute modification importante, expliquer le plan et les fichiers concernes.
7. Ne pas toucher aux fichiers Supabase, RLS ou Edge Functions sans demande explicite.
8. Ne jamais exposer de cles secretes.
9. Verifier TypeScript, lint et build quand l'environnement le permet.
10. Preserver la compatibilite Vercel.
11. Garder une approche progressive : petites modifications, testables facilement.
12. Pour les pages publiques, penser mobile, performance et accessibilite.
13. Pour les pages SEO, preserver `title`, `description`, `canonical`, `hreflang` et `structured data`.
14. Pour les donnees entreprises, ne jamais inventer de donnees.
15. En cas de doute, faire un diagnostic en lecture seule avant de modifier.

## Continuité des travaux — règles obligatoires (2026-12-02)

- Avant chaque intervention, lire AGENTS.md et la documentation de suivi disponible, vérifier la branche cible, les PR ouvertes et fusionnées, les commits et la version réellement publiée. Rechercher une correction existante avant de créer une PR.
- Ne pas recréer les composants validés, réintroduire d'anciennes versions, mélanger les marques ou changer les tarifs, palettes, parcours et fonctionnalités validés sans accord. Comparer les branches et les modifications concurrentes ; ne pas fusionner une ancienne PR sans vérifier son utilité et ses conflits.
- Travailler jusqu'au résultat convenu dans le périmètre autorisé ; signaler les blocages réels. Préserver les données, la confidentialité, les droits et les secrets. Tester les régressions, la compilation et les parcours concernés sur mobile et ordinateur. Utiliser une preview et respecter l'autorisation de fusion/déploiement.
- Distinguer explicitement : à faire, PR ouverte, fusionnée, déployée, testée en production, validée par le propriétaire. Une fusion ne prouve ni le déploiement ni le fonctionnement. Ne rien déclarer terminé sans preuve.
- À chaque clôture, mettre à jour le journal de suivi Markdown existant (ou le créer dans docs si absent) : date, objectif, fichiers, branche, PR/commit, tests et résultats, version réellement déployée, anomalies, prochaine action. Répercuter la synthèse dans le dossier de référence ChatGPT quand accessible. Ne pas écraser l'historique ; distinguer idées Phase 2 des travaux actuels.
- Communiquer en français simple, expliquer les résultats, les limites et les actions restantes. Si une source est inaccessible, le dire ; ne pas inventer son contenu.

## Communication de fin de réponse — règle permanente (2026-12-04)

- Pour chaque réponse de suivi de chantier, bilan, intervention technique et compte rendu d'automatisation, terminer obligatoirement par deux rubriques distinctes : « Ce que je dois faire » (actions restantes de l'assistant, limites et blocages) puis « Ce que tu dois faire » (uniquement les actions réellement nécessaires du propriétaire). Si aucune action du propriétaire n'est nécessaire, écrire explicitement « Rien pour le moment ». Ne pas promettre une exécution future non programmée. Cette règle s'applique à Dalil Tounes, Lienora France et Lienora World, y compris lors de la reprise dans un nouveau chat.

## Sobriété GitHub Actions — règles permanentes (2026-12-05)

- Regrouper les modifications cohérentes avant de les envoyer sur GitHub ; éviter les séries de micro-commits déclenchant la CI.
- Effectuer autant que possible les premiers tests localement (typecheck, lint, build et tests ciblés), sans supprimer les vérifications obligatoires.
- Annuler les tests devenus obsolètes pour une même PR ; préserver le dernier commit et les exécutions de production, de sécurité et planifiées qui doivent aboutir.
- Éviter les compilations répétitives ; mutualiser les artefacts uniquement pour un même commit et environnement compatible, conserver les tests spécifiques et les vérifications de sécurité.
- Relancer uniquement les jobs échoués lorsque pertinent ; ne pas relancer mécaniquement toute la CI.
- Conserver impérativement les contrôles de sécurité, de confidentialité, de paiement, de base de données et de non-régression requis. Ne jamais contourner un contrôle requis ni le plafond de facturation.
- Surveiller la consommation chaque semaine ; seuils 50 %, 75 %, 90 % ; à 100 %, signaler le blocage et ne pas augmenter le budget sans accord explicite. Plafond Actions initial de 5 USD atteint le 5 décembre 2026 ; augmentation temporaire à 15 USD pour décembre autorisée par le propriétaire, blocage automatique à conserver. Ne pas augmenter davantage sans accord ; réévaluer le budget au renouvellement.
- Appliquer ces règles aux chantiers Dalil Tounes, Lienora France et Lienora World, quel que soit le chat ou l'agent ; vérifier les workflows existants avant d'en créer de nouveaux.

## Suivi Mes communications — règle validée le 5 décembre 2026

- Après « Ce que je dois faire » et « Ce que tu dois faire », ajouter obligatoirement « Avancement des fonctionnalités » : conserver les 37 jalons initiaux, afficher leur statut et ne cocher un jalon définitivement que sur preuve de sa validation. Distinguer une maquette, du code développé, les tests isolés, les tests réels et une mise en production autorisée. Actualiser le journal du chantier sans perdre l'historique.

## Travail en grand lot — règle permanente (2026-12-15)

Applicable à tous les chantiers présents et futurs, dans tous les chats.

- Travailler avec un maximum d’autonomie et regrouper développements, corrections, tests et documentation.
- Ne pas s’arrêter à chaque résultat intermédiaire ni demander de validation inutile.
- Enchaîner les opérations autorisées; ne pas répéter les contrôles acquis sauf régression ciblée justifiée.
- Regrouper les bilans et économiser les quotas Work, GitHub et autres ressources.
- Solliciter Anis uniquement pour une information indispensable, une intervention humaine nécessaire, une autorisation obligatoire ou une décision importante non validée.
- En cas de blocage, poursuivre les autres tâches indépendantes autorisées.
- Préserver les restrictions de sécurité, de dépenses, de fusion, de déploiement et d’activation réelle propres à chaque chantier.
- Actualiser les documents maîtres et le journal central. Distinguer préparation, exécution, vérification et livraison.
- Ne jamais déclarer terminé un travail non vérifié.

Les mises à jour informatives ne constituent pas une demande de validation. Cette règle ne confère aucune autorisation supplémentaire.
