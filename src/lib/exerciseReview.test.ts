import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../db';
import { seedIfEmpty } from '../seed';
import { ensureMachines, ensureV2, ensureV3 } from '../migrations';
import { GUIDE } from './exerciseGuide';
import { ensureGuide } from './hypertrophyPlan';
import { ensureExerciseReview } from './exerciseReview';

const byName = async (n: string) => (await db.exercises.toArray()).find((e) => e.name === n)!;
const subNames = async (n: string) => {
  const all = await db.exercises.toArray();
  return (all.find((e) => e.name === n)!.substituteIds).map((id) => all.find((e) => e.id === id)!.name);
};

describe('ricontrollo esercizi', () => {
  it('corregge varianti e testi vecchi, rispetta i testi modificati a mano', async () => {
    await seedIfEmpty(false);
    await ensureV2();
    await ensureV3();
    await ensureMachines();
    await ensureGuide();
    // simula un archivio con le vecchie varianti sbagliate e i vecchi testi
    const curl = await byName('Curl con bilanciere EZ');
    const rem = await byName('Rematore con manubrio');
    await db.exercises.update(curl.id!, { substituteIds: [rem.id!] });
    const face = await byName('Face pull al cavo alto');
    await db.exercises.update(face.id!, { howTo: 'Cavo all\'altezza della fronte, corda con presa a pollici verso di te. Fai un passo indietro, tira la corda verso la fronte aprendo i gomiti in alto e ruotando le mani indietro, come per mostrare i bicipiti. Torna lento.' });
    const calf = await byName('Calf raise in piedi a una gamba');
    await db.exercises.update(calf.id!, { howTo: 'Testo scritto da Raffa' });

    await ensureExerciseReview();
    await ensureExerciseReview(); // idempotente

    const curlSubs = await subNames('Curl con bilanciere EZ');
    expect(curlSubs).not.toContain('Rematore con manubrio');
    expect(curlSubs).toEqual(expect.arrayContaining(['Curl con manubri su panca inclinata', 'Curl a martello con manubri', 'Curl al cavo basso']));
    expect(await subNames('Stacco rumeno con manubri')).not.toContain('Goblet squat');
    expect(await subNames('Goblet squat')).not.toContain('Stacco rumeno con manubri');
    expect(await subNames('Face pull al cavo alto')).not.toContain('Rematore con manubrio');
    expect(await subNames('Leg curl a una gamba')).toContain('Nordic curl');

    expect((await byName('Face pull al cavo alto')).howTo).toBe(GUIDE.find((g) => g.key === 'face')!.howTo);
    expect((await byName('Calf raise in piedi a una gamba')).howTo).toBe('Testo scritto da Raffa');
    // nessun esercizio rimanda a se stesso, nessun doppione nelle varianti
    for (const e of await db.exercises.toArray()) {
      expect(e.substituteIds).not.toContain(e.id);
      expect(new Set(e.substituteIds).size).toBe(e.substituteIds.length);
    }
  });
});
