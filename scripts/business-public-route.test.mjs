import assert from 'node:assert/strict';
import test from 'node:test';
import { buildEntrepriseUrl, buildEntrepriseShareUrl, buildShortSharePath, buildShortShareUrl } from '../src/lib/slugify.ts';

// The three redirect regressions observed on the hosted preview.
const brokenRoutes = [
  [{nom:'RE/MAX City', slug:'re/max-city', ville:'Sfax'}, '/entreprise/sfax/re-max-city'],
  [{nom:'RE/MAX Lotophages — Djerba', slug:'re/max-lotophages-—-djerba', ville:'Djerba Midoun'}, '/entreprise/djerba-midoun/re-max-lotophages-djerba'],
  [{nom:'Dr. Youssef Bouaziz Clinic (Emergencies / General Practitioner / Home Visits)', slug:'dr.-youssef-bouaziz-clinic-(emergencies-/-general-practitioner-/-home-visits)', ville:'Al Intileka'}, '/entreprise/al-intileka/dr-youssef-bouaziz-clinic-emergencies-general-practitioner-home-visits'],
  [{nom:'Different Display Name', slug:'///stable-slug///', ville:'Tunis'}, '/entreprise/tunis/stable-slug'],
  [{nom:'Fixture Dots', slug:'bad..slug', ville:'Tunis'}, '/entreprise/tunis/fixture-dots'],
  [{nom:'Fixture Spaces', slug:'  custom-slug  ', ville:'Tunis'}, '/entreprise/tunis/custom-slug'],
  [{nom:'Cœur & Æther', slug:'old/path', ville:'Béja'}, '/entreprise/beja/c-ur-ther'],
];
for (const [row, expected] of brokenRoutes) {
  test(`public canonical: ${expected}`, () => {
    assert.equal(buildEntrepriseUrl(row), expected);
    assert.equal(buildEntrepriseShareUrl(row), 'https://dalil-tounes.com'+expected);
    // BusinessDetail replaces the browser path only when the two differ.
    assert.equal(buildEntrepriseUrl(row) !== expected, false);
  });
}
const existing = [
  [{nom:'Different Name',slug:'custom-slug',ville:'Hammamet'},'/entreprise/hammamet/custom-slug'],
  [{slug:'municipalité-de-kondar',ville:'Kondar'},'/entreprise/kondar/municipalité-de-kondar'],
  [{slug:'recette-des-finances-—-el-fahs',ville:'El Fahs'},'/entreprise/el-fahs/recette-des-finances-—-el-fahs'],
  [{slug:'golf-citrus'},'/p/golf-citrus'],
  [{nom:'Cœur École',ville:'Sousse'},'/entreprise/sousse/coeur-ecole'],
  [{},'/'],
];
for (const [row, expected] of existing) {
  test(`preserve: ${expected}`, () => assert.equal(buildEntrepriseUrl(row),expected));
}
test('short QR and client share routes unchanged',()=>{
  const row={slug:'custom-slug',slug_court:' public-short ',ville:'Sousse'};
  assert.equal(buildShortSharePath(row),'/cv/public-short');
  assert.equal(buildShortShareUrl(row),'https://dalil-tounes.com/cv/public-short');
  assert.equal(buildShortSharePath({slug:'custom-slug'}),'/p/custom-slug');
});
