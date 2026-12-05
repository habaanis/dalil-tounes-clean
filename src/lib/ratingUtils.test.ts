/**
 * Tests pour les utilitaires de nettoyage des notes Google
 */

import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';

import {
  cleanGoogleRating,
  cleanReviewCount,
  formatRating,
  cleanBusinessRatings,
  sortByRating,
  getTopRated
} from './ratingUtils.ts';

// Tests de nettoyage des notes
describe('cleanGoogleRating', () => {
  test('nettoie les virgules en points', () => {
    assert.equal(cleanGoogleRating('4,5'), 4.5);
    assert.equal(cleanGoogleRating('3,8'), 3.8);
    assert.equal(cleanGoogleRating('4,95'), 4.95);
  });

  test('accepte les nombres déjà formatés', () => {
    assert.equal(cleanGoogleRating('4.5'), 4.5);
    assert.equal(cleanGoogleRating(4.5), 4.5);
    assert.equal(cleanGoogleRating(4), 4);
  });

  test('gère les valeurs invalides', () => {
    assert.equal(cleanGoogleRating(null), 0);
    assert.equal(cleanGoogleRating(undefined), 0);
    assert.equal(cleanGoogleRating(''), 0);
    assert.equal(cleanGoogleRating('invalid'), 0);
    assert.equal(cleanGoogleRating('abc'), 0);
  });

  test('limite les valeurs entre 0 et 5', () => {
    assert.equal(cleanGoogleRating(6), 5);
    assert.equal(cleanGoogleRating(-1), 0);
    assert.equal(cleanGoogleRating('10'), 5);
  });

  test('gère les formats mixtes', () => {
    assert.equal(cleanGoogleRating('4,5/5'), 4.5);
    assert.equal(cleanGoogleRating('Note: 4,8'), 4.8);
    assert.equal(cleanGoogleRating('★4,7'), 4.7);
  });
});

// Tests de nettoyage du compteur d'avis
describe('cleanReviewCount', () => {
  test('nettoie les nombres', () => {
    assert.equal(cleanReviewCount('124'), 124);
    assert.equal(cleanReviewCount(124), 124);
    assert.equal(cleanReviewCount('1,234'), 1234);
  });

  test('gère les valeurs invalides', () => {
    assert.equal(cleanReviewCount(null), 0);
    assert.equal(cleanReviewCount(undefined), 0);
    assert.equal(cleanReviewCount(''), 0);
    assert.equal(cleanReviewCount('abc'), 0);
  });

  test('supprime les caractères non numériques', () => {
    assert.equal(cleanReviewCount('124 avis'), 124);
    assert.equal(cleanReviewCount('(456)'), 456);
  });

  test('ignore les nombres négatifs', () => {
    assert.equal(cleanReviewCount(-10), 0);
  });
});

// Tests de formatage
describe('formatRating', () => {
  test('formate une note avec étoile', () => {
    const result = formatRating(4.5, 124);
    assert.equal(result.display, '⭐ 4.5');
    assert.equal(result.full, '⭐ 4.5 (124 avis)');
    assert.equal(result.hasRating, true);
  });

  test('formate sans nombre d\'avis', () => {
    const result = formatRating(4.5);
    assert.equal(result.display, '⭐ 4.5');
    assert.equal(result.full, '⭐ 4.5');
    assert.equal(result.hasRating, true);
  });

  test('gère les notes nulles', () => {
    const result = formatRating(0);
    assert.equal(result.display, 'Non noté');
    assert.equal(result.full, 'Non noté');
    assert.equal(result.hasRating, false);
  });

  test('formate avec différentes locales', () => {
    const resultAr = formatRating(4.5, 124, 'ar');
    assert.ok((resultAr.full).includes('تقييمات'));

    const resultEn = formatRating(4.5, 124, 'en');
    assert.ok((resultEn.full).includes('reviews'));
  });
});

// Tests de nettoyage d'entreprises
describe('cleanBusinessRatings', () => {
  test('nettoie les notes d\'une entreprise', () => {
    const business = {
      id: '1',
      name: 'Test',
      note_google: '4,5',
      nombre_avis: '124'
    };

    const cleaned = cleanBusinessRatings(business);
    assert.equal(cleaned.note_google_clean, 4.5);
    assert.equal(cleaned.nombre_avis_clean, 124);
  });

  test('gère les colonnes avec espaces', () => {
    const business = {
      id: '1',
      name: 'Test',
      'Note Google Globale': '4,8',
      'Compteur Avis Google': '456'
    };

    const cleaned = cleanBusinessRatings(business);
    assert.equal(cleaned.note_google_clean, 4.8);
    assert.equal(cleaned.nombre_avis_clean, 456);
  });

  test('gère les données manquantes', () => {
    const business = {
      id: '1',
      name: 'Test'
    };

    const cleaned = cleanBusinessRatings(business);
    assert.equal(cleaned.note_google_clean, 0);
    assert.equal(cleaned.nombre_avis_clean, 0);
  });
});

// Tests de tri
describe('sortByRating', () => {
  test('trie par note décroissante', () => {
    const businesses = [
      { id: '1', note_google_clean: 3.5 },
      { id: '2', note_google_clean: 4.8 },
      { id: '3', note_google_clean: 4.2 }
    ];

    const sorted = sortByRating(businesses);
    assert.equal(sorted[0].note_google_clean, 4.8);
    assert.equal(sorted[1].note_google_clean, 4.2);
    assert.equal(sorted[2].note_google_clean, 3.5);
  });

  test('met les entreprises sans note en bas', () => {
    const businesses = [
      { id: '1', note_google_clean: 0 },
      { id: '2', note_google_clean: 4.5 },
      { id: '3', note_google_clean: 0 }
    ];

    const sorted = sortByRating(businesses);
    assert.equal(sorted[0].note_google_clean, 4.5);
    assert.equal(sorted[1].note_google_clean, 0);
    assert.equal(sorted[2].note_google_clean, 0);
  });
});

// Tests Top N
describe('getTopRated', () => {
  test('retourne le Top N', () => {
    const businesses = [
      { id: '1', nom: 'A', note_google: '3.5' },
      { id: '2', nom: 'B', note_google: '4.8' },
      { id: '3', nom: 'C', note_google: '4.2' },
      { id: '4', nom: 'D', note_google: '4.9' },
      { id: '5', nom: 'E', note_google: '3.8' }
    ];

    const top3 = getTopRated(businesses, 3);
    assert.equal((top3).length, 3);
    assert.equal(top3[0].note_google_clean, 4.9);
    assert.equal(top3[1].note_google_clean, 4.8);
    assert.equal(top3[2].note_google_clean, 4.2);
  });

  test('gère moins d\'entreprises que demandé', () => {
    const businesses = [
      { id: '1', nom: 'A', note_google: '4.5' },
      { id: '2', nom: 'B', note_google: '4.2' }
    ];

    const top10 = getTopRated(businesses, 10);
    assert.equal((top10).length, 2);
  });
});


