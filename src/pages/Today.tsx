import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, CountUp, Ring, Sheet, toast } from '../components/ui';
import WeekStrip from '../components/WeekStrip';
import { IconChevron, IconFlame, IconPlay } from '../components/icons';
import { estimateMin, nextKindOf, weekPlan } from '../lib/week';
import { db, KIND_LABEL, type SessionKind } from '../db';
import { useData } from '../lib/useData';
import { doneSessions, streak, weekStats } from '../lib/stats';
import { countdown, HEAVY_LEG_SETS, legWarningFor, matchTime, nextMatch, templateLegSets } from '../lib/football';
import { addDays, fmtDate, fmtDateLong, mondayOf, todayISO, diffDays, weekdayMon } from '../lib/dates';
import { createEasyRun, createSession } from '../lib/sessionUtils';
import { sessionTitle } from '../lib/extraSession';
import { ATHLETIC_WEEKS, athleticOn, athleticSoon, athleticWeek, ensureAthletic, todayRows } from '../lib/athleticPlan';
import { nextRunWeek, runMinutes, runOptsFor, runSteps, runSummary } from '../lib/run';
import ReadySheet from '../components/ReadySheet';
import { comeback } from '../lib/calf';
import { CalfTodayCard } from '../components/Calf';
import { ExtraPicker } from '../components/ExtraSession';
import { DAILY_LINES, JAR_LINE, pick } from '../lib/texts';
import { dueMonthly } from './MonthlyReview';
import { photoDue } from '../lib/photos';
import { unlockStatus } from '../lib/challenges';
import { Medal, UnlockCard } from './ChallengesPage';
import { GoalTodayCard } from './GoalsPage';
import { SeasonTodayCard, useRecovery, useSeason } from './SeasonPage';
import { LevelUpOverlay, PlayerCard } from '../components/Game';
import { CoachCard } from '../components/Characters';
import { SuppTodayCard } from '../components/Supplements';
import { LegsIdleCard, WeighInCard } from '../components/BodyChecks';
import { HolidaysCard } from '../components/Holidays';
import RankBadge from '../components/RankBadge';
import { levelName } from '../lib/rank';
import { useRanks } from './RankPage';
import { LetterOverlay } from './LetterPage';
import { setSetting } from '../lib/settings';
import { neverTwiceReason, nextSessionMilestone, planFor, planSentence } from '../lib/consistency';

export default function Today() {
  const data = useData();
  const nav = useNavigate();
  const [now, setNow] = useState(new Date());
  const [legAsk, setLegAsk] = useState<{ kind: SessionKind; reason: string } | null>(null);
  const [ready, setReady] = useState<SessionKind | null>(null);
  const [letterClosed, setLetterClosed] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [extraOpen, setExtraOpen] = useState(false);
  const photos = useLiveQuery(() => db.photos.toArray(), []);
  const attempts = useLiveQuery(() => db.challengeAttempts.toArray(), []);
  const challenges = useLiveQuery(() => db.challenges.toArray(), []);
  const successCount = useLiveQuery(() => db.successes.count(), []);
  const rank = useRanks();
  const recovery = useRecovery();
  const season = useSeason();

  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(i);
  }, []);

  // il giorno dell'inizio del piano nuovo i modelli cambiano anche se l'app era già aperta
  const day = todayISO();
  useEffect(() => { ensureAthletic(day); }, [day]);

  if (!data || !photos || !attempts || !challenges || successCount === undefined) return null;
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
  const medals = attempts.filter((a) => a.status === 'completed');
  const unlock = unlockStatus(weeks, settings.startDate, today);
  const nextChallenge = attempts.filter((a) => a.status === 'planned').sort((a, b) => a.date.localeCompare(b.date))[0];
  const gymDay = settings.gymDays.includes(weekdayMon(today));
  const marksToday = marks.some((m) => m.date === today);
  const nothingToday = !doneToday.length && !open && !marksToday;
  const late = now.getHours() >= 21 && nothingToday;
  const lastDate = done[0]?.date ?? settings.startDate;
  const sickSince = new Set(marks.filter((m) => (m.type === 'sick' || m.type === 'holiday') && m.date > lastDate && m.date <= today).map((m) => m.date)).size;
  const idleDays = diffDays(today, lastDate) - sickSince;
  const twice = nothingToday && !open ? neverTwiceReason(sessions, marks, settings, today) : null;
  const focusMin = late || !!twice;
  const plan = planFor(settings, today);
  const nextMs = nextSessionMilestone(done.length);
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
  const todayPlanned = week.find((d) => d.date === today)?.planned;
  const heroKind: SessionKind = focusMin ? 'MIN' : todayPlanned && todayPlanned !== 'gym' ? todayPlanned : nextKind;
  const heroTpl = data.templates.find((t) => t.code === heroKind);
  const heroRun = ath && heroKind === 'C' ? nextRunWeek(sessions, settings.athletic!.start, today, settings.calf) : 0;
  const heroOpts = heroRun ? runOptsFor(settings.calf, sessions, settings.athletic!.start, today) : {};
  const heroEasy = ath && heroKind === 'B' && athleticWeek(settings.athletic!.start, today) === ATHLETIC_WEEKS; // settimana 12
  const heroRows = heroEasy ? [] : ath && heroKind !== 'MIN' ? todayRows(data, heroKind, today) : heroTpl?.rows ?? [];
  const heroEx = heroRows.map((r) => data.exById.get(r.exerciseId)?.name).filter(Boolean) as string[];
  const prevMs = [0, ...[25, 50, 100, 150, 200, 250, 300, 365, 500, 750, 1000].filter((n) => n < (nextMs ?? 0))].pop() ?? 0;
  const todos: { to: string; icon: string; title: string; text: string; tone?: string }[] = [];
  if (reviewDue) todos.push({ to: `/revisioni?settimana=${reviewWeek}`, icon: '🪞', title: 'Revisione della domenica', text: '1 minuto: i numeri li ho già messi io' });
  if (monthlyN !== null) todos.push({ to: `/revisioni/mese/${monthlyN}`, icon: '📊', title: 'Punto del mese', text: 'Peso, misure, carichi e costanza a confronto', tone: 'text-accent' });
  if (photoDue(photos, settings.startDate, today)) todos.push({ to: '/foto', icon: '📷', title: 'Foto dei progressi', text: 'Nuovo blocco: frontale e laterale' });
  if (settings.gymDays.length === 0) todos.push({ to: '/promemoria', icon: '⏰', title: 'Imposta i promemoria', text: 'Giorni di palestra nel calendario del telefono' });
  if (backupDue) todos.push({ to: '/dati', icon: '💾', title: 'Fai un backup', text: settings.lastBackupAt ? 'L’ultimo ha più di 14 giorni' : 'Non hai ancora salvato una copia', tone: 'text-minima' });

  return (
    <div className="pb-nav">
      <header className="px-4 pt-safe">
        <div className="pt-5 pb-1 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-[0.2em] text-muted font-bold">Metodo Kaizen</div>
            <h1 className="text-2xl font-bold capitalize leading-tight">{fmtDateLong(today)}</h1>
          </div>
          <Link to="/rank" className="shrink-0 flex items-center gap-1.5 bg-surface border border-line rounded-full pl-1.5 pr-3 h-10 active:scale-95 transition">
            {rank?.overall ? <RankBadge level={rank.overall} size={28} /> : <span className="w-7 text-center">◇</span>}
            <span className="text-xs font-semibold">{rank?.overall ? levelName(rank.overall) : 'Rank'}</span>
          </Link>
        </div>
        <p className="text-muted text-sm">{pick(DAILY_LINES)}</p>
      </header>

      <div className="p-4 space-y-3">
        {/* su iPad in orizzontale: due colonne, stesso ordine dell'iPhone */}
        <div className="space-y-3 wide:grid wide:grid-cols-2 wide:gap-4 wide:space-y-0 wide:items-start">
        <div className="space-y-3">
        <PlayerCard seasonPoints={season?.summary?.points ?? null} />
        <CoachCard
          ctx={season?.summary?.bosses.some((b) => b.status === 'open') && !doneToday.length ? 'boss' : doneToday.length ? 'fatto' : twice || late ? 'minima' : gymDay || todayPlanned ? 'palestra' : 'riposo'}
          onGo={!doneToday.length && !open ? () => tryStart(heroKind) : undefined}
          goLabel={heroKind === 'MIN' ? 'Ok, mi metto le scarpe ›' : 'Accetto la sfida ›'}
        />
        {!twice && recovery && nothingToday && !open && (
          <Card className="border-minima/60">
            <div className="font-black text-minima">🔁 Ritorno lampo</div>
            <div className="text-sm text-muted">{recovery}</div>
          </Card>
        )}
        {twice && (
          <Card className="border-minima/60">
            <div className="font-black text-lg text-minima">Mai due volte di fila</div>
            <div className="text-sm text-muted">{twice} Oggi conta solo presentarsi: mettiti le scarpe e fai la minima.</div>
            {recovery && <div className="text-sm mt-1 font-semibold">🔁 {recovery}</div>}
          </Card>
        )}

        {/* Hero: una sola cosa da fare adesso */}
        {open ? (
          <Link to={`/seduta/${open.id}`} className="block kz-rise">
            <div className="rounded-3xl p-5 bg-gradient-to-br from-accent to-[#8fd400] text-black">
              <div className="text-xs uppercase tracking-widest font-bold opacity-70">Seduta in corso</div>
              <div className="text-2xl font-black">{sessionTitle(open, KIND_LABEL[open.kind])}</div>
              <div className="mt-3 h-14 rounded-2xl bg-black text-accent font-bold grid place-items-center text-lg">Riprendi ›</div>
            </div>
          </Link>
        ) : doneToday.length > 0 ? (
          <div className="rounded-3xl p-5 bg-surface border border-accent/50 kz-rise">
            <div className="text-xs uppercase tracking-widest text-accent font-bold">Oggi fatto</div>
            <div className="text-2xl font-black">✓ {doneToday.map((x) => sessionTitle(x, KIND_LABEL[x.kind])).join(' + ')}</div>
            <p className="text-sm text-muted mt-1">Ottimo così. Il prossimo passo è recuperare bene.</p>
          </div>
        ) : (
          <div className={`rounded-3xl p-5 kz-rise ${heroKind === 'MIN' ? 'bg-gradient-to-br from-minima to-[#ff8a00] text-black' : 'bg-gradient-to-br from-accent to-[#8fd400] text-black'}`}>
            <div className="flex justify-between items-start gap-2">
              <div className="text-xs uppercase tracking-widest font-bold opacity-70">
                {gymDay || todayPlanned ? 'Oggi è giorno di palestra' : heroKind === 'MIN' ? 'Oggi basta presentarsi' : 'Prossima seduta'}
              </div>
              {heroTpl && <div className="text-xs font-semibold opacity-70 whitespace-nowrap">~{heroEasy ? 25 : heroRun ? runMinutes(runSteps(heroRun, heroOpts)) : estimateMin(heroRows)} min</div>}
            </div>
            <div className="text-[28px] leading-tight font-black mt-0.5">{heroKind === 'MIN' ? '👟 Mi metto solo le scarpe' : heroEasy ? 'Corsa facile al posto della B' : heroTpl?.name ?? KIND_LABEL[heroKind]}</div>
            {plan && <div className="text-sm font-semibold mt-1">{planSentence(plan)}</div>}
            {heroRun > 0 && <div className="text-sm mt-2 opacity-80 leading-snug">{runSummary(heroRun, heroOpts)}</div>}
            {heroEx.length > 0 && (
              <div className="text-sm mt-2 opacity-80 leading-snug">{heroEx.slice(0, 4).join(' · ')}{heroEx.length > 4 ? ` · +${heroEx.length - 4}` : ''}</div>
            )}
            {late && heroKind === 'MIN' && <div className="text-sm mt-1">È tardi? 10-15 minuti e conta.</div>}
            <button className="mt-4 w-full h-16 rounded-2xl bg-black text-accent font-black text-xl flex items-center justify-center gap-2 active:scale-[0.97] transition" onClick={() => tryStart(heroKind)}>
              <IconPlay size={22} /> Inizia
            </button>
          </div>
        )}

        {/* Altre scelte, piccole */}
        {(!twice || showAll) ? (
          <div className="grid grid-cols-5 gap-1.5">
            {(['A', 'B', 'C'] as const).map((k) => (
              <button key={k} onClick={() => tryStart(k)} className={`h-12 rounded-2xl font-black active:scale-95 transition ${k === heroKind ? 'bg-surface2 text-accent border border-accent/50' : 'bg-surface2 border border-line'}`}>{k}</button>
            ))}
            <button onClick={() => tryStart('MIN')} className={`h-12 rounded-2xl text-xs font-semibold active:scale-95 transition border ${heroKind === 'MIN' ? 'border-minima text-minima bg-minima/10' : 'border-minima/40 text-minima bg-minima/5'}`}>👟 Minima</button>
            <button onClick={() => start('FREE')} className="h-12 rounded-2xl text-xs font-semibold bg-surface2 border border-line active:scale-95 transition">Libera</button>
          </div>
        ) : (
          <Button className="w-full" onClick={() => setShowAll(true)}>Altre sedute (A, B, C)</Button>
        )}
        {!open && (!twice || showAll) && (ath || athleticSoon(settings, today)) && (
          <button onClick={startEasyRun} className="w-full min-h-[48px] py-1.5 rounded-2xl text-sm font-semibold bg-surface2 border border-accent/40 text-accent active:scale-[0.98] transition">
            🏃 Corsa facile · 25-30 minuti
            {!ath && <span className="block text-xs font-normal text-muted">1-2 a settimana fino al piano forza e corsa, {fmtDateLong(settings.athletic!.start)}</span>}
          </button>
        )}
        {!open && (
          <button onClick={() => setExtraOpen(true)} className="w-full h-12 rounded-2xl text-sm font-semibold bg-surface2 border border-sky-400/40 text-sky-300 active:scale-[0.98] transition">
            ⚡ Seduta extra · pre/post calcio
          </button>
        )}

        <CalfTodayCard data={data} today={today} />
        {!open && !doneToday.length && <LegsIdleCard data={data} today={today} onStart={tryStart} />}

        {/* Settimana */}
        <Link to="/scheda" className="block">
          <Card>
            <div className="flex items-center gap-4 mb-3">
              <Ring value={cur?.done ?? 0} max={cur?.target ?? 3} size={64}>
                <span className="text-lg font-black tabular">{cur?.done ?? 0}<span className="text-muted text-sm">/{cur?.target ?? 3}</span></span>
              </Ring>
              <div className="flex-1 min-w-0">
                <div className="text-xs uppercase tracking-wide text-muted">Questa settimana</div>
                <div className="font-bold leading-tight">
                  {(cur?.done ?? 0) >= (cur?.target ?? 3) ? 'Settimana chiusa 💪' : (cur?.target ?? 3) - (cur?.done ?? 0) === 1 ? 'Manca 1 seduta' : `Mancano ${(cur?.target ?? 3) - (cur?.done ?? 0)} sedute`}
                </div>
                {cur && (cur.sick > 0 || (cur.holiday ?? 0) > 0) && <div className="text-xs text-muted">previsto ridotto per {cur.sick > 0 && cur.holiday ? 'malattia e feste' : cur.sick > 0 ? 'malattia' : 'feste 🎄'}</div>}
              </div>
              <div className="text-center shrink-0">
                <div className="flex items-center gap-0.5 text-minima"><IconFlame size={20} /><span className="text-2xl font-black tabular">{st}</span></div>
                <div className="text-[10px] text-muted leading-tight">settimane<br />di fila</div>
              </div>
            </div>
            <WeekStrip days={week} today={today} />
          </Card>
        </Link>

        <HolidaysCard marks={marks} today={today} goal={settings.weeklyGoal || 3} />
        <WeighInCard today={today} heightCm={settings.heightCm} />
        <SuppTodayCard />
        </div>

        <div className="space-y-3">

        {/* Numeri che motivano */}
        <div className="grid grid-cols-2 gap-3">
          <Card className="relative overflow-hidden">
            <div className="text-xs uppercase tracking-wide text-muted">Barattolo</div>
            <div className="text-5xl font-black text-accent tabular leading-none mt-1" data-testid="cookie-jar"><CountUp value={done.length} /></div>
            <div className="text-xs text-muted mt-1">sedute fatte</div>
            {nextMs && (
              <>
                <div className="h-1.5 rounded-full bg-surface2 mt-2 overflow-hidden">
                  <div className="h-full bg-accent rounded-full transition-all duration-700" style={{ width: `${Math.min(100, ((done.length - prevMs) / (nextMs - prevMs)) * 100)}%` }} />
                </div>
                <div className="text-[11px] text-muted mt-1">
                  {nextMs - done.length} a quota <b className="text-ink">{nextMs}</b>{settings.rewards[String(nextMs)] ? ` · 🎁 ${settings.rewards[String(nextMs)]}` : ''}
                </div>
              </>
            )}
          </Card>
          <Link to="/successi">
            <Card className="h-full">
              <div className="text-xs uppercase tracking-wide text-muted">Successi</div>
              <div className="text-5xl font-black tabular leading-none mt-1"><CountUp value={successCount} /></div>
              <div className="text-xs text-muted mt-1">nel barattolo dei successi: aprilo nei momenti di calo</div>
            </Card>
          </Link>
        </div>
        {medals.length > 0 && (
          <Link to="/sfide" className="flex flex-wrap justify-center gap-2">
            {medals.map((m) => (
              <span key={m.id} className="flex flex-col items-center text-[10px] text-muted" title={challenges.find((c) => c.id === m.challengeId)?.name}>
                <Medal size={30} />{fmtDate(m.date)}
              </span>
            ))}
          </Link>
        )}
        <p className="text-xs text-muted text-center">{JAR_LINE}</p>

        <SeasonTodayCard />
        <GoalTodayCard />

        {match && (
          <Link to="/calcio" className="block">
            <Card className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-surface2 grid place-items-center text-2xl shrink-0" aria-hidden>🏟️</div>
              <div className="flex-1 min-w-0">
                <div className="text-xs uppercase tracking-wide text-muted">Prossima partita</div>
                <div className="font-semibold capitalize truncate">{fmtDateLong(match.date)} · {match.time}</div>
              </div>
              <div className="text-xl font-black text-accent tabular">{countdown(matchTime(match), now)}</div>
            </Card>
          </Link>
        )}

        {!unlock.unlocked ? (
          <Link to="/sfide" className="block"><UnlockCard u={unlock} compact /></Link>
        ) : nextChallenge ? (
          <Link to="/sfide" className="block">
            <Card className="border-accent/50">
              <div className="font-semibold">🔥 Prossima sfida: {challenges.find((c) => c.id === nextChallenge.challengeId)?.name}</div>
              <div className="text-sm text-muted capitalize">{fmtDateLong(nextChallenge.date)}</div>
            </Card>
          </Link>
        ) : null}

        {todos.length > 0 && (
          <section>
            <h2 className="text-xs uppercase tracking-widest text-muted px-1 mb-2">Da fare</h2>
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
          </section>
        )}
        </div>
        </div>

        <button className="w-full text-sm text-muted py-3 active:text-danger" onClick={() => nav('/salta')}>Oggi salto: segna la seduta saltata</button>
      </div>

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
