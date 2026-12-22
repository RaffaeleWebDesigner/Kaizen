import { Link, useParams } from 'react-router-dom';
import { Button, Card, Confetti, CountUp, toast } from '../components/ui';
import { SessionXpCard } from '../components/Game';
import { KIND_LABEL } from '../db';
import { sessionTitle } from '../lib/extraSession';
import { runText } from '../lib/run';
import { RunResult } from '../components/RunGoals';
import { CalfAsk } from '../components/Calf';
import { lightOn } from '../lib/calf';
import { useData } from '../lib/useData';
import { doneSessions } from '../lib/stats';
import { DONE_LINES, pick } from '../lib/texts';
import { coachSummary, copyText } from '../lib/exportData';

export default function SessionDone() {
  const { id } = useParams();
  const data = useData();
  if (!data) return null;
  const s = data.sessions.find((x) => x.id === Number(id));
  const total = doneSessions(data.sessions).length;
  if (!s) return null;
  const sets = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0);
  return (
    <div className="pb-nav p-4 pt-safe">
      <Confetti />
      <div className="text-center pt-10 pb-6">
        <div className="text-xs uppercase tracking-widest text-muted">Barattolo</div>
        <div className="text-8xl font-black text-accent tabular my-2 kz-pop"><CountUp value={total} ms={1000} /></div>
        <p className="text-xl font-semibold">{pick(DONE_LINES, total)}</p>
      </div>
      <SessionXpCard sessionId={s.id!} />
      <Card className="mb-3">
        <div className="font-bold">{sessionTitle(s, KIND_LABEL[s.kind])}</div>
        <div className="text-sm text-muted">
          {s.run ? runText(s.run) : `${sets} serie fatte`}{s.durationMin ? ` · ${s.durationMin} min` : ''}{s.feeling ? ` · voto ${s.feeling}/5` : ''}
        </div>
        {s.exercises.some((e) => e.pain) && <p className="text-sm text-danger mt-2">Hai segnato dolore: se continua, senti un medico o un fisioterapista.</p>}
      </Card>
      {s.run && <RunResult session={s} sessions={data.sessions} />}
      {s.run && data.settings.athletic && !data.settings.athletic.off && (
        <Card className="mb-3">
          <div className="font-bold mb-2">🦵 Come sta il polpaccio sinistro adesso?</div>
          <CalfAsk date={s.date} value={lightOn(data.settings.calf, s.date)} />
          <p className="text-xs text-muted mt-2">Domani te lo richiedo: conta anche il giorno dopo.</p>
        </Card>
      )}
      <div className="grid gap-2">
        <Button big onClick={async () => (await copyText(await coachSummary('last'))) ? toast('Riepilogo copiato') : toast('Copia non riuscita')}>Copia riepilogo per il coach</Button>
        <Link to="/"><Button big variant="primary" className="w-full">Torna a Oggi</Button></Link>
      </div>
    </div>
  );
}
