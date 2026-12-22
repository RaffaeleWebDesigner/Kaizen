import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Confirm, Header, toast } from '../components/ui';
import { db, GROUP_LABEL } from '../db';
import { IconChevron } from '../components/icons';
import { PlanCard } from '../components/PlanCard';
import { athleticSoon } from '../lib/athleticPlan';
import { AthleticPlanCard } from '../components/AthleticCard';
import { todayISO } from '../lib/dates';
import { useData } from '../lib/useData';
import { PLAN, PLAN_ID, PLAN_NAME, applyPlan, guideEntry, restorePlan } from '../lib/hypertrophyPlan';

const ORDER = ['A', 'B', 'C', 'MIN'];

export default function TemplatesPage() {
  const data = useData();
  const plan = useLiveQuery(async () => ({
    applied: (await db.settings.get('planApplied'))?.value as { id: string; at: number } | undefined,
    backup: !!(await db.settings.get('planBackup')),
  }), []);
  const [ask, setAsk] = useState<'apply' | 'restore' | null>(null);
  if (!data) return null;
  const applied = plan?.applied?.id === PLAN_ID;
  const athleticApplied = !!data.settings.athletic?.applied; // con il piano nuovo attivo la scheda calcio non si tocca da qui
  const templates = [...data.templates].sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code));
  const catalog = data.exercises.filter((e) => !e.archived).sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
  return (
    <div className="pb-nav">
      <Header title="Modelli di seduta" back="/altro" />
      <div className="p-4 space-y-3">
        <PlanCard data={data} today={todayISO()} />
        {athleticSoon(data.settings, todayISO()) && <p className="text-sm text-muted px-1">Qui modifichi le sedute. Fino al cambio di scheda l’app toglie da sola i salti e aggiunge il polpaccio: gli esercizi veri del giorno li vedi in Settimana.</p>}
        <Confirm open={ask === 'apply'} title="Usare la nuova scheda?" confirmLabel="Usa la scheda"
          text="I modelli A, B e C diventano quelli della scheda. Le sedute già fatte e i progressi restano tutti. I modelli di adesso vengono salvati e puoi rimetterli quando vuoi."
          onClose={() => setAsk(null)} onConfirm={async () => { await applyPlan(); toast('Nuova scheda attiva'); }} />
        <Confirm open={ask === 'restore'} title="Rimettere la scheda di prima?" confirmLabel="Rimetti"
          text="I modelli A, B e C tornano com’erano prima della nuova scheda. Le sedute fatte non cambiano."
          onClose={() => setAsk(null)} onConfirm={async () => { if (await restorePlan()) toast('Scheda di prima ripristinata'); }} />
        {templates.map((t) => (
          <Link key={t.id} to={`/modelli/${t.code}`} className="block">
            <Card>
              <div className="flex justify-between items-center mb-2">
                <h2 className="font-bold text-lg">{t.name}</h2>
                <span className="text-accent text-sm shrink-0 whitespace-nowrap">Modifica ›</span>
              </div>
              {!t.rows.length && <p className="text-sm text-muted">Corsa con sprint e ripetute: i tempi li dà l’app, settimana per settimana.</p>}
              <ul className="text-sm text-muted space-y-0.5">
                {t.rows.map((r, i) => {
                  const ex = data.exById.get(r.exerciseId);
                  return (
                    <li key={i}>
                      {ex?.name ?? '—'} · {r.sets}×{r.repMin}-{r.repMax}{ex?.type === 'time' ? '"' : ''}
                    </li>
                  );
                })}
              </ul>
            </Card>
          </Link>
        ))}

        <details className="group">
          <summary className="list-none cursor-pointer flex items-center justify-between px-4 min-h-[52px] rounded-2xl bg-surface2 border border-line font-semibold">
            Cambia scheda o rimetti quella di prima <IconChevron size={18} className="text-muted transition-transform group-open:rotate-90" />
          </summary>
          <div className="space-y-3 mt-3">
        <AthleticPlanCard data={data} today={todayISO()} />
        {!athleticApplied && (
        <Card className={applied ? 'border-accent/40' : ''}>
          <h2 className="font-bold text-lg">{PLAN_NAME}</h2>
          <p className="text-sm text-muted mb-2">
            Tre sedute fisse per 12 settimane, costruite attorno al calcio (allenamento il mercoledì, partita il venerdì):
            A lunedì con le gambe pesanti, B martedì solo parte alta, C domenica potenza e parte alta. Versione 3, basata sugli studi: più serie per schiena, spalle e bicipiti, panca con i manubri, fasce di ripetizioni più larghe. La seduta minima resta com’è.
          </p>
          {!applied && (
            <ul className="text-sm space-y-1 mb-3">
              {PLAN.map((p) => (
                <li key={p.code}><span className="font-semibold">{p.code}</span> ({p.focus.split(':')[0]}) · {p.rows.map(([k]) => guideEntry(k).name).join(', ')}</li>
              ))}
            </ul>
          )}
          {applied ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-accent font-semibold">Scheda attiva dal {new Date(plan!.applied!.at).toLocaleDateString('it-IT')}</span>
              {plan?.backup && <Button variant="ghost" className="text-sm" onClick={() => setAsk('restore')}>Rimetti la scheda di prima</Button>}
            </div>
          ) : (
            <Button variant="primary" className="w-full" onClick={() => setAsk('apply')}>Usa questa scheda</Button>
          )}
        </Card>
        )}
          </div>
        </details>

        <div className="flex items-center justify-between pt-4">
          <h2 className="font-bold text-lg">Catalogo esercizi</h2>
          <Link to="/esercizi/nuovo" className="text-accent min-h-[44px] grid place-items-center px-2">+ Nuovo</Link>
        </div>
        <p className="text-sm text-muted -mt-2">Solo esercizi fattibili con la tua attrezzatura: multifunzione con lat machine, panca piana e reclinabile, bilancieri dritti ed EZ, dischi fino a 100 kg, sbarra, parallele, manubri regolabili.</p>
        <Card className="p-0 divide-y divide-line">
          {catalog.map((e) => (
            <Link key={e.id} to={`/esercizi/${e.id}`} className="flex justify-between items-center px-4 min-h-[52px]">
              <span>{e.name}</span>
              <span className="text-xs text-muted">{GROUP_LABEL[e.group]} · {e.type === 'time' ? 'tempo' : e.unit}</span>
            </Link>
          ))}
        </Card>
      </div>
    </div>
  );
}
