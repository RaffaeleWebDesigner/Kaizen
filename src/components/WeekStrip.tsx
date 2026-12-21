import { dayShort } from '../lib/dates';
import type { WeekDay } from '../lib/week';

/** Sette giorni in fila: cosa è fatto, cosa è in programma, calcio. */
export default function WeekStrip({ days, today }: { days: WeekDay[]; today: string }) {
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {days.map((d) => {
        const did = d.done[0];
        const past = d.date < today;
        const kind = did ? (did.kind === 'MIN' ? 'M' : did.kind === 'FREE' ? 'L' : did.kind) : d.planned && d.planned !== 'gym' ? d.planned : null;
        const gym = !!d.planned || d.suggested;
        const cls = did
          ? 'bg-accent text-black font-bold'
          : d.skipped
            ? 'bg-danger/15 text-danger'
            : gym && !past
              ? d.legsOk ? 'border border-accent/60 text-accent' : 'border border-minima/60 text-minima'
              : 'bg-surface2 text-muted';
        return (
          <div key={d.date} className={`rounded-2xl py-1.5 text-center text-[11px] leading-tight ${cls} ${d.date === today ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`}>
            <div className="opacity-80">{dayShort(d.date)}</div>
            <div className="text-base font-black h-5">{did ? '✓' : d.skipped ? '✕' : kind ?? (gym && !past ? '•' : '')}</div>
            <div className="text-[10px] h-3.5">{d.match ? '🏟️' : d.holiday ? '🎄' : d.training ? '⚽' : kind && did ? kind : ''}</div>
          </div>
        );
      })}
    </div>
  );
}
