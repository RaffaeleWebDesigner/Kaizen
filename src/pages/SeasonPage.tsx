import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Chips, Confirm, Header, NumInput, toast } from '../components/ui';
import { BossSvg } from '../components/Characters';
import { LevelBadge, useXp } from '../components/Game';
import { useData } from '../lib/useData';
import { addDays, diffDays, fmtDate, mondayOf, todayISO } from '../lib/dates';
import { fmtNum } from '../lib/units';
import { setSetting, type AppSettings } from '../lib/settings';
import { syncDerived } from '../lib/derived';
import {
  BLOCK_KG, BOSSES, BOSS_HOWTO, MEDAL_COLORS, MEDAL_NAMES, POINTS, SEASON_RULES, SEASON_WEEKS, TROPHIES,
  pendingRecovery, recoveryText, seasonHeadline, seasonStartOf, seasonSummary, type SeasonCtx, type SeasonSummary,
} from '../lib/season';

export function useSeason(): { summary: SeasonSummary | null; settings: AppSettings; today: string } | null {
  const data = useData();
  if (!data) return null;
  const today = todayISO();
  const start = seasonStartOf(data.settings);
  if (!start || today < start) return { summary: null, settings: data.settings, today };
  const ctx: SeasonCtx = { sessions: data.sessions, marks: data.marks, exercises: data.exercises, settings: data.settings, matches: data.matches, today };
  return { summary: seasonSummary(ctx, start), settings: data.settings, today };
}

/** "Ritorno lampo" per la scheda Mai due volte in Oggi. */
export function useRecovery(): string | null {
  const data = useData();
  if (!data) return null;
  const today = todayISO();
  const start = seasonStartOf(data.settings);
  if (!start || today < start) return null;
  const p = pendingRecovery({ sessions: data.sessions, marks: data.marks, exercises: data.exercises, settings: data.settings, matches: data.matches, today }, start);
  return p ? recoveryText(p, today) : null;
}

function Bar({ pct, color }: { pct: number; color?: string }) {
  return (
    <div className="h-2 rounded-full bg-surface2 overflow-hidden">
      <div className="h-full rounded-full transition-all bg-accent" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
    </div>
  );
}

function trophyBar(s: SeasonSummary) {
  if (!s.nextTrophy) return 100;
  return ((s.points - s.trophy.min) / (s.nextTrophy.min - s.trophy.min)) * 100;
}

export function SeasonTodayCard() {
  const d = useSeason();
  if (!d) return null;
  const s = d.summary;
  if (!s) {
    return (
      <Link to="/stagione" className="block">
        <Card><div className="font-semibold">🏟️ Gioca la stagione</div><div className="text-sm text-muted">12 settimane come un campionato: missioni da calciatore, medaglie di forza, 5 boss e un trofeo.</div></Card>
      </Link>
    );
  }
  const bossOpen = s.bosses.some((b) => b.status === 'open');
  const nextBoss = s.bosses.find((b) => b.status === 'open') ?? s.bosses.find((b) => b.status === 'future');
  return (
    <Link to="/stagione" className="block" data-testid="season-card">
      <Card className={`flex gap-3 items-center ${bossOpen ? 'border-accent' : ''}`}>
        {nextBoss && <div className="shrink-0 -my-1"><BossSvg n={nextBoss.n} state={nextBoss.status} size={68} /></div>}
        <div className="flex-1 min-w-0">
          <div className="flex justify-between gap-2 items-baseline">
            <div className="text-xs uppercase tracking-wide text-muted">Stagione · {s.over ? 'finita' : `sett. ${Math.min(s.week, SEASON_WEEKS)}/${SEASON_WEEKS}`}</div>
            <div className="font-black text-accent tabular">{s.points} pt</div>
          </div>
          <div className="font-semibold leading-tight mt-1">{seasonHeadline(s)}</div>
          <div className="my-2"><Bar pct={trophyBar(s)} color={s.nextTrophy?.color} /></div>
          <div className="text-xs text-muted">
            {s.trophy.icon} {s.trophy.name}{s.nextTrophy ? ` · ${s.nextTrophy.name} a ${s.nextTrophy.min}` : ''} · missioni {s.missions.filter((m) => m.done).length}/{s.missions.length}
          </div>
        </div>
      </Card>
    </Link>
  );
}

function MedalDot({ tier, size = 22 }: { tier: number; size?: number }) {
  return (
    <span className="inline-flex gap-1" aria-label={tier ? `Medaglia di ${MEDAL_NAMES[tier - 1].toLowerCase()}` : 'Nessuna medaglia'}>
      {[0, 1, 2].map((i) => (
        <span key={i} className="rounded-full grid place-items-center text-[10px] font-black text-black" style={{ width: size, height: size, background: i < tier ? MEDAL_COLORS[i] : '#2a2a2a' }}>
          {i < tier ? MEDAL_NAMES[i][0] : ''}
        </span>
      ))}
    </span>
  );
}

function JumpTest({ settings, today }: { settings: AppSettings; today: string }) {
  const [cm, setCm] = useState<number | null>(null);
  const kind = settings.jumpTestKind;
  const tests = [...settings.jumpTests].sort((a, b) => b.date.localeCompare(a.date));
  const save = async () => {
    if (!cm || cm <= 0) return;
    const others = settings.jumpTests.filter((t) => t.date !== today);
    await setSetting('jumpTests', [...others, { date: today, cm }]);
    if (!kind) await setSetting('jumpTestKind', 'alto');
    setCm(null);
    toast('Test del salto salvato');
    syncDerived();
  };
  return (
    <Card>
      <div className="font-bold">🦘 Test del salto</div>
      <p className="text-sm text-muted mt-1">
        Una volta ogni 2-4 settimane, all’inizio della seduta A dopo il riscaldamento. Fai 3 salti e segna il migliore.
      </p>
      <div className="mt-2">
        <Chips
          options={[{ value: 'alto' as const, label: 'In alto, al muro' }, { value: 'lungo' as const, label: 'In lungo, da fermo' }]}
          value={kind ?? 'alto'}
          onChange={(v) => setSetting('jumpTestKind', v)}
        />
      </div>
      <p className="text-xs text-muted mt-2">
        {(kind ?? 'alto') === 'alto'
          ? 'Di fianco al muro, segna col dito dove arrivi da fermo a braccio teso, poi salta e segna il punto più alto: la differenza in cm.'
          : 'Piedi dietro una linea, salta in avanti a piedi uniti e misura fino al tallone più vicino.'}
        {tests.length > 0 ? ' Usa sempre lo stesso test.' : ''}
      </p>
      <div className="flex gap-2 mt-2">
        <div className="flex-1"><NumInput value={cm} onChange={setCm} placeholder="cm di oggi" /></div>
        <Button variant="primary" onClick={save} disabled={!cm}>Salva</Button>
      </div>
      {tests.length > 0 && (
        <div className="text-sm mt-2 space-y-0.5">
          {tests.slice(0, 5).map((t) => <div key={t.date} className="flex justify-between"><span className="text-muted">{fmtDate(t.date)}</span><b className="tabular">{fmtNum(t.cm)} cm</b></div>)}
        </div>
      )}
    </Card>
  );
}

export default function SeasonPage() {
  const d = useSeason();
  const [restart, setRestart] = useState(false);
  if (!d) return null;
  const { summary: s, settings, today } = d;
  const startNow = async () => {
    await setSetting('season', { start: mondayOf(today) });
    toast('Stagione iniziata: settimana 1');
    syncDerived();
  };

  if (!s) {
    const planned = seasonStartOf(settings);
    return (
      <div className="pb-nav">
        <Header title="Stagione" back="/altro" />
        <div className="p-4 space-y-3">
          <Card className="text-center">
            <div className="text-5xl">🏟️</div>
            <div className="font-black text-xl mt-2">La stagione da 12 settimane</div>
            <p className="text-sm text-muted mt-1">La scheda Forza, muscolo e calcio giocata come un campionato: punti per ogni seduta, 6 missioni da calciatore, medaglie di forza, 5 boss (settimane 4, 6, 8, 10 e 12) e un trofeo finale.</p>
            {planned ? <p className="text-sm mt-2">Parte {fmtDate(planned)}.</p> : <Button big variant="primary" className="w-full mt-3" onClick={startNow}>Inizia da questa settimana</Button>}
          </Card>
          <Card><ul className="text-sm text-muted list-disc pl-4 space-y-1">{SEASON_RULES.map((r) => <li key={r}>{r}</li>)}</ul></Card>
        </div>
      </div>
    );
  }

  const week = Math.min(s.week, SEASON_WEEKS);
  return (
    <div className="pb-nav">
      <Header title="Stagione" back="/altro" />
      <div className="p-4 space-y-3">
        {/* iPad in orizzontale: punti e boss affiancati, poi il percorso delle 12 settimane */}
        <div className="space-y-3 wide:grid wide:grid-cols-2 wide:gap-3 wide:space-y-0">
        <Card className="text-center" >
          <div className="text-xs uppercase tracking-widest text-muted">{s.over ? 'Stagione finita' : `Settimana ${week} di ${SEASON_WEEKS}`} · {fmtDate(s.start)} – {fmtDate(s.end)}</div>
          <div className="text-6xl font-black text-accent tabular leading-none my-2" data-testid="season-points">{s.points}</div>
          <div className="text-sm text-muted">punti stagione</div>
          <div className="flex gap-1 mt-3 wide:hidden">
            {Array.from({ length: SEASON_WEEKS }, (_, i) => {
              const boss = s.bosses.find((b) => b.week === i + 1);
              return (
                <span key={i} className={`h-3 flex-1 rounded ${i + 1 < s.week ? 'bg-accent' : i + 1 === s.week ? 'bg-accent/50' : 'bg-line'} ${boss ? 'ring-2 ring-minima' : ''}`} title={boss ? `Boss: ${boss.name}` : `Settimana ${i + 1}`} />
              );
            })}
          </div>
          <div className="mt-4 text-left">
            <div className="flex justify-between text-sm mb-1">
              <span className="font-semibold" style={{ color: s.trophy.color }}>{s.trophy.icon} {s.trophy.name}</span>
              {s.nextTrophy && <span className="text-muted">{s.nextTrophy.name}: {s.nextTrophy.min}</span>}
            </div>
            <Bar pct={trophyBar(s)} color={s.nextTrophy?.color} />
            <p className="text-xs text-muted mt-2">{s.over ? 'Il trofeo è nel barattolo dei successi.' : 'Il trofeo si assegna alla fine della settimana 12, con i punti che hai in quel momento.'}</p>
          </div>
        </Card>

        {heroBoss(s) && <div className="wide:hidden"><BossHero s={s} today={today} /></div>}
        {heroBoss(s) && <div className="hidden wide:block"><BossHero s={s} today={today} big /></div>}
        </div>
        <SeasonPath s={s} />

        {s.recovery && (
          <Card className="border-minima/60">
            <div className="font-black text-minima">🔁 Ritorno lampo</div>
            <div className="text-sm text-muted">{recoveryText(s.recovery, today)}</div>
          </Card>
        )}

        <div className="space-y-3 wide:grid wide:grid-cols-2 wide:gap-3 wide:space-y-0 wide:items-start">
        <div className="space-y-3">
        <h2 className="font-bold pt-1">Boss</h2>
        <p className="text-sm text-muted -mt-2">{BOSS_HOWTO}</p>
        {s.bosses.map((b) => (
          <Card key={b.n} className={b.status === 'open' ? 'border-accent' : b.status === 'beaten' ? 'border-accent/40' : ''}>
            <div className="flex justify-between items-start gap-2">
              <div className="shrink-0 -ml-1"><BossSvg n={b.n} state={b.status} size={64} /></div>
              <div className="flex-1 min-w-0">
                <div className="text-xs uppercase tracking-wide text-muted">Settimana {b.week} · {fmtDate(b.from)}</div>
                <div className="font-bold">{b.name}</div>
              </div>
              <div className="text-xs font-bold text-right">
                {b.status === 'beaten' ? <span className="text-accent">battuto {fmtDate(b.beatenOn!)}<br />+{POINTS.boss}</span>
                  : b.status === 'open' ? <span className="text-accent">in campo fino a {fmtDate(b.to)}</span>
                  : b.status === 'missed' ? <span className="text-muted">non battuto</span>
                  : <span className="text-muted">+{POINTS.boss}</span>}
              </div>
            </div>
            <p className="text-sm text-muted mt-1">{b.text}</p>
            {b.status !== 'future' && (
              <div className="text-sm mt-2 space-y-0.5">
                {b.lifts.map((l) => (
                  <div key={l.key} className="flex justify-between gap-2">
                    <span>{l.ok ? '✓' : '·'} {l.label}</span>
                    <span className="text-muted tabular">{l.ref ? `${fmtNum(l.ref)} → ` : ''}{l.best ? `${fmtNum(l.best)} kg` : 'da fare'}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))}

        </div>
        <div className="space-y-3">
        <h2 className="font-bold pt-1">Missioni da calciatore</h2>
        {s.missions.map((m) => (
          <Card key={m.key} className={m.done ? 'border-accent/40' : ''}>
            <div className="flex justify-between items-start gap-2">
              <div className="font-bold">{m.icon} {m.title}</div>
              <div className={`text-xs font-bold ${m.done ? 'text-accent' : 'text-muted'}`}>{m.done ? `✅ ${fmtDate(m.doneOn!)}` : `+${POINTS.mission}`}</div>
            </div>
            <p className="text-sm text-muted mt-1">{m.text}</p>
            <div className="mt-2"><Bar pct={(m.current / m.target) * 100} /></div>
            <div className="text-xs text-muted mt-1">{m.progressText}</div>
          </Card>
        ))}

        </div>
        </div>
        <div className="space-y-3 wide:grid wide:grid-cols-2 wide:gap-3 wide:space-y-0 wide:items-start">
        <div className="space-y-3">
        <h2 className="font-bold pt-1">Medaglie di forza</h2>
        <p className="text-sm text-muted -mt-2">Ogni {fmtNum(BLOCK_KG, 2)} kg di massimale stimato in più (un blocco da 15 lb) rispetto all’inizio della stagione: bronzo, argento, oro. Stimato dalle serie normali, mai con un test di massimale.</p>
        {s.medals.map((m) => (
          <Card key={m.key}>
            <div className="flex justify-between items-center gap-2">
              <div className="font-bold">{m.label}</div>
              <MedalDot tier={m.tier} />
            </div>
            {m.baseline !== null && (
              <>
                <div className="text-sm text-muted mt-1">Partenza {fmtNum(m.baseline)} kg · ora {fmtNum(m.current ?? m.baseline)} kg stimati</div>
                <div className="mt-2"><Bar pct={(((m.current ?? m.baseline) - m.baseline) / (3 * BLOCK_KG)) * 100} color={m.tier ? MEDAL_COLORS[m.tier - 1] : undefined} /></div>
              </>
            )}
            {m.next && <div className="text-xs text-muted mt-1">{m.next}</div>}
          </Card>
        ))}

        </div>
        <div className="space-y-3">
        <h2 className="font-bold pt-1">Mai due volte</h2>
        <Card>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div><div className="text-2xl font-black tabular">{s.misses.length}</div><div className="text-xs text-muted">giorni saltati</div></div>
            <div><div className="text-2xl font-black tabular text-accent">{s.misses.filter((m) => m.recoveredOn).length}</div><div className="text-xs text-muted">ritorni lampo</div></div>
            <div><div className="text-2xl font-black tabular text-danger">{s.misses.filter((m) => m.double).length}</div><div className="text-xs text-muted">due di fila</div></div>
          </div>
          <p className="text-sm text-muted mt-2">Se salti, la seduta dopo entro 48 ore vale +{POINTS.recovery} punti, anche se è la minima. Se c’è la partita entro 48 ore, scegli la minima o la B.</p>
        </Card>

        <JumpTest settings={settings} today={today} />

        <h2 className="font-bold pt-1">Come si fanno i punti</h2>
        <Card>
          <ul className="text-sm text-muted list-disc pl-4 space-y-1">{SEASON_RULES.map((r) => <li key={r}>{r}</li>)}</ul>
          <div className="text-sm mt-3 space-y-0.5">
            {s.breakdown.map((b) => <div key={b.label} className="flex justify-between"><span className="text-muted">{b.label}</span><b className="tabular">{b.points}</b></div>)}
          </div>
          <div className="text-xs text-muted mt-3">{TROPHIES.map((t) => `${t.icon} ${t.name} ${t.min ? `da ${t.min}` : ''}`).join(' · ')}</div>
        </Card>
        </div>
        </div>

        {s.over && <Button big variant="primary" className="w-full" onClick={() => setRestart(true)}>Inizia una nuova stagione</Button>}
        {!s.over && settings.season === null && (
          <p className="text-xs text-muted text-center">La stagione è partita con la settimana in cui hai attivato la scheda ({fmtDate(s.start)}).</p>
        )}
      </div>
      <Confirm
        open={restart}
        title="Nuova stagione"
        text={`Riparte da settimana 1 lunedì ${fmtDate(addDays(mondayOf(today), today === mondayOf(today) ? 0 : 7))}. Sedute, trofei e successi restano dove sono.`}
        confirmLabel="Inizia"
        onConfirm={async () => { await setSetting('season', { start: today === mondayOf(today) ? today : addDays(mondayOf(today), 7) }); setRestart(false); syncDerived(); }}
        onClose={() => setRestart(false)}
      />
    </div>
  );
}

const heroBoss = (s: SeasonSummary) => s.bosses.find((x) => x.status === 'open') ?? s.bosses.find((x) => x.status === 'future');

/** Solo iPad in orizzontale: le 12 settimane come un percorso, con i boss al loro posto. */
function SeasonPath({ s }: { s: SeasonSummary }) {
  return (
    <Card className="hidden wide:block">
      <h2 className="font-bold mb-3">Il percorso</h2>
      <div className="relative">
        <div className="absolute left-[4%] right-[4%] top-[84px] h-1.5 rounded-full bg-line" />
        <div className="absolute left-[4%] top-[84px] h-1.5 rounded-full bg-accent" style={{ width: `${Math.max(0, Math.min(1, (s.week - 1) / (SEASON_WEEKS - 1))) * 92}%` }} />
        <div className="relative grid grid-cols-12">
          {Array.from({ length: SEASON_WEEKS }, (_, i) => {
            const w = i + 1;
            const boss = s.bosses.find((b) => b.week === w);
            const past = w < s.week, cur = w === s.week;
            return (
              <div key={w} className="flex flex-col items-center">
                <div className="h-[64px] flex items-end">{boss && <BossSvg n={boss.n} state={boss.status} size={60} />}</div>
                <div className={`mt-2 w-9 h-9 rounded-full grid place-items-center text-sm font-black tabular border-2 ${cur ? 'bg-accent text-black border-accent kz-pulse' : past ? 'bg-accent/80 text-black border-accent/80' : boss ? 'bg-surface border-minima text-minima' : 'bg-surface border-line text-muted'}`}>{w}</div>
                <div className={`text-[11px] mt-1 text-center leading-tight ${boss ? 'font-semibold' : 'text-muted'}`}>
                  {boss ? boss.name.replace(/^Il /, '') : cur ? 'adesso' : ''}
                  {boss?.status === 'beaten' && <span className="block text-accent">battuto</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

/** Bacheca: il prossimo avversario in grande, tu contro lui. */
function BossHero({ s, today, big }: { s: SeasonSummary; today: string; big?: boolean }) {
  const xp = useXp();
  const b = heroBoss(s);
  if (!b) return null;
  const need = BOSSES.find((x) => x.n === b.n)?.need ?? 2;
  const hits = b.lifts.filter((l) => l.ok).length;
  const hp = Math.max(0, 1 - hits / need);
  const weeks = Math.max(0, Math.ceil(diffDays(b.from, today) / 7));
  return (
    <div className={`rounded-3xl p-4 border overflow-hidden relative ${big ? 'h-full flex flex-col justify-between' : ''} ${b.status === 'open' ? 'border-accent bg-gradient-to-b from-[#2a0f0f] to-surface' : 'border-line bg-gradient-to-b from-[#1b1530] to-surface'}`}>
      <div className="text-center text-[11px] uppercase tracking-[0.25em] font-bold text-minima">{b.status === 'open' ? 'Boss in campo' : `Prossimo boss · tra ${weeks} ${weeks === 1 ? 'settimana' : 'settimane'}`}</div>
      <div className="flex items-end justify-between mt-2">
        <div className="text-center w-24">
          {xp && <div className="flex justify-center"><LevelBadge level={xp.level} pct={xp.into / xp.need} size={big ? 88 : 64} /></div>}
          <div className="text-xs font-bold mt-1">Tu</div>
          <div className="text-[10px] text-muted truncate">{xp?.title}</div>
        </div>
        <div className={`font-black italic text-minima mb-8 kz-pulse rounded-full px-2 ${big ? 'text-5xl' : 'text-3xl'}`}>VS</div>
        <div className={`text-center ${big ? 'w-52' : 'w-28'}`}>
          <div className="flex justify-center"><BossSvg n={b.n} state={b.status} size={big ? 190 : 110} /></div>
          <div className="text-xs font-bold">{b.name}</div>
        </div>
      </div>
      <div className="mt-3">
        <div className="flex justify-between text-[11px] mb-1"><span className="font-bold text-danger">VITA DEL BOSS</span><span className="text-muted">{hits}/{need} esercizi battuti</span></div>
        <div className="h-3 rounded-full bg-black/60 border border-line overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-danger to-minima transition-all duration-700" style={{ width: `${hp * 100}%` }} />
        </div>
        <p className="text-xs text-muted mt-2">{b.text} Settimana {b.week}, dal {fmtDate(b.from)}.</p>
      </div>
    </div>
  );
}
