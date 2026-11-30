import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, Header, toast } from '../components/ui';
import { KIND_LABEL, type SessionKind } from '../db';
import { useData } from '../lib/useData';
import { addDays, dayName, fmtDate, mondayOf, todayISO } from '../lib/dates';
import { estimateMin, nextKindOf, weekPlan } from '../lib/week';
import { legWarning, matchTime } from '../lib/football';
import { createSession } from '../lib/sessionUtils';
import { PLAN } from '../lib/hypertrophyPlan';
import WeekStrip from '../components/WeekStrip';
import ExerciseGuide from '../components/ExerciseGuide';
import { IconChevron, IconPlay } from '../components/icons';

const ORDER: SessionKind[] = ['A', 'B', 'C', 'MIN'];

export default function WeekPlanPage() {
  const data = useData();
  const nav = useNavigate();
  const [kind, setKind] = useState<SessionKind | null>(null);
  const [openEx, setOpenEx] = useState<number | null>(null);
  if (!data) return null;
  const today = todayISO();
  const monday = mondayOf(today);
  const days = weekPlan(data.sessions, data.marks, data.matches, data.settings, monday, today);
  const next = nextKindOf(data.sessions);
  const shown = kind ?? next;
  const tpl = data.templates.find((t) => t.code === shown);
  const focus = PLAN.find((p) => p.code === shown)?.focus;
  const open = data.sessions.find((s) => s.status === 'in_progress');

  const start = async () => {
    if (open) return nav(`/seduta/${open.id}`);
    if (shown !== 'MIN' && legWarning(today, data.matches)) { toast('Oggi c’è il calcio vicino: parti da Oggi, ti propongo la versione senza gambe'); return nav('/'); }
    const id = await createSession(shown, today);
    nav(`/seduta/${id}`);
  };

  return (
    <div className="pb-nav">
      <Header title="Scheda" />
      <div className="p-4 space-y-3">
        <Card>
          <div className="flex justify-between items-baseline mb-3">
            <h2 className="font-bold">Questa settimana</h2>
            <span className="text-xs text-muted">{fmtDate(monday)} – {fmtDate(addDays(monday, 6))}</span>
          </div>
          <WeekStrip days={days} today={today} />
          <div className="mt-3 divide-y divide-line">
            {days.filter((d) => d.done.length || d.planned || d.suggested || d.training || d.match).map((d) => (
              <div key={d.date} className={`flex items-center gap-3 py-2 text-sm ${d.date < today && !d.done.length ? 'opacity-50' : ''}`}>
                <span className={`w-20 shrink-0 capitalize ${d.date === today ? 'text-accent font-bold' : 'text-muted'}`}>{d.date === today ? 'oggi' : dayName(d.date)}</span>
                <span className="flex-1 flex flex-wrap gap-1.5">
                  {d.done.map((s) => <span key={s.id} className="px-2 py-0.5 rounded-full bg-accent text-black font-semibold">✓ {KIND_LABEL[s.kind]}</span>)}
                  {!d.done.length && d.planned && <span className="px-2 py-0.5 rounded-full border border-accent/60 text-accent">{d.planned === 'gym' ? 'Palestra' : KIND_LABEL[d.planned]}</span>}
                  {!d.done.length && !d.planned && d.suggested && <span className={`px-2 py-0.5 rounded-full border ${d.legsOk ? 'border-accent/60 text-accent' : 'border-minima/60 text-minima'}`}>{d.legsOk ? 'Palestra consigliata' : 'Solo parte alta'}</span>}
                  {d.training && <span className="px-2 py-0.5 rounded-full bg-surface2">⚽ Allenamento</span>}
                  {d.match && <span className="px-2 py-0.5 rounded-full bg-surface2">🏟️ Partita {d.match.time}</span>}
                  {d.skipped && <span className="px-2 py-0.5 rounded-full bg-danger/15 text-danger">saltata</span>}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <div className="flex gap-1.5">
          {ORDER.map((k) => (
            <button key={k} onClick={() => setKind(k)}
              className={`flex-1 h-12 rounded-2xl font-black transition active:scale-95 ${k === shown ? 'bg-accent text-black' : 'bg-surface2 border border-line text-muted'}`}>
              {k === 'MIN' ? 'Minima' : k}
              {k === next && <span className="block text-[9px] font-normal -mt-1">prossima</span>}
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
              <span className="text-xs text-muted whitespace-nowrap mt-1">~{estimateMin(tpl.rows)} min</span>
            </div>
            <div className="mt-3 divide-y divide-line">
              {tpl.rows.map((r, i) => {
                const ex = data.exById.get(r.exerciseId);
                const isOpen = openEx === i;
                return (
                  <div key={i}>
                    <button className="w-full flex items-center gap-3 py-2.5 text-left" onClick={() => setOpenEx(isOpen ? null : i)}>
                      <span className="w-7 h-7 rounded-full bg-surface2 grid place-items-center text-xs font-bold text-muted shrink-0">{i + 1}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold truncate">{ex?.name ?? '—'}</span>
                        <span className="block text-xs text-muted">{r.sets} serie × {r.repMin}-{r.repMax}{ex?.type === 'time' ? '"' : ''} · recupero {r.restSec}"{ex?.muscles ? ` · ${ex.muscles.split(',')[0]}` : ''}</span>
                      </span>
                      <IconChevron size={18} className={`text-muted transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                    </button>
                    {isOpen && <div className="pb-1 kz-rise"><ExerciseGuide ex={ex} open /></div>}
                  </div>
                );
              })}
            </div>
            <Button big variant="primary" className="w-full mt-3 flex items-center justify-center gap-2" onClick={start}>
              <IconPlay size={20} /> {open ? 'Riprendi la seduta in corso' : `Inizia ${KIND_LABEL[shown]}`}
            </Button>
            <Link to={`/modelli/${shown}`} className="block text-center text-sm text-muted mt-3">Modifica questa seduta</Link>
          </Card>
        )}
        {data.matches.filter((m) => matchTime(m).getTime() > Date.now()).length === 0 && (
          <Link to="/calcio" className="block"><Card><div className="font-semibold">⚽ Aggiungi la prossima partita</div><div className="text-sm text-muted">Così la settimana si organizza da sola attorno al calcio.</div></Card></Link>
        )}
      </div>
    </div>
  );
}
