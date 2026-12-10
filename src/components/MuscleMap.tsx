import { useId, useMemo } from 'react';
import { bodySvg, focusRange } from '../lib/muscleSvg';
import { muscleList, type MuscleTargets } from '../lib/muscleMap';

/** Tavola anatomica fronte/retro: muscoli principali in rosso, secondari in arancio chiaro, con i nomi precisi. */
export default function MuscleMap({ targets }: { targets: MuscleTargets }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [front, back] = useMemo(
    () => {
      const range = focusRange([...targets.p, ...targets.s]);
      return [bodySvg('front', targets.p, targets.s, `${uid}f`, range), bodySvg('back', targets.p, targets.s, `${uid}b`, range)];
    },
    [targets, uid],
  );
  const sec = targets.s.filter((m) => !targets.p.includes(m));
  return (
    <div className="rounded-xl bg-[#f7f7f8] text-[#2a2b2f] p-2.5 mb-2">
      <div className="grid grid-cols-2 gap-1">
        {[['Fronte', front], ['Retro', back]].map(([label, svg]) => (
          <figure key={label} className="m-0">
            <div className="w-full [&>svg]:w-full [&>svg]:h-auto" dangerouslySetInnerHTML={{ __html: svg }} />
            <figcaption className="text-center text-[10px] uppercase tracking-wider text-[#7b7e86] -mt-0.5">{label}</figcaption>
          </figure>
        ))}
      </div>
      <div className="mt-2 space-y-1.5 text-[12px] leading-snug">
        <div className="flex gap-2">
          <span className="mt-1 w-2.5 h-2.5 rounded-full shrink-0 bg-[#e2502e]" />
          <p><b>Principali:</b> {muscleList(targets.p)}</p>
        </div>
        {sec.length > 0 && (
          <div className="flex gap-2">
            <span className="mt-1 w-2.5 h-2.5 rounded-full shrink-0 bg-[#f8b597]" />
            <p><b>Secondari:</b> {muscleList(sec)}</p>
          </div>
        )}
      </div>
    </div>
  );
}
