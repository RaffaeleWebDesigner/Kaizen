import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Sheet } from './ui';
import type { AppData } from '../lib/useData';
import {
  EXTRA_HINT, EXTRA_LABEL, REGION_LABEL, createExtraSession, footballAround, planExtra, suggestExtraType,
  type ExtraInfo, type ExtraType, type Level,
} from '../lib/extraSession';
import { GUIDE } from '../lib/exerciseGuide';

const TYPES: ExtraType[] = ['pre_allenamento', 'post_allenamento', 'pre_partita', 'post_partita'];
const ICON: Record<ExtraType, string> = { pre_allenamento: '⏱️', post_allenamento: '🔁', pre_partita: '⚽', post_partita: '🧊', polpaccio: '🦵' };

export const LEVEL_TAG: Record<Level, { label: string; cls: string }> = {
  normale: { label: 'normale', cls: 'bg-accent/15 text-accent' },
  leggero: { label: 'leggero', cls: 'bg-sky-400/15 text-sky-300' },
  prevenzione: { label: 'prevenzione', cls: 'bg-minima/15 text-minima' },
};

/** Scelta della seduta extra, con anteprima costruita sui dati di adesso. */
export function ExtraPicker({ open, onClose, data, today }: { open: boolean; onClose: () => void; data: AppData; today: string }) {
  const nav = useNavigate();
  const football = useMemo(() => footballAround(today, data.matches, data.settings, data.marks), [today, data]);
  const suggested = suggestExtraType(today, football);
  const [type, setType] = useState<ExtraType | null>(null);
  const sel = type ?? suggested;
  const preview = useMemo(
    () => planExtra({ type: sel, date: today, sessions: data.sessions, football, catalog: data.exercises }),
    [sel, today, data, football],
  );
  const busy = data.sessions.find((s) => s.status === 'in_progress');

  const go = async () => {
    if (busy) return nav(`/seduta/${busy.id}`);
    const id = await createExtraSession(sel, today);
    onClose();
    nav(`/seduta/${id}`);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Seduta extra">
      <p className="text-sm text-muted mb-3">La creo adesso, guardando le ultime sedute e il calcio. Non conta nelle 3 della settimana e non cambia i carichi di A, B e C.</p>
      <div className="grid grid-cols-2 gap-2 mb-3">
        {TYPES.map((t) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`text-left rounded-2xl p-3 border active:scale-[0.98] transition ${t === sel ? 'border-accent bg-accent/10' : 'border-line bg-surface2'}`}
          >
            <div className="font-bold text-sm">{ICON[t]} {EXTRA_LABEL[t]}</div>
            <div className="text-[11px] text-muted leading-snug mt-0.5">{EXTRA_HINT[t]}</div>
            {t === suggested && <div className="text-[10px] uppercase tracking-wide font-bold text-accent mt-1">consigliata oggi</div>}
          </button>
        ))}
      </div>
      <Card className="mb-3 !p-3">
        {preview.reasons.length > 0 && (
          <ul className="text-sm space-y-1 mb-2">
            {preview.reasons.map((r) => <li key={r} className="leading-snug">• {r}</li>)}
          </ul>
        )}
        <div className="space-y-1.5">
          {preview.items.map((it) => (
            <div key={it.key} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 truncate">{GUIDE.find((g) => g.key === it.key)?.name}</span>
              <span className="shrink-0 flex items-center gap-1.5">
                <span className="text-xs text-muted tabular">{it.sets}×</span>
                <span className={`text-[10px] font-bold uppercase rounded-full px-2 py-0.5 ${LEVEL_TAG[it.level].cls}`}>{LEVEL_TAG[it.level].label}</span>
              </span>
            </div>
          ))}
        </div>
        {preview.items.length > 0 && (
          <div className="text-xs text-muted mt-2">
            Muscoli: {[...new Set(preview.items.map((i) => REGION_LABEL[i.region]))].join(', ')} · circa {Math.max(15, Math.round((preview.items.reduce((a, i) => a + i.sets, 0) * 2 + 5) / 5) * 5)} min
          </div>
        )}
      </Card>
      <Button big variant="primary" className="w-full" disabled={!preview.items.length} onClick={go}>
        {busy ? 'Hai già una seduta in corso ›' : `Inizia ${EXTRA_LABEL[sel].toLowerCase()}`}
      </Button>
    </Sheet>
  );
}

/** Riquadro in cima alla seduta extra: perché è fatta così. */
export function ExtraWhy({ info }: { info: ExtraInfo }) {
  return (
    <Card className="border-sky-400/40">
      <div className="font-bold">{ICON[info.type]} Extra · {EXTRA_LABEL[info.type]}</div>
      <ul className="text-sm text-muted mt-1 space-y-1">
        {info.reasons.map((r) => <li key={r} className="leading-snug">• {r}</li>)}
      </ul>
      <div className="text-xs text-muted mt-2">Non conta nelle sedute della settimana e non cambia le progressioni di A, B e C.</div>
    </Card>
  );
}
