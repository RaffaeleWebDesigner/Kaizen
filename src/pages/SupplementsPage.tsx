import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Chips, Header, Stepper } from '../components/ui';
import { CreatineRow, PROTEIN_COLOR, ProteinBar, ProteinSheet, DaySuppEditor } from '../components/Supplements';
import { db } from '../db';
import { addDays, dayShort, fmtDateFull, todayISO } from '../lib/dates';
import {
  creatineRecent, creatineStreak, EMPTY_SUPP_DAY, latestWeight, mealsEstimate, powderPlan, PROTEIN_RANGE, proteinPlan, proteinTotal, scoopProtein, setNutritionPrefs,
  useNutritionPrefs, useSuppDays,
} from '../lib/supplements';

const n1 = (n: number) => String(n).replace('.', ',');

export default function SupplementsPage() {
  const today = todayISO();
  const prefs = useNutritionPrefs();
  const days = useSuppDays();
  const measures = useLiveQuery(() => db.measurements.toArray(), []);
  const [sheet, setSheet] = useState(false);
  const [why, setWhy] = useState(false);
  if (!prefs || !days || !measures) return null;
  const day = days.get(today) ?? EMPTY_SUPP_DAY;
  const w = latestWeight(measures);
  const plan = w ? proteinPlan(w.kg, prefs.proteinPerKg) : null;
  const total = proteinTotal(day);
  const powder = plan && w ? powderPlan(plan.target, mealsEstimate(days, today, w.kg, prefs.mealsG), prefs) : null;
  const shakesToday = day.protein.filter((p) => p.shake).length;
  const streak = creatineStreak(days, today, prefs.creatineDaily);
  const last30 = creatineRecent(days, today, prefs.creatineDaily, 30);
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(today, -13 + i));
  const dose = prefs.creatineGramsPerTab ? Math.round(prefs.creatineGramsPerTab * prefs.creatineDaily * 10) / 10 : null;

  return (
    <div className="pb-nav">
      <Header title="Proteine e creatina" back />
      <div className="p-4 space-y-3">
        {/* Proteine */}
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted">Proteine al giorno</div>
          {plan ? (
            <>
              <div className="flex items-end gap-2 mt-1">
                <div className="text-5xl font-black tabular leading-none" style={{ color: PROTEIN_COLOR }}>{plan.target}</div>
                <div className="text-lg font-bold mb-0.5">g</div>
                <div className="text-sm text-muted mb-1 ml-auto text-right">fascia {plan.min}-{plan.max} g<br />{n1(prefs.proteinPerKg)} g × {n1(w!.kg)} kg</div>
              </div>
              <p className="text-xs text-muted mt-2">Peso dell’ultima misura in Corpo ({fmtDateFull(w!.date)}). Quando registri un peso nuovo, il calcolo si aggiorna da solo.</p>
              <div className="mt-4">
                <div className="flex justify-between text-sm mb-1.5"><span className="font-semibold">Oggi <span style={{ color: PROTEIN_COLOR }}>{total} g</span></span><span className="text-muted">{total >= plan.target ? 'fatto ✓' : `mancano ${plan.target - total} g`}</span></div>
                <ProteinBar total={total} min={plan.min} target={plan.target} max={plan.max} />
                <div className="text-[11px] text-muted mt-1">fascia chiara = {plan.min}-{plan.max} g · linea bianca = il tuo obiettivo</div>
              </div>
              <Button variant="primary" className="w-full mt-3" onClick={() => setSheet(true)}>+ Aggiungi proteine</Button>
              <div className="grid grid-cols-2 gap-2 mt-3 text-center">
                <div className="rounded-2xl bg-surface2 p-2"><div className="text-xl font-black tabular">~{plan.perMeal} g</div><div className="text-[11px] text-muted">a pasto, su 4 pasti</div></div>
                <div className="rounded-2xl bg-surface2 p-2"><div className="text-xl font-black tabular">{powder ? `${powder.powderG} g` : '-'}</div><div className="text-[11px] text-muted">di polvere al giorno</div></div>
              </div>
            </>
          ) : (
            <div className="mt-2">
              <p className="text-sm text-muted mb-3">Per calcolarle mi serve il tuo peso: registralo in Corpo e il numero compare qui.</p>
              <Link to="/corpo"><Button variant="primary" className="w-full">Registra il peso</Button></Link>
            </div>
          )}
        </Card>

        {/* Proteine in polvere */}
        {plan && powder && (
          <Card>
            <div className="text-xs uppercase tracking-wide text-muted">Proteine in polvere, oltre ai pasti</div>
            {powder.scoops > 0 ? (
              <>
                <div className="flex items-end gap-2 mt-1">
                  <div className="text-5xl font-black tabular leading-none" style={{ color: PROTEIN_COLOR }}>{powder.powderG}</div>
                  <div className="text-lg font-bold mb-0.5">g di polvere</div>
                </div>
                <div className="text-sm mt-1"><b>{n1(powder.scoops)} {powder.scoops === 1 ? 'misurino' : 'misurini'}</b> al giorno, in <b>{powder.shakes} {powder.shakes === 1 ? 'shake' : 'shake'}</b>{powder.shakes === 2 ? ' (uno dopo l’allenamento o a colazione, uno a merenda)' : ' (meglio dopo l’allenamento o a colazione)'}</div>
                <div className="text-sm text-muted mt-1">Oggi: {shakesToday ? `${shakesToday} shake segnati` : 'nessuno shake segnato'}</div>
              </>
            ) : (
              <div className="text-lg font-bold mt-1">Con i pasti ci arrivi già: la polvere non serve.</div>
            )}
            <div className="rounded-2xl bg-surface2 p-3 mt-3 text-sm space-y-1 tabular">
              <div className="flex justify-between"><span className="text-muted">Obiettivo</span><span>{plan.target} g</span></div>
              <div className="flex justify-between"><span className="text-muted">Dai pasti {powder.mealsSource === 'logged' ? `(media di ${powder.loggedDays} giorni segnati)` : powder.mealsSource === 'guess' ? '(stima, 1,2 g/kg)' : '(scelto da te)'}</span><span>− {powder.meals} g</span></div>
              <div className="flex justify-between border-t border-line pt-1 font-semibold"><span>Da coprire con la polvere</span><span style={{ color: PROTEIN_COLOR }}>{Math.max(0, plan.target - powder.meals)} g</span></div>
              <div className="text-xs text-muted">1 misurino = {prefs.scoopPowderG} g di polvere = {scoopProtein(prefs)} g di proteine ({prefs.powderPct}%)</div>
            </div>
            {powder.capped && <p className="text-xs text-minima mt-2">Ti mancano più proteine di quante convenga prendere in polvere: oltre 3 misurini al giorno meglio aggiungere cibo (carne, pesce, uova, yogurt greco, legumi).</p>}
            {powder.mealsSource === 'guess' && <p className="text-xs text-muted mt-2">Non so ancora quante proteine mangi: per ora uso una stima. Segna i pasti per qualche giorno (almeno 3) e il calcolo userà la tua media vera, oppure scrivi il valore qui sotto.</p>}
            <div className="flex justify-between items-center mt-3">
              <div className="text-sm text-muted">Polvere in un misurino</div>
              <Stepper value={prefs.scoopPowderG} step={1} min={5} suffix="g" onChange={(v) => setNutritionPrefs({ scoopPowderG: Math.max(5, Math.round(v)) })} />
            </div>
            <div className="flex justify-between items-center mt-3">
              <div className="text-sm text-muted">Proteine per 100 g<br /><span className="text-xs">dall’etichetta</span></div>
              <Stepper value={prefs.powderPct} step={1} min={30} suffix="%" onChange={(v) => setNutritionPrefs({ powderPct: Math.max(30, Math.min(95, Math.round(v))) })} />
            </div>
            <div className="flex justify-between items-center mt-3">
              <div className="text-sm text-muted">Proteine dai pasti<br /><span className="text-xs">{prefs.mealsG === null ? 'automatico' : <button className="text-accent" onClick={() => setNutritionPrefs({ mealsG: null })}>torna ad automatico</button>}</span></div>
              <Stepper value={prefs.mealsG ?? powder.meals} step={5} min={0} suffix="g al giorno" onChange={(v) => setNutritionPrefs({ mealsG: Math.round(v) })} />
            </div>
          </Card>
        )}

        <Card>
          <button className="w-full flex justify-between items-center font-semibold min-h-[40px]" onClick={() => setWhy(!why)}>
            Perché {PROTEIN_RANGE.min.toFixed(1).replace('.', ',')}-{PROTEIN_RANGE.max.toFixed(1).replace('.', ',')} g per kg <span className="text-muted">{why ? '−' : '+'}</span>
          </button>
          {why && (
            <div className="text-sm text-muted space-y-2 mt-1">
              <p>Per chi si allena con i pesi e punta alla massa muscolare, gli studi trovano che i benefici crescono fino a circa <b className="text-ink">1,6 g per kg</b> al giorno e poi si appiattiscono; <b className="text-ink">2,2 g per kg</b> è il limite oltre il quale non si vede altro guadagno. È anche la fascia indicata per gli sport di squadra come il calcio.</p>
              <p>Ti metto <b className="text-ink">1,8 g per kg</b>: sopra la soglia utile, con un po’ di margine per i giorni di partita e allenamento, senza esagerare. Contano tutte le proteine del giorno, dal cibo e dagli shake.</p>
              <p>La polvere serve solo a coprire quello che manca dopo i pasti: è comoda, ma non è meglio del cibo. Per questo il calcolo parte dalle proteine che mangi già e si ferma a 3 misurini al giorno.</p>
              <p>Meglio dividerle in 3-4 pasti, circa 0,4 g per kg ciascuno, uno dei quali dopo l’allenamento. Non serve essere precisi al grammo: stare nella fascia è già ottimo.</p>
              <p className="text-xs">Indicazioni generali per una persona sana, non un consiglio medico.</p>
            </div>
          )}
          <div className="mt-3">
            <div className="text-sm text-muted mb-1.5">Il tuo obiettivo (g per kg)</div>
            <Chips options={[1.6, 1.8, 2.0, 2.2].map((v) => ({ value: v, label: n1(v) }))} value={prefs.proteinPerKg} onChange={(v) => setNutritionPrefs({ proteinPerKg: v })} />
          </div>
        </Card>

        {/* Creatina */}
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted">Creatina</div>
          <div className="flex items-center justify-between mt-2">
            <div>
              <div className="text-3xl font-black tabular">{day.creatine.length}<span className="text-muted text-xl">/{prefs.creatineDaily}</span></div>
              <div className="text-xs text-muted">compresse oggi</div>
            </div>
            <CreatineRow date={today} day={day} prefs={prefs} big />
          </div>
          <div className="grid grid-cols-2 gap-2 mt-3 text-center">
            <div className="rounded-2xl bg-surface2 p-2"><div className="text-xl font-black tabular text-accent">{streak}</div><div className="text-[11px] text-muted">giorni di fila</div></div>
            <div className="rounded-2xl bg-surface2 p-2"><div className="text-xl font-black tabular">{last30}/30</div><div className="text-[11px] text-muted">giorni completi nell’ultimo mese</div></div>
          </div>
          <p className="text-sm text-muted mt-3">La creatina funziona per accumulo: i muscoli si “riempiono” in 3-4 settimane prendendola <b className="text-ink">ogni giorno</b>, a qualsiasi ora, anche nei giorni di riposo. Per questo qui conto i giorni di fila: un giorno perso non rovina niente, conta non perderne due.</p>
          <div className="flex justify-between items-center mt-3">
            <div className="text-sm text-muted">Compresse al giorno</div>
            <Stepper value={prefs.creatineDaily} step={1} min={1} onChange={(v) => setNutritionPrefs({ creatineDaily: Math.max(1, Math.min(10, Math.round(v))) })} />
          </div>
          <div className="flex justify-between items-center mt-3">
            <div className="text-sm text-muted">Grammi per compressa<br /><span className="text-xs">dall’etichetta, facoltativo</span></div>
            <Stepper value={prefs.creatineGramsPerTab ?? 0} step={0.1} min={0} suffix={dose ? `${n1(dose)} g al giorno` : 'g'} onChange={(v) => setNutritionPrefs({ creatineGramsPerTab: v > 0 ? v : null })} />
          </div>
          {dose !== null && (dose < 3 || dose > 5) && <p className="text-xs text-minima mt-2">La dose di mantenimento abituale è 3-5 g al giorno: controlla l’etichetta.</p>}
        </Card>

        {/* Ultimi 14 giorni */}
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted mb-2">Ultimi 14 giorni</div>
          <div className="grid grid-cols-7 gap-1">
            {last14.map((d) => {
              const x = days.get(d);
              const c = x?.creatine.length ?? 0;
              const p = x ? proteinTotal(x) : 0;
              return (
                <div key={d} className={`rounded-xl bg-surface2 p-1 text-center ${d === today ? 'ring-1 ring-accent' : ''}`}>
                  <div className="text-[10px] text-muted">{dayShort(d)} {Number(d.slice(8))}</div>
                  <div className={`text-xs font-bold ${c >= prefs.creatineDaily ? 'text-accent' : c ? 'text-minima' : 'text-muted'}`}>{c ? `💊${c}` : '·'}</div>
                  <div className="text-[10px] tabular" style={{ color: plan && p >= plan.min ? PROTEIN_COLOR : '#9a9a9a' }}>{p ? `${p}g` : '·'}</div>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted mt-2">Ti sei dimenticato di segnare un giorno? Aprilo dal Calendario e aggiungilo lì.</p>
        </Card>

        <h2 className="text-xs uppercase tracking-widest text-muted px-1 pt-1">Oggi in dettaglio</h2>
        <DaySuppEditor date={today} />

        <p className="text-xs text-muted text-center px-4">Proteine e creatina non entrano negli obiettivi, nei punti stagione, nell’XP o nel rank.</p>
      </div>
      <ProteinSheet date={today} open={sheet} onClose={() => setSheet(false)} prefs={prefs} />
    </div>
  );
}
