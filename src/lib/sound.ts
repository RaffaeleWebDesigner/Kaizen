/**
 * Suoni sintetizzati con Web Audio: nessun file da scaricare, funzionano offline.
 *
 * Limiti di iPhone (PWA):
 * - l'audio si sblocca solo dopo un tocco: primeAudio() va chiamato da un gesto (es. "serie fatta");
 * - con il tasto silenzioso attivo Web Audio non suona (in cambio non ferma la musica di Spotify);
 * - con lo schermo bloccato l'app è sospesa: per questo la seduta tiene lo schermo acceso.
 * Le preferenze stanno solo su questo dispositivo (localStorage), non nei dati sincronizzati.
 */

export type RestSound = 'clacson' | 'fischietto' | 'campana' | 'beep' | 'off';

export const REST_SOUNDS: { key: RestSound; label: string; text: string }[] = [
  { key: 'clacson', label: 'Clacson', text: 'Un colpo secco, impossibile non sentirlo' },
  { key: 'fischietto', label: 'Fischietto', text: 'Come l’arbitro: si riparte' },
  { key: 'campana', label: 'Campana da ring', text: 'Un solo rintocco, round successivo' },
  { key: 'beep', label: 'Beep', text: 'Il suono di prima, discreto' },
  { key: 'off', label: 'Nessun suono', text: 'Solo la schermata che lampeggia' },
];

const KEY_REST = 'kz-rest-sound';
const KEY_FX = 'kz-fx';

function lsGet(k: string): string | null {
  try { return localStorage.getItem(k); } catch { return null; }
}
function lsSet(k: string, v: string) {
  try { localStorage.setItem(k, v); } catch { /* niente */ }
}

export function getRestSound(): RestSound {
  const v = lsGet(KEY_REST) as RestSound | null;
  return v && REST_SOUNDS.some((s) => s.key === v) ? v : 'clacson';
}
export function setRestSound(v: RestSound) { lsSet(KEY_REST, v); }
/** Suonini dell'interfaccia (serie fatta, seduta finita). */
export function fxEnabled(): boolean { return lsGet(KEY_FX) !== '0'; }
export function setFxEnabled(on: boolean) { lsSet(KEY_FX, on ? '1' : '0'); }

let ctx: AudioContext | null = null;

export function primeAudio() {
  try {
    // Safari 17+: suono breve che si mescola alla musica invece di fermarla
    const as = (navigator as any).audioSession;
    if (as && as.type !== 'transient') as.type = 'transient';
  } catch { /* non supportato */ }
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    // iOS: un buffer muto suonato dentro il gesto sblocca davvero l'uscita
    const b = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.connect(ctx.destination);
    src.start(0);
  } catch { /* niente audio */ }
}

function out(c: AudioContext, vol: number) {
  const comp = c.createDynamicsCompressor();
  const g = c.createGain();
  g.gain.value = vol;
  g.connect(comp).connect(c.destination);
  return g;
}

/** Clacson: due toni (circa 420 e 520 Hz) a onda quadra filtrata, un colpo solo da 0,6 s. */
function horn(c: AudioContext, t: number) {
  const dest = out(c, 0.5);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2200;
  lp.Q.value = 2;
  const env = c.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(1, t + 0.02);
  env.gain.setValueAtTime(1, t + 0.5);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
  lp.connect(env).connect(dest);
  for (const f of [415, 520]) {
    for (const det of [-6, 6]) {
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.detune.value = det;
      const og = c.createGain();
      og.gain.value = 0.25;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + 0.65);
    }
  }
}

/** Fischietto da arbitro: tono acuto con trillo, 0,7 s. */
function whistle(c: AudioContext, t: number) {
  const dest = out(c, 0.35);
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.value = 2900;
  const lfo = c.createOscillator();
  lfo.frequency.value = 28;
  const lfoG = c.createGain();
  lfoG.gain.value = 180;
  lfo.connect(lfoG).connect(o.frequency);
  const env = c.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(1, t + 0.03);
  env.gain.setValueAtTime(1, t + 0.6);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
  o.connect(env).connect(dest);
  [o, lfo].forEach((x) => { x.start(t); x.stop(t + 0.75); });
}

/** Campana da ring: parziali metalliche che si spengono in 1,5 s, un rintocco. */
function bell(c: AudioContext, t: number) {
  const dest = out(c, 0.45);
  [[880, 1], [1320, 0.6], [2090, 0.4], [2780, 0.25], [3540, 0.15]].forEach(([f, a]) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(a, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5 * (1.2 - a * 0.4));
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 1.6);
  });
}

function tone(c: AudioContext, t: number, f: number, dur: number, vol = 0.25, type: OscillatorType = 'sine') {
  const dest = out(c, vol);
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = f;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function play(fn: (c: AudioContext, t: number) => void) {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    fn(ctx, ctx.currentTime + 0.02);
  } catch { /* niente audio */ }
}

/** Fine recupero: un solo suono, mai in loop. */
export function playRestEnd(kind: RestSound = getRestSound()) {
  if (kind === 'off') return;
  play((c, t) => {
    if (kind === 'clacson') horn(c, t);
    else if (kind === 'fischietto') whistle(c, t);
    else if (kind === 'campana') bell(c, t);
    else [0, 0.25, 0.5].forEach((d) => tone(c, t + d, 880, 0.2));
  });
}

/** Serie fatta: un "tic" breve. */
export function playSetDone() {
  if (!fxEnabled()) return;
  play((c, t) => { tone(c, t, 1200, 0.06, 0.15, 'triangle'); tone(c, t + 0.05, 1800, 0.08, 0.12, 'triangle'); });
}

/** Seduta finita: tre note in salita. */
export function playSessionDone() {
  if (!fxEnabled()) return;
  play((c, t) => {
    [523, 659, 784].forEach((f, i) => tone(c, t + i * 0.11, f, 0.25, 0.22, 'triangle'));
    tone(c, t + 0.33, 1047, 0.6, 0.22, 'triangle');
  });
}

export function haptic(pattern: number | number[] = 15) {
  try { navigator.vibrate?.(pattern); } catch { /* iPhone non vibra da web */ }
}

/** Segnali del test Yo-Yo: n bip acuti ravvicinati. */
export function playBeep(n: number) {
  play((c, t) => { for (let i = 0; i < n; i++) tone(c, t + i * 0.16, 1000, 0.13, 0.5, 'square'); });
}
