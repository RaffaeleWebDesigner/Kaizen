import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Sheet, inputCls, toast } from './ui';
import { db, KIND_LABEL, type SessionKind } from '../db';
import type { AppData } from '../lib/useData';
import { legsIdle, weighIn, weightAdvice } from '../lib/bodyChecks';
import { athleticOn } from '../lib/athleticPlan';
import { templateLegSets } from '../lib/football';
import { bmiOf } from '../lib/metrics';
import { syncDerived } from '../lib/derived';
import { fmtDate } from '../lib/dates';
import { fmtNum } from '../lib/units';

/** Promemoria: pesati una volta a settimana (la mattina) per capire se mangi abbastanza per crescere. */
export function WeighInCard({ today, heightCm }: { today: string; heightCm: number }) {
  const list = useLiveQuery(() => db.measurements.toArray(), []);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (!list) return null;
  const w = weighIn(list, today);
  if (!w.due) return null;
  const advice = weightAdvice(w.trend);

  const save = async () => {
    const n = parseFloat(text.trim().replace(',', '.'));
    if (!n || n < 25 || n > 250) return toast('Scrivi il peso in kg, per esempio 59,5');
    const kg = Math.round(n * 10) / 10;
    const same = list.find((m) => m.date === today);
    if (same) await db.measurements.put({ ...same, weight: kg, bmi: bmiOf(kg, heightCm) });
    else await db.measurements.add({ date: today, weight: kg, bmi: bmiOf(kg, heightCm) });
    syncDerived();
    const diff = w.last ? Math.round((kg - w.last.weight) * 10) / 10 : null;
    toast(diff === null ? 'Peso salvato' : `Peso salvato · ${diff > 0 ? '+' : ''}${fmtNum(diff)} kg dall’ultima volta`);
    setText('');
    setOpen(false);
  };

  return (
    <>
      <Card className="border-sky-400/40" >
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-surface2 grid place-items-center text-2xl shrink-0" aria-hidden>⚖️</div>
          <div className="flex-1 min-w-0">
            <div className="font-bold leading-tight">Pesata della settimana</div>
            <div className="text-xs text-muted">
              {w.last ? `Ultima: ${fmtNum(w.last.weight)} kg il ${fmtDate(w.last.date)} (${w.daysSince} giorni fa)` : 'Non ti sei ancora pesato'}
            </div>
            {advice && <div className="text-xs mt-0.5">{advice}</div>}
          </div>
          <Button variant="primary" className="shrink-0" onClick={() => setOpen(true)}>Segna</Button>
        </div>
      </Card>
      <Sheet open={open} onClose={() => setOpen(false)} title="Quanto pesi oggi?">
        <p className="text-muted text-sm mb-3">
          Meglio la mattina, a stomaco vuoto, sempre nello stesso modo. Per mettere muscolo l’obiettivo è salire di 0,5-1 kg al mese: se il peso resta fermo, mangia un po’ di più.
        </p>
        <div className="flex items-center gap-2 mb-4">
          <input
            autoFocus
            inputMode="decimal"
            className={inputCls}
            placeholder={w.last ? fmtNum(w.last.weight) : '60'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            aria-label="Peso in kg"
          />
          <span className="text-muted font-semibold">kg</span>
        </div>
        <div className="grid gap-2">
          <Button big variant="primary" onClick={save}>Salva il peso</Button>
          <Link to="/corpo" className="text-center text-sm text-muted py-2">Tutte le misure ›</Link>
        </div>
      </Sheet>
    </>
  );
}

/** La seduta con più serie di gambe tra A, B e C. */
export function legKind(data: AppData): SessionKind | null {
  let best: { k: SessionKind; n: number } | null = null;
  for (const k of ['A', 'B', 'C'] as const) {
    const tpl = data.templates.find((t) => t.code === k);
    const n = tpl ? templateLegSets(tpl.rows, data.exById) : 0;
    if (n > 0 && (!best || n > best.n)) best = { k, n };
  }
  return best?.k ?? null;
}

/** Avviso: gambe ferme da più di 2 settimane (si punta sulla parte alta, le gambe vanno solo mantenute). */
export function LegsIdleCard({ data, today, onStart }: { data: AppData; today: string; onStart: (k: SessionKind) => void }) {
  const l = legsIdle(data.sessions, today, data.settings.startDate);
  const kind = legKind(data);
  if (!l.due || !kind) return null;
  const tpl = data.templates.find((t) => t.code === kind);
  return (
    <Card className="border-minima/60">
      <div className="font-black text-minima">🦵 Gambe ferme da {l.days} giorni</div>
      <div className="text-sm text-muted">
        {l.lastDate ? `Ultima volta il ${fmtDate(l.lastDate)}. ` : ''}{athleticOn(data.settings, today) ? 'Per un esterno la seduta di gambe pesanti è quella da non saltare: una a settimana.' : 'Per la parte alta non servono tante gambe, ma una seduta ogni 2 settimane le mantiene e ti aiuta in campo.'}
      </div>
      <Button className="w-full mt-3" onClick={() => onStart(kind)}>Inizia {tpl?.name ?? KIND_LABEL[kind]}</Button>
    </Card>
  );
}
