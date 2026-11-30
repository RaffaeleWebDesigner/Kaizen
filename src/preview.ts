/**
 * Solo per l'anteprima (build con VITE_PREVIEW=1): dati di prova su un archivio separato,
 * niente service worker e sincronizzazione spenta. Non entra mai nella build normale.
 */
import { db } from './db';
import { createSession } from './lib/sessionUtils';
import { setSetting } from './lib/settings';
import { applyPlan } from './lib/hypertrophyPlan';
import { addDays, mondayOf, todayISO, weekdayMon } from './lib/dates';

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
  const plan: [number, 'A' | 'B' | 'C' | 'MIN'][] = [[-14, 'A'], [-13, 'B'], [-8, 'C'], [-7, 'A'], [-6, 'MIN'], [-1, 'C']];
  for (const [d, kind] of plan) {
    const date = addDays(monday, d);
    if (date >= today) continue;
    const id = await createSession(kind, date, { past: true });
    const s = await db.sessions.get(id);
    if (!s) continue;
    await db.sessions.put({
      ...s, status: 'done', endedAt: new Date(date + 'T20:00').getTime(), durationMin: kind === 'MIN' ? 14 : 38, feeling: 4,
      exercises: s.exercises.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x, done: true })) })),
    });
  }
  const fri = addDays(monday, 4);
  if (!(await db.matches.where('date').equals(fri).count())) await db.matches.add({ date: fri, time: '21:00', venue: 'casa' });
  await db.measurements.add({ date: addDays(monday, -7), weight: 59.6, fatPct: 9.4 });
  if (weekdayMon(today) === 0) { /* lunedì: niente da aggiungere */ }
  await db.settings.put({ key: 'previewSeeded', value: true });
}
