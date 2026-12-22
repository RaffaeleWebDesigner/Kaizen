/**
 * Solo per l'anteprima (build con VITE_PREVIEW=1): dati di prova su un archivio separato,
 * niente service worker e sincronizzazione spenta. Non entra mai nella build normale.
 */
import { db } from './db';
import { createSession } from './lib/sessionUtils';
import { setSetting } from './lib/settings';
import { ensureAthletic } from './lib/athleticPlan';
import { createRun, stepDone } from './lib/run';
import { applyPlan } from './lib/hypertrophyPlan';
import { addDays, mondayOf, todayISO } from './lib/dates';

export async function seedPreview(): Promise<void> {
  if (await db.settings.get('previewSeeded')) return;
  await applyPlan();
  await setSetting('letterPrompted', true);
  await setSetting('letterCurrent', { text: 'Lo faccio per stare bene in campo e per me.', at: Date.now() });
  await setSetting('gymDays', [0, 1, 6]);
  await setSetting('lastBackupAt', Date.now());
  const today = todayISO();
  const monday = mondayOf(today);
  // ultime settimane: lun A, mar B, dom C (qualcuna saltata, per realismo)
  const plan: [number, 'A' | 'B' | 'C' | 'MIN'][] = [[-21, 'A'], [-20, 'B'], [-15, 'C'], [-14, 'A'], [-13, 'B'], [-8, 'C'], [-7, 'A'], [-6, 'MIN'], [-1, 'C']];
  for (const [d, kind] of plan) {
    const date = addDays(monday, d);
    if (date >= today || (d === -1 && !location.search.includes('prima'))) continue;
    const id = await createSession(kind, date, { past: true });
    const s = await db.sessions.get(id);
    if (!s) continue;
    await db.sessions.put({
      ...s, status: 'done', endedAt: new Date(date + 'T20:00').getTime(), durationMin: kind === 'MIN' ? 14 : 38, feeling: 4,
      exercises: s.exercises.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x, done: true })) })),
    });
  }
  // piano forza e corsa: nell'anteprima è già alla seconda settimana (?prima = come sarà fino al 10 gennaio)
  if (!location.search.includes('prima')) {
    await setSetting('athletic', { start: addDays(monday, -7) });
    await ensureAthletic(today);
    await setSetting('calf', { visit: addDays(monday, -30), lights: [-28, -17, -11, -10, -7, -4, -1].map((d) => ({ date: addDays(monday, d), light: 'green' as const })), tests: [{ date: addDays(monday, -9), left: 12, right: 14 }] });
    const id = await createRun(addDays(monday, -1), 1, true, { sprint: 1 });
    let run = (await db.sessions.get(id))!.run!;
    while (run.idx < run.steps.length) run = stepDone(run, 0);
    await db.sessions.update(id, { status: 'done', durationMin: 35, feeling: 4, run });
    for (const [d, km, bpm] of [[-17, 3, 152], [-11, 3.06, 151], [-4, 3.1, 150]]) {
      const easy = await createRun(addDays(monday, d), 0, true);
      const r = (await db.sessions.get(easy))!.run!;
      await db.sessions.update(easy, { status: 'done', durationMin: 27, run: { ...r, idx: r.steps.length, steps: r.steps.map((x) => ({ ...x, done: true })), watch: { km, sec: 1200, bpm } } });
    }
  }
  await db.matches.add({ date: addDays(monday, 11), time: '21:00', venue: 'casa' });
  await db.measurements.add({ date: addDays(monday, -7), weight: 59.6, fatPct: 9.4 });
  // stagione iniziata 3 settimane fa: si vede il primo boss in campo
  await setSetting('season', { start: addDays(monday, -21) });
  // proteine e creatina: ultimi giorni segnati, oggi a metà
  for (let i = 1; i <= 9; i++) {
    const date = addDays(today, -i);
    const at = (h: number) => new Date(`${date}T${String(h).padStart(2, '0')}:15`).getTime();
    const pills = i === 4 ? 2 : 3;
    await db.settings.put({ key: `supp:${date}`, value: { creatine: [8, 13, 20].slice(0, pills).map(at), protein: [{ g: 22, at: at(10), shake: true }, { g: 30, at: at(13) }, { g: 35, at: at(20) }].slice(0, i % 3 === 0 ? 2 : 3) } });
  }
  await db.settings.put({ key: `supp:${today}`, value: { creatine: [new Date(`${today}T08:10`).getTime()], protein: [{ g: 22, at: new Date(`${today}T08:15`).getTime(), shake: true }, { g: 20, at: new Date(`${today}T11:00`).getTime() }] } });
  // la prima apertura mostra la festa del livello
  try { localStorage.setItem('kz-level-seen', '1'); } catch { /* niente */ }
  await db.settings.put({ key: 'previewSeeded', value: true });
}
