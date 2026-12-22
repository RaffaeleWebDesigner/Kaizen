import { db, type DayMark, type Exercise, type ExerciseLog, type Match, type Session, type Target } from '../db';
import { addDays, diffDays } from './dates';
import { trainingDates } from './football';
import { GUIDE, findExercise, guideFor, type GuideEntry } from './exerciseGuide';
import { PLAN, guideExerciseId } from './hypertrophyPlan';
import { getSettings, type AppSettings } from './settings';
import { makeLog, withBar } from './sessionUtils';
import { fmtNum, roundToStep } from './units';

/**
 * Sedute extra "di scorta" (3/12/2026): pre-allenamento, post-allenamento, pre-partita, post-partita.
 * Si costruiscono al momento, ogni volta che si aprono, guardando:
 * - le sedute degli ultimi 3 giorni (ieri pesa tutto, 2 giorni fa metà, 3 giorni fa poco);
 * - il calcio vicino (allenamento e partita contano come lavoro di gambe; partita in arrivo = gambe ferme);
 * - le serie della settimana per muscolo (tetto circa 20).
 * Non contano nelle sedute della settimana e non toccano le progressioni di A, B e C.
 */

export type ExtraType = 'pre_allenamento' | 'post_allenamento' | 'pre_partita' | 'post_partita' | 'polpaccio';

export const EXTRA_LABEL: Record<ExtraType, string> = {
  pre_allenamento: 'Pre-allenamento',
  post_allenamento: 'Post-allenamento',
  pre_partita: 'Pre-partita',
  post_partita: 'Post-partita',
  polpaccio: 'Polpaccio',
};

export const EXTRA_HINT: Record<ExtraType, string> = {
  pre_allenamento: 'Prima del calcio: parte alta, gambe solo leggere',
  post_allenamento: 'Dopo il calcio: parte alta e prevenzione',
  pre_partita: 'Vigilia: zero gambe, parte alta senza esagerare',
  post_partita: 'Dopo la partita: parte alta, gambe solo per muoverle',
  polpaccio: 'Solo il rinforzo del polpaccio, 10 minuti',
};

export type Level = 'normale' | 'leggero' | 'prevenzione';

export interface ExtraItem {
  key: string;
  region: Region;
  level: Level;
  sets: number;
  repMin: number;
  repMax: number;
  reps: number;
  load: number;
  message: string;
}

export interface ExtraInfo {
  type: ExtraType;
  reasons: string[];
  levels: Record<string, Level>; // uid del registro → livello
}

// ---------------- muscoli ----------------

export type Region = 'quadricipiti' | 'glutei' | 'femorali' | 'adduttori' | 'polpacci' | 'petto' | 'dorsali' | 'spalle' | 'bicipiti' | 'tricipiti' | 'core';
export const LEGS: Region[] = ['quadricipiti', 'glutei', 'femorali', 'adduttori', 'polpacci'];

export const REGION_LABEL: Record<Region, string> = {
  quadricipiti: 'quadricipiti', glutei: 'glutei', femorali: 'femorali', adduttori: 'adduttori', polpacci: 'polpacci',
  petto: 'petto', dorsali: 'dorsali', spalle: 'spalle', bicipiti: 'bicipiti', tricipiti: 'tricipiti', core: 'addome',
};

/** Muscoli lavorati da ogni esercizio della guida: principale 1, secondario 0,5. */
const M: Record<string, string> = {
  panca: 'petto tricipiti:.5 spalle:.5', panca_man: 'petto spalle:.5 tricipiti:.5', panca_piana_man: 'petto tricipiti:.5 spalle:.5',
  panca_incl_bil: 'petto spalle:.5 tricipiti:.5', chest: 'petto tricipiti:.5', croci_mac: 'petto', croci_man: 'petto',
  dip: 'petto tricipiti spalle:.5', push: 'petto tricipiti:.5 core:.5', pullover: 'dorsali petto:.5',
  lat: 'dorsali bicipiti:.5', trazioni: 'dorsali bicipiti:.5', chin: 'dorsali bicipiti', rematore: 'dorsali bicipiti:.5',
  rem_incl: 'dorsali spalle:.5 bicipiti:.5', rem_bil: 'dorsali bicipiti:.5 femorali:.5', pulley: 'dorsali bicipiti:.5',
  straight_pd: 'dorsali', face: 'spalle dorsali:.5', stacco: 'glutei femorali dorsali:.5 quadricipiti:.5', shrug: 'dorsali:.5',
  shoulder: 'spalle tricipiti:.5', lento: 'spalle tricipiti:.5 core:.5', military: 'spalle tricipiti:.5', alzate: 'spalle',
  alzate_cavo: 'spalle', alzate_post: 'spalle dorsali:.5', curl: 'bicipiti', curl_incl: 'bicipiti', hammer: 'bicipiti',
  curl_cavo: 'bicipiti', french_cavo: 'tricipiti', french_ez: 'tricipiti', pushdown: 'tricipiti', panca_stretta: 'tricipiti petto:.5',
  goblet: 'quadricipiti glutei:.5 adduttori:.5', bulgaro: 'quadricipiti glutei', split: 'quadricipiti glutei:.5',
  affondi: 'quadricipiti glutei', step: 'quadricipiti glutei:.5', legext: 'quadricipiti', legcurl: 'femorali',
  rdl: 'femorali glutei', rdl_bil: 'femorali glutei', hipthrust: 'glutei femorali:.5', pullthrough: 'glutei femorali:.5',
  calf: 'polpacci', calf_due: 'polpacci', calf_uno: 'polpacci', soleo: 'polpacci', calf_iso: 'polpacci', calf_iso_uno: 'polpacci', squat_jump: 'quadricipiti glutei:.5 polpacci:.5', skater: 'glutei quadricipiti:.5 adduttori:.5',
  nordic: 'femorali', copenhagen: 'adduttori core:.5', plank: 'core', plank_lat: 'core', knee: 'core', leg_raise: 'core',
  crunch_cavo: 'core', pallof: 'core', deadbug: 'core',
};

export function musclesOf(key: string): [Region, number][] {
  return (M[key] ?? '').split(' ').filter(Boolean).map((t) => {
    const [r, w] = t.split(':');
    return [r as Region, w ? Number(w) : 1];
  });
}

const BY_GROUP: Record<string, [Region, number][]> = {
  gambe: [['quadricipiti', 0.5], ['glutei', 0.5], ['femorali', 0.5]],
  spinta: [['petto', 0.5], ['spalle', 0.5], ['tricipiti', 0.5]],
  tirata: [['dorsali', 1], ['bicipiti', 0.5]],
  core: [['core', 1]],
};

function logMuscles(log: ExerciseLog): [Region, number][] {
  const g = guideFor(log.name);
  return g && M[g.key] ? musclesOf(g.key) : BY_GROUP[log.group] ?? [];
}

/** Esercizi che fanno più danno muscolare (eccentrici pesanti, salti, carico assiale): mai vicino alla partita né su muscoli stanchi. */
const HARD = new Set(['nordic', 'rdl', 'rdl_bil', 'stacco', 'bulgaro', 'split', 'affondi', 'squat_jump', 'skater', 'rem_bil', 'hipthrust', 'goblet']);

/** Candidati per muscolo, dal preferito. light = quelli da usare quando il muscolo è stanco. */
const SLOTS: Record<Region, { normal: string[]; light: string[] }> = {
  petto: { normal: ['panca_piana_man', 'panca_man', 'chest', 'dip', 'croci_man'], light: ['croci_mac', 'chest', 'push', 'croci_man'] },
  dorsali: { normal: ['trazioni', 'rem_incl', 'lat', 'pulley', 'rematore'], light: ['straight_pd', 'pulley', 'lat', 'pullover'] },
  spalle: { normal: ['alzate_cavo', 'shoulder', 'alzate', 'face'], light: ['face', 'alzate_cavo', 'alzate_post', 'alzate'] },
  bicipiti: { normal: ['curl_incl', 'hammer', 'curl_cavo', 'curl'], light: ['curl_cavo', 'hammer'] },
  tricipiti: { normal: ['french_cavo', 'pushdown', 'french_ez'], light: ['pushdown', 'french_cavo'] },
  quadricipiti: { normal: ['legext', 'step', 'goblet', 'split'], light: ['legext'] },
  glutei: { normal: ['hipthrust', 'pullthrough', 'step'], light: ['pullthrough'] },
  femorali: { normal: ['legcurl', 'rdl'], light: ['legcurl'] },
  adduttori: { normal: ['copenhagen'], light: ['copenhagen'] },
  polpacci: { normal: ['calf_iso', 'calf'], light: ['calf_iso', 'calf'] },
  core: { normal: ['pallof', 'deadbug', 'plank_lat', 'crunch_cavo', 'knee', 'plank'], light: ['deadbug', 'pallof', 'plank_lat', 'plank'] },
};

/** Ordine dei muscoli per tipo di seduta. Le gambe compaiono solo dove possono. */
const ORDER: Record<ExtraType, Region[]> = {
  pre_partita: ['dorsali', 'petto', 'spalle', 'bicipiti', 'tricipiti', 'core'],
  post_partita: ['dorsali', 'petto', 'spalle', 'bicipiti', 'tricipiti', 'glutei', 'core'],
  pre_allenamento: ['petto', 'dorsali', 'spalle', 'tricipiti', 'bicipiti', 'femorali', 'core'],
  post_allenamento: ['dorsali', 'petto', 'femorali', 'adduttori', 'spalle', 'bicipiti', 'tricipiti', 'quadricipiti', 'glutei', 'polpacci', 'core'],
  polpaccio: ['polpacci'], // si crea da sola in calfPlan.ts
};

const ISO = new Set(['croci_mac', 'croci_man', 'straight_pd', 'face', 'alzate', 'alzate_cavo', 'alzate_post', 'curl', 'curl_incl', 'hammer', 'curl_cavo', 'french_cavo', 'french_ez', 'pushdown', 'legext', 'legcurl', 'calf', 'pullthrough', 'crunch_cavo', 'pallof', 'pullover']);

/** Fascia di ripetizioni: quella della scheda se l'esercizio c'è, altrimenti una standard. */
function repRange(key: string, ex: Pick<Exercise, 'type'>): [number, number] {
  for (const p of PLAN) for (const r of p.rows) if (r[0] === key) return [r[2], r[3]];
  if (ex.type === 'time') return key === 'copenhagen' ? [15, 30] : [20, 40];
  if (key === 'deadbug' || key === 'knee') return [8, 12];
  return ISO.has(key) ? [12, 20] : [8, 12];
}

// ---------------- fatica ----------------

export interface FootballEvt {
  date: string;
  kind: 'training' | 'match';
}

export interface ExtraInput {
  type: ExtraType;
  date: string;
  sessions: Session[]; // tutte, si usano solo quelle fatte
  football: FootballEvt[]; // allenamenti e partite attorno alla data
  catalog: Exercise[];
}

/** Peso di una seduta fatta d giorni prima. */
const recency = (d: number) => (d <= 1 ? 1 : d === 2 ? 0.5 : d === 3 ? 0.2 : 0);

export interface Fatigue {
  recent: Record<Region, number>; // serie pesate per vicinanza (ultimi 3 giorni)
  week: Record<Region, number>; // serie negli ultimi 7 giorni
}

const zero = () => Object.fromEntries((Object.keys(REGION_LABEL) as Region[]).map((r) => [r, 0])) as Record<Region, number>;

export function fatigueOf(input: Pick<ExtraInput, 'type' | 'date' | 'sessions' | 'football'>): Fatigue {
  const recent = zero();
  const week = zero();
  for (const s of input.sessions) {
    if (s.status !== 'done') continue;
    const d = diffDays(input.date, s.date);
    if (d < 0 || d > 6) continue;
    // la corsa stanca le gambe come un allenamento di calcio
    if (s.run) for (const r of LEGS) recent[r] += (s.run.week ? 5 : 2) * recency(d);
    for (const log of s.exercises) {
      if (log.stopped) continue;
      const n = log.sets.filter((x) => x.done).length || (s.status === 'done' ? log.sets.length : 0);
      for (const [r, w] of logMuscles(log)) {
        week[r] += n * w;
        recent[r] += n * w * recency(d);
      }
    }
  }
  // calcio: lavoro di gambe. Oggi conta come fatto solo nelle sedute "post".
  for (const ev of input.football) {
    const d = diffDays(input.date, ev.date);
    if (d < 0 || d > 3) continue;
    if (d === 0 && !input.type.startsWith('post')) continue;
    const load = ev.kind === 'match' ? 6 : 4;
    for (const r of LEGS) {
      const w = r === 'polpacci' || r === 'adduttori' ? 0.8 : 1;
      recent[r] += load * w * recency(d);
    }
  }
  return { recent, week };
}

// ---------------- generatore ----------------

const daysWord = (d: number) => (d === 0 ? 'oggi' : d === 1 ? 'ieri' : `${d} giorni fa`);
const futureWord = (d: number) => (d === 0 ? 'oggi' : d === 1 ? 'domani' : `tra ${d} giorni`);

function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

export function planExtra(input: ExtraInput): { items: ExtraItem[]; reasons: string[] } {
  const { type, date } = input;
  const fat = fatigueOf(input);
  const reasons: string[] = [];
  const done = input.sessions
    .filter((s) => s.status === 'done' && diffDays(date, s.date) >= 0 && diffDays(date, s.date) <= 2)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.endedAt ?? 0) - (a.endedAt ?? 0));

  const matchIn = input.football.filter((e) => e.kind === 'match').map((e) => diffDays(e.date, date)).filter((d) => d >= 0).sort((a, b) => a - b)[0];
  const matchAgo = input.football.filter((e) => e.kind === 'match').map((e) => diffDays(date, e.date)).filter((d) => d >= 0 && d <= 2).sort((a, b) => a - b)[0];
  const trainIn = input.football.filter((e) => e.kind === 'training').map((e) => diffDays(e.date, date)).filter((d) => d >= 0).sort((a, b) => a - b)[0];

  // gambe: regole del calcio
  const preMatch = type === 'pre_partita' || (matchIn !== undefined && matchIn <= 1 && !(type === 'post_partita' && matchAgo === 0));
  const matchSoon = matchIn !== undefined && matchIn <= 2;
  let legRule: 'stop' | 'light' | 'ok' = 'ok';
  if (preMatch) legRule = 'stop';
  else if (type === 'post_partita' || type === 'pre_allenamento' || matchSoon) legRule = 'light';

  if (preMatch) reasons.push(matchIn !== undefined ? `Partita ${futureWord(matchIn)}: gambe a riposo, solo parte alta e addome.` : 'Vigilia di partita: gambe a riposo, solo parte alta e addome.');
  else if (type === 'post_partita') reasons.push(matchAgo !== undefined ? `Partita ${daysWord(matchAgo)}: gambe solo per muoverle, niente esercizi pesanti.` : 'Dopo la partita: gambe solo per muoverle, niente esercizi pesanti.');
  else if (type === 'pre_allenamento') reasons.push(trainIn !== undefined ? `Calcio ${futureWord(trainIn)}: gambe solo leggere, devi arrivarci fresco.` : 'Prima del calcio: gambe solo leggere, devi arrivarci fresco.');
  else if (matchSoon) reasons.push(`Partita ${futureWord(matchIn!)}: niente esercizi che indolenziscono le gambe.`);

  const levelOfRegion = (r: Region): Level | null => {
    const isLeg = LEGS.includes(r);
    if (isLeg && legRule === 'stop') return null;
    if (fat.week[r] >= 20 || fat.recent[r] >= 8) return null;
    if (fat.recent[r] >= 2.5 || fat.week[r] >= 14) return 'leggero';
    if (isLeg && legRule === 'light') return 'leggero';
    return 'normale';
  };

  // perché: cosa è stato fatto ieri o l'altro ieri
  const last = done[0];
  let lastReason: { idx: number; head: string; tired: Region[] } | null = null;
  if (last) {
    const d = diffDays(date, last.date);
    const hit = new Set<Region>();
    for (const log of last.exercises) for (const [r, w] of logMuscles(log)) if (w >= 1) hit.add(r);
    const tired = [...hit].filter((r) => levelOfRegion(r) !== 'normale' && !(LEGS.includes(r) && legRule === 'stop'));
    const name = last.extra ? `extra ${EXTRA_LABEL[last.extra.type].toLowerCase()}` : last.kind === 'FREE' ? 'seduta libera' : last.kind === 'MIN' ? 'seduta minima' : `Seduta ${last.kind}`;
    if (tired.length) {
      lastReason = { idx: reasons.length, head: `${daysWord(d)[0].toUpperCase()}${daysWord(d).slice(1)} ${name}`, tired };
      reasons.push('');
    }
    else if (d <= 1) reasons.push(`${daysWord(d)[0].toUpperCase()}${daysWord(d).slice(1)} ${name}: oggi lavorano altri muscoli.`);
  }
  const football = input.football
    .map((e) => ({ ...e, d: diffDays(date, e.date) }))
    .filter((e) => e.d >= 1 && e.d <= 2)
    .sort((a, b) => a.d - b.d)[0];
  if (football && type !== 'post_partita') reasons.push(`${football.kind === 'match' ? 'Partita' : 'Calcio'} ${daysWord(football.d)}: conta come allenamento di gambe.`);
  const full = (Object.keys(REGION_LABEL) as Region[]).filter((r) => fat.week[r] >= 20 && !(LEGS.includes(r) && legRule === 'stop'));
  if (full.length) reasons.push(`${list(full.map((r) => REGION_LABEL[r]))[0].toUpperCase()}${list(full.map((r) => REGION_LABEL[r])).slice(1)}: già 20 serie in 7 giorni, oggi riposano.`);

  // esercizi fatti ieri: meglio cambiarli
  const recentKeys = new Set(done.flatMap((s) => s.exercises.map((e) => guideFor(e.name)?.key)).filter(Boolean) as string[]);
  const available = (key: string) => {
    const g = GUIDE.find((x) => x.key === key);
    if (!g) return false;
    const ex = findExercise(input.catalog, g);
    return ex ? !ex.archived : !!g.seed;
  };
  const used = new Set<string>();
  const items: ExtraItem[] = [];
  let totalSets = 0;
  const pick = (cands: string[], level: Level) => {
    const ok = cands.filter((k) => !used.has(k) && available(k) && !(HARD.has(k) && (level !== 'normale' || legRule !== 'ok')));
    return ok.find((k) => !recentKeys.has(k)) ?? ok[0];
  };

  // prevenzione dopo l'allenamento di calcio, se la partita è lontana
  const prevention = type === 'post_allenamento' && !matchSoon;
  if (prevention) reasons.push('Partita lontana: Nordic e Copenhagen di prevenzione, poche ripetizioni e lente.');

  // prima i muscoli freschi (sono il lavoro vero di oggi), poi quelli da muovere leggeri
  const rank = (r: Region) => (r === 'core' ? 2 : prevention && (r === 'femorali' || r === 'adduttori') ? 0 : levelOfRegion(r) === 'leggero' ? 1 : 0);
  const order = [...ORDER[type]].sort((a, b) => rank(a) - rank(b));
  for (const r of order) {
    if (items.length >= 7 || totalSets >= 17) break;
    if (prevention && (r === 'femorali' || r === 'adduttori')) {
      const key = r === 'femorali' ? 'nordic' : 'copenhagen';
      if (!available(key) || fat.recent[r] >= 8 || recentKeys.has(key)) continue;
      used.add(key);
      items.push({ key, region: r, level: 'prevenzione', sets: 2, repMin: 0, repMax: 0, reps: 0, load: 0, message: '' });
      totalSets += 2;
      continue;
    }
    const level = levelOfRegion(r);
    if (!level) continue;
    const key = pick(level === 'leggero' ? SLOTS[r].light : SLOTS[r].normal, level) ?? (level === 'normale' ? pick(SLOTS[r].light, 'leggero') : undefined);
    if (!key) continue;
    used.add(key);
    // vigilia: mai più di 2 serie, si arriva in campo freschi
    const sets = level === 'leggero' ? (fat.recent[r] >= 5 ? 1 : 2) : fat.week[r] < 8 && fat.recent[r] < 1 && type !== 'pre_partita' ? 3 : 2;
    items.push({ key, region: r, level, sets, repMin: 0, repMax: 0, reps: 0, load: 0, message: '' });
    totalSets += sets;
  }
  if (lastReason) {
    const inSession = new Set(items.map((i) => i.region));
    const light = lastReason.tired.filter((r) => inSession.has(r));
    const rest = lastReason.tired.filter((r) => !inSession.has(r));
    const parts: string[] = [];
    if (light.length) parts.push(`${list(light.map((r) => REGION_LABEL[r]))} solo leggeri, per farli lavorare senza massacrarli`);
    if (rest.length) parts.push(`${list(rest.map((r) => REGION_LABEL[r]))} oggi riposano`);
    reasons[lastReason.idx] = `${lastReason.head}: ${parts.join('; ')}.`;
  }
  if (!items.length) reasons.push('Oggi tutto il corpo ha già lavorato tanto: la seduta migliore è il riposo.');
  return { items, reasons };
}

/** Ultimo carico usato per un esercizio (serie fatte). Preferisce le sedute normali alle extra. */
function lastLoad(sessions: Session[], exerciseId: number, date: string): { load: number; reps: number } | null {
  const done = sessions
    .filter((s) => s.status === 'done' && s.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.endedAt ?? 0) - (a.endedAt ?? 0));
  for (const pass of [false, true]) {
    for (const s of done) {
      if (!!s.extra !== pass) continue;
      const log = s.exercises.find((e) => e.exerciseId === exerciseId && e.sets.length > 0);
      if (!log) continue;
      const ref = log.sets.filter((x) => x.done).length ? log.sets.filter((x) => x.done) : log.sets;
      return { load: Math.max(...ref.map((x) => x.load || 0)), reps: Math.min(...ref.map((x) => x.reps)) };
    }
  }
  return null;
}

function planStart(key: string): number {
  for (const p of PLAN) for (const r of p.rows) if (r[0] === key) return r[4];
  return 0;
}

/** Serie, ripetizioni e carico di ogni esercizio, a partire dallo storico. */
export function dose(item: ExtraItem, ex: Exercise, sessions: Session[], date: string): ExtraItem {
  const unit = ex.type === 'time' ? 's' : ex.unit;
  if (item.level === 'prevenzione') {
    const time = ex.type === 'time';
    return {
      ...item, repMin: time ? 15 : 3, repMax: time ? 25 : 5, reps: time ? 15 : 3, load: 0,
      message: time ? 'Prevenzione inguine: 2 serie brevi per lato, senza fatica.' : 'Prevenzione stiramenti: scendi lento, fermati prima di cedere. 2-3 ripetizioni di margine.',
    };
  }
  const [repMin, repMax] = repRange(item.key, ex);
  const prev = lastLoad(sessions, ex.id ?? -1, date);
  const step = ex.stackStep || ex.increment || 1;
  if (item.level === 'leggero') {
    const base = prev?.load ?? planStart(item.key);
    const load = ex.bodyweight ? 0 : Math.max(0, roundToStep(base * 0.7, step));
    const reps = ex.bodyweight || ex.type === 'time' ? repMin : repMax;
    const loadTxt = !ex.bodyweight && load > 0 ? ` con ${fmtNum(load)} ${unit}` : '';
    return { ...item, repMin, repMax, reps, load, message: `Leggero${loadTxt}: circa il 70% del solito, ${reps} ripetizioni lasciandone almeno 4 nel serbatoio.` };
  }
  // le serie pesanti del piano di forza (4-6) qui diventano più lunghe: il carico scende a parità di sforzo
  const few = !!prev && prev.reps < repMin;
  const bar = ex.isBarbell ? ex.barWeight ?? 0 : 0;
  const load = !prev ? planStart(item.key)
    : !few ? prev.load
    : ex.bodyweight ? 0
    : Math.max(0, Math.floor((((prev.load + bar) * (1 + prev.reps / 30)) / (1 + repMin / 30) - bar) / step + 1e-9) * step);
  const reps = few && ex.bodyweight ? prev!.reps : Math.min(repMax, Math.max(repMin, prev?.reps ?? repMin));
  const msg = few && !ex.bodyweight ? `Più leggero delle serie pesanti: ${repMin}-${repMax} ripetizioni lasciandone 2-3 nel serbatoio.` : prev
    ? `Carico solito, ${repMin}-${repMax} ripetizioni lasciandone 2-3 nel serbatoio. Le progressioni restano nelle sedute A, B e C.`
    : `Prima volta: scegli un carico con cui arrivi a ${repMax} ripetizioni lasciandone 2-3.`;
  return { ...item, repMin, repMax, reps, load, message: msg };
}

// ---------------- dal database ----------------

export function footballAround(date: string, matches: Match[], settings: AppSettings, marks: DayMark[]): FootballEvt[] {
  const from = addDays(date, -3);
  const to = addDays(date, 3);
  const trainings = trainingDates(from, to, settings.trainingWeekday, settings.startDate, marks).map((d) => ({ date: d, kind: 'training' as const }));
  const games = matches.filter((m) => m.date >= from && m.date <= to).map((m) => ({ date: m.date, kind: 'match' as const }));
  return [...trainings, ...games];
}

/** Tipo di extra più adatto al giorno, dal calendario del calcio. */
export function suggestExtraType(date: string, football: FootballEvt[]): ExtraType {
  const at = (d: number, kind: FootballEvt['kind']) => football.some((e) => e.kind === kind && e.date === addDays(date, d));
  if (at(0, 'match') || at(1, 'match')) return 'pre_partita';
  if (at(-1, 'match')) return 'post_partita';
  if (at(0, 'training') || at(1, 'training')) return 'pre_allenamento';
  if (at(-1, 'training')) return 'post_allenamento';
  return 'post_allenamento';
}

async function exerciseFor(g: GuideEntry, all: Exercise[]): Promise<Exercise | null> {
  const found = findExercise(all, g);
  if (found) return found.archived ? null : found;
  if (!g.seed) return null;
  const { subs = [], ...seed } = g.seed;
  const substituteIds = subs.map((n) => all.find((e) => e.name.toLowerCase() === n.toLowerCase())?.id).filter((x): x is number => typeof x === 'number');
  const ex: Exercise = { id: guideExerciseId(g.key), name: g.name, ...seed, substituteIds, muscles: g.muscles, howTo: g.howTo, tips: g.tips };
  if (!(await db.exercises.get(ex.id!))) await db.exercises.put(ex);
  all.push(ex);
  return ex;
}

/** Crea la seduta extra di oggi, costruita sui dati di adesso. */
export async function createExtraSession(type: ExtraType, date: string): Promise<number> {
  const [sessions, matches, marks, settings, catalog] = await Promise.all([
    db.sessions.toArray(), db.matches.toArray(), db.dayMarks.toArray(), getSettings(), db.exercises.toArray(),
  ]);
  const football = footballAround(date, matches, settings, marks);
  const { items, reasons } = planExtra({ type, date, sessions, football, catalog });
  const logs: ExerciseLog[] = [];
  const levels: Record<string, Level> = {};
  for (const it of items) {
    const g = GUIDE.find((x) => x.key === it.key)!;
    const ex0 = await exerciseFor(g, catalog);
    if (!ex0) continue;
    const ex = withBar(ex0, settings);
    const d = dose(it, ex, sessions, date);
    const target: Target = { sets: d.sets, reps: d.reps, load: d.load, message: d.message, kind: 'same' };
    const log = makeLog(ex, { sets: d.sets, repMin: d.repMin, repMax: d.repMax, startLoad: d.load, restSec: Math.min(ex.restSec, d.level === 'normale' ? 90 : 60) }, target);
    levels[log.uid] = d.level;
    logs.push(log);
  }
  const extra: ExtraInfo = { type, reasons, levels };
  return db.sessions.add({
    date, kind: 'FREE', status: 'in_progress', startedAt: Date.now(), endedAt: null, durationMin: null, feeling: null, notes: '', exercises: logs, extra,
  });
}

export function sessionTitle(s: Pick<Session, 'kind' | 'extra' | 'run'>, fallback: string): string {
  if (s.run) return s.run.week ? 'Corsa' : 'Corsa facile';
  return s.extra ? `Extra · ${EXTRA_LABEL[s.extra.type]}` : fallback;
}
