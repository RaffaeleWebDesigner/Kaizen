import { db, type Exercise, type Template, type TemplateRow } from '../db';
import { idFromKey } from '../sync/ids';
import { GUIDE, findExercise, type GuideEntry } from './exerciseGuide';

/** Riga della scheda: chiave della guida, serie, fascia di ripetizioni, carico di partenza, recupero. */
export type PlanRow = [key: string, sets: number, repMin: number, repMax: number, startLoad: number, restSec: number];

export const PLAN_ID = 'calcio-forza-12';
export const PLAN_NAME = 'Scheda Forza, muscolo e calcio · 12 settimane (v3)';

/**
 * Forza, muscolo e calcio. 3 sedute fisse per 12 settimane, pensate attorno a
 * allenamento di calcio il mercoledì e partita il venerdì:
 * A (lunedì) gambe pesanti lontano dalla partita, B (martedì) solo parte alta,
 * C (domenica) potenza, atletismo e parte alta.
 *
 * v3 (2/12/2026, approvata da Raffa): più serie per schiena, spalle e bicipiti (v2),
 * panca piana con manubri al posto del bilanciere (polsi, niente rack), alzate al cavo
 * in A, fasce di ripetizioni più larghe dove c'erano fermi. Gambe invariate per il calcio.
 */
export const PLAN: { code: 'A' | 'B' | 'C'; name: string; focus: string; rows: PlanRow[] }[] = [
  {
    code: 'A', name: 'Seduta A · forza gambe e spinta', focus: 'Lunedì: salti, gambe pesanti, petto e schiena',
    rows: [
      ['squat_jump', 3, 4, 6, 0, 90],
      ['bulgaro', 3, 8, 12, 4, 120],
      ['rdl', 3, 8, 12, 10, 120],
      ['panca_piana_man', 3, 8, 12, 12, 150],
      ['rem_incl', 3, 8, 12, 8, 120],
      ['alzate_cavo', 2, 12, 20, 15, 60],
      ['nordic', 2, 3, 6, 0, 120],
    ],
  },
  {
    code: 'B', name: 'Seduta B · parte alta', focus: 'Martedì: niente gambe pesanti, settimana di partita',
    rows: [
      ['trazioni', 3, 5, 12, 0, 150],
      ['panca_man', 3, 8, 12, 8, 120],
      ['pulley', 3, 10, 15, 45, 90],
      ['shoulder', 2, 8, 15, 6, 90],
      ['alzate', 3, 12, 20, 3, 60],
      ['french_cavo', 3, 10, 20, 15, 75],
      ['curl_cavo', 2, 10, 15, 15, 60],
      ['copenhagen', 2, 15, 30, 0, 60],
    ],
  },
  {
    code: 'C', name: 'Seduta C · potenza e parte alta', focus: 'Domenica: salti laterali, glutei, dorso, braccia',
    rows: [
      ['skater', 3, 4, 6, 0, 90],
      ['hipthrust', 3, 8, 12, 20, 120],
      ['step', 2, 8, 12, 4, 90],
      ['dip', 3, 6, 12, 0, 120],
      ['lat', 3, 8, 12, 45, 120],
      ['face', 2, 12, 20, 15, 60],
      ['curl_incl', 3, 10, 15, 5, 60],
      ['calf', 3, 10, 15, 0, 45],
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

/** Trova o crea gli esercizi della scheda e ne restituisce gli id (dentro una transazione su exercises). */
export async function planExerciseIds(plan: { rows: PlanRow[] }[] = PLAN): Promise<Record<string, number>> {
  const all = await db.exercises.toArray();
  const ids: Record<string, number> = {};
  for (const p of plan) {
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
  return ids;
}

/**
 * Carico di partenza della panca con manubri (per manubrio): circa il 40% dell'ultimo carico
 * della panca col bilanciere (dischi + bilanciere), arrotondato al kg. Se non c'è storico resta quello della scheda.
 */
async function dumbbellBenchStart(fallback: number): Promise<number> {
  const all = await db.exercises.toArray();
  const bar = findExercise(all, guideEntry('panca'));
  if (!bar?.id) return fallback;
  const done = (await db.sessions.toArray()).filter((s) => s.status === 'done').sort((a, b) => b.date.localeCompare(a.date));
  for (const s of done) {
    const log = s.exercises.find((e) => e.exerciseId === bar.id && e.sets.length > 0);
    if (!log) continue;
    const plates = Math.max(...log.sets.map((x) => x.load || 0));
    // il carico segnato è senza bilanciere: se il peso del bilanciere non è inserito vale 20 kg
    const total = plates + (log.barWeight ?? 20);
    if (plates > 0 || log.barWeight) return Math.max(4, Math.round(total * 0.4));
  }
  return fallback;
}

async function writeTemplates(ids: Record<string, number>): Promise<void> {
  const templates = await db.templates.toArray();
  const benchStart = await dumbbellBenchStart(12);
  for (const p of PLAN) {
    const rows: TemplateRow[] = p.rows.map(([key, sets, repMin, repMax, startLoad, restSec]) => ({
      exerciseId: ids[key], sets, repMin, repMax, startLoad: key === 'panca_piana_man' ? benchStart : startLoad, restSec,
    }));
    const t = templates.find((x) => x.code === p.code);
    if (t) await db.templates.update(t.id!, { name: p.name, rows });
    else await db.templates.add({ code: p.code, name: p.name, rows });
  }
}

/** Applica la scheda ai modelli A, B, C. La seduta minima resta com'è. Salva i modelli di prima per poterli ripristinare. */
export async function applyPlan(): Promise<void> {
  await db.transaction('rw', [db.settings, db.exercises, db.templates, db.sessions], async () => {
    const ids = await planExerciseIds();
    const templates = await db.templates.toArray();
    if (!(await db.settings.get('planBackup'))) {
      const backup: PlanBackup = {
        at: Date.now(),
        templates: templates.filter((t) => t.code !== 'MIN').map(({ code, name, rows }) => ({ code, name, rows })),
      };
      await db.settings.put({ key: 'planBackup', value: backup });
    }
    await writeTemplates(ids);
    await db.settings.put({ key: 'planApplied', value: { id: PLAN_ID, at: Date.now() } });
    await db.settings.put({ key: 'planV3', value: true });
  });
}

/** Consigli nuovi della v3, aggiunti in fondo ai trucchi se mancano (le modifiche a mano restano). */
export const V3_TIPS: Record<string, string> = {
  panca_piana_man: 'Polsi: presa a 45° (pollici verso la testa) e manubrio sulla base del palmo, polso dritto sopra il gomito. Scendi finché senti il petto allungato, 1 secondo di pausa, poi spingi.',
  shoulder: 'Presa neutra o semi-neutra e gomiti un po\' in avanti, non sui lati: la spalla lavora più protetta. Prima sali di ripetizioni fino a 15, poi di carico.',
  alzate_cavo: 'Ultima serie: quando non arrivi più in alto, fai 3-5 ripetizioni parziali nella metà bassa (braccio vicino al corpo, deltoide allungato).',
  curl_incl: 'Ultima serie: a fine serie 3-5 ripetizioni parziali nella metà bassa, con il braccio disteso dietro il corpo.',
  french_cavo: 'Ultima serie: a fine serie 3-5 ripetizioni parziali nella metà con i gomiti piegati del tutto, dove il tricipite è allungato.',
  calf: 'Pausa di 2 secondi in basso con il tallone giù. Ultima serie: a fine serie 3-5 ripetizioni parziali nella metà bassa.',
};

async function addV3Tips(): Promise<void> {
  const all = await db.exercises.toArray();
  for (const [key, tip] of Object.entries(V3_TIPS)) {
    const ex = findExercise(all, guideEntry(key));
    if (!ex?.id) continue;
    const tips = ex.tips ?? [];
    if (!tips.includes(tip)) await db.exercises.update(ex.id, { tips: [...tips, tip] });
  }
}

/**
 * Passaggio alla v3. Se la scheda è già attiva, i modelli A, B, C diventano quelli della v3
 * senza cambiare la data di attivazione (la Stagione resta la stessa) né il backup dei modelli di prima.
 * Il flag planV3 si scrive solo quando i modelli sono davvero aggiornati (qui o da applyPlan):
 * così un dispositivo che non ha ancora ricevuto la scheda con la sync non blocca gli altri.
 */
export async function ensurePlanV3(): Promise<void> {
  if (!(await db.settings.get('planV3tips'))) {
    await db.transaction('rw', [db.settings, db.exercises], async () => {
      if (await db.settings.get('planV3tips')) return;
      await addV3Tips();
      await db.settings.put({ key: 'planV3tips', value: true });
    });
  }
  if (await db.settings.get('planV3')) return;
  await db.transaction('rw', [db.settings, db.exercises, db.templates, db.sessions], async () => {
    if (await db.settings.get('planV3')) return;
    const applied = (await db.settings.get('planApplied'))?.value as { id: string } | undefined;
    if (applied?.id !== PLAN_ID) return;
    await writeTemplates(await planExerciseIds());
    await db.settings.put({ key: 'planV3', value: true });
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
