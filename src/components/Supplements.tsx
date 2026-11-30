import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Sheet, toast } from './ui';
import { IconChevron } from './icons';
import { db } from '../db';
import { todayISO } from '../lib/dates';
import {
  addCreatine, addProtein, creatineStreak, EMPTY_SUPP_DAY, latestWeight, proteinPlan, proteinTotal, removeCreatine, removeProtein, scoopProtein, mealsEstimate, powderPlan,
  useNutritionPrefs, useSuppDays, type NutritionPrefs, type SuppDay,
} from '../lib/supplements';

export const PROTEIN_COLOR = '#5ad1ff';

const hhmm = (ms: number) => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

/** Compressa disegnata: piena = presa. */
export function Pill({ on, size = 34 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size * 0.55} viewBox="0 0 40 22" aria-hidden className={on ? 'kz-pop' : ''}>
      <rect x="1.5" y="1.5" width="37" height="19" rx="9.5" fill={on ? '#c6ff00' : 'none'} stroke={on ? '#c6ff00' : '#3a3a3a'} strokeWidth="3" />
      <line x1="20" y1="3" x2="20" y2="19" stroke={on ? '#0a0a0a' : '#3a3a3a'} strokeWidth="2" opacity={on ? 0.35 : 1} />
    </svg>
  );
}

/** Le compresse del giorno: si tocca la prima vuota per segnarla, l'ultima piena per toglierla. */
export function CreatineRow({ date, day, prefs, big }: { date: string; day: SuppDay; prefs: NutritionPrefs; big?: boolean }) {
  const taken = day.creatine.length;
  const today = todayISO();
  const tap = async (i: number) => {
    if (i < taken) {
      if (i === taken - 1) await removeCreatine(date);
      return;
    }
    await addCreatine(date, today, prefs.creatineDaily);
    if (taken + 1 === prefs.creatineDaily) toast('Creatina di oggi completa ✓');
    try { navigator.vibrate?.(15); } catch { /* niente */ }
  };
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: prefs.creatineDaily }, (_, i) => (
        <button key={i} onClick={() => tap(i)} aria-label={i < taken ? `Compressa ${i + 1} presa${i === taken - 1 ? ', tocca per togliere' : ''}` : `Segna la compressa ${i + 1}`}
          className={`grid place-items-center rounded-xl active:scale-90 transition ${big ? 'h-14 w-16 bg-surface2 border border-line' : 'h-11 w-12'}`}>
          <Pill on={i < taken} size={big ? 40 : 32} />
        </button>
      ))}
    </div>
  );
}

/** Foglio per aggiungere proteine: misurino, pasti tipici o grammi a mano. */
export function ProteinSheet({ date, open, onClose, prefs }: { date: string; open: boolean; onClose: () => void; prefs: NutritionPrefs }) {
  const [g, setG] = useState('');
  const add = async (n: number, shake = false) => {
    await addProtein(date, todayISO(), n, shake);
    toast(`+${n} g di proteine`);
    setG('');
    onClose();
  };
  const sp = scoopProtein(prefs);
  const presets = [
    { g: sp, label: `Shake, 1 misurino (${prefs.scoopPowderG} g di polvere)`, icon: '🥤', shake: true },
    { g: Math.round(sp / 2), label: 'Mezzo misurino', icon: '🥤', shake: true },
    { g: 30, label: 'Carne o pesce (150 g circa)', icon: '🍗' },
    { g: 20, label: '3 uova', icon: '🥚' },
    { g: 20, label: 'Yogurt greco (200 g)', icon: '🥣' },
    { g: 15, label: 'Legumi (una porzione)', icon: '🫘' },
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Aggiungi proteine">
      <div className="grid gap-2 mb-3">
        {presets.map((p) => (
          <button key={p.label} onClick={() => add(p.g, 'shake' in p)} className="flex items-center gap-3 px-4 min-h-[52px] rounded-2xl bg-surface2 border border-line active:scale-[0.98] transition text-left">
            <span className="text-xl w-7 text-center" aria-hidden>{p.icon}</span>
            <span className="flex-1">{p.label}</span>
            <b className="tabular" style={{ color: PROTEIN_COLOR }}>+{p.g} g</b>
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input inputMode="numeric" placeholder="Grammi a mano" value={g} onChange={(e) => setG(e.target.value.replace(/[^0-9]/g, ''))}
          className="flex-1 bg-surface2 border border-line rounded-xl px-3 min-h-[48px] text-base outline-none focus:border-accent" />
        <Button variant="primary" disabled={!Number(g)} onClick={() => add(Number(g))}>Aggiungi</Button>
      </div>
      <p className="text-xs text-muted mt-3">I valori dei pasti sono indicativi. Lo shake si calcola da misurino e percentuale di proteine dell’etichetta, che imposti in Proteine e creatina.</p>
    </Sheet>
  );
}

/** Barra delle proteine del giorno, con fascia consigliata. */
export function ProteinBar({ total, min, target, max }: { total: number; min: number; target: number; max: number }) {
  const scale = Math.max(max, total) * 1.05;
  const pct = (n: number) => `${Math.min(100, (n / scale) * 100)}%`;
  return (
    <div className="relative h-3 rounded-full bg-surface2 overflow-hidden">
      <div className="absolute inset-y-0 bg-white/10" style={{ left: pct(min), width: `calc(${pct(max)} - ${pct(min)})` }} />
      <div className="absolute inset-y-0 left-0 rounded-full transition-all duration-700" style={{ width: pct(total), background: PROTEIN_COLOR }} />
      <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: pct(target) }} />
    </div>
  );
}

/** Card in Oggi: creatina a tocchi e proteine del giorno. */
export function SuppTodayCard() {
  const today = todayISO();
  const prefs = useNutritionPrefs();
  const days = useSuppDays();
  const measures = useLiveQuery(() => db.measurements.toArray(), []);
  const [sheet, setSheet] = useState(false);
  if (!prefs || !days || !measures) return null;
  const day = days.get(today) ?? EMPTY_SUPP_DAY;
  const w = latestWeight(measures);
  const plan = w ? proteinPlan(w.kg, prefs.proteinPerKg) : null;
  const total = proteinTotal(day);
  const powder = plan && w ? powderPlan(plan.target, mealsEstimate(days, today, w.kg, prefs.mealsG), prefs) : null;
  const shakes = day.protein.filter((p) => p.shake).length;
  const streak = creatineStreak(days, today, prefs.creatineDaily);
  const full = day.creatine.length >= prefs.creatineDaily;
  return (
    <Card>
      <Link to="/integratori" className="flex items-center justify-between mb-2">
        <span className="text-xs uppercase tracking-wide text-muted">Proteine e creatina</span>
        <span className="text-xs text-muted flex items-center">Dettagli <IconChevron size={14} /></span>
      </Link>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="font-bold leading-tight">💊 Creatina <span className={`tabular ${full ? 'text-accent' : 'text-muted'}`}>{day.creatine.length}/{prefs.creatineDaily}</span></div>
          <div className="text-[11px] text-muted">{streak > 0 ? `${streak} ${streak === 1 ? 'giorno' : 'giorni'} di fila` : 'tocca una compressa quando la prendi'}</div>
        </div>
        <CreatineRow date={today} day={day} prefs={prefs} />
      </div>
      <div className="border-t border-line my-3" />
      <div className="flex items-end justify-between gap-2 mb-1.5">
        <div>
          <div className="font-bold leading-tight">🥩 Proteine <span className="tabular" style={{ color: PROTEIN_COLOR }}>{total} g</span>{plan && <span className="text-muted font-normal text-sm"> / {plan.target} g</span>}</div>
          <div className="text-[11px] text-muted">
            {plan ? (total >= plan.min ? (total >= plan.target ? 'Obiettivo di oggi raggiunto' : 'Sei nella fascia giusta') : `Ne mancano ${plan.target - total} g · ~${plan.perMeal} g a pasto`) : 'Registra il peso in Corpo per il calcolo'}
          </div>
        </div>
        <Button className="shrink-0 !min-h-[44px] text-sm font-semibold" onClick={() => setSheet(true)}>+ Aggiungi</Button>
      </div>
      {plan && <ProteinBar total={total} min={plan.min} target={plan.target} max={plan.max} />}
      {powder && powder.scoops > 0 && (
        <button className="mt-2.5 w-full flex items-center gap-2 text-sm text-left min-h-[40px]" onClick={() => addProtein(today, today, scoopProtein(prefs), true).then(() => toast(`Shake segnato: +${scoopProtein(prefs)} g`))}>
          <span aria-hidden>🥤</span>
          <span className="flex-1 text-muted">Shake <b className="text-ink tabular">{shakes}/{powder.shakes}</b> · {powder.powderG} g di polvere al giorno</span>
          <span className="font-semibold" style={{ color: PROTEIN_COLOR }}>+ Shake</span>
        </button>
      )}
      <ProteinSheet date={today} open={sheet} onClose={() => setSheet(false)} prefs={prefs} />
    </Card>
  );
}

/** Riquadro nel foglio del giorno del calendario: si può correggere anche un giorno passato. */
export function DaySuppEditor({ date }: { date: string }) {
  const prefs = useNutritionPrefs();
  const days = useSuppDays();
  const [sheet, setSheet] = useState(false);
  if (!prefs || !days) return null;
  const day = days.get(date) ?? EMPTY_SUPP_DAY;
  const total = proteinTotal(day);
  return (
    <Card className="p-3">
      <div className="flex items-center gap-2">
        <span>💊</span>
        <div className="flex-1 font-semibold">Creatina {day.creatine.length}/{prefs.creatineDaily}</div>
        <CreatineRow date={date} day={day} prefs={prefs} />
      </div>
      {day.creatine.length > 0 && <div className="text-xs text-muted ml-7">{day.creatine.map(hhmm).join(' · ')}</div>}
      <div className="flex items-center gap-2 mt-2">
        <span>🥩</span>
        <div className="flex-1 font-semibold">Proteine <span style={{ color: PROTEIN_COLOR }}>{total} g</span></div>
        <button className="text-accent text-sm min-h-[40px] px-2" onClick={() => setSheet(true)}>+ Aggiungi</button>
      </div>
      {day.protein.map((p, i) => (
        <div key={i} className="flex items-center text-sm text-muted ml-7">
          <span className="flex-1">{hhmm(p.at)} · {p.g} g{p.shake ? ' · 🥤 shake' : ''}</span>
          <button className="min-h-[36px] px-2 active:text-danger" onClick={() => removeProtein(date, i)}>Togli</button>
        </div>
      ))}
      <ProteinSheet date={date} open={sheet} onClose={() => setSheet(false)} prefs={prefs} />
    </Card>
  );
}
