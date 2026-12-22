import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Sheet, toast } from './ui';
import type { SessionKind } from '../db';
import type { AppData } from '../lib/useData';
import { ATHLETIC_WEEKS, athleticWeek, calfPhase, rowsForDay } from '../lib/athleticPlan';
import { comeback, patchCalf, runGates, setLight, type Light } from '../lib/calf';
import { VARIANT_LABEL, decide, type Answers, type SessionCheck, type Variant } from '../lib/readiness';
import { createEasyRun, createSession, footballAt } from '../lib/sessionUtils';
import { estimateMin } from '../lib/week';
import { isHard, nextRunWeek, runMinutes, runOptsFor, runSteps, runSummary } from '../lib/run';
import { addDays } from '../lib/dates';

const TONE: Record<Light, string> = {
  green: 'bg-accent text-black border-accent',
  yellow: 'bg-minima text-black border-minima',
  red: 'bg-danger text-black border-danger',
};

export function LightChoice<T extends string>({ options, value, onChange }: { options: { value: T; label: string; tone: Light }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={`min-h-[48px] px-1.5 rounded-2xl border text-[13px] leading-tight font-semibold active:scale-95 transition ${value === o.value ? TONE[o.tone] : 'bg-surface2 border-line'}`}>{o.label}</button>
      ))}
    </div>
  );
}

const Q = {
  legs: { q: 'Gambe', options: [
    { value: 'fresh', label: 'Fresche', tone: 'green' }, { value: 'bit', label: 'Un po’ stanche', tone: 'green' },
    { value: 'heavy', label: 'Pesanti', tone: 'yellow' }, { value: 'pain', label: 'Zoppico', tone: 'red' }] },
  sleep: { q: 'Sonno', options: [
    { value: 'good', label: '7 ore o più', tone: 'green' }, { value: 'short', label: '5-7 ore', tone: 'yellow' }, { value: 'bad', label: 'Meno di 5', tone: 'red' }] },
  pain: { q: 'Dolori', options: [
    { value: 'green', label: 'Nessuno', tone: 'green' }, { value: 'yellow', label: 'Tensione leggera', tone: 'yellow' }, { value: 'red', label: 'Fitta o netto', tone: 'red' }] },
  calf: { q: 'Polpaccio sinistro', options: [
    { value: 'green', label: 'Bene', tone: 'green' }, { value: 'yellow', label: 'Un po’ duro', tone: 'yellow' }, { value: 'red', label: 'Tira o fa male', tone: 'red' }] },
} as const;

const RESULT: Record<Variant, string> = { full: 'border-accent/60', reduced: 'border-minima/60', noheavy: 'border-minima/60', easy: 'border-minima/60', recovery: 'border-danger/60' };

/** Quattro domande prima di A, B e C: l'app sceglie completa, ridotta o recupero. */
export default function ReadySheet({ kind, data, today, onClose }: { kind: SessionKind; data: AppData; today: string; onClose: () => void }) {
  const nav = useNavigate();
  const { settings, sessions } = data;
  const start = settings.athletic!.start;
  const saved = settings.calf?.lights?.find((l) => l.date === today);
  // gambe, sonno e dolori partono dal caso più comune. Il polpaccio no: apre gli sprint, quindi va toccato ogni volta
  const [calfSet, setCalfSet] = useState(!!saved);
  const [a, setA] = useState<Answers>({ legs: 'fresh', sleep: 'good', pain: 'green', calf: saved?.light ?? 'green' });
  const [stab, setStab] = useState(!!saved?.stab);
  const [busy, setBusy] = useState(false);
  const f = useMemo(() => footballAt(today, settings, data.matches, data.marks, sessions), [today, settings, data.matches, data.marks, sessions]);
  const week = athleticWeek(start, today);
  const easyB = kind === 'B' && week === ATHLETIC_WEEKS;

  const calf = { ...settings.calf, lights: [...(settings.calf?.lights ?? []).filter((l) => l.date !== today), { date: today, light: a.calf, ...(stab && a.calf === 'red' ? { stab: true } : {}) }] };
  let check: SessionCheck = decide(kind, a, f);
  const back = kind === 'C' || easyB ? comeback(calf, sessions, today) : null;
  if (check.variant !== 'recovery' && back) {
    check = back === 'easy'
      ? { ...check, variant: 'easy', reasons: ['Stai rientrando da un rosso: prima una corsa facile di 20 minuti, poi vediamo domani.'] }
      : { ...check, variant: 'recovery', reasons: [back === 'physio' ? 'Dopo una fitta serve il fisioterapista prima di correre. Segnalo nella pagina Polpaccio.' : 'Servono due giorni di fila senza dolore prima di tornare a correre.'] };
  }

  const runWeek = kind === 'C' ? nextRunWeek(sessions, start, today, calf) : 0;
  const opts = { ...runOptsFor(calf, sessions, start, today), bike: check.bike, reduced: check.variant === 'reduced' };
  const rows = kind === 'C' || easyB ? [] : rowsForDay(data.templates.find((t) => t.code === kind)?.rows ?? [], data.exercises, {
    week, phase: calfPhase(calf, start, today), jump: a.calf === 'green' && runGates(calf, sessions, start, today).jump, check,
  });
  const easy = easyB || check.variant === 'easy';
  const what = easy ? '20 minuti di corsa facile' : kind === 'C' ? runSummary(runWeek, opts) : rows.map((r) => data.exById.get(r.exerciseId)?.name).filter(Boolean).join(' · ');
  const minutes = easy ? 25 : kind === 'C' ? runMinutes(runSteps(runWeek, opts)) : estimateMin(rows);
  const visitOld = !settings.calf?.visit || settings.calf.visit < addDays(today, -365);
  const visit = kind === 'C' && !easy && isHard(runWeek) && check.variant !== 'recovery' && visitOld;

  const save = () => setLight(today, a.calf, { stab, fix: true });
  const go = async (easyRun = false) => {
    if (busy) return;
    setBusy(true);
    await save();
    const id = easyRun ? await createEasyRun(today, false, { kind, check: { ...check, variant: 'easy' } }) : await createSession(kind, today, { check });
    onClose();
    nav(`/seduta/${id}`);
  };
  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => setA({ ...a, [k]: v });

  return (
    <Sheet open onClose={onClose} title="Come stai oggi?">
      <div className="space-y-3 mb-4">
        {(Object.keys(Q) as (keyof typeof Q)[]).map((k) => (
          <div key={k}>
            <div className="text-sm text-muted mb-1">{Q[k].q}</div>
            <LightChoice options={[...Q[k].options] as { value: string; label: string; tone: Light }[]} value={k === 'calf' && !calfSet ? null : a[k]} onChange={(v) => { if (k === 'calf') setCalfSet(true); set(k, v as never); }} />
          </div>
        ))}
        {a.calf === 'red' && (
          <label className="flex items-center gap-3 text-sm min-h-[44px]"><input type="checkbox" className="w-5 h-5 accent-[#ff5a5a]" checked={stab} onChange={(e) => setStab(e.target.checked)} />È stata una fitta improvvisa</label>
        )}
      </div>

      {!calfSet ? <p className="rounded-2xl border border-line bg-surface2 p-3 mb-3 text-sm">Tocca come sta il polpaccio: da lì l’app decide la seduta di oggi.</p> : <div className={`rounded-2xl border bg-surface2 p-3 mb-3 ${RESULT[check.variant]}`} data-testid="ready-result">
        <div className="flex justify-between items-baseline gap-2">
          <span className="text-lg font-black">{easyB && check.variant !== 'recovery' ? 'Corsa facile al posto della B' : check.variant === 'recovery' ? VARIANT_LABEL.recovery : `Seduta ${kind} · ${VARIANT_LABEL[check.variant].toLowerCase()}`}</span>
          {check.variant !== 'recovery' && <span className="text-xs text-muted whitespace-nowrap">~{minutes} min</span>}
        </div>
        {check.reasons.map((r) => <p key={r} className="text-sm">{r}</p>)}
        {check.variant === 'recovery'
          ? <p className="text-sm text-muted mt-1">Riposo, o 15-20 minuti di camminata o cyclette facile solo se non dà dolore. La seduta non si recupera raddoppiando domani.</p>
          : <p className="text-sm text-muted mt-1">{what}</p>}
        {kind === 'B' && !easyB && check.variant === 'full' && check.hip < 3 && <p className="text-xs text-muted mt-1">{check.hip ? 'Hip thrust: 2 serie, stesso carico.' : f.aYesterday ? 'Niente hip thrust: ieri hai fatto la A.' : 'Niente hip thrust: gambe o calcio non lo permettono.'}</p>}
      </div>}

      {calfSet && visit && (
        <div className="rounded-2xl border border-minima/60 p-3 mb-3">
          <p className="text-sm">Prima delle ripetute forti: la visita medico-sportiva è ancora valida?</p>
          <Button className="w-full mt-2" onClick={() => patchCalf(() => ({ visit: today }))}>Sì, è valida</Button>
        </div>
      )}

      <div className="grid gap-2">
        {calfSet && check.variant === 'recovery' ? (
          <Button big variant="primary" onClick={async () => { await save(); toast('Oggi recupero: ci sta'); onClose(); }}>Ok, oggi recupero</Button>
        ) : (
          <Button big variant="primary" disabled={!calfSet || visit || busy} className="disabled:opacity-40" onClick={() => go()}>Inizia</Button>
        )}
        {calfSet && kind === 'C' && !easy && check.variant !== 'recovery' && a.calf === 'green' && <Button onClick={() => go(true)}>Oggi solo 20 minuti facili</Button>}
        <Link to="/polpaccio" className="text-center text-sm text-muted py-2">Polpaccio: fase e controlli ›</Link>
      </div>
    </Sheet>
  );
}
