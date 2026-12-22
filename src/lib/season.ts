import type { DayMark, Exercise, ExerciseLog, Match, Session } from '../db';
import { athleticGymDay } from './athleticPlan';
import { addDays, dayName, diffDays, fmtDate, mondayOf, weekdayMon } from './dates';
import { GUIDE, findExercise } from './exerciseGuide';
import { estimate1RM } from './rank';
import { LB_TO_KG, fmtNum, totalKg } from './units';
import type { AppSettings } from './settings';

/**
 * La stagione: le 12 settimane della scheda "Forza, muscolo e calcio" giocate come un campionato.
 * Tutto è calcolato dai dati già registrati (sedute, giorni segnati, test del salto):
 * niente tabelle nuove, così la sincronizzazione resta com'è e i dati vecchi non si toccano.
 */

export const SEASON_WEEKS = 12;
/** Un blocco del pacco pesi della multifunzione: 15 lb = 6,80 kg. */
export const BLOCK_KG = 15 * LB_TO_KG;
/** Giorni della scheda (lunedì A, martedì B, domenica C) se nei promemoria non ci sono giorni scelti. */
export const PLAN_DAYS = [0, 1, 6];
export const RECOVERY_HOURS = 48;

export const POINTS = {
  session: 10,
  minima: 5,
  recovery: 5,
  mission: 50,
  medal: [20, 30, 50] as const, // bronzo, argento, oro (si sommano)
  boss: 100,
};

export const TROPHIES = [
  { min: 900, name: 'Coppa d’oro', icon: '🏆', color: '#ffd23f' },
  { min: 650, name: 'Coppa d’argento', icon: '🏆', color: '#d6dde3' },
  { min: 400, name: 'Coppa di bronzo', icon: '🏆', color: '#d39a52' },
  { min: 0, name: 'Maglia della stagione', icon: '👕', color: '#8a8f98' },
];

export const MEDAL_NAMES = ['Bronzo', 'Argento', 'Oro'] as const;
export const MEDAL_COLORS = ['#d39a52', '#d6dde3', '#ffd23f'];

export interface SeasonSetting {
  start: string; // lunedì della settimana 1
}

export interface JumpTest {
  date: string;
  cm: number;
}

export interface SeasonCtx {
  sessions: Session[];
  marks: DayMark[];
  exercises: Exercise[];
  settings: AppSettings;
  today: string;
  matches: Match[]; // con il piano forza e corsa i giorni si spostano intorno alla partita
}

// ---------- calendario della stagione ----------

/** Inizio: quello scelto, altrimenti il lunedì della settimana in cui è stata attivata la scheda. */
export function seasonStartOf(settings: AppSettings): string | null {
  if (settings.season?.start) return settings.season.start;
  if (settings.planApplied?.at) {
    const d = new Date(settings.planApplied.at);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return mondayOf(iso);
  }
  return null;
}

export const seasonEnd = (start: string) => addDays(start, SEASON_WEEKS * 7 - 1);
export const weekStart = (start: string, week: number) => addDays(start, (week - 1) * 7);

/** Settimana della stagione (1-12); 13 o più = stagione finita; 0 = non ancora iniziata. */
export function seasonWeek(start: string, today: string): number {
  if (today < start) return 0;
  return Math.floor(diffDays(today, start) / 7) + 1;
}

// ---------- esercizi della scheda ----------

const GUIDE_BY_KEY = new Map(GUIDE.map((g) => [g.key, g]));

/** Id di tutti gli esercizi che corrispondono a quello della guida (anche aggiunti a mano con un nome simile). */
export function idsFor(exercises: Exercise[], key: string): Set<number> {
  const g = GUIDE_BY_KEY.get(key);
  if (!g) return new Set();
  return new Set(exercises.filter((e) => findExercise([e], g)).map((e) => e.id!));
}

interface Entry {
  date: string;
  session: Session;
  log: ExerciseLog;
}

function entries(ctx: SeasonCtx, ids: Set<number>, from: string, to: string): Entry[] {
  const out: Entry[] = [];
  for (const s of ctx.sessions) {
    if (s.status !== 'done' || s.date < from || s.date > to) continue;
    for (const log of s.exercises) if (ids.has(log.exerciseId) && log.sets.some((x) => x.done)) out.push({ date: s.date, session: s, log });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.session.endedAt ?? 0) - (b.session.endedAt ?? 0));
}

const doneIn = (ctx: SeasonCtx, from: string, to: string) =>
  ctx.sessions.filter((s) => s.status === 'done' && !s.extra && s.date >= from && s.date <= to);

// ---------- massimale stimato (mai test reali) ----------

/** Massimale stimato della serie migliore di un esercizio, in kg. Manubri per mano: contano tutti e due. */
export function logE1RM(log: ExerciseLog): number {
  let best = 0;
  for (const set of log.sets) {
    if (!set.done || set.reps < 1 || set.reps > 12 || log.type !== 'reps') continue;
    const kg = totalKg(log, set.load) * (log.perHand ? 2 : 1);
    if (kg <= 0) continue;
    best = Math.max(best, estimate1RM(kg, set.reps, log.rir));
  }
  return best;
}

function bestE1RM(list: Entry[]): number {
  return list.reduce((a, e) => Math.max(a, logE1RM(e.log)), 0);
}

// ---------- medaglie di forza ----------

export const MEDAL_LIFTS = [
  { key: 'panca', alt: 'panca_piana_man', label: 'Panca piana' },
  { key: 'bulgaro', alt: null, label: 'Split squat bulgaro' },
  { key: 'rdl', alt: 'rdl_bil', label: 'Stacco rumeno' },
] as const;

/** Ogni esercizio chiave vale in tutte e due le versioni (manubri o bilanciere): il carico è sempre il totale. */
const liftIds = (exercises: Exercise[], l: (typeof MEDAL_LIFTS)[number]) =>
  new Set([...idsFor(exercises, l.key), ...(l.alt ? idsFor(exercises, l.alt) : [])]);

export interface MedalState {
  key: string;
  label: string;
  baseline: number | null; // kg stimati a inizio stagione
  current: number | null;
  tier: number; // 0 nessuna, 1 bronzo, 2 argento, 3 oro
  tierDates: string[]; // giorno in cui è arrivata ogni medaglia
  next: string | null;
}

/** Punto di partenza: la serie migliore delle 4 settimane prima della stagione, altrimenti la prima seduta della stagione. */
function liftBaseline(ctx: SeasonCtx, ids: Set<number>, start: string): { value: number; date: string | null } | null {
  const before = bestE1RM(entries(ctx, ids, addDays(start, -28), addDays(start, -1)));
  if (before > 0) return { value: before, date: null };
  const first = entries(ctx, ids, start, seasonEnd(start)).find((e) => logE1RM(e.log) > 0);
  return first ? { value: logE1RM(first.log), date: first.date } : null;
}

export function medalStates(ctx: SeasonCtx, start: string): MedalState[] {
  const end = seasonEnd(start);
  const upTo = ctx.today < end ? ctx.today : end;
  return MEDAL_LIFTS.map((l) => {
    const { key, label } = l;
    const ids = liftIds(ctx.exercises, l);
    const base = liftBaseline(ctx, ids, start);
    if (!base) return { key, label, baseline: null, current: null, tier: 0, tierDates: [], next: 'Fai la prima seduta A: da lì parte la misura.' };
    const list = entries(ctx, ids, start, upTo);
    let current = base.value;
    const tierDates: string[] = [];
    for (const e of list) {
      current = Math.max(current, logE1RM(e.log));
      while (tierDates.length < 3 && current >= base.value + (tierDates.length + 1) * BLOCK_KG - 1e-6) tierDates.push(e.date);
    }
    const tier = tierDates.length;
    const next = tier >= 3 ? null : `${MEDAL_NAMES[tier]} a ${fmtNum(base.value + (tier + 1) * BLOCK_KG)} kg stimati: mancano ${fmtNum(Math.max(0.1, base.value + (tier + 1) * BLOCK_KG - current))} kg.`;
    return { key, label, baseline: base.value, current, tier, tierDates, next };
  });
}

// ---------- boss ----------

export const BOSSES = [
  { n: 1, key: 'mediano', week: 4, name: 'Il Mediano', need: 2, final: false, text: 'Batti la settimana 1 su almeno 2 dei 3 esercizi chiave.' },
  { n: 2, key: 'terzino', week: 6, name: 'Il Terzino', need: 2, final: false, text: 'Batti la settimana 3 su almeno 2 dei 3 esercizi chiave.' },
  { n: 3, key: 'difensore', week: 8, name: 'Il Difensore centrale', need: 2, final: false, text: 'Batti la settimana 5 su almeno 2 dei 3 esercizi chiave.' },
  { n: 4, key: 'bomber', week: 10, name: 'Il Bomber', need: 2, final: false, text: 'Batti la settimana 7 su almeno 2 dei 3 esercizi chiave.' },
  { n: 5, key: 'capitano', week: 12, name: 'Il Capitano', need: 3, final: true, text: 'Batti l’inizio della stagione su tutti e 3 gli esercizi chiave.' },
] as const;

export const BOSS_HOWTO =
  'Nella settimana del boss, all’ultima serie di panca, split squat bulgaro e stacco rumeno fai tutte le ripetizioni che puoi tenendone 2 in riserva (RIR 2). Mai al cedimento. L’app confronta il massimale stimato con il riferimento. Se non basta, hai ancora la settimana dopo.';

export interface BossState {
  n: number;
  key: string;
  final: boolean;
  name: string;
  week: number;
  text: string;
  status: 'future' | 'open' | 'beaten' | 'missed';
  from: string;
  to: string; // ultimo giorno utile (settimana del boss + una di recupero)
  beatenOn: string | null;
  lifts: { key: string; label: string; ref: number | null; best: number | null; ok: boolean }[];
}

export function bossStates(ctx: SeasonCtx, start: string): BossState[] {
  const medals = medalStates(ctx, start);
  return BOSSES.map((b) => {
    const from = weekStart(start, b.week);
    const to = addDays(from, 13);
    const refFrom = weekStart(start, b.week - 3);
    const window = new Map<string, Entry[]>();
    const lifts = MEDAL_LIFTS.map((l) => {
      const { key, label } = l;
      const ids = liftIds(ctx.exercises, l);
      let ref: number | null;
      if (b.final) ref = medals.find((m) => m.key === key)?.baseline ?? null;
      else {
        const block = entries(ctx, ids, refFrom, addDays(from, -1));
        const firstWeek = block.filter((e) => e.date <= addDays(refFrom, 6));
        const r = bestE1RM(firstWeek.length ? firstWeek : block.slice(0, 1));
        ref = r > 0 ? r : null;
      }
      const list = entries(ctx, ids, from, to < ctx.today ? to : ctx.today);
      window.set(key, list);
      const best = bestE1RM(list);
      return { key, label, ref, best: best > 0 ? best : null, ok: best > 0 && (ref === null || best > ref + 1e-6) };
    });
    // giorno in cui il boss cade: la prima seduta dopo la quale gli esercizi migliorati bastano
    let beatenOn: string | null = null;
    const days = [...new Set([...window.values()].flat().map((e) => e.date))].sort();
    for (const d of days) {
      const okCount = lifts.filter((l) => {
        const best = bestE1RM((window.get(l.key) ?? []).filter((e) => e.date <= d));
        return best > 0 && (l.ref === null || best > l.ref + 1e-6);
      }).length;
      if (okCount >= b.need) {
        beatenOn = d;
        break;
      }
    }
    const status: BossState['status'] = beatenOn ? 'beaten' : ctx.today < from ? 'future' : ctx.today > to ? 'missed' : 'open';
    return { n: b.n, key: b.key, final: b.final, name: b.name, week: b.week, text: b.text, status, from, to, beatenOn, lifts };
  });
}

// ---------- mai due volte ----------

export interface MissDay {
  date: string;
  recoveredOn: string | null; // seduta fatta entro 48 ore
  double: boolean; // seconda occasione saltata di fila
}

/**
 * Giorni saltati della stagione (fino a ieri): una seduta segnata come saltata, oppure un giorno di palestra
 * senza seduta quando la settimana non ha ancora raggiunto il previsto. Malattia esclusa.
 */
export function missedDays(ctx: SeasonCtx, start: string): MissDay[] {
  const end = seasonEnd(start);
  const last = addDays(ctx.today, -1) < end ? addDays(ctx.today, -1) : end;
  const gymDays = ctx.settings.gymDays.length ? ctx.settings.gymDays : PLAN_DAYS;
  const goal = ctx.settings.weeklyGoal || 3;
  const doneDates = new Set(ctx.sessions.filter((s) => s.status === 'done').map((s) => s.date));
  const out: MissDay[] = [];
  let prev: 'done' | 'missed' | null = null;
  for (let d = start; d <= last; d = addDays(d, 1)) {
    const marks = ctx.marks.filter((m) => m.date === d);
    if (doneDates.has(d)) {
      prev = 'done';
      continue;
    }
    if (marks.some((m) => m.type === 'sick' || m.type === 'holiday')) continue;
    let missed = marks.some((m) => m.type === 'skipped');
    if (!missed && (athleticGymDay(ctx.settings, ctx.matches, ctx.marks, d) ?? gymDays.includes(weekdayMon(d)))) {
      const mon = mondayOf(d);
      const weekDone = ctx.sessions.filter((s) => s.status === 'done' && s.date >= mon && s.date < d).length;
      missed = weekDone < goal;
    }
    if (!missed) continue;
    const recovered = [1, 2].map((i) => addDays(d, i)).find((x) => x <= ctx.today && doneDates.has(x)) ?? null;
    out.push({ date: d, recoveredOn: recovered, double: prev === 'missed' });
    prev = 'missed';
  }
  return out;
}

/** Seduta saltata da recuperare adesso (ieri o l'altro ieri, senza sedute dopo). */
export function pendingRecovery(ctx: SeasonCtx, start: string): { date: string; until: string } | null {
  const m = missedDays(ctx, start).filter((x) => !x.recoveredOn && x.date >= addDays(ctx.today, -2)).pop();
  if (!m) return null;
  if (ctx.sessions.some((s) => s.status === 'done' && s.date === ctx.today)) return null;
  return { date: m.date, until: addDays(m.date, 2) };
}

export function recoveryText(p: { date: string; until: string }, today: string): string {
  const when = p.until === today ? 'entro stasera' : `entro ${dayName(p.until)}`;
  return `Hai saltato ${dayName(p.date)}: fai una seduta ${when} (anche la minima) e prendi +${POINTS.recovery} punti stagione per il ritorno lampo.`;
}

// ---------- missioni da calciatore ----------

export interface MissionState {
  key: string;
  icon: string;
  title: string;
  text: string;
  current: number;
  target: number;
  progressText: string;
  done: boolean;
  doneOn: string | null;
}

function weeksOf(start: string, upTo: string): { n: number; from: string; to: string; closed: boolean }[] {
  const out = [];
  const last = Math.min(SEASON_WEEKS, seasonWeek(start, upTo));
  for (let n = 1; n <= last; n++) {
    const from = weekStart(start, n);
    const to = addDays(from, 6);
    out.push({ n, from, to, closed: to < upTo });
  }
  return out;
}

/** La serie peggiore tra le migliori "count" di una seduta: per "2×6" servono 2 serie da almeno 6. */
function bestOfSets(list: Entry[], count: number): { value: number; date: string | null } {
  let best = { value: 0, date: null as string | null };
  for (const e of list) {
    const reps = e.log.sets.filter((x) => x.done).map((x) => x.reps).sort((a, b) => b - a);
    if (reps.length < count) continue;
    const v = reps[count - 1];
    if (v > best.value) best = { value: v, date: e.date };
  }
  return best;
}

export function missionStates(ctx: SeasonCtx, start: string): MissionState[] {
  const end = seasonEnd(start);
  const upTo = ctx.today < end ? ctx.today : end;
  const weeks = weeksOf(start, ctx.today);
  const nordic = idsFor(ctx.exercises, 'nordic');
  const cop = idsFor(ctx.exercises, 'copenhagen');
  const out: MissionState[] = [];

  // 1. Scudo anti-strappo: 4 settimane di fila con Nordic e Copenhagen
  {
    let run = 0;
    let best = 0;
    let doneOn: string | null = null;
    for (const w of weeks) {
      const n = entries(ctx, nordic, w.from, w.to);
      const c = entries(ctx, cop, w.from, w.to);
      const ok = n.length > 0 && c.length > 0;
      if (ok) run++;
      else if (w.closed) run = 0;
      if (run > best) best = run;
      if (!doneOn && run >= 4) doneOn = [...n, ...c].map((e) => e.date).sort().pop()!;
    }
    const done = !!doneOn;
    out.push({
      key: 'scudo', icon: '🛡️', title: 'Scudo anti-strappo',
      text: '4 settimane di fila con almeno un Nordic curl e un Copenhagen plank: femorali e inguine blindati per la partita.',
      current: done ? 4 : Math.min(run, 4), target: 4, progressText: done ? 'fatto' : `${run} di 4 settimane`, done, doneOn,
    });
  }

  // 2. Molla: +5 cm al test del salto
  {
    const tests = [...(ctx.settings.jumpTests ?? [])].sort((a, b) => a.date.localeCompare(b.date));
    const before = tests.filter((t) => t.date < start).pop();
    const inSeason = tests.filter((t) => t.date >= start && t.date <= upTo);
    const base = before ?? inSeason[0];
    let gain = 0;
    let doneOn: string | null = null;
    if (base) {
      for (const t of inSeason) {
        if (t === base) continue;
        gain = Math.max(gain, t.cm - base.cm);
        if (!doneOn && t.cm - base.cm >= 5 - 1e-9) doneOn = t.date;
      }
    }
    out.push({
      key: 'molla', icon: '🦘', title: 'Molla',
      text: '+5 cm al test del salto rispetto al primo test: più esplosività per lo scatto e il colpo di testa.',
      current: Math.max(0, Math.min(5, gain)), target: 5,
      progressText: !base ? 'fai il primo test del salto' : doneOn ? 'fatto' : `+${fmtNum(Math.max(0, gain))} di 5 cm (partenza ${fmtNum(base.cm)} cm)`,
      done: !!doneOn, doneOn,
    });
  }

  // 3. Settimana da titolare: A, B e C nella stessa settimana, 4 volte
  {
    let count = 0;
    let doneOn: string | null = null;
    for (const w of weeks) {
      const s = doneIn(ctx, w.from, w.to);
      const kinds = new Set(s.map((x) => x.kind));
      if (kinds.has('A') && kinds.has('B') && kinds.has('C')) {
        count++;
        if (count === 4 && !doneOn) doneOn = s.filter((x) => ['A', 'B', 'C'].includes(x.kind)).map((x) => x.date).sort().pop()!;
      }
    }
    out.push({
      key: 'titolare', icon: '🎽', title: 'Settimana da titolare',
      text: 'Seduta A, B e C nella stessa settimana, per 4 settimane (anche non di fila).',
      current: Math.min(count, 4), target: 4, progressText: doneOn ? 'fatto' : `${count} di 4 settimane`, done: !!doneOn, doneOn,
    });
  }

  // 4. Femorali d'acciaio: Nordic curl 2×6
  {
    const list = entries(ctx, nordic, start, upTo);
    const b = bestOfSets(list, 2);
    const doneOn = list.find((e) => bestOfSets([e], 2).value >= 6)?.date ?? null;
    out.push({
      key: 'femorali', icon: '🦵', title: 'Femorali d’acciaio',
      text: 'Nordic curl 2×6 con discesa controllata: la prevenzione più forte contro lo stiramento.',
      current: Math.min(6, b.value), target: 6, progressText: doneOn ? 'fatto' : list.length ? `ora 2×${b.value || 0}` : 'non ancora fatto',
      done: !!doneOn, doneOn,
    });
  }

  // 5. Inguine blindato: Copenhagen plank 2×30"
  {
    const list = entries(ctx, cop, start, upTo);
    const b = bestOfSets(list, 2);
    const doneOn = list.find((e) => bestOfSets([e], 2).value >= 30)?.date ?? null;
    out.push({
      key: 'inguine', icon: '🧱', title: 'Inguine blindato',
      text: 'Copenhagen plank 2×30" per lato: adduttori pronti per contrasti e cambi di direzione.',
      current: Math.min(30, b.value), target: 30, progressText: doneOn ? 'fatto' : list.length ? `ora 2×${b.value || 0}"` : 'non ancora fatto',
      done: !!doneOn, doneOn,
    });
  }

  // 6. Mai due volte: 8 settimane di fila senza saltare due volte di fila
  {
    const misses = missedDays(ctx, start);
    let run = 0;
    let doneOn: string | null = null;
    for (const w of weeks) {
      if (!w.closed) break;
      const bad = misses.some((m) => m.double && m.date >= w.from && m.date <= w.to);
      run = bad ? 0 : run + 1;
      if (run >= 8 && !doneOn) doneOn = w.to;
    }
    out.push({
      key: 'maiduevolte', icon: '🔁', title: 'Mai due volte',
      text: '8 settimane di fila senza mai saltare due giorni di palestra di fila. Saltare una volta capita, due no.',
      current: doneOn ? 8 : Math.min(run, 8), target: 8, progressText: doneOn ? 'fatto' : `${run} di 8 settimane`, done: !!doneOn, doneOn,
    });
  }

  return out;
}

// ---------- punti e trofeo ----------

export interface SeasonSummary {
  start: string;
  end: string;
  week: number;
  over: boolean;
  points: number;
  breakdown: { label: string; points: number }[];
  missions: MissionState[];
  medals: MedalState[];
  bosses: BossState[];
  misses: MissDay[];
  recovery: { date: string; until: string } | null;
  trophy: (typeof TROPHIES)[number];
  nextTrophy: (typeof TROPHIES)[number] | null;
}

export function trophyFor(points: number) {
  return TROPHIES.find((t) => points >= t.min)!;
}

export function seasonSummary(ctx: SeasonCtx, start: string): SeasonSummary {
  const end = seasonEnd(start);
  const week = seasonWeek(start, ctx.today);
  const sessions = doneIn(ctx, start, end);
  const full = sessions.filter((s) => s.kind !== 'MIN').length;
  const minima = sessions.length - full;
  const misses = missedDays(ctx, start);
  const recovered = misses.filter((m) => m.recoveredOn).length;
  const missions = missionStates(ctx, start);
  const medals = medalStates(ctx, start);
  const bosses = bossStates(ctx, start);
  const medalPts = medals.reduce((a, m) => a + POINTS.medal.slice(0, m.tier).reduce((x, y) => x + y, 0), 0);
  const breakdown = [
    { label: `${full} sedute × ${POINTS.session}`, points: full * POINTS.session },
    { label: `${minima} minime × ${POINTS.minima}`, points: minima * POINTS.minima },
    { label: `${recovered} ritorni lampo × ${POINTS.recovery}`, points: recovered * POINTS.recovery },
    { label: `${missions.filter((m) => m.done).length} missioni × ${POINTS.mission}`, points: missions.filter((m) => m.done).length * POINTS.mission },
    { label: `${medals.reduce((a, m) => a + m.tier, 0)} medaglie`, points: medalPts },
    { label: `${bosses.filter((b) => b.status === 'beaten').length} boss × ${POINTS.boss}`, points: bosses.filter((b) => b.status === 'beaten').length * POINTS.boss },
  ];
  const points = breakdown.reduce((a, b) => a + b.points, 0);
  const trophy = trophyFor(points);
  const idx = TROPHIES.indexOf(trophy);
  return {
    start, end, week, over: ctx.today > end, points, breakdown, missions, medals, bosses, misses,
    recovery: ctx.today <= addDays(end, 2) ? pendingRecovery(ctx, start) : null,
    trophy, nextTrophy: idx > 0 ? TROPHIES[idx - 1] : null,
  };
}

/** Riga breve per la schermata Oggi. */
export function seasonHeadline(s: SeasonSummary): string {
  if (s.over) return `Stagione finita: ${s.trophy.name} con ${s.points} punti.`;
  const open = s.bosses.find((b) => b.status === 'open');
  if (open) return `Settimana del boss: ${open.name}. Hai tempo fino a ${fmtDate(open.to)}.`;
  const next = s.bosses.find((b) => b.status === 'future');
  if (next) {
    const w = next.week - s.week;
    return w <= 0 ? `Prossimo boss: ${next.name}.` : `Prossimo boss: ${next.name} tra ${w} ${w === 1 ? 'settimana' : 'settimane'}.`;
  }
  return `Ultime settimane: punta alla ${s.nextTrophy?.name ?? s.trophy.name}.`;
}

export const SEASON_RULES = [
  `Seduta A, B, C o libera: ${POINTS.session} punti. Minima: ${POINTS.minima}.`,
  `Ritorno lampo: se salti, una seduta entro ${RECOVERY_HOURS} ore vale +${POINTS.recovery}. Meno che non saltare: non conviene mai saltare.`,
  `Missione completata: ${POINTS.mission}. Boss battuto: ${POINTS.boss}.`,
  `Medaglie di forza: ogni ${fmtNum(BLOCK_KG, 2)} kg (un blocco da 15 lb) di massimale stimato in più rispetto all’inizio. Bronzo ${POINTS.medal[0]}, argento +${POINTS.medal[1]}, oro +${POINTS.medal[2]}.`,
  `Trofeo a fine stagione: ${TROPHIES.slice(0, 3).reverse().map((t) => `${t.name.replace('Coppa ', '')} da ${t.min}`).join(', ')} punti.`,
];
