import { useEffect, useState } from 'react';

/** Due foto (inizio e fine) che si alternano per mostrare il movimento. Tocca per fermare. */
export default function ExerciseMotion({ src, name }: { src: [string, string]; name?: string }) {
  const [frame, setFrame] = useState(0);
  const [paused, setPaused] = useState(false);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (paused) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = window.setInterval(() => setFrame((f) => 1 - f), reduce ? 2500 : 1300);
    return () => window.clearInterval(t);
  }, [paused]);
  if (broken) return null;
  return (
    <button
      type="button"
      className="relative block w-full aspect-[3/2] rounded-lg overflow-hidden bg-black mb-2"
      onClick={() => setPaused((p) => !p)}
      aria-label={paused ? 'Riprendi animazione' : 'Ferma animazione'}
    >
      {src.map((s, i) => (
        <img
          key={s}
          src={s}
          alt={`${name ?? 'Esercizio'}: ${i === 0 ? 'posizione di partenza' : 'fine del movimento'}`}
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
          className="absolute inset-0 w-full h-full object-contain transition-opacity duration-500"
          style={{ opacity: frame === i ? 1 : 0 }}
        />
      ))}
      <span className="absolute left-2 bottom-2 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-black/60 text-white">
        {frame === 0 ? '1 · Partenza' : '2 · Movimento'}{paused ? ' · in pausa' : ''}
      </span>
      <span className="absolute right-2 bottom-2 flex gap-1">
        {[0, 1].map((i) => <span key={i} className={`w-1.5 h-1.5 rounded-full ${frame === i ? 'bg-accent' : 'bg-white/40'}`} />)}
      </span>
    </button>
  );
}
