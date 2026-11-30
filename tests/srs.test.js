// Répétition espacée : une notion n'est « maîtrisée » qu'après deux réussites ESPACÉES.
import { describe, it, expect } from 'vitest';
import { newSrs, applyGrade, isMastered, needsReview } from '../src/core/srs.js';

describe('répétition espacée', () => {
  it('deux réussites le même jour ne suffisent pas', () => {
    let s = newSrs('2026-12-01');
    s = applyGrade(s, 2, '2026-12-01');
    s = applyGrade(s, 2, '2026-12-01');
    expect(s.reps).toBe(1);
    expect(isMastered(s)).toBe(false);
    expect(s.due).toBe('2026-12-04');
  });
  it('deux réussites à des jours différents : maîtrisé', () => {
    let s = applyGrade(newSrs('2026-12-01'), 2, '2026-12-01');
    s = applyGrade(s, 2, '2026-12-04');
    expect(s.reps).toBe(2);
    expect(isMastered(s)).toBe(true);
    expect(s.due).toBe('2026-12-11');
  });
  it('un échec remet à zéro, puis une réussite le même jour compte comme la première', () => {
    let s = applyGrade(newSrs('2026-12-01'), 2, '2026-12-01');
    s = applyGrade(s, 2, '2026-12-04');
    s = applyGrade(s, 0, '2026-12-11');
    expect(s.reps).toBe(0);
    expect(needsReview(s)).toBe(true);
    expect(s.due).toBe('2026-12-12');
    s = applyGrade(s, 2, '2026-12-11');
    expect(s.reps).toBe(1);
    expect(isMastered(s)).toBe(false);
  });
  it('« difficile » rapproche la prochaine révision', () => {
    let s = applyGrade(newSrs('2026-12-01'), 2, '2026-12-01');
    s = applyGrade(s, 1, '2026-12-04');
    expect(s.due).toBe('2026-12-08');
    expect(isMastered(s)).toBe(false);
  });
});
