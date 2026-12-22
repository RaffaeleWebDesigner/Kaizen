import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, Header, Sheet, toast } from '../components/ui';
import { sessionTitle } from '../lib/extraSession';
import { db } from '../db';
import { setSetting } from '../lib/settings';
import { KIND_LABEL, type SessionKind } from '../db';
import { useData } from '../lib/useData';
import { addDays, dayName, fmtDate, mondayOf, todayISO } from '../lib/dates';
import { estimateMin, nextKindOf, nextPlanned, weekPlan } from '../lib/week';
import { legWarningFor, matchTime } from '../lib/football';
import { createSession, plannedRows } from '../lib/sessionUtils';
import { ATHLETIC_PLAN, ATHLETIC_WEEKS, athleticOn, athleticWeek } from '../lib/athleticPlan';
import ReadySheet from '../components/ReadySheet';
import { RunPreview } from '../components/AthleticCard';
import { nextRunWeek, runMinutes, runOptsFor, runSteps } from '../lib/run';
import { PLAN } from '../lib/hypertrophyPlan';
import { PlanCard } from '../components/PlanCard';
import ExerciseGuide from '../components/ExerciseGuide';
import { IconChevron, IconPlay } from '../components/icons';

const ORDER: SessionKind[] = ['A', 'B', 'C', 'MIN'];

export default function WeekPlanPage() {
  const data = useData();
  const nav = useNavigate();
  const [kind, setKind] = useState<SessionKind | null>(null);
  const [openEx, setOpenEx] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  if (!data) return null;
  const today = todayISO();
  const monday = mondayOf(today);
  const days = weekPlan(data.sessions, data.marks, data.matches, data.settings, monday, today);
  // la stessa seduta che propone Oggi: quella in calendario, non quella che segue l'ultima fatta
  const upcoming = nextPlanned(data.sessions, data.marks, data.matches, data.settings, today);
  const next = upcoming?.kind ?? nextKindOf(data.sessions);
  const shown = kind ?? next;
  const tpl = data.templates.find((t) => t.code === shown);
  const ath = athleticOn(data.settings, today);
  const isRun = ath && shown === 'C';
  const easyB = ath && shown === 'B' && athleticWeek(data.settings.athletic!.start, today) === ATHLETIC_WEEKS;
  const rows = isRun ? [] : plannedRows(data, shown, days.find((d) => d.planned === shown && d.date >= today)?.date ?? today);
  const focus = (ath ? ATHLETIC_PLAN : PLAN).find((p) => p.code === shown)?.focus;
  const open = data.sessions.find((s) => s.status === 'in_progress');
  const sel = days.find((d) => d.date === day) ?? null;
  const setExtra = async (date: string, v: SessionKind | 'riposo' | null) => {
    const next = { ...(data.settings.weekExtras ?? {}) };
    if (v === null) delete next[date]; else next[date] = v;
    await setSetting('weekExtras', next);
  };

  const start = async () => {
    if (open) return nav(`/seduta/${open.id}`);
    if (ath && shown !== 'MIN') return setReady(true);
    if (shown !== 'MIN' && legWarningFor(today, data.matches, data.settings)) { toast('Oggi c’è il calcio vicino: parti da Oggi, ti propongo la versione senza gambe'); return nav('/'); }
    const id = await createSession(shown, today);
    nav(`/seduta/${id}`);
  };

  return (
    <div className="pb-nav">
      <Header title="Scheda" />
      <div className="p-4 space-y-3">
        <PlanCard data={data} today={today} />
        <Card>
          <div className="flex justify-between items-baseline mb-3">
            <h2 className="font-bold">Questa settimana</h2>
            <span className="text-xs text-muted">{fmtDate(monday)} – {fmtDate(addDays(monday, 6))}</span>
          </div>
          {/* iPad in orizzontale: la settimana su 7 colonne con gli esercizi di ogni giorno */}
          <div className="hidden wide:grid grid-cols-7 gap-2">
            {days.map((d) => {
              const k = d.done[0]?.kind ?? (d.planned && d.planned !== 'gym' ? d.planned : null);
              const t = k ? data.templates.find((x) => x.code === k) : null;
              const past = d.date < today && !d.done.length;
              return (
                <button key={d.date} onClick={() => setDay(d.date)}
                  className={`text-left rounded-2xl border p-2.5 min-h-[220px] flex flex-col gap-1.5 active:scale-[0.98] transition ${d.date === today ? 'border-accent bg-accent/5' : 'border-line bg-surface2/50'} ${past ? 'opacity-50' : ''}`}>
                  <div className={`text-xs uppercase tracking-wide font-bold ${d.date === today ? 'text-accent' : 'text-muted'}`}>{d.date === today ? 'Oggi' : fmtDate(d.date).split(' ')[0]} <span className="font-normal">{fmtDate(d.date).split(' ')[1]}</span></div>
                  {d.done.map((x) => <span key={x.id} className="px-2 py-0.5 rounded-full bg-accent text-black text-xs font-semibold self-start">✓ {x.kind === 'MIN' ? 'Minima' : x.kind}</span>)}
                  {!d.done.length && d.planned && <span className="px-2 py-0.5 rounded-full border border-accent/60 text-accent text-xs font-bold self-start">{d.planned === 'gym' ? 'Palestra' : d.planned === 'MIN' ? 'Minima' : `Seduta ${d.planned}`}</span>}
                  {!d.done.length && !d.planned && d.suggested && <span className={`px-2 py-0.5 rounded-full border text-xs self-start ${d.legsOk ? 'border-accent/60 text-accent' : 'border-minima/60 text-minima'}`}>{d.legsOk ? 'Consigliata' : 'Solo parte alta'}</span>}
                  {d.training && <span className="text-xs">⚽ Allenamento</span>}
                  {d.match && <span className="text-xs">🏟️ Partita {d.match.time}</span>}
                  {d.skipped && <span className="text-xs text-danger">saltata</span>}
                  {d.holiday && <span className="text-xs">🎄 {d.holiday}</span>}
                  {t && (
                    <ul className="mt-1 space-y-1 text-[11px] leading-tight text-muted">
                      {(k && !d.done.length ? plannedRows(data, k, d.date) : t.rows).map((r, i) => <li key={i}>{data.exById.get(r.exerciseId)?.name ?? '—'}</li>)}
                    </ul>
                  )}
                  {!d.done.length && !d.planned && !d.suggested && !d.training && !d.match && !d.skipped && <span className="text-xs text-muted/60">riposo</span>}
                </button>
              );
            })}
          </div>
          <div className="divide-y divide-line wide:hidden">
            {days.map((d) => (
              <button key={d.date} onClick={() => setDay(d.date)} className={`w-full flex items-center gap-3 py-2 text-sm text-left active:bg-surface2 ${d.date < today && !d.done.length ? 'opacity-50' : ''}`}>
                <span className={`w-20 shrink-0 capitalize ${d.date === today ? 'text-accent font-bold' : 'text-muted'}`}>{d.date === today ? 'oggi' : dayName(d.date)}</span>
                <span className="flex-1 flex flex-wrap gap-1.5 min-h-[26px] items-center">
                  {d.done.map((s) => <span key={s.id} className="px-2 py-0.5 rounded-full bg-accent text-black font-semibold">✓ {sessionTitle(s, KIND_LABEL[s.kind])}</span>)}
                  {!d.done.length && d.planned && <span className="px-2 py-0.5 rounded-full border border-accent/60 text-accent">{d.planned === 'gym' ? 'Palestra' : KIND_LABEL[d.planned]}{d.extra ? ' · extra' : ''}{d.date < today ? ' · non fatta' : ''}</span>}
                  {!d.done.length && !d.planned && d.suggested && <span className={`px-2 py-0.5 rounded-full border ${d.legsOk ? 'border-accent/60 text-accent' : 'border-minima/60 text-minima'}`}>{d.legsOk ? 'Palestra consigliata' : 'Solo parte alta'}</span>}
                  {d.training && <span className="px-2 py-0.5 rounded-full bg-surface2">⚽ Allenamento</span>}
                  {d.match && <span className="px-2 py-0.5 rounded-full bg-surface2">🏟️ Partita {d.match.time}</span>}
                  {d.skipped && <span className="px-2 py-0.5 rounded-full bg-danger/15 text-danger">saltata</span>}
                  {d.holiday && <span className="px-2 py-0.5 rounded-full bg-red-500/15">🎄 {d.holiday}</span>}
                  {!d.done.length && !d.planned && !d.suggested && !d.training && !d.match && !d.skipped && <span className="text-muted/60">riposo</span>}
                </span>
                <IconChevron size={16} className="text-muted/60" />
              </button>
            ))}
          </div>
          <p className="text-xs text-muted mt-2">Tocca un giorno per cambiare la seduta o segnare che non giochi.</p>
        </Card>

        <div className="flex gap-1.5">
          {ORDER.map((k) => (
            <button key={k} onClick={() => setKind(k)}
              className={`flex-1 h-12 rounded-2xl font-black transition active:scale-95 ${k === shown ? 'bg-accent text-black' : 'bg-surface2 border border-line text-muted'}`}>
              {k === 'MIN' ? 'Minima' : k}
              {k === next && <span className="block text-[9px] font-normal -mt-1">{upcoming?.date === today ? 'oggi' : 'prossima'}</span>}
            </button>
          ))}
        </div>

        {tpl && (
          <Card className="kz-rise" key={shown}>
            <div className="flex justify-between items-start gap-2">
              <div>
                <h2 className="font-bold text-lg leading-tight">{tpl.name}</h2>
                {focus && <p className="text-sm text-muted">{focus}</p>}
              </div>
              <span className="text-xs text-muted whitespace-nowrap mt-1">~{isRun ? runMinutes(runSteps(nextRunWeek(data.sessions, data.settings.athletic!.start, today, data.settings.calf), runOptsFor(data.settings.calf, data.sessions, data.settings.athletic!.start, today))) : estimateMin(rows)} min</span>
            </div>
            {isRun && <RunPreview data={data} today={today} />}
            {ath && shown !== 'MIN' && !isRun && !easyB && <p className="text-xs text-muted mt-1">Com’è nel suo giorno se stai bene. Quando la inizi, l’app la adatta a gambe, sonno, polpaccio e calcio.</p>}
            {easyB && <p className="text-sm text-accent font-semibold mt-2">Settimana 12: al posto di questa seduta fai una corsa facile e rimisuri il passo.</p>}
            <div className="mt-3 divide-y divide-line">
              {rows.map((r, i) => {
                const ex = data.exById.get(r.exerciseId);
                const isOpen = openEx === i;
                return (
                  <div key={i}>
                    <button className="w-full flex items-center gap-3 py-2.5 text-left" onClick={() => setOpenEx(isOpen ? null : i)}>
                      <span className="w-7 h-7 rounded-full bg-surface2 grid place-items-center text-xs font-bold text-muted shrink-0">{i + 1}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold truncate">{ex?.name ?? '—'}</span>
                        <span className="block text-xs text-muted">{r.sets} serie × {r.repMin === r.repMax ? r.repMin : `${r.repMin}-${r.repMax}`}{ex?.type === 'time' ? '"' : ''} · recupero {r.restSec}"{ex?.muscles ? ` · ${ex.muscles.split(',')[0]}` : ''}</span>
                      </span>
                      <IconChevron size={18} className={`text-muted transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                    </button>
                    {isOpen && <div className="pb-1 kz-rise"><ExerciseGuide ex={ex} open /></div>}
                  </div>
                );
              })}
            </div>
            <Button big variant="primary" className="w-full mt-3 flex items-center justify-center gap-2" onClick={start}>
              <IconPlay size={20} /> {open ? 'Riprendi la seduta in corso' : isRun ? 'Inizia la corsa' : `Inizia ${KIND_LABEL[shown]}`}
            </Button>
            {ath && shown !== 'MIN' && <Link to="/polpaccio" className="block text-center text-sm text-accent font-semibold mt-3">Polpaccio: fase, controlli e semaforo ›</Link>}
            {!isRun && <Link to={`/modelli/${shown}`} className="block text-center text-sm text-muted mt-3">Modifica questa seduta</Link>}
          </Card>
        )}
        {data.matches.filter((m) => matchTime(m).getTime() > Date.now()).length === 0 && (
          <Link to="/calcio" className="block"><Card><div className="font-semibold">⚽ Aggiungi la prossima partita</div><div className="text-sm text-muted">Così la settimana si organizza da sola attorno al calcio.</div></Card></Link>
        )}
      </div>
      {ready && <ReadySheet kind={shown} data={data} today={today} onClose={() => setReady(false)} />}
      <Sheet open={!!sel} onClose={() => setDay(null)} title={sel ? `${dayName(sel.date)} ${fmtDate(sel.date)}` : ''}>
        {sel && (
          <div className="space-y-4">
            <div>
              <div className="text-sm text-muted mb-2">Seduta di questo giorno</div>
              <div className="grid grid-cols-5 gap-1.5">
                {(['A', 'B', 'C', 'MIN', 'riposo'] as const).map((k) => {
                  const cur = data.settings.weekExtras?.[sel.date] ?? null;
                  const active = cur ? cur === k : (k === 'riposo' ? !sel.planned : sel.planned === k);
                  return (
                    <button key={k} onClick={async () => { await setExtra(sel.date, k); toast(k === 'riposo' ? 'Giorno di riposo' : `${KIND_LABEL[k]} per ${dayName(sel.date)}`); }}
                      className={`h-12 rounded-2xl text-sm font-bold transition active:scale-95 ${active ? 'bg-accent text-black' : 'bg-surface2 border border-line'}`}>
                      {k === 'MIN' ? 'Min' : k === 'riposo' ? 'Riposo' : k}
                    </button>
                  );
                })}
              </div>
              {data.settings.weekExtras?.[sel.date] && (
                <Button variant="ghost" className="w-full mt-1 text-sm" onClick={async () => { await setExtra(sel.date, null); toast('Tornato al piano normale'); }}>Torna al piano normale</Button>
              )}
              <p className="text-xs text-muted mt-1">Vale solo per questo giorno: le altre settimane restano come la scheda.</p>
            </div>
            {sel.match && (
              <div className="border-t border-line pt-4">
                <div className="font-semibold">🏟️ Partita alle {sel.match.time}</div>
                <p className="text-sm text-muted mb-2">Squalificato, rinviata o non giochi? Togli la partita: spariscono gli avvisi sulle gambe pesanti e puoi allenarti normalmente.</p>
                <Button variant="danger" className="w-full" onClick={async () => { await db.matches.delete(sel.match!.id!); toast('Partita tolta'); }}>Non gioco questa partita</Button>
              </div>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
