import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Card, CountUp, Header } from '../components/ui';
import RankBadge from '../components/RankBadge';
import { CoachCard } from '../components/Characters';
import { PlayerCard } from '../components/Game';
import { db } from '../db';
import { nextSessionMilestone } from '../lib/consistency';
import { athleticGymDay } from '../lib/athleticPlan';
import { unlockStatus } from '../lib/challenges';
import { fmtDate, fmtDateLong, todayISO, weekdayMon } from '../lib/dates';
import { levelName } from '../lib/rank';
import { doneSessions, weekStats } from '../lib/stats';
import { DAILY_LINES, JAR_LINE, pick } from '../lib/texts';
import { useData } from '../lib/useData';
import { Medal, UnlockCard } from './ChallengesPage';
import { GoalTodayCard } from './GoalsPage';
import { useRanks } from './RankPage';
import { SeasonTodayCard, useRecovery, useSeason } from './SeasonPage';

/** Tutto quello che motiva ma non serve per sapere cosa fare oggi: livello, Sergente, barattolo, successi, stagione, sfide. */
export default function MotivationPage() {
  const data = useData();
  const nav = useNavigate();
  const attempts = useLiveQuery(() => db.challengeAttempts.toArray(), []);
  const challenges = useLiveQuery(() => db.challenges.toArray(), []);
  const successCount = useLiveQuery(() => db.successes.count(), []);
  const rank = useRanks();
  const recovery = useRecovery();
  const season = useSeason();
  if (!data || !attempts || !challenges || successCount === undefined) return null;
  const today = todayISO();
  const { sessions, marks, settings } = data;
  const done = doneSessions(sessions);
  const doneToday = done.some((s) => s.date === today);
  const nextMs = nextSessionMilestone(done.length);
  const prevMs = [0, ...[25, 50, 100, 150, 200, 250, 300, 365, 500, 750, 1000].filter((n) => n < (nextMs ?? 0))].pop() ?? 0;
  const medals = attempts.filter((a) => a.status === 'completed');
  const unlock = unlockStatus(weekStats(sessions, marks, settings.startDate, today, settings.weeklyGoal), settings.startDate, today);
  const nextChallenge = attempts.filter((a) => a.status === 'planned').sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <div className="pb-nav">
      <Header title="Livello e barattolo" back />
      <div className="p-4 space-y-3">
        <PlayerCard seasonPoints={season?.summary?.points ?? null} />
        <CoachCard
          ctx={season?.summary?.bosses.some((b) => b.status === 'open') && !doneToday ? 'boss' : doneToday ? 'fatto' : (athleticGymDay(settings, data.matches, marks, today) ?? settings.gymDays.includes(weekdayMon(today))) ? 'palestra' : 'riposo'}
          onGo={doneToday ? undefined : () => nav('/')}
          goLabel="Vai alla seduta di oggi ›"
        />
        <p className="text-sm text-muted text-center">{pick(DAILY_LINES)}</p>
        {recovery && <Card className="border-minima/60"><div className="font-bold text-minima">Ritorno lampo</div><div className="text-sm text-muted">{recovery}</div></Card>}
        <div className="grid grid-cols-2 gap-3">
          <Card>
            <div className="text-sm text-muted">Barattolo</div>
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
              <div className="text-sm text-muted">Successi</div>
              <div className="text-5xl font-black tabular leading-none mt-1"><CountUp value={successCount} /></div>
              <div className="text-xs text-muted mt-1">aprili nei momenti di calo</div>
            </Card>
          </Link>
        </div>
        <p className="text-xs text-muted text-center">{JAR_LINE}</p>
        {medals.length > 0 && (
          <Link to="/sfide" className="flex flex-wrap justify-center gap-2">
            {medals.map((m) => (
              <span key={m.id} className="flex flex-col items-center text-[10px] text-muted" title={challenges.find((c) => c.id === m.challengeId)?.name}>
                <Medal size={30} />{fmtDate(m.date)}
              </span>
            ))}
          </Link>
        )}
        <Link to="/rank" className="block">
          <Card className="flex items-center gap-3">
            {rank?.overall ? <RankBadge level={rank.overall} size={36} /> : <span className="w-9 text-center">◇</span>}
            <span className="flex-1 font-semibold">{rank?.overall ? `Rank ${levelName(rank.overall)}` : 'Rank'}</span>
            <span className="text-sm text-muted">Apri ›</span>
          </Card>
        </Link>
        <SeasonTodayCard />
        <GoalTodayCard />
        {!unlock.unlocked ? (
          <Link to="/sfide" className="block"><UnlockCard u={unlock} compact /></Link>
        ) : nextChallenge ? (
          <Link to="/sfide" className="block">
            <Card className="border-accent/50">
              <div className="font-semibold">Prossima sfida: {challenges.find((c) => c.id === nextChallenge.challengeId)?.name}</div>
              <div className="text-sm text-muted capitalize">{fmtDateLong(nextChallenge.date)}</div>
            </Card>
          </Link>
        ) : null}
      </div>
    </div>
  );
}
