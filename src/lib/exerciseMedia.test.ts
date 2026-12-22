import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { GUIDE } from './exerciseGuide';
import { PHOTO_KEYS, exercisePhotos } from './exerciseMedia';

describe('foto degli esercizi', () => {
  it('ogni esercizio della guida ha le foto, tranne il Copenhagen e il rinforzo del polpaccio', () => {
    const missing = GUIDE.filter((g) => !PHOTO_KEYS.has(g.key)).map((g) => g.key);
    expect(missing).toEqual(['calf_due', 'calf_uno', 'soleo', 'calf_iso', 'calf_iso_uno', 'copenhagen']);
  });
  it('i file esistono e il nome porta alle foto giuste', () => {
    for (const k of PHOTO_KEYS) for (const n of [0, 1]) expect(existsSync(`public/esercizi/${k}-${n}.webp`)).toBe(true);
    for (const g of GUIDE.filter((x) => PHOTO_KEYS.has(x.key))) expect(exercisePhotos(g.name)?.[0]).toMatch(new RegExp(`/${g.key}-0\\.webp$`));
  });
  it('riconosce anche i nomi scritti a mano', () => {
    expect(exercisePhotos('French press cavo corda')?.[0]).toMatch(/french_cavo-0/);
    expect(exercisePhotos('Esercizio inventato')).toBeNull();
  });
});
