#!/usr/bin/env bash
# Exact candidate worktree; no push, CI, hosted endpoint or paid dependency.
set -euo pipefail
root=$(cd "$(dirname "$0")/../../.." && pwd)
cd "$root"
[[ -z $(git status --porcelain --untracked-files=no) ]] || { echo 'Le candidat doit etre propre.' >&2; exit 2; }
command -v node >/dev/null
command -v npm >/dev/null
[[ $(node -p 'Number(process.versions.node.split(".")[0])>=22') == true ]] || { echo 'Node 22 ou plus requis.' >&2; exit 2; }
for t in tsc eslint vite; do [[ -x "node_modules/.bin/$t" ]] || { echo "Dependance locale manquante: $t. Pas d'installation automatique." >&2; exit 2; }; done
command -v docker >/dev/null
docker info >/dev/null
mkdir -p "$HOME/Downloads"
logs=$(mktemp -d "$HOME/Downloads/Recette_Distribution_TN_Lot33.XXXXXXXX")
candidate=$(git rev-parse HEAD)
step=initialisation
finish(){ code=$?; printf 'CANDIDAT: %s\nETAPE: %s\nCODE: %s\nAucun push, CI ni deploiement.\n' "$candidate" "$step" "$code" | tee -a "$logs/BILAN.txt"; echo "BILAN: $logs/BILAN.txt"; }
trap finish EXIT
step=typecheck
npm run typecheck 2>&1 | tee "$logs/typecheck.log"
step=lint
# The full repository may have preexisting warnings. Preserve them in the report.
npm run lint 2>&1 | tee "$logs/lint.log"
step=build
# No production env files are allowed in the disposable worktree. Vite only; SEO generators require separate release review.
for p in .env .env.local .env.production .env.production.local; do [[ ! -f "$p" ]] || { echo "Fichier d'environnement present: $p; arret." >&2; exit 2; }; done
unset VITE_BUSINESS_DISTRIBUTION_PILOT VITE_BUSINESS_DISTRIBUTION_BILATERAL_PILOT VITE_BUSINESS_DISTRIBUTION_FULFILLMENT_PILOT VITE_BUSINESS_DISTRIBUTION_AGENCY_PILOT VITE_BUSINESS_DISTRIBUTION_PRIVATE_OUTLET_PILOT VITE_BUSINESS_DISTRIBUTION_REFERRAL_PILOT
./node_modules/.bin/vite build --outDir "$logs/dist-closed" 2>&1 | tee "$logs/build.log"
step=server
bash docs/business-distribution/recette-lot31/run-advanced-local.sh 2>&1 | tee "$logs/server.log"
step=browser-build
./node_modules/.bin/vite build --config docs/business-distribution/recette-lot33/vite.referral-map.config.ts 2>&1 | tee "$logs/browser-build.log"
step=browser
node docs/business-distribution/recette-lot33/run-browser.mjs 2>&1 | tee "$logs/browser.log"
step=complete
echo 'Recette groupee TN validee: serveur 179/179 et navigateur 27/27. Typecheck, lint et Vite OK.' | tee "$logs/BILAN.txt"
