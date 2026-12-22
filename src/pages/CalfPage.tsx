import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Header, Stepper, toast } from '../components/ui';
import { CalfAsk, COMEBACK_TEXT } from '../components/Calf';
import { useData } from '../lib/useData';
import { athleticSoon, athleticWeek, baseCalfDone, BASE_CALF_PER_WEEK } from '../lib/athleticPlan';
import { PHASE_NAME, calfRows, comeback, currentLight, gates, lastTest, lightsUpTo, nextPhase, patchCalf, phaseOf, phaseToday, testDue } from '../lib/calf';
import { guideEntry, type PlanRow } from '../lib/hypertrophyPlan';
import { createCalfSession } from '../lib/sessionUtils';
import { fmtDate, fmtDateLong, todayISO } from '../lib/dates';

const rowText = ([key, sets, min, max]: PlanRow) => {
  const g = guideEntry(key);
  return `${g.name}: ${sets} × ${min === max ? min : `${min}-${max}`}${g.seed?.type === 'time' ? ' secondi' : ''}`;
};

/** Polpaccio sinistro: stato, fase di rinforzo, confronto tra le gambe e cosa è già permesso. */
export default function CalfPage() {
  const data = useData();
  const nav = useNavigate();
  const [left, setLeft] = useState(10);
  const [right, setRight] = useState(10);
  if (!data) return null;
  const today = todayISO();
  const { settings, sessions } = data;
  const c = settings.calf;
  const a = settings.athletic;
  if (!a || a.off) return <div className="pb-nav"><Header title="Polpaccio" back /><div className="p-4"><Card><p className="text-muted">Il lavoro sul polpaccio fa parte del piano forza e corsa. Riattivalo in Scheda, Sedute ed esercizi.</p></Card></div></div>;
  const week = athleticWeek(a.start, today);
  const phase = phaseOf(c, week);
  const eff = phaseToday(c, week, today);
  const next = nextPhase(c, sessions, a.start, today);
  const back = comeback(c, sessions, today);
  const test = lastTest(c, today);
  const light = currentLight(c, today);
  const gs = gates(c, sessions, a.start, today);
  const r = calfRows(eff);
  const soon = athleticSoon(settings, today);
  const base = baseCalfDone(sessions, today);
  const open = sessions.find((s) => s.status === 'in_progress');
  const stab = lightsUpTo(c, today).filter((l) => l.stab).pop();

  return (
    <div className="pb-nav">
      <Header title="Polpaccio" back />
      <div className="p-4 space-y-3">
        <Card className={back ? 'border-danger/60' : light === 'yellow' ? 'border-minima/60' : ''}>
          <h2 className="font-bold mb-2">Come sta oggi il sinistro?</h2>
          <CalfAsk date={today} value={c?.lights?.find((l) => l.date === today)?.light ?? null} fix />
          {back && <p className="text-sm mt-3">{COMEBACK_TEXT[back]}</p>}
          {stab && back === 'physio' && <Button className="w-full mt-2" onClick={() => patchCalf(() => ({ physio: today }))}>Mi ha visto e posso riprendere</Button>}
          {light === 'yellow' && !back && <p className="text-sm mt-3">Niente sprint, salti, ripetute forti di corsa e aumenti. Si torna alla fase prima finché non è verde.</p>}
          <p className="text-xs text-muted mt-2">Segnalo dopo ogni corsa e partita, e il giorno dopo. Gonfio, caldo o arrossato senza un colpo: subito dal medico.</p>
        </Card>

        <Card>
          <div className="text-[11px] uppercase tracking-widest text-accent font-bold">Fase {eff} di 3{eff < phase ? ' · un passo indietro per il giallo' : ''}</div>
          <h2 className="font-bold text-lg">{PHASE_NAME[eff]}</h2>
          <ul className="text-sm mt-1 space-y-1">
            <li>{rowText(r.raise)}</li>
            <li>{rowText(r.soleo)}{eff === 1 || eff > 1 ? ' per gamba' : ''}</li>
            <li>{rowText(r.iso)}{eff > 0 ? ' (seduta B)' : ''}</li>
          </ul>
          <p className="text-sm text-muted mt-2">Comincia dal sinistro. Il destro fa lo stesso, mai di più. Sempre 3 ripetizioni di margine.</p>
          {soon && (
            <div className="mt-3">
              <p className="text-sm">Questa settimana: <b>{base} di {BASE_CALF_PER_WEEK}</b>. Si aggiunge da solo alle sedute A, B e C. Dopo una corsa facile lo fai da qui.</p>
              <Button className="w-full mt-2" onClick={async () => nav(`/seduta/${open ? open.id : await createCalfSession(today)}`)}>Fai solo il polpaccio · 10 minuti</Button>
            </div>
          )}
          {next && (
            <div className="mt-3 border-t border-line pt-3">
              <div className="font-semibold text-sm">Per passare alla fase {next.phase}, {PHASE_NAME[next.phase].toLowerCase()}</div>
              {next.missing.length ? (
                <ul className="text-sm text-muted mt-1 space-y-0.5">{next.missing.map((m) => <li key={m}>○ {m}</li>)}</ul>
              ) : (
                <Button variant="primary" className="w-full mt-2" onClick={async () => { await patchCalf(() => ({ phase: next.phase })); toast(`Fase ${next.phase}: ${PHASE_NAME[next.phase].toLowerCase()}`); }}>Sono pronto: passa alla fase {next.phase}</Button>
              )}
            </div>
          )}
          {phase > 1 && <Button variant="ghost" className="w-full mt-2 text-sm" onClick={() => patchCalf(() => ({ phase: (phase - 1) as 1 | 2 }))}>Torna alla fase {phase - 1}</Button>}
        </Card>

        <Card className={testDue(c, a.start, today) ? 'border-accent/50' : ''}>
          <h2 className="font-bold">Confronto tra le gambe</h2>
          <p className="text-sm text-muted">Da riposato e scaldato: calf raise lenti a una gamba, un dito al muro, prima il sinistro. Fermati quando perdi altezza, quando ne restano 2-3, al primo fastidio o a 20.</p>
          {test && (
            <div className="flex gap-4 my-3 tabular">
              <div><div className="text-3xl font-black">{test.left}</div><div className="text-xs text-muted">sinistra</div></div>
              <div><div className="text-3xl font-black">{test.right}</div><div className="text-xs text-muted">destra</div></div>
              <div className="flex-1 text-sm self-center text-muted">{fmtDateLong(test.date)}. {Math.abs(test.left - test.right) <= 2 ? 'Differenza nella norma.' : 'Differenza oltre 2: avanti piano, senza peso in più per recuperare.'}</div>
            </div>
          )}
          {test && test.left < 10 && <p className="text-sm text-minima mb-2">Meno di 10 a sinistra: resta a due gambe e fallo vedere al fisioterapista.</p>}
          <div className="grid grid-cols-2 gap-3 mt-2">
            <Stepper label="Sinistra" value={left} onChange={(v) => setLeft(Math.min(20, v))} />
            <Stepper label="Destra" value={right} onChange={(v) => setRight(Math.min(20, v))} />
          </div>
          <Button className="w-full mt-3" onClick={async () => { await patchCalf((x) => ({ tests: [...(x.tests ?? []).filter((t) => t.date !== today), { date: today, left, right }] })); toast('Confronto salvato'); }}>Salva il confronto di oggi</Button>
          <p className="text-xs text-muted mt-2">Si fa prima dell’11 gennaio e nelle settimane 4 e 8.</p>
          {(c?.tests?.length ?? 0) > 1 && <p className="text-xs text-muted mt-1">Prima: {c!.tests!.slice(0, -1).map((t) => `${fmtDate(t.date)} ${t.left}/${t.right}`).join(' · ')}</p>}
        </Card>

        <Card>
          <h2 className="font-bold mb-1">Cosa puoi già fare</h2>
          <p className="text-sm text-muted">L’app toglie dalla seduta quello che non è ancora permesso.</p>
          <div className="divide-y divide-line">
            {gs.map((g) => (
              <div key={g.key} className="py-2 flex gap-3">
                <span className={`w-6 h-6 rounded-full grid place-items-center text-xs shrink-0 ${g.ok ? 'bg-accent text-black' : 'border border-line'}`} aria-hidden>{g.ok ? '✓' : ''}</span>
                <div><div className="font-semibold text-sm">{g.label}</div>{!g.ok && <div className="text-xs text-muted">Manca: {g.missing.join('; ')}</div>}</div>
              </div>
            ))}
          </div>
          {!c?.hop && week >= 1 && <Button className="w-full mt-2 text-sm" onClick={() => patchCalf(() => ({ hop: today }))}>Ho fatto 10 saltelli a sinistra senza dolore né paura</Button>}
          <p className="text-xs text-muted mt-2">I saltelli sono un controllo: una volta sola, da caldo, prima a due gambe e poi a sinistra.</p>
        </Card>
        <p className="text-xs text-muted px-1">Le soglie sono scelte prudenti. Le indicazioni del fisioterapista vincono su questa pagina.</p>
      </div>
    </div>
  );
}
