import { useState } from 'react';
import { Card, Sheet } from './ui';
import { IconChevron } from './icons';
import type { AppData } from '../lib/useData';
import { ATHLETIC_WEEKS, athleticOn, athleticSoon, athleticWeek, weekHint } from '../lib/athleticPlan';
import { PLAN_ID } from '../lib/hypertrophyPlan';
import { addDays, dayName, fromISO, monthName } from '../lib/dates';

const dayMonth = (d: string) => `${fromISO(d).getDate()} ${monthName(fromISO(d).getMonth())}`;

/** Cosa cambia tra la scheda di adesso e il piano forza e corsa, detto semplice. */
const CHANGES = [
  { code: 'A', now: 'Gambe, petto e schiena. Come prima, ma senza salti.', then: 'Gambe pesanti, petto e schiena: più peso, meno ripetizioni.' },
  { code: 'B', now: 'Parte alta. Come prima.', then: 'Parte alta per gli scontri: trazioni, spalle, dip. Alzate, curl e French press restano in fondo.' },
  { code: 'C', now: 'Glutei, dorso e braccia. Come prima, ma senza salti.', then: 'Non è più palestra: è una corsa guidata.' },
];

/** Quale scheda sto seguendo e quando cambia. Il confronto tra le due si apre con un tocco. */
export function PlanCard({ data, today }: { data: AppData; today: string }) {
  const [open, setOpen] = useState(false);
  const { settings } = data;
  const a = settings.athletic;
  const on = athleticOn(settings, today);
  const soon = athleticSoon(settings, today);
  if (!on && !soon && settings.planApplied?.id !== PLAN_ID) return null;
  const week = a ? athleticWeek(a.start, today) : 0;
  const name = on ? 'Forza e corsa' : 'Forza e calcio';
  const text = on
    ? week > ATHLETIC_WEEKS ? 'Le 12 settimane sono finite' : `Settimana ${week} di ${ATHLETIC_WEEKS}`
    : soon ? `Fino al ${dayMonth(addDays(a!.start, -1))}. Poi passa da sola a Forza e corsa.` : 'Non cambia finché non lo decidi tu.';
  const body = (
    <Card className="flex items-center gap-3 text-left">
      <span className="flex-1 min-w-0">
        <span className="block text-sm text-muted">La tua scheda</span>
        <span className="block font-bold text-lg leading-tight">{name}</span>
        <span className="block text-sm text-muted mt-0.5">{text}</span>
      </span>
      {(on || soon) && <span className="shrink-0 text-sm text-accent font-semibold flex items-center">{soon ? 'Cosa cambia' : 'Dettagli'}<IconChevron size={16} /></span>}
    </Card>
  );
  if (!on && !soon) return body;
  return (
    <>
      <button className="block w-full active:scale-[0.99] transition" onClick={() => setOpen(true)}>{body}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={soon ? `Cosa cambia ${dayName(a!.start)} ${dayMonth(a!.start)}` : name}>
        {soon && <p className="text-sm text-muted mb-4">Fino al {dayMonth(addDays(a!.start, -1))} A, B e C restano quasi uguali. In due sedute a settimana trovi in più gli esercizi leggeri per il polpaccio. Il cambio lo fa l’app da sola.</p>}
        {on && <p className="text-sm text-muted mb-4">{weekHint(week)}</p>}
        <div className="divide-y divide-line">
          {CHANGES.map((c) => (
            <div key={c.code} className="py-3 flex gap-3">
              <span className="w-9 h-9 rounded-full bg-surface2 grid place-items-center font-black shrink-0">{c.code}</span>
              <div className="flex-1 text-sm space-y-1.5">
                {soon && <p><span className="text-muted">Adesso: </span>{c.now}</p>}
                <p>{soon && <span className="text-accent">Dall’{dayMonth(a!.start)}: </span>}{c.then}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="text-sm text-muted mt-3">I carichi e le sedute già fatte restano. Per non cambiare scheda vai in Scheda, Sedute ed esercizi.</p>
      </Sheet>
    </>
  );
}
