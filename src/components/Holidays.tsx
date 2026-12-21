import { useState } from 'react';
import { Button, Card, Sheet, toast } from './ui';
import { db, type DayMark } from '../db';
import { addDays, fmtDate, mondayOf } from '../lib/dates';
import { weekTarget } from '../lib/stats';
import { OTHER_HOLIDAY, showXmasCard, xmasDays } from '../lib/holidays';

/** In Oggi, dal 15/12 al 7/1: segna i giorni di festa così la serie non si rompe. */
export function HolidaysCard({ marks, today, goal }: { marks: DayMark[]; today: string; goal: number }) {
  const [open, setOpen] = useState(false);
  if (!showXmasCard(today)) return null;
  const days = xmasDays(today);
  const marked = days.filter((d) => marks.some((m) => m.date === d.date && m.type === 'holiday')).length;
  return (
    <>
      <Card className="border-red-400/40">
        <div className="flex items-start gap-3">
          <span className="text-2xl leading-none">🎄</span>
          <div className="flex-1 min-w-0">
            <div className="font-bold leading-tight">Feste: la serie non si rompe</div>
            <div className="text-sm text-muted mt-0.5">
              {marked ? `${marked} ${marked === 1 ? 'giorno segnato' : 'giorni segnati'}. ` : ''}Ogni giorno di festa toglie una seduta dal previsto. Basta 1 seduta a settimana, anche la minima.
            </div>
          </div>
        </div>
        <Button className="w-full mt-3 text-sm" onClick={() => setOpen(true)}>{marked ? 'Modifica i giorni di festa' : 'Segna i giorni di festa'}</Button>
      </Card>
      <HolidaysSheet open={open} onClose={() => setOpen(false)} marks={marks} today={today} goal={goal} />
    </>
  );
}

export function HolidaysSheet({ open, onClose, marks, today, goal }: { open: boolean; onClose: () => void; marks: DayMark[]; today: string; goal: number }) {
  const days = xmasDays(today);
  const markOf = (date: string) => marks.find((m) => m.date === date && m.type === 'holiday');

  const toggle = async (date: string, name: string | null) => {
    const m = markOf(date);
    if (m) await db.dayMarks.delete(m.id!);
    else await db.dayMarks.add({ date, type: 'holiday', reason: name ?? OTHER_HOLIDAY });
  };
  const markMain = async () => {
    const todo = days.filter((d) => d.name && !markOf(d.date));
    for (const d of todo) await db.dayMarks.add({ date: d.date, type: 'holiday', reason: d.name! });
    toast(todo.length ? `${todo.length} feste segnate` : 'Le feste principali sono già segnate');
  };

  // previsto settimana per settimana con le feste segnate
  const mondays = [...new Set(days.map((d) => mondayOf(d.date)))];
  const weeks = mondays.map((mon) => {
    const end = addDays(mon, 6);
    const inWeek = (m: DayMark) => m.date >= mon && m.date <= end;
    const sick = new Set(marks.filter((m) => m.type === 'sick' && inWeek(m)).map((m) => m.date)).size;
    const hol = new Set(marks.filter((m) => m.type === 'holiday' && inWeek(m)).map((m) => m.date)).size;
    return { mon, end, hol, target: weekTarget(goal, sick, hol) };
  });

  return (
    <Sheet open={open} onClose={onClose} title="🎄 Giorni di festa">
      <p className="text-sm text-muted mb-3">
        Tocca i giorni pieni: feste, cene, pranzi coi parenti, viaggi. Ogni giorno segnato toglie una seduta dal previsto della settimana,
        come la malattia, ma resta sempre almeno 1 seduta: una a settimana, fatta con impegno, basta a non perdere muscoli e forza.
      </p>
      <Button variant="primary" className="w-full mb-3" onClick={markMain}>Segna le 6 feste principali</Button>

      <div className="space-y-1.5 mb-4">
        {days.map((d) => {
          const m = markOf(d.date);
          const past = d.date < today;
          return (
            <button
              key={d.date}
              onClick={() => toggle(d.date, d.name)}
              className={`w-full flex items-center gap-3 rounded-xl px-3 min-h-[48px] text-left border ${m ? 'bg-red-500/15 border-red-400/50' : 'bg-surface2 border-line'} ${past && !m ? 'opacity-50' : ''}`}
            >
              <span className="w-20 text-sm tabular text-muted">{fmtDate(d.date)}</span>
              <span className={`flex-1 text-sm ${d.name ? 'font-semibold' : ''}`}>{m?.reason ?? d.name ?? <span className="text-muted">giorno normale</span>}</span>
              <span className="text-lg w-6 text-center">{m ? '🎄' : <span className="text-muted">+</span>}</span>
            </button>
          );
        })}
      </div>

      <div className="text-xs uppercase tracking-wide text-muted mb-2">Previsto con le feste</div>
      <Card className="text-sm space-y-1.5 p-3">
        {weeks.map((w) => (
          <div key={w.mon} className="flex justify-between gap-2">
            <span className="text-muted">{fmtDate(w.mon)} – {fmtDate(w.end)}{w.hol ? ` · ${w.hol} 🎄` : ''}</span>
            <span className="font-semibold tabular">{w.target === goal ? `${goal} sedute` : `${w.target} ${w.target === 1 ? 'seduta' : 'sedute'}`}</span>
          </div>
        ))}
      </Card>
      <p className="text-xs text-muted mt-2">Gli altri giorni (cene, pranzi, viaggi) sono salvati come “{OTHER_HOLIDAY}”. Puoi segnarli o toglierli anche dal Calendario.</p>
    </Sheet>
  );
}

