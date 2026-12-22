import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Sheet, toast } from '../components/ui';
import WeekStrip from '../components/WeekStrip';
import { IconChevron, IconPlay } from '../components/icons';
import { estimateMin, nextKindOf, nextPlanned, weekPlan } from '../lib/week';
import { db, KIND_LABEL, type SessionKind } from '../db';
import { useData } from '../lib/useData';
import { doneSessions, streak, weekStats } from '../lib/stats';
import { HEAVY_LEG_SETS, legWarningFor, nextMatch, templateLegSets } from '../lib/football';
import { addDays, fmtDateLong, mondayOf, todayISO, diffDays, weekdayMon } from '../lib/dates';
import { createEasyRun, createSession, plannedRows } from '../lib/sessionUtils';
import { sessionTitle } from '../lib/extraSession';
import { ATHLETIC_WEEKS, athleticOn, athleticSoon, athleticWeek, ensureAthletic } from '../lib/athleticPlan';
import { nextRunWeek, runMinutes, runOptsFor, runSteps, runSummary } from '../lib/run';
import ReadySheet from '../components/ReadySheet';
import { comeback } from '../lib/calf';
import { PlanCard } from '../components/PlanCard';
import { CalfTodayCard, calfToday } from '../components/Calf';
import { ExtraPicker } from '../components/ExtraSession';
import { dueMonthly } from './MonthlyReview';
import { photoDue } from '../lib/photos';
import { LevelUpOverlay } from '../components/Game';
import { SuppTodayCard } from '../components/Supplements';
import { LegsIdleCard, WeighInCard, legKind } from '../components/BodyChecks';
import { legsIdle, weighIn } from '../lib/bodyChecks';
import { showXmasCard, xmasDays } from '../lib/holidays';
import { HolidaysCard } from '../components/Holidays';
import { LetterOverlay } from './LetterPage';
import { setSetting } from '../lib/settings';
import { neverTwiceReason, planFor, planSentence } from '../lib/consistency';

export default function Today() {
  const data = useData();
  const nav = useNavigate();
  const [now, setNow] = useState(new Date());
  const [legAsk, setLegAsk] = useState<{ kind: SessionKind; reason: string } | null>(null);
  const [ready, setReady] = useState<SessionKind | null>(null);
  const [letterClosed, setLetterClosed] = useState(false);
  const [choose, setChoose] = useState(false);
  const [showTodo, setShowTodo] = useState(false);
  const [extraOpen, setExtraOpen] = useState(false);
  const photos = useLiveQuery(() => db.photos.toArray(), []);
  const measures = useLiveQuery(() => db.measurements.toArray(), []);

  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(i);
  }, []);

  // il giorno dell'inizio del piano nuovo i modelli cambiano anche se l'app era già aperta
  const day = todayISO();
  useEffect(() => { ensureAthletic(day); }, [day]);

  if (!data || !photos || !measures) return null;
  if (!data.settings.letterPrompted) return <Navigate to="/lettera?primo=1" replace />;
  const today = todayISO();
  const { sessions, marks, matches, settings } = data;
  const done = doneSessions(sessions);
  const weeks = weekStats(sessions, marks, settings.startDate, today, settings.weeklyGoal);
  const cur = weeks[weeks.length - 1];
  const st = streak(weeks);
  const ath = athleticOn(settings, today);
  const open = sessions.find((s) => s.status === 'in_progress');
  const match = nextMatch(matches, now);
  const monday = mondayOf(today);
  const doneToday = done.filter((s) => s.date === today);
  const nextKind: SessionKind = nextKindOf(sessions);
  const backupRef = settings.lastBackupAt ?? settings.createdAt;
  const backupDue = Date.now() - backupRef > 14 * 86400000;
  const prevMonday = addDays(monday, -7);
  const reviewDue = (diffDays(today, monday) === 0 || diffDays(today, monday) === 6) && prevMonday >= mondayOf(settings.startDate);
  const reviewWeek = diffDays(today, monday) === 6 ? monday : prevMonday;
  const monthlyN = dueMonthly(settings, today);
  const gymDay = settings.gymDays.includes(weekdayMon(today));
  const marksToday = marks.some((m) => m.date === today);
  const nothingToday = !doneToday.length && !open && !marksToday;
  const lastDate = done[0]?.date ?? settings.startDate;
  const sickSince = new Set(marks.filter((m) => (m.type === 'sick' || m.type === 'holiday') && m.date > lastDate && m.date <= today).map((m) => m.date)).size;
  const idleDays = diffDays(today, lastDate) - sickSince;
  const twice = nothingToday && !open ? neverTwiceReason(sessions, marks, settings, today) : null;
  const plan = planFor(settings, today);
  const showLetter = !letterClosed && !!settings.letterCurrent && idleDays > 5 && settings.letterShownOn !== today && nothingToday;

  const start = async (kind: SessionKind, skipLegs = false) => {
    if (open) return nav(`/seduta/${open.id}`);
    const id = await createSession(kind, today, { skipLegs });
    nav(`/seduta/${id}${kind === 'MIN' ? '?scarpe=1' : ''}`);
  };

  const startEasyRun = async () => {
    const back = ath || athleticSoon(settings, today) ? comeback(settings.calf, sessions, today) : null;
    if (!open && (back === 'physio' || back === 'wait')) { toast('Prima il polpaccio: ecco cosa manca per correre'); return nav('/polpaccio'); }
    nav(`/seduta/${open ? open.id : await createEasyRun(today)}`);
  };

  const tryStart = (kind: SessionKind) => {
    if (open) return nav(`/seduta/${open.id}`);
    const tpl = data.templates.find((t) => t.code === kind);
    if (ath && kind !== 'MIN') return setReady(kind);
    const reason = legWarningFor(today, matches, settings);
    if (reason && kind !== 'MIN' && tpl && templateLegSets(tpl.rows, data.exById) >= HEAVY_LEG_SETS) return setLegAsk({ kind, reason });
    start(kind);
  };

  const week = weekPlan(sessions, marks, matches, settings, monday, today);
  const day0 = week.find((d) => d.date === today);
  const todayPlanned = day0?.planned;
  const isGym = gymDay || !!todayPlanned;
  // sera tardi, solo se oggi c'era palestra: conta la minima
  const late = now.getHours() >= 21 && nothingToday && isGym;
  const focusMin = late || !!twice;
  const upcoming = nextPlanned(sessions, marks, matches, settings, today);
  // riposo: oggi il programma non prevede palestra, oppure il giorno è segnato come festa, malattia o saltato
  const rest = (!isGym || marksToday) && !focusMin && !!upcoming;
  const fullKind: SessionKind = todayPlanned && todayPlanned !== 'gym' ? todayPlanned : upcoming?.kind ?? nextKind;
  const heroKind: SessionKind = focusMin ? 'MIN' : fullKind;
  const heroRun = ath && heroKind === 'C' ? nextRunWeek(sessions, settings.athletic!.start, today, settings.calf) : 0;
  const heroOpts = heroRun ? runOptsFor(settings.calf, sessions, settings.athletic!.start, today) : {};
  const heroEasy = ath && heroKind === 'B' && athleticWeek(settings.athletic!.start, today) === ATHLETIC_WEEKS; // settimana 12
  const heroRows = heroEasy || heroRun ? [] : plannedRows(data, heroKind, today);
  const heroEx = heroRows.map((r) => data.exById.get(r.exerciseId)?.name).filter(Boolean) as string[];
  const heroMin = heroEasy ? 25 : heroRun ? runMinutes(runSteps(heroRun, heroOpts)) : estimateMin(heroRows);
  /** "Seduta A · gambe pesanti" → titolo e descrizione separati. */
  const nameOf = (k: SessionKind) => {
    const [title, ...rest] = (data.templates.find((t) => t.code === k)?.name ?? KIND_LABEL[k]).split(' · ');
    return { title, text: rest.join(' · ') };
  };
  const hero = heroEasy ? { title: 'Corsa facile', text: 'al posto della B' } : heroRun ? { title: 'Seduta C: corsa', text: '' } : nameOf(heroKind);
  const calf = calfToday(data, today);
  // promemoria: titoli in una riga sola, i riquadri si aprono con un tocco
  const legs = !open && !doneToday.length ? legsIdle(sessions, today, settings.startDate) : null;
  const legsDue = !!legs?.due && !!legKind(data);
  const holidays = showXmasCard(today);
  const holidaysTodo = holidays && !xmasDays(today).some((d) => marks.some((m) => m.date === d.date && m.type === 'holiday'));
  const weighDue = weighIn(measures, today).due;
  const todos: { to: string; icon: string; title: string; text: string; tone?: string }[] = [];
  if (reviewDue) todos.push({ to: `/revisioni?settimana=${reviewWeek}`, icon: '🪞', title: 'Revisione della domenica', text: '1 minuto: i numeri li ho già messi io' });
  if (monthlyN !== null) todos.push({ to: `/revisioni/mese/${monthlyN}`, icon: '📊', title: 'Punto del mese', text: 'Peso, misure, carichi e costanza a confronto', tone: 'text-accent' });
  if (photoDue(photos, settings.startDate, today)) todos.push({ to: '/foto', icon: '📷', title: 'Foto dei progressi', text: 'Nuovo blocco: frontale e laterale' });
  if (settings.gymDays.length === 0) todos.push({ to: '/promemoria', icon: '⏰', title: 'Imposta i promemoria', text: 'Giorni di palestra nel calendario del telefono' });
  if (calf?.due) todos.push({ to: '/polpaccio', icon: '🦵', title: 'Confronto tra i polpacci', text: 'Da riposato, bastano due minuti' });
  if (backupDue) todos.push({ to: '/dati', icon: '💾', title: 'Fai un backup', text: settings.lastBackupAt ? 'L’ultimo ha più di 14 giorni' : 'Non hai ancora salvato una copia', tone: 'text-minima' });

  const todoNames = [legsDue && `gambe ferme da ${legs!.days} giorni`, holidaysTodo && 'giorni di festa', weighDue && 'pesata', ...todos.map((t) => t.title.toLowerCase())].filter(Boolean) as string[];
  const target = cur?.target ?? 3;
  const doneN = cur?.done ?? 0;

  return (
    <div className="pb-nav">
      <header className="px-4 pt-safe">
        <h1 className="pt-5 text-2xl font-bold first-letter:uppercase leading-tight">{fmtDateLong(today)}</h1>
      </header>

      <div className="p-4">
        {/* su iPad in orizzontale: due colonne, stesso ordine dell'iPhone */}
        <div className="space-y-3 wide:grid wide:grid-cols-2 wide:gap-4 wide:space-y-0 wide:items-start">
        <div className="space-y-3">
        {/* il polpaccio giallo o rosso viene prima di tutto */}
        {calf?.alert && <CalfTodayCard data={data} today={today} />}

        {/* Una sola cosa da fare adesso */}
        {open ? (
          <Link to={`/seduta/${open.id}`} className="block kz-rise">
            <div className="rounded-3xl p-5 bg-accent text-black">
              <div className="text-sm font-semibold">Seduta in corso</div>
              <div className="text-3xl font-black">{sessionTitle(open, KIND_LABEL[open.kind])}</div>
              <div className="mt-4 h-16 rounded-2xl bg-black text-accent font-black grid place-items-center text-xl">Riprendi</div>
            </div>
          </Link>
        ) : doneToday.length > 0 ? (
          <div className="rounded-3xl p-5 bg-surface border border-accent/50 kz-rise">
            <div className="text-sm text-accent font-semibold">Oggi fatto</div>
            <div className="text-2xl font-black">✓ {doneToday.map((x) => sessionTitle(x, KIND_LABEL[x.kind])).join(' + ')}</div>
            {upcoming && <p className="text-sm text-muted mt-1">Prossima: {nameOf(upcoming.kind).title}, {fmtDateLong(upcoming.date)}.</p>}
          </div>
        ) : rest ? (
          <div className="rounded-3xl p-5 bg-surface border border-line kz-rise">
            <div className="text-sm text-muted">Oggi</div>
            <div className="text-3xl font-black leading-tight">{day0?.match ? `Partita alle ${day0.match.time}` : day0?.training ? 'Allenamento di calcio' : day0?.sick ? 'Malattia, riposo' : day0?.skipped ? 'Seduta saltata' : day0?.holiday ? `Festa: ${day0.holiday}` : 'Riposo'}</div>
            <p className="mt-2">Niente palestra. Prossima: <b>{nameOf(upcoming!.kind).title}</b>, {fmtDateLong(upcoming!.date)}.</p>
          </div>
        ) : (
          <div className={`rounded-3xl p-5 kz-rise text-black ${heroKind === 'MIN' ? 'bg-minima' : 'bg-accent'}`}>
            <div className="text-sm font-semibold">{isGym || focusMin ? 'Oggi' : 'Prossima seduta'}</div>
            <div className="text-3xl leading-tight font-black">{hero.title}</div>
            <div className="font-semibold">{heroKind === 'MIN' ? '10-15 minuti e conta' : `${hero.text ? `${hero.text[0].toUpperCase()}${hero.text.slice(1)}, ` : ''}circa ${heroMin} minuti`}</div>
            {twice && <p className="text-sm mt-2">{twice} Oggi conta solo presentarsi.</p>}
            {late && !twice && <p className="text-sm mt-2">È tardi: basta la minima.</p>}
            {plan && <p className="text-sm mt-2">{planSentence(plan)}</p>}
            {heroRun > 0 && <p className="text-sm mt-2 leading-snug">{runSummary(heroRun, heroOpts)}</p>}
            {heroEx.length > 0 && <p className="text-sm mt-2 leading-snug">{heroEx.join(', ')}</p>}
            <button className="mt-4 w-full h-16 rounded-2xl bg-black text-accent font-black text-xl flex items-center justify-center gap-2 active:scale-[0.97] transition" onClick={() => tryStart(heroKind)}>
              <IconPlay size={22} /> Inizia
            </button>
            {heroKind === 'MIN' && isGym && fullKind !== 'MIN' && (
              <button className="mt-2 w-full min-h-[48px] rounded-2xl font-semibold border border-black/40 active:scale-[0.98] transition" onClick={() => tryStart(fullKind)}>Sto bene, faccio la {nameOf(fullKind).title}</button>
            )}
          </div>
        )}
        {!open && <Button className="w-full" onClick={() => setChoose(true)}>{doneToday.length ? 'Fai altro' : rest ? 'Voglio allenarmi lo stesso' : 'Fai un’altra seduta o salta'}</Button>}

        {!calf?.alert && <CalfTodayCard data={data} today={today} />}
        </div>

        <div className="space-y-3">
        <Link to="/scheda" className="block">
          <Card>
            <div className="flex items-baseline justify-between gap-2 mb-3">
              <span className="font-bold">Questa settimana</span>
              <span className="text-sm text-muted">{doneN >= target ? `Fatte ${doneN}, sei a posto` : `Fatte ${doneN} di ${target}`}</span>
            </div>
            <WeekStrip days={week} today={today} />
            {cur && (cur.sick > 0 || (cur.holiday ?? 0) > 0) && <p className="text-sm text-muted mt-3">Previsto ridotto per {cur.sick > 0 && cur.holiday ? 'malattia e feste' : cur.sick > 0 ? 'malattia' : 'feste'}.</p>}
            {match && <p className="text-sm text-muted mt-3">Prossima partita: {fmtDateLong(match.date)}, {match.time}</p>}
          </Card>
        </Link>
        <PlanCard data={data} today={today} />
        <SuppTodayCard />

        {(todoNames.length > 0 || holidays) && (
          <section>
            <button onClick={() => setShowTodo(!showTodo)} aria-expanded={showTodo} className="w-full text-left bg-surface border border-line rounded-3xl p-4 flex items-center gap-3 active:bg-surface2">
              <span className="flex-1 min-w-0">
                <span className="block font-semibold">{todoNames.length ? `Quando hai tempo: ${todoNames.length} ${todoNames.length === 1 ? 'cosa' : 'cose'}` : 'Giorni di festa'}</span>
                <span className="block text-sm text-muted first-letter:uppercase">{todoNames.join(', ') || 'Già segnati, tocca per cambiarli'}</span>
              </span>
              <IconChevron size={18} className={`text-muted transition-transform ${showTodo ? 'rotate-90' : ''}`} />
            </button>
            {showTodo && (
              <div className="space-y-3 mt-3">
                {legsDue && <LegsIdleCard data={data} today={today} onStart={tryStart} />}
                <HolidaysCard marks={marks} today={today} goal={settings.weeklyGoal || 3} />
                <WeighInCard today={today} heightCm={settings.heightCm} />
                {todos.length > 0 && (
                  <Card className="p-0 divide-y divide-line overflow-hidden">
                    {todos.map((t) => (
                      <Link key={t.to} to={t.to} className="flex items-center gap-3 px-4 min-h-[60px] active:bg-surface2">
                        <span className="text-xl w-7 text-center" aria-hidden>{t.icon}</span>
                        <span className="flex-1 min-w-0 py-2">
                          <span className={`block font-semibold ${t.tone ?? ''}`}>{t.title}</span>
                          <span className="block text-xs text-muted">{t.text}</span>
                        </span>
                        <IconChevron size={18} className="text-muted" />
                      </Link>
                    ))}
                  </Card>
                )}
              </div>
            )}
          </section>
        )}
        <Link to="/livello" className="block text-center text-sm text-muted py-3">{done.length} sedute fatte, {st} {st === 1 ? 'settimana' : 'settimane'} di fila. Livello e barattolo ›</Link>
        </div>
        </div>
      </div>

      {/* Tutte le altre scelte in un posto solo */}
      <Sheet open={choose} onClose={() => setChoose(false)} title="Cosa vuoi fare?">
        <div className="divide-y divide-line">
          {([
            ...(['A', 'B', 'C'] as const).map((k) => ({ ...nameOf(k), go: () => tryStart(k) })),
            { title: 'Seduta minima', text: '10-15 minuti, conta come fatta', go: () => tryStart('MIN') },
            ...(ath || athleticSoon(settings, today) ? [{ title: 'Corsa facile', text: ath ? '25-30 minuti' : '25-30 minuti, 1-2 a settimana', go: startEasyRun }] : []),
            { title: 'Seduta extra', text: 'Prima o dopo calcio e partita, non conta nelle 3', go: () => setExtraOpen(true) },
            { title: 'Seduta libera', text: 'Scegli tu gli esercizi', go: () => start('FREE') },
            { title: 'Oggi salto', text: 'Segna la seduta saltata e il motivo', go: () => nav('/salta') },
          ] as { title: string; text: string; go: () => void }[]).map((o) => (
            <button key={o.title} onClick={() => { setChoose(false); o.go(); }} className="w-full flex items-center gap-3 min-h-[60px] py-2 text-left active:bg-surface2">
              <span className="flex-1 min-w-0">
                <span className="block font-semibold">{o.title}</span>
                {o.text && <span className="block text-sm text-muted first-letter:uppercase">{o.text}</span>}
              </span>
              <IconChevron size={18} className="text-muted" />
            </button>
          ))}
        </div>
      </Sheet>
      <LevelUpOverlay />
      {showLetter && settings.letterCurrent && (
        <LetterOverlay letter={settings.letterCurrent} reason={`Fermo da ${idleDays} giorni`} onClose={() => { setLetterClosed(true); setSetting('letterShownOn', today); }} />
      )}
      {extraOpen && <ExtraPicker open onClose={() => setExtraOpen(false)} data={data} today={today} />}
      {ready && <ReadySheet kind={ready} data={data} today={today} onClose={() => setReady(null)} />}
      <Sheet open={!!legAsk} onClose={() => setLegAsk(null)} title="Gambe pesanti sconsigliate oggi">
        <p className="text-muted mb-4">{legAsk?.reason} Ti propongo di fare solo la parte alta e arrivare fresco in campo.</p>
        <div className="grid gap-2">
          <Button big variant="primary" onClick={() => { const k = legAsk!.kind; setLegAsk(null); start(k, true); }}>
            {legAsk ? KIND_LABEL[legAsk.kind] : ''} senza gambe
          </Button>
          {legAsk?.kind !== 'B' && <Button big onClick={() => { setLegAsk(null); start('B'); }}>Fai la Seduta B (parte alta)</Button>}
          <Button variant="ghost" onClick={() => { const k = legAsk!.kind; setLegAsk(null); start(k); }}>Inizia comunque</Button>
        </div>
      </Sheet>
    </div>
  );
}
