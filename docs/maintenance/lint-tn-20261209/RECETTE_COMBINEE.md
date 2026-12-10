# Candidat combine de recette locale — 2026-12-09

Base commune : 9df227664c5c08278323d1ed31eed7005e6e1e8a.
Distribution TN validee a 206/206 sur le candidat c3e9e4770bdf28d4ed3ffc1faf8a80bc8194cfff (bilan proprietaire RepriseV7).
Maintenance lots 1 a 7 : 59b4351baba52e76714db948cffe2c44cbed1e5b ; 227 erreurs historiquement ciblees, nombre non mesure.

Comparaison exhaustive des arbres Git : 108 chemins Distribution modifies, 82 chemins maintenance modifies, intersection vide. Le package-lock.json est identique. Le candidat combine reprend les blobs exacts des deux arbres, plus cette note, sans changement des composants Distribution, des fichiers serveur, des migrations, des permissions ou des dependances. Les tests Distribution restent acquis pour leur candidat exact ; l'integration globale et les regressions pertinentes restent a verifier.

Recette isolee : lint global (JSON et texte), TypeScript global, compilation Vite locale sans execution des scripts SEO qui interrogent Supabase. Aucun appel a la base hebergee, aucun test distant, aucun deploiement, aucun deplacement de branche. Le build SEO complet et les controles pertinents avant publication restent obligatoires. Ne pas fusionner automatiquement.
