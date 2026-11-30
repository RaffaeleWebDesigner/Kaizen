import type { Exercise } from '../db';

/** "Come si fa e trucchi": descrizione da personal trainer, chiusa di default. */
export default function ExerciseGuide({ ex, open = false }: { ex: Pick<Exercise, 'muscles' | 'howTo' | 'tips'> | undefined; open?: boolean }) {
  if (!ex?.howTo) return null;
  return (
    <details className="mb-3 bg-surface2 rounded-xl px-3 py-2 text-sm" open={open}>
      <summary className="cursor-pointer min-h-[36px] flex items-center font-semibold text-accent">Come si fa e trucchi</summary>
      {ex.muscles && <p className="text-xs text-muted mb-2">Muscoli: {ex.muscles}</p>}
      <p className="mb-2 leading-relaxed">{ex.howTo}</p>
      {ex.tips && ex.tips.length > 0 && (
        <ul className="space-y-1.5 pb-1">
          {ex.tips.map((t, i) => <li key={i} className="flex gap-2"><span className="text-accent">›</span><span>{t}</span></li>)}
        </ul>
      )}
    </details>
  );
}
