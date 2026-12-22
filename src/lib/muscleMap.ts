import type { MuscleId } from './muscleAtlas';
import { guideFor } from './exerciseGuide';

/** Nomi dei muscoli come li legge un personal trainer: anatomico + nome da palestra. */
export const MUSCLE_NAMES: Record<MuscleId, string> = {
  traps_upper: 'Trapezio superiore',
  traps_mid: 'Trapezio medio',
  traps_lower: 'Trapezio inferiore',
  rhomboids: 'Romboidi',
  delt_ant: 'Deltoide anteriore',
  delt_lat: 'Deltoide laterale',
  delt_post: 'Deltoide posteriore',
  rotator: 'Cuffia dei rotatori (sottospinato)',
  teres: 'Grande rotondo',
  pec_clav: 'Gran pettorale, capo clavicolare (petto alto)',
  pec_stern: 'Gran pettorale, capo sternale (petto medio)',
  pec_abd: 'Gran pettorale, fasci bassi (petto basso)',
  serratus: 'Dentato anteriore',
  lats: 'Gran dorsale',
  erectors: 'Erettori della colonna (lombari)',
  biceps: 'Bicipite',
  brachialis: 'Brachiale',
  brachioradialis: 'Brachioradiale',
  forearm_flex: 'Flessori dell\'avambraccio (presa)',
  forearm_ext: 'Estensori dell\'avambraccio',
  triceps_long: 'Tricipite, capo lungo',
  triceps_lat: 'Tricipite, capo laterale',
  triceps_med: 'Tricipite, capo mediale',
  abs_upper: 'Retto dell\'addome, parte alta',
  abs_lower: 'Retto dell\'addome, parte bassa',
  obliques: 'Obliqui',
  hip_flex: 'Flessori dell\'anca (ileopsoas)',
  glute_max: 'Grande gluteo',
  glute_med: 'Medio gluteo',
  rectus_fem: 'Quadricipite, retto femorale',
  vastus_lat: 'Quadricipite, vasto laterale',
  vastus_med: 'Quadricipite, vasto mediale',
  adductors: 'Adduttori',
  hams_lat: 'Femorali, bicipite femorale',
  hams_med: 'Femorali, semitendinoso e semimembranoso',
  gastroc: 'Gastrocnemio (polpaccio)',
  soleus: 'Soleo',
  tibialis: 'Tibiale anteriore',
};

export interface MuscleTargets { p: MuscleId[]; s: MuscleId[] }

const TRI: MuscleId[] = ['triceps_long', 'triceps_lat', 'triceps_med'];
const QUADS: MuscleId[] = ['rectus_fem', 'vastus_lat', 'vastus_med'];
const HAMS: MuscleId[] = ['hams_lat', 'hams_med'];
const ABS: MuscleId[] = ['abs_upper', 'abs_lower'];

/**
 * Principali (p) e secondari (s) per ogni voce della guida.
 * Scelti sull'esecuzione descritta nella guida (es. panca inclinata a 30°, dip col busto in avanti, rematore con gomito vicino).
 */
export const EXERCISE_MUSCLES: Record<string, MuscleTargets> = {
  // petto
  panca: { p: ['pec_stern', 'pec_abd'], s: ['pec_clav', 'delt_ant', ...TRI] },
  panca_piana_man: { p: ['pec_stern', 'pec_abd'], s: ['pec_clav', 'delt_ant', ...TRI] },
  panca_man: { p: ['pec_clav'], s: ['pec_stern', 'delt_ant', ...TRI] },
  panca_incl_bil: { p: ['pec_clav'], s: ['pec_stern', 'delt_ant', ...TRI] },
  chest: { p: ['pec_stern', 'pec_abd'], s: ['pec_clav', 'delt_ant', 'triceps_lat', 'triceps_med'] },
  croci_mac: { p: ['pec_stern', 'pec_abd'], s: ['pec_clav', 'delt_ant'] },
  croci_man: { p: ['pec_clav'], s: ['pec_stern', 'delt_ant'] },
  dip: { p: ['pec_abd', ...TRI], s: ['pec_stern', 'delt_ant'] },
  push: { p: ['pec_stern', 'pec_abd'], s: ['pec_clav', 'delt_ant', ...TRI, 'serratus', ...ABS] },
  pullover: { p: ['lats', 'pec_stern'], s: ['pec_abd', 'teres', 'serratus', 'triceps_long'] },
  // schiena
  lat: { p: ['lats', 'teres'], s: ['biceps', 'brachialis', 'rhomboids', 'traps_lower', 'delt_post'] },
  trazioni: { p: ['lats', 'teres'], s: ['biceps', 'brachialis', 'brachioradialis', 'rhomboids', 'traps_lower', 'forearm_flex'] },
  chin: { p: ['lats', 'biceps'], s: ['teres', 'brachialis', 'rhomboids', 'traps_lower', 'forearm_flex'] },
  rematore: { p: ['lats', 'rhomboids'], s: ['traps_mid', 'teres', 'delt_post', 'biceps', 'brachialis'] },
  rem_incl: { p: ['traps_mid', 'rhomboids', 'lats'], s: ['delt_post', 'teres', 'traps_lower', 'biceps', 'brachialis'] },
  rem_bil: { p: ['lats', 'rhomboids', 'traps_mid'], s: ['delt_post', 'teres', 'erectors', 'biceps', 'brachialis', ...HAMS] },
  pulley: { p: ['lats', 'rhomboids', 'traps_mid'], s: ['teres', 'delt_post', 'biceps', 'brachialis', 'erectors'] },
  straight_pd: { p: ['lats', 'teres'], s: ['triceps_long', 'pec_abd', 'delt_post'] },
  face: { p: ['delt_post', 'rotator', 'traps_mid'], s: ['rhomboids', 'traps_lower', 'delt_lat'] },
  stacco: { p: ['glute_max', ...HAMS, 'erectors'], s: [...QUADS, 'adductors', 'traps_upper', 'traps_mid', 'lats', 'forearm_flex'] },
  shrug: { p: ['traps_upper'], s: ['traps_mid', 'forearm_flex'] },
  // spalle
  shoulder: { p: ['delt_ant', 'delt_lat'], s: [...TRI, 'pec_clav', 'traps_upper', 'serratus'] },
  lento: { p: ['delt_ant', 'delt_lat'], s: [...TRI, 'pec_clav', 'traps_upper', 'serratus', ...ABS, 'obliques'] },
  military: { p: ['delt_ant', 'delt_lat'], s: [...TRI, 'pec_clav', 'traps_upper', 'serratus', ...ABS, 'obliques', 'erectors'] },
  alzate: { p: ['delt_lat'], s: ['delt_ant', 'delt_post', 'traps_upper'] },
  alzate_cavo: { p: ['delt_lat'], s: ['delt_ant', 'delt_post', 'traps_upper'] },
  alzate_post: { p: ['delt_post'], s: ['traps_mid', 'rhomboids', 'rotator', 'delt_lat'] },
  // braccia
  curl: { p: ['biceps', 'brachialis'], s: ['brachioradialis', 'forearm_flex', 'delt_ant'] },
  curl_incl: { p: ['biceps'], s: ['brachialis', 'brachioradialis'] },
  hammer: { p: ['brachialis', 'brachioradialis'], s: ['biceps', 'forearm_ext'] },
  curl_cavo: { p: ['biceps', 'brachialis'], s: ['brachioradialis', 'forearm_flex'] },
  french_cavo: { p: ['triceps_long'], s: ['triceps_lat', 'triceps_med'] },
  french_ez: { p: ['triceps_long', 'triceps_lat'], s: ['triceps_med'] },
  pushdown: { p: ['triceps_lat', 'triceps_med'], s: ['triceps_long'] },
  panca_stretta: { p: [...TRI, 'pec_stern'], s: ['pec_clav', 'pec_abd', 'delt_ant'] },
  // gambe
  goblet: { p: [...QUADS, 'glute_max'], s: ['adductors', 'glute_med', 'erectors', ...ABS] },
  bulgaro: { p: [...QUADS, 'glute_max'], s: ['adductors', 'glute_med', ...HAMS] },
  split: { p: [...QUADS, 'glute_max'], s: ['adductors', 'glute_med', ...HAMS] },
  affondi: { p: ['glute_max', ...QUADS], s: ['adductors', 'glute_med', ...HAMS] },
  step: { p: ['glute_max', ...QUADS], s: ['glute_med', ...HAMS, 'gastroc', 'soleus'] },
  legext: { p: [...QUADS], s: [] },
  legcurl: { p: [...HAMS], s: ['gastroc'] },
  rdl: { p: [...HAMS, 'glute_max'], s: ['erectors', 'adductors', 'forearm_flex'] },
  rdl_bil: { p: [...HAMS, 'glute_max'], s: ['erectors', 'adductors', 'forearm_flex'] },
  hipthrust: { p: ['glute_max'], s: [...HAMS, 'glute_med', 'adductors', 'vastus_lat', 'vastus_med'] },
  pullthrough: { p: ['glute_max', ...HAMS], s: ['erectors', 'adductors'] },
  calf: { p: ['gastroc', 'soleus'], s: [] },
  calf_due: { p: ['gastroc', 'soleus'], s: [] },
  calf_uno: { p: ['gastroc', 'soleus'], s: [] },
  soleo: { p: ['soleus'], s: ['gastroc'] },
  calf_iso: { p: ['gastroc', 'soleus'], s: [] },
  calf_iso_uno: { p: ['gastroc', 'soleus'], s: [] },
  squat_jump: { p: [...QUADS, 'glute_max', 'gastroc', 'soleus'], s: [...HAMS, 'adductors'] },
  skater: { p: ['glute_max', 'glute_med', ...QUADS], s: ['adductors', 'gastroc', 'soleus', 'obliques'] },
  nordic: { p: [...HAMS], s: ['gastroc', 'glute_max', 'erectors'] },
  copenhagen: { p: ['adductors', 'obliques'], s: [...ABS, 'glute_med'] },
  // core
  plank: { p: [...ABS], s: ['obliques', 'serratus', 'delt_ant', 'rectus_fem'] },
  plank_lat: { p: ['obliques'], s: [...ABS, 'glute_med', 'erectors'] },
  knee: { p: ['abs_lower', 'hip_flex'], s: ['abs_upper', 'obliques', 'rectus_fem', 'forearm_flex'] },
  leg_raise: { p: [...ABS, 'hip_flex'], s: ['obliques', 'rectus_fem', 'forearm_flex'] },
  crunch_cavo: { p: [...ABS], s: ['obliques'] },
  pallof: { p: ['obliques'], s: [...ABS, 'glute_med'] },
  deadbug: { p: [...ABS], s: ['obliques', 'hip_flex'] },
};

/** "Gran pettorale: capo sternale (petto medio), fasci bassi (petto basso)": raggruppa i capi dello stesso muscolo. */
export function muscleList(ids: MuscleId[]): string {
  const groups: { head: string; parts: string[] }[] = [];
  for (const id of ids) {
    const name = MUSCLE_NAMES[id];
    const i = name.indexOf(', ');
    const head = i > 0 ? name.slice(0, i) : name;
    const part = i > 0 ? name.slice(i + 2) : '';
    const g = groups.find((x) => x.head === head && part);
    if (g) g.parts.push(part);
    else groups.push({ head, parts: part ? [part] : [] });
  }
  return groups.map((g) => (g.parts.length ? `${g.head}: ${g.parts.join(', ')}` : g.head)).join(' · ');
}

export function musclesFor(name: string | undefined): MuscleTargets | null {
  if (!name) return null;
  const g = guideFor(name);
  return (g && EXERCISE_MUSCLES[g.key]) ?? null;
}
