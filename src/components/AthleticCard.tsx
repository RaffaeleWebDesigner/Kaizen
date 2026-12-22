import { useState } from 'react';
import { Button, Card, Confirm, toast } from './ui';
import type { AppData } from '../lib/useData';
import { ATHLETIC_NAME, ATHLETIC_PLAN, athleticOn, athleticWeek, resumeAthletic, stopAthletic, weekHint } from '../lib/athleticPlan';
import { guideEntry } from '../lib/hypertrophyPlan';
import { nextRunWeek, runOptsFor, runSummary } from '../lib/run';
import { RunGoalRows } from './RunGoals';
import { fmtDateLong } from '../lib/dates';
import { gates } from '../lib/calf';
import { VARIANT_LABEL, type SessionCheck } from '../lib/readiness';
import { Link } from 'react-router-dom';

/** Riquadro del piano forza e corsa nella pagina Modelli: quando parte, cosa contiene, come tornare indietro. */
export function AthleticPlanCard({ data, today }: { data: AppData; today: string }) {
  const [ask, setAsk] = useState(false);
  const a = data.settings.athletic;
  if (!a) return null;
  const on = athleticOn(data.settings, today);
  return (
    <Card className={a.off ? '' : 'border-accent/40'}>
      <h2 className="font-bold text-lg">{ATHLETIC_NAME}</h2>
      <p className="text-sm text-muted mb-2">
        Due sedute di forza pura e una corsa. I giorni si spostano da soli intorno alla partita. Storico, carichi e serie restano tutti.
      </p>
      {on ? <p className="text-sm font-semibold text-accent mb-2">{weekHint(athleticWeek(a.start, today))}</p> : (
        <>
          <ul className="text-sm space-y-1 mb-3">
            {ATHLETIC_PLAN.map((p) => (
              <li key={p.code}><span className="font-semibold">{p.code}</span> · {p.rows.length ? p.rows.map(([k]) => guideEntry(k).name).join(', ') : 'corsa con sprint e ripetute'}</li>
            ))}
          </ul>
          {!a.off && <p className="text-sm text-accent font-semibold mb-2">Parte da solo {fmtDateLong(a.start)}. Fino ad allora resta la scheda di adesso.</p>}
        </>
      )}
      {a.off
        ? <Button variant="primary" className="w-full" onClick={async () => { await resumeAthletic(today); toast('Piano forza e corsa attivo'); }}>Usa questo piano</Button>
        : <Button variant="ghost" className="w-full text-sm" onClick={() => setAsk(true)}>{on ? 'Rimetti la scheda di prima' : 'Non cambiare scheda'}</Button>}
      <Confirm open={ask} title={on ? 'Rimettere la scheda di prima?' : 'Restare sulla scheda di adesso?'} confirmLabel="Conferma"
        text="Le sedute e le corse fatte non cambiano. Puoi riattivare il piano da qui quando vuoi."
        onClose={() => setAsk(false)} onConfirm={async () => { await stopAthletic(); toast('Scheda di prima'); }} />
    </Card>
  );
}

/** Cosa prevede la prossima corsa e i test già fatti (pagina Scheda, seduta C). */
export function RunPreview({ data, today }: { data: AppData; today: string }) {
  const a = data.settings.athletic!;
  const week = nextRunWeek(data.sessions, a.start, today, data.settings.calf);
  const wanted = week <= 2 ? 'sprint80' : week <= 4 ? 'sprint20' : 'sprint30';
  const gate = gates(data.settings.calf, data.sessions, a.start, today).find((g) => g.key === wanted)!;
  const tests = data.sessions.filter((s) => s.status === 'done' && s.run?.meters).sort((x, y) => x.date.localeCompare(y.date));
  return (
    <div className="mt-3 space-y-2">
      <div className="bg-surface2 rounded-2xl p-3">
        <div className="text-[11px] uppercase text-accent font-bold">Prossima corsa · {week} di 12</div>
        <div className="font-semibold">{runSummary(week, runOptsFor(data.settings.calf, data.sessions, a.start, today))}</div>
        {!gate.ok && <Link to="/polpaccio" className="block text-xs text-minima my-1">{gate.label}: manca {gate.missing.join('; ')} ›</Link>}
        <div className="text-xs text-muted">Si va avanti solo quando chiudi tutto e il giorno dopo il polpaccio è a posto.</div>
      </div>
      <div className="bg-surface2 rounded-2xl p-3">
        <div className="text-[11px] uppercase text-muted mb-1">Obiettivi di velocità</div>
        <RunGoalRows sessions={data.sessions} />
      </div>
      {tests.length > 0 && (
        <div className="bg-surface2 rounded-2xl p-3 text-sm">
          <div className="text-[11px] uppercase text-muted">Test Yo-Yo</div>
          {tests.map((s) => <div key={s.id} className="flex justify-between"><span className="text-muted capitalize">{fmtDateLong(s.date)}</span><b className="tabular">{s.run!.meters} m</b></div>)}
        </div>
      )}
    </div>
  );
}

/** Riga in cima alle sedute A e B del piano. */
export function AthleticHint({ data, date, kind, check }: { data: AppData; date: string; kind: string; check?: SessionCheck }) {
  if (!athleticOn(data.settings, date) || (kind !== 'A' && kind !== 'B')) return null;
  const p = ATHLETIC_PLAN.find((x) => x.code === kind)!;
  if (check && check.variant !== 'full') {
    return (
      <Card className="border-minima/60">
        <p className="text-sm font-semibold text-minima">{VARIANT_LABEL[check.variant]}</p>
        <p className="text-sm text-muted">{check.reasons.join(' ')} Oggi niente aumenti di carico.</p>
      </Card>
    );
  }
  return (
    <Card className="border-accent/40">
      <p className="text-sm font-semibold">{weekHint(athleticWeek(data.settings.athletic!.start, date))}</p>
      <p className="text-sm text-muted">{p.focus.split(': ')[1][0].toUpperCase() + p.focus.split(': ')[1].slice(1)}: così recuperi senza allungare la seduta.</p>
    </Card>
  );
}

