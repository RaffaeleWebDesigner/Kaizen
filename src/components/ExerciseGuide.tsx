import type { Exercise } from '../db';
import { exercisePhotos } from '../lib/exerciseMedia';
import ExerciseMotion from './ExerciseMotion';
import MuscleMap from './MuscleMap';
import { musclesFor } from '../lib/muscleMap';

/** "Come si fa e trucchi": foto del movimento, mappa dei muscoli allenati e descrizione da personal trainer, chiusa di default. */
export default function ExerciseGuide({ ex, open = false }: { ex: (Pick<Exercise, 'muscles' | 'howTo' | 'tips'> & { name?: string }) | undefined; open?: boolean }) {
  const photos = exercisePhotos(ex?.name);
  const targets = musclesFor(ex?.name);
  if (!ex?.howTo && !photos && !targets) return null;
  return (
    <details className="mb-3 bg-surface2 rounded-xl px-3 py-2 text-sm" open={open}>
      <summary className="cursor-pointer min-h-[36px] flex items-center font-semibold text-accent">Come si fa e trucchi</summary>
      {photos && <ExerciseMotion src={photos} name={ex?.name} />}
      {targets ? <MuscleMap targets={targets} /> : ex?.muscles && <p className="text-xs text-muted mb-2">Muscoli: {ex.muscles}</p>}
      {ex?.howTo && <p className="mb-2 leading-relaxed">{ex.howTo}</p>}
      {ex?.tips && ex.tips.length > 0 && (
        <ul className="space-y-1.5 pb-1">
          {ex.tips.map((t, i) => <li key={i} className="flex gap-2"><span className="text-accent">›</span><span>{t}</span></li>)}
        </ul>
      )}
      {photos && <p className="text-[10px] text-muted pt-1">Foto: free-exercise-db, pubblico dominio. Possono mostrare una variante simile (es. altra panca o altro attrezzo): segui il testo.</p>}
    </details>
  );
}
