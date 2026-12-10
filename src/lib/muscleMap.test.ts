import { describe, expect, it } from 'vitest';
import { GUIDE } from './exerciseGuide';
import { EXERCISE_MUSCLES, MUSCLE_NAMES, musclesFor } from './muscleMap';
import { BACK, FRONT } from './muscleAtlas';
import { bodySvg } from './muscleSvg';

describe('mappa muscoli', () => {
  it('ogni esercizio della guida ha i suoi muscoli', () => {
    for (const g of GUIDE) {
      const t = EXERCISE_MUSCLES[g.key];
      expect(t, g.key).toBeTruthy();
      expect(t.p.length, g.key).toBeGreaterThan(0);
    }
  });
  it('ogni muscolo usato è disegnato e ha un nome', () => {
    const drawn = new Set([...FRONT, ...BACK].map((p) => p.id).filter(Boolean));
    for (const t of Object.values(EXERCISE_MUSCLES)) for (const m of [...t.p, ...t.s]) {
      expect(drawn.has(m), m).toBe(true);
      expect(MUSCLE_NAMES[m]).toBeTruthy();
    }
  });
  it('trova i muscoli dal nome', () => {
    expect(musclesFor('Panca inclinata con manubri')?.p).toEqual(['pec_clav']);
    expect(musclesFor('Esercizio inventato')).toBeNull();
  });
  it('colora solo i muscoli giusti', () => {
    const svg = bodySvg('front', ['pec_clav'], ['delt_ant'], 'x');
    expect(svg.match(/url\(#xp\)/g)?.length).toBe(2); // capo clavicolare, a sinistra e a destra (stesso gruppo specchiato)
  });
});

describe('elenco muscoli', () => {
  it('raggruppa i capi dello stesso muscolo', async () => {
    const { muscleList } = await import('./muscleMap');
    expect(muscleList(['pec_stern', 'pec_abd', 'delt_ant'])).toBe('Gran pettorale: capo sternale (petto medio), fasci bassi (petto basso) · Deltoide anteriore');
  });
});
