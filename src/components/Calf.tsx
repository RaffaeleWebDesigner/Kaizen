import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, toast } from './ui';
import { LightChoice } from './ReadySheet';
import type { AppData } from '../lib/useData';
import { comeback, currentLight, lightOn, setLight, testDue, type Light } from '../lib/calf';
import { trainingDates } from '../lib/football';
import { addDays } from '../lib/dates';

const OPTIONS: { value: Light; label: string; tone: Light }[] = [
  { value: 'green', label: 'Bene', tone: 'green' }, { value: 'yellow', label: 'Un po’ duro', tone: 'yellow' }, { value: 'red', label: 'Tira o fa male', tone: 'red' },
];

/** Tre colori per il polpaccio sinistro. Con il rosso chiede se è stata una fitta. */
export function CalfAsk({ date, value, fix }: { date: string; value: Light | null; fix?: boolean }) {
  const [red, setRed] = useState(false);
  const save = async (l: Light, stab = false) => {
    await setLight(date, l, { stab, fix });
    setRed(false);
    toast(l === 'green' ? 'Segnato: polpaccio verde' : l === 'yellow' ? 'Segnato: niente sprint né aumenti' : 'Segnato: ci si ferma');
  };
  return (
    <>
      <LightChoice options={OPTIONS} value={red ? 'red' : value} onChange={(v) => (v === 'red' ? setRed(true) : save(v))} />
      {red && (
        <div className="mt-2">
          <p className="text-sm mb-2">È stata una fitta improvvisa?</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="danger" onClick={() => save('red', true)}>Sì, una fitta</Button>
            <Button onClick={() => save('red')}>No, tira o è peggiorato</Button>
          </div>
        </div>
      )}
    </>
  );
}

export const COMEBACK_TEXT = {
  physio: 'Dopo una fitta: niente corsa, calcio o partita finché non ti vede il fisioterapista.',
  wait: 'Niente corsa, calcio o partita. Aspetta due giorni di fila senza dolore, camminando e sulle scale.',
  easy: 'Prossimo passo: 20 minuti di corsa facile. Il giorno dopo segna come va.',
};

/** Polpaccio oggi: alert = c'è da stare attenti, ask = va chiesto come sta, due = tocca il confronto tra le gambe. */
export function calfToday(data: AppData, today: string) {
  const { settings, sessions, matches, marks } = data;
  const a = settings.athletic;
  if (!a || a.off) return null;
  const near = [addDays(today, -1), today];
  const played = sessions.some((s) => s.status === 'done' && near.includes(s.date) && (s.run || s.kind === 'A'))
    || matches.some((m) => m.date === near[0])
    || trainingDates(near[0], near[0], settings.trainingWeekday, settings.startDate, marks).length > 0;
  const now = currentLight(settings.calf, today);
  const back = comeback(settings.calf, sessions, today);
  const ask = !lightOn(settings.calf, today) && (played || (now !== null && now !== 'green'));
  return { now, back, ask, alert: !!back || now === 'red' || now === 'yellow', due: testDue(settings.calf, a.start, today) };
}

/** In Oggi: come sta il polpaccio dopo corsa, partita o gambe, e cosa evitare se è giallo o rosso. */
export function CalfTodayCard({ data, today }: { data: AppData; today: string }) {
  const c = calfToday(data, today);
  if (!c || (!c.ask && !c.alert)) return null;
  const { now, back, ask } = c;
  return (
    <Card className={now === 'red' || back ? 'border-danger/60' : now === 'yellow' ? 'border-minima/60' : ''}>
      <Link to="/polpaccio" className="flex justify-between items-center gap-2 mb-1">
        <span className="font-bold">🦵 Polpaccio sinistro</span><span className="text-sm text-muted">Apri ›</span>
      </Link>
      {back && <p className="text-sm mb-2">{COMEBACK_TEXT[back]}</p>}
      {!back && now === 'yellow' && <p className="text-sm mb-2">È giallo: niente sprint, salti e aumenti. A calcio solo se dopo un riscaldamento lungo torna a posto.</p>}
      {ask && <><p className="text-sm text-muted mb-2">Come sta oggi?</p><CalfAsk date={today} value={null} /></>}
    </Card>
  );
}
