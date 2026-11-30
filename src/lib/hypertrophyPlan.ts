import { db, type Exercise, type Template, type TemplateRow } from '../db';
import { idFromKey } from '../sync/ids';
import { GUIDE, findExercise, type GuideEntry } from './exerciseGuide';

/** Riga della scheda: chiave della guida, serie, fascia di ripetizioni, carico di partenza, recupero. */
type PlanRow = [key: string, sets: number, repMin: number, repMax: number, startLoad: number, restSec: number];

export const PLAN_ID = 'ipertrofia-12';
export const PLAN_NAME = 'Scheda Ipertrofia · 12 settimane';

/**
 * Full body 3 volte a settimana, rotazione A → B → C sempre uguale per 12 settimane.
 * Ogni muscolo grande lavora 2-3 volte a settimana, circa 9-12 serie allenanti a settimana.
 */
export const PLAN: { code: 'A' | 'B' | 'C'; name: string; focus: string; rows: PlanRow[] }[] = [
  {
    code: 'A', name: 'Seduta A · petto, dorso, quadricipiti', focus: 'Spinta e tirata orizzontale, gambe sul quadricipite',
    rows: [
      ['panca', 3, 6, 10, 30, 150],
      ['rem_incl', 3, 8, 12, 8, 120],
      ['bulgaro', 3, 8, 12, 4, 120],
      ['alzate', 3, 12, 20, 3, 60],
      ['french_cavo', 3, 10, 20, 15, 75],
      ['curl_incl', 2, 10, 15, 5, 60],
    ],
  },
  {
    code: 'B', name: 'Seduta B · trazioni, spalle, femorali', focus: 'Tirata e spinta verticale, gambe sul femorale',
    rows: [
      ['trazioni', 3, 4, 10, 0, 150],
      ['shoulder', 3, 8, 12, 6, 120],
      ['rdl', 3, 8, 12, 10, 120],
      ['lat', 2, 10, 15, 45, 90],
      ['legcurl', 2, 10, 15, 15, 75],
      ['crunch_cavo', 3, 10, 15, 30, 60],
    ],
  },
  {
    code: 'C', name: 'Seduta C · petto alto, dorso, braccia', focus: 'Petto alto, dorso, gambe e braccia',
    rows: [
      ['panca_man', 3, 8, 12, 8, 120],
      ['pulley', 3, 10, 15, 45, 90],
      ['goblet', 3, 10, 15, 12, 90],
      ['dip', 3, 6, 12, 0, 120],
      ['face', 2, 12, 20, 15, 60],
      ['curl_cavo', 2, 10, 20, 15, 60],
    ],
  },
];

const byKey = new Map(GUIDE.map((g) => [g.key, g]));

export function guideEntry(key: string): GuideEntry {
  const g = byKey.get(key);
  if (!g) throw new Error(`Esercizio della scheda senza guida: ${key}`);
  return g;
}

/** Id fisso per un esercizio aggiunto dalla guida: uguale su iPhone e PC, così la sync non crea doppioni. */
export const guideExerciseId = (key: string) => idFromKey(`exercise:${key}`);

function newExercise(g: GuideEntry, all: Exercise[]): Exercise {
  const { subs = [], ...seed } = g.seed!;
  const substituteIds = subs
    .map((n) => all.find((e) => e.name.toLowerCase() === n.toLowerCase())?.id)
    .filter((x): x is number => typeof x === 'number');
  return { id: guideExerciseId(g.key), name: g.name, ...seed, substituteIds, muscles: g.muscles, howTo: g.howTo, tips: g.tips };
}

/** Aggiunge descrizione e trucchi a un esercizio che non li ha ancora (non tocca carichi o impostazioni). */
function guidePatch(e: Exercise, g: GuideEntry): Partial<Exercise> | null {
  if (e.howTo) return null;
  return { muscles: g.muscles, howTo: g.howTo, tips: g.tips };
}

/**
 * Catalogo completo con la guida. Gira una volta per dispositivo.
 * - Esercizi già presenti (anche quelli aggiunti a mano, come il French press al cavo basso): solo descrizione e trucchi.
 * - Esercizi nuovi: aggiunti con id fisso. Il French press non viene mai aggiunto qui, perché potrebbe
 *   esistere già sull'altro dispositivo e non essere ancora arrivato con la sync: lo aggiunge la scheda se manca.
 */
export async function ensureGuide(): Promise<void> {
  if (await db.settings.get('guideAdded')) return;
  await db.transaction('rw', [db.settings, db.exercises], async () => {
    if (await db.settings.get('guideAdded')) return;
    const all = await db.exercises.toArray();
    for (const g of GUIDE) {
      const found = findExercise(all, g);
      if (found) {
        const patch = guidePatch(found, g);
        if (patch) await db.exercises.update(found.id!, patch);
      } else if (g.seed && g.key !== 'french_cavo') {
        const ex = newExercise(g, all);
        if (!(await db.exercises.get(ex.id!))) {
          await db.exercises.add(ex);
          all.push(ex);
        }
      }
    }
    await db.settings.put({ key: 'guideAdded', value: true });
  });
}

export interface PlanBackup {
  at: number;
  templates: Pick<Template, 'code' | 'name' | 'rows'>[];
}

/** Applica la scheda ai modelli A, B, C. La seduta minima resta com'è. Salva i modelli di prima per poterli ripristinare. */
export async function applyPlan(): Promise<void> {
  await db.transaction('rw', [db.settings, db.exercises, db.templates], async () => {
    const all = await db.exercises.toArray();
    const ids: Record<string, number> = {};
    for (const p of PLAN) {
      for (const [key] of p.rows) {
        const g = guideEntry(key);
        let ex = findExercise(all, g);
        if (ex) {
          const patch = guidePatch(ex, g);
          if (patch) await db.exercises.update(ex.id!, patch);
          if (ex.archived) await db.exercises.update(ex.id!, { archived: false });
        } else {
          ex = newExercise(g, all);
          await db.exercises.put(ex);
          all.push(ex);
        }
        ids[key] = ex.id!;
      }
    }

    const templates = await db.templates.toArray();
    if (!(await db.settings.get('planBackup'))) {
      const backup: PlanBackup = {
        at: Date.now(),
        templates: templates.filter((t) => t.code !== 'MIN').map(({ code, name, rows }) => ({ code, name, rows })),
      };
      await db.settings.put({ key: 'planBackup', value: backup });
    }

    for (const p of PLAN) {
      const rows: TemplateRow[] = p.rows.map(([key, sets, repMin, repMax, startLoad, restSec]) => ({ exerciseId: ids[key], sets, repMin, repMax, startLoad, restSec }));
      const t = templates.find((x) => x.code === p.code);
      if (t) await db.templates.update(t.id!, { name: p.name, rows });
      else await db.templates.add({ code: p.code, name: p.name, rows });
    }
    await db.settings.put({ key: 'planApplied', value: { id: PLAN_ID, at: Date.now() } });
  });
}

/** Rimette i modelli A, B, C di prima della scheda. */
export async function restorePlan(): Promise<boolean> {
  return db.transaction('rw', [db.settings, db.templates], async () => {
    const backup = (await db.settings.get('planBackup'))?.value as PlanBackup | undefined;
    if (!backup) return false;
    const templates = await db.templates.toArray();
    for (const b of backup.templates) {
      const t = templates.find((x) => x.code === b.code);
      if (t) await db.templates.update(t.id!, { name: b.name, rows: b.rows });
    }
    await db.settings.delete('planBackup');
    await db.settings.delete('planApplied');
    return true;
  });
}
