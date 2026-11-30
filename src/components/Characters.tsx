import { useEffect, useState } from 'react';

/**
 * Personaggi disegnati a mano in SVG, originali (nessun ritratto di persone reali).
 * Animazioni solo CSS, spente con "riduci movimento".
 */

// ---------- Il Sergente: coach duro che ti sfida ----------

export type CoachMood = 'sfida' | 'fiero' | 'serio';

export function CoachSvg({ mood = 'sfida', size = 96 }: { mood?: CoachMood; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className="kz-breathe overflow-visible" aria-hidden>
      {/* ombra */}
      <ellipse cx="60" cy="114" rx="34" ry="5" fill="#000" opacity="0.45" />
      {/* spalle e canotta */}
      <path d="M18 116c2-26 18-38 42-38s40 12 42 38z" fill="#2b2b2b" />
      <path d="M38 82c4 10 12 16 22 16s18-6 22-16" stroke="#c6ff00" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M26 116c1-14 6-24 14-30M94 116c-1-14-6-24-14-30" stroke="#7a5a43" strokeWidth="12" strokeLinecap="round" fill="none" />
      {/* collo */}
      <rect x="49" y="64" width="22" height="18" rx="6" fill="#8a6247" />
      {/* testa rasata */}
      <ellipse cx="60" cy="46" rx="27" ry="30" fill="#9b6e50" />
      <ellipse cx="51" cy="26" rx="10" ry="5" fill="#b88968" opacity="0.6" />
      {/* orecchie */}
      <ellipse cx="33" cy="48" rx="5" ry="8" fill="#8a6247" />
      <ellipse cx="87" cy="48" rx="5" ry="8" fill="#8a6247" />
      {/* fascia */}
      <path d="M33 34c16-6 38-6 54 0v8c-16-6-38-6-54 0z" fill="#c6ff00" />
      {/* sopracciglia */}
      {mood === 'fiero' ? (
        <g stroke="#2a1a10" strokeWidth="4" strokeLinecap="round"><path d="M42 47l10-2M68 45l10 2" /></g>
      ) : (
        <g stroke="#2a1a10" strokeWidth="4.5" strokeLinecap="round"><path d="M41 44l12 5M79 44l-12 5" /></g>
      )}
      {/* occhi */}
      <g className="kz-blink" style={{ transformOrigin: '60px 54px' }}>
        <ellipse cx="49" cy="54" rx="3.6" ry="3.2" fill="#111" />
        <ellipse cx="71" cy="54" rx="3.6" ry="3.2" fill="#111" />
        <circle cx="50" cy="53" r="1" fill="#fff" />
        <circle cx="72" cy="53" r="1" fill="#fff" />
      </g>
      {/* naso */}
      <path d="M60 56v8h-4" stroke="#6e4a33" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {/* barba corta */}
      <path d="M38 58c2 16 10 24 22 24s20-8 22-24c-4 6-10 9-22 9s-18-3-22-9z" fill="#2a1a10" opacity="0.85" />
      {/* bocca */}
      {mood === 'fiero' ? (
        <path d="M51 70c5 5 13 5 18 0" stroke="#f4f4f4" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : mood === 'serio' ? (
        <path d="M52 71h16" stroke="#f4f4f4" strokeWidth="3" strokeLinecap="round" />
      ) : (
        <path d="M51 73c5-4 13-4 18 0" stroke="#f4f4f4" strokeWidth="3" fill="none" strokeLinecap="round" />
      )}
      {/* fischietto */}
      <path d="M60 82v10" stroke="#ddd" strokeWidth="1.5" />
      <rect x="55" y="91" width="12" height="6" rx="3" fill="#ffb020" />
    </svg>
  );
}

const LINES: Record<string, string[]> = {
  palestra: [
    'Oggi si va. Non devi averne voglia: devi solo iniziare.',
    'La testa ti dirà che sei stanco. Lei mente sempre per prima.',
    'Il divano non ti ha mai regalato niente. Scarpe ai piedi.',
    'Nessuno verrà a farlo al posto tuo. Muoviti.',
  ],
  minima: [
    'Hai saltato? Succede. Due volte no. Dieci minuti, ora.',
    'Non serve un eroe oggi. Serve uno che si presenta.',
    'Scarpe, prima serie, poi decidi. Ma intanto vai.',
  ],
  fatto: [
    'Fatto. Questo è il callo che si forma: una seduta alla volta.',
    'Bel lavoro. Domani recuperi, non ti rilassi.',
    'Questa nessuno te la toglie. Mettila nel barattolo.',
  ],
  riposo: [
    'Oggi si recupera. Dormi bene, mangia bene: anche questo è allenamento.',
    'Riposo non vuol dire mollare. Domani si torna sotto.',
    'Ti stai rinforzando adesso, mentre recuperi. Non sprecarlo.',
  ],
  boss: [
    'Il boss è aperto. Ultima serie: tutto quello che hai, con 2 in riserva.',
    'Questa settimana non si scherza. Il boss ti aspetta.',
  ],
};

export type CoachContext = keyof typeof LINES;

/** Coach in Oggi: respira, sbatte gli occhi, parla. Toccalo per un'altra frase. */
export function CoachCard({ ctx, onGo, goLabel }: { ctx: CoachContext; onGo?: () => void; goLabel?: string }) {
  const lines = LINES[ctx];
  const [i, setI] = useState(() => new Date().getDate() % lines.length);
  const [poke, setPoke] = useState(0);
  useEffect(() => setI(new Date().getDate() % lines.length), [ctx]);
  const mood: CoachMood = ctx === 'fatto' ? 'fiero' : ctx === 'riposo' ? 'serio' : 'sfida';
  return (
    <div className="flex items-end gap-2">
      <button key={poke} aria-label="Il Sergente: tocca per un'altra frase" className={`shrink-0 -mb-1 ${poke ? 'kz-shake' : ''}`}
        onClick={() => { setI((i + 1) % lines.length); setPoke(poke + 1); }}>
        <CoachSvg mood={mood} size={92} />
      </button>
      <div className="flex-1 min-w-0 relative bg-surface2 border border-line rounded-2xl rounded-bl-sm p-3 mb-3 kz-rise" key={`${ctx}${i}`}>
        <div className="text-[10px] uppercase tracking-widest text-minima font-bold">Il Sergente</div>
        <p className="text-sm font-semibold leading-snug">{lines[i]}</p>
        {onGo && (
          <button className="mt-2 text-xs font-bold text-accent active:scale-95" onClick={onGo}>{goLabel ?? 'Accetto la sfida ›'}</button>
        )}
      </div>
    </div>
  );
}

// ---------- I boss della stagione ----------
// Ogni boss ha la sua mossa: il Mediano tira pugni, il Terzino corre, il Difensore ti guarda sicuro,
// il Bomber palleggia e tira, il Capitano alza la coppa. Da K.O. stanno fermi.

const BOSS_LOOK = [
  { body: '#d4572e', dark: '#8f3518', num: '4', move: 'pugni' }, // Mediano
  { body: '#1fa774', dark: '#11694a', num: '3', move: 'corsa' }, // Terzino
  { body: '#3f6fd8', dark: '#22428f', num: '5', move: 'sguardo' }, // Difensore centrale
  { body: '#e0353f', dark: '#8e1820', num: '9', move: 'tiro' }, // Bomber
  { body: '#7b3fc4', dark: '#4b2183', num: '10', move: 'coppa' }, // Capitano
] as const;

type Move = (typeof BOSS_LOOK)[number]['move'];

/** transform-origin relativo al gruppo stesso (serve sugli elementi SVG). */
const o = (origin: string): React.CSSProperties => ({ transformBox: 'fill-box', transformOrigin: origin });

function Ball({ cx, cy, r = 10 }: { cx: number; cy: number; r?: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#f4f4f4" stroke="#111" strokeWidth="1.5" />
      <path d={`m${cx} ${cy - r * 0.65} ${r * 0.5} ${r * 0.36}-${r * 0.2} ${r * 0.6}h-${r * 0.6}l-${r * 0.2}-${r * 0.6}z`} fill="#111" />
    </g>
  );
}

function Cup({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-14 -16h28v6a14 14 0 0 1-28 0z" fill="#ffd23f" stroke="#b8860b" strokeWidth="1.5" />
      <path d="M-14 -12c-8 0-8 10 0 10M14 -12c8 0 8 10 0 10" stroke="#ffd23f" strokeWidth="3" fill="none" />
      <rect x="-3" y="2" width="6" height="8" fill="#ffd23f" />
      <rect x="-9" y="9" width="18" height="5" rx="1.5" fill="#b8860b" />
      <path d="M-6 -12v6" stroke="#fff6c2" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />
    </g>
  );
}

function Arms({ move, look, ko }: { move: Move; look: (typeof BOSS_LOOK)[number]; ko: boolean }) {
  const arm = (d: string) => <path d={d} stroke={look.dark} strokeWidth="13" strokeLinecap="round" fill="none" />;
  const fist = (cx: number, cy: number, r = 9) => <circle cx={cx} cy={cy} r={r} fill={look.dark} stroke="#000" strokeOpacity="0.35" strokeWidth="2" />;
  if (ko || move === 'tiro') {
    // braccia larghe per l'equilibrio (Bomber) o a terra (K.O.)
    return (
      <>
        <g className={!ko ? 'kzb-balance-l' : ''} style={o('100% 0%')}>{arm('M24 70c-14 0-22 8-22 18')}{fist(2, 92)}</g>
        <g className={!ko ? 'kzb-balance-r' : ''} style={o('0% 0%')}>{arm('M116 70c14 0 22 8 22 18')}{fist(138, 92)}</g>
      </>
    );
  }
  if (move === 'pugni') {
    return (
      <>
        <g className="kzb-jab-l" style={o('50% 50%')}>{arm('M26 70c0 12 10 18 24 18')}{fist(52, 88, 11)}</g>
        <g className="kzb-jab-r" style={o('50% 50%')}>{arm('M114 70c0 12-10 18-24 18')}{fist(88, 88, 11)}</g>
        <g className="kzb-pow-l" style={o('50% 50%')}><path d="m52 64 4 8 9-3-6 8 8 6-10 0-2 9-5-8-8 4 3-9-8-5 10-1z" fill="#ffd23f" /></g>
        <g className="kzb-pow-r" style={o('50% 50%')}><path d="m88 64 4 8 9-3-6 8 8 6-10 0-2 9-5-8-8 4 3-9-8-5 10-1z" fill="#ffd23f" /></g>
      </>
    );
  }
  if (move === 'corsa') {
    return (
      <>
        <g className="kzb-pump-l" style={o('90% 10%')}>{arm('M24 70c-10 6-14 14-10 24')}{fist(14, 96)}</g>
        <g className="kzb-pump-r" style={o('10% 10%')}>{arm('M116 70c10 6 14 14 10 24')}{fist(126, 96)}</g>
      </>
    );
  }
  if (move === 'sguardo') {
    // braccia conserte
    return (
      <g className="kzb-chest" style={o('50% 50%')}>
        {arm('M26 72c4 14 22 18 60 12')}
        {arm('M114 72c-4 14-22 18-60 12')}
        {fist(88, 84, 8)}{fist(52, 84, 8)}
      </g>
    );
  }
  // coppa: braccia che sollevano il trofeo sopra la testa
  return (
    <g className="kzb-lift" style={o('50% 100%')}>
      {arm('M26 70c-6-10-2-26 26-36')}
      {arm('M114 70c6-10 2-26-26-36')}
      <Cup x={70} y={20} />
      {fist(52, 34, 8)}{fist(88, 34, 8)}
      <g className="kzb-sparkle"><path d="M44 8l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM98 4l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="#fff6c2" /></g>
    </g>
  );
}

function Face({ move, ko }: { move: Move; ko: boolean }) {
  if (ko) {
    return (
      <g stroke="#111" strokeWidth="4" strokeLinecap="round">
        <path d="M44 48l12 12M56 48 44 60M84 48l12 12M96 48 84 60" />
        <path d="M56 70c8 6 20 6 28 0" fill="none" />
      </g>
    );
  }
  if (move === 'sguardo') {
    // sguardo sicuro: palpebre a metà, occhi che scrutano, sopracciglio che si alza, mezzo sorriso
    return (
      <>
        <g stroke="#111" strokeWidth="5" strokeLinecap="round">
          <path d="M41 44l17 3" />
          <path className="kzb-brow" style={o('0% 50%')} d="M82 47l17-3" />
        </g>
        <circle cx="52" cy="56" r="7" fill="#fff" /><circle cx="88" cy="56" r="7" fill="#fff" />
        <g className="kzb-scan"><circle cx="52" cy="58" r="3.5" fill="#111" /><circle cx="88" cy="58" r="3.5" fill="#111" /></g>
        <path d="M45 50h14v5H45zM81 50h14v5H81z" fill="#22428f" />
        <path d="M58 74c8 3 16 2 24-4" stroke="#111" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path className="kzb-glint" style={o('50% 50%')} d="M100 46l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff" />
      </>
    );
  }
  const mouth = move === 'coppa'
    ? <path d="M54 70c6 10 26 10 32 0z" fill="#111" />
    : <><path d="M54 72h32l-4 6h-24z" fill="#111" /><path d="M58 72l3 4 3-4 3 4 3-4 3 4 3-4 3 4" stroke="#fff" strokeWidth="1.5" fill="none" /></>;
  return (
    <>
      <g stroke="#111" strokeWidth="5" strokeLinecap="round">
        {move === 'coppa' ? <path d="M40 44l16-4M100 44l-16-4" /> : <path d="M40 42l18 8M100 42l-18 8" />}
      </g>
      <g className="kz-blink" style={{ transformOrigin: '70px 56px' }}>
        <circle cx="52" cy="56" r="7" fill="#fff" /><circle cx="88" cy="56" r="7" fill="#fff" />
        <circle cx={move === 'corsa' ? 56 : 54} cy="57" r="3.5" fill="#111" /><circle cx={move === 'corsa' ? 90 : 86} cy="57" r="3.5" fill="#111" />
      </g>
      {mouth}
    </>
  );
}

export function BossSvg({ n, state = 'future', size = 120 }: { n: number; state?: 'future' | 'open' | 'beaten' | 'missed'; size?: number }) {
  const look = BOSS_LOOK[(n - 1) % BOSS_LOOK.length];
  const move = look.move;
  const ko = state === 'beaten';
  const dim = state === 'missed';
  const still = ko || dim;
  const bodyAnim = still ? '' : move === 'corsa' ? 'kzb-run' : move === 'pugni' ? 'kzb-sway' : move === 'coppa' ? 'kzb-hop' : 'kz-breathe';
  return (
    <svg width={size} height={size} viewBox="0 0 140 140" className={`overflow-visible ${still ? 'kzb-still' : ''} ${state === 'open' ? 'kzb-open' : ''}`}
      style={{ filter: dim ? 'grayscale(0.7) brightness(0.7)' : ko ? 'grayscale(1) brightness(0.6)' : undefined }} aria-hidden>
      <ellipse cx="70" cy="134" rx="44" ry="6" fill="#000" opacity="0.5" className={move === 'corsa' && !still ? 'kzb-shadow' : ''} style={o('50% 50%')} />
      {move === 'corsa' && !still && (
        <>
          <g stroke={look.body} strokeWidth="4" strokeLinecap="round" opacity="0.6" className="kzb-lines"><path d="M-14 56h22M-20 74h24M-12 92h18" /></g>
          <g className="kzb-dust" style={o('50% 50%')}><circle cx="30" cy="130" r="5" fill="#9a9a9a" opacity="0.5" /><circle cx="20" cy="126" r="3.5" fill="#9a9a9a" opacity="0.4" /></g>
        </>
      )}
      <g className={bodyAnim} style={o('50% 100%')}>
        {/* gambe */}
        <g className={move === 'corsa' && !still ? 'kzb-leg-a' : ''} style={o('50% 0%')}>
          <rect x="44" y="104" width="18" height="28" rx="7" fill={look.dark} />
          {move === 'pugni' && <rect x="46" y="112" width="14" height="14" rx="3" fill="#f4f4f4" />}
        </g>
        <g className={move === 'corsa' && !still ? 'kzb-leg-b' : move === 'tiro' && !still ? 'kzb-kick' : ''} style={o('50% 0%')}>
          <rect x="78" y="104" width="18" height="28" rx="7" fill={look.dark} />
          {move === 'pugni' && <rect x="80" y="112" width="14" height="14" rx="3" fill="#f4f4f4" />}
        </g>
        {/* corpo */}
        <g className={move === 'sguardo' && !still ? 'kzb-nod' : ''} style={o('50% 100%')}>
          <path d="M22 70c0-30 20-50 48-50s48 20 48 50v20c0 14-10 22-24 22H46c-14 0-24-8-24-22z" fill={look.body} />
          <path d="M30 78h80v14c0 10-8 16-18 16H48c-10 0-18-6-18-16z" fill="#111" opacity="0.85" />
          <text x="70" y="102" textAnchor="middle" fontSize="20" fontWeight="900" fill={look.body} fontFamily="system-ui, sans-serif">{look.num}</text>
          {move === 'sguardo' && <path d="M30 40h80" stroke={look.dark} strokeWidth="6" strokeLinecap="round" opacity="0.6" />}
          {move === 'corsa' && <path d="M30 44c10-14 26-20 40-20" stroke={look.dark} strokeWidth="5" fill="none" strokeLinecap="round" />}
          {move === 'tiro' && <path d="M44 26l6-16 8 12 6-18 6 18 8-12 6 16z" fill={look.dark} />}
          {move === 'coppa' && <path d="M46 26l8 10 8-14 8 14 8-14 8 14 8-10v-6H46z" fill="#ffd23f" />}
          {move === 'coppa' && <rect x="112" y="76" width="18" height="8" rx="2" fill="#ffd23f" transform="rotate(20 121 80)" />}
          <Face move={move} ko={ko} />
        </g>
        <Arms move={move} look={look} ko={ko} />
      </g>
      {move === 'tiro' && (
        <g className={still ? '' : 'kzb-ball'}><Ball cx={104} cy={122} r={12} /></g>
      )}
      {ko && <text x="70" y="12" textAnchor="middle" fontSize="16" fontWeight="900" fill="#c6ff00" fontFamily="system-ui, sans-serif">K.O.</text>}
    </svg>
  );
}
