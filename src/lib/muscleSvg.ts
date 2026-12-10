import { BACK, FRONT, SILHOUETTE, type MuscleId, type Part } from './muscleAtlas';

/**
 * Disegna la figura (fronte o retro) come stringa SVG: corpo grigio chiaro con le fibre,
 * muscoli principali rosso-arancio e secondari arancio chiaro, come le tavole anatomiche da palestra.
 */
const MIRROR = 'matrix(-1 0 0 1 200 0)';

const ANGLES = Array.from({ length: 36 }, (_, i) => i * 5 - 85);

function defs(uid: string): string {
  const grad = (id: string, a: string, b: string, c: string) =>
    `<radialGradient id="${uid}${id}" cx="42%" cy="38%" r="72%"><stop offset="0" stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
  const fib = ANGLES.map((a) =>
    `<pattern id="${uid}f${a}" width="1.7" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(${a - 90})"><line x1=".4" y1="0" x2=".4" y2="6" stroke="#000" stroke-opacity=".13" stroke-width=".42"/></pattern>`,
  ).join('');
  return `<defs>${grad('n', '#fbfbfc', '#e4e5e8', '#b9bbc1')}${grad('p', '#ff8a62', '#e2502e', '#a52a17')}${grad('s', '#ffe1d3', '#f8b597', '#e48e69')}${grad('b', '#f0f1f3', '#dcdde1', '#c3c5cb')}${fib}</defs>`;
}

function nearestAngle(a: number): number {
  return ANGLES.reduce((best, x) => (Math.abs(x - a) < Math.abs(best - a) ? x : best), ANGLES[0]);
}

function parts(list: Part[], uid: string, pri: Set<MuscleId>, sec: Set<MuscleId>): string {
  return list.map((p) => {
    const kind = p.id && pri.has(p.id) ? 'p' : p.id && sec.has(p.id) ? 's' : 'n';
    const stroke = kind === 'p' ? '#7d1d0f' : kind === 's' ? '#b8603f' : '#7f828a';
    const fill = p.id ? `url(#${uid}${kind})` : `url(#${uid}b)`;
    const fiber = p.f !== undefined ? `<path d="${p.d}" fill="url(#${uid}f${nearestAngle(p.f)})"/>` : '';
    return `<path d="${p.d}" fill="${fill}" stroke="${stroke}" stroke-width=".55" stroke-linejoin="round"/>${fiber}`;
  }).join('');
}

const HEAD_FRONT = (uid: string) =>
  `<ellipse cx="100" cy="34" rx="17" ry="23" fill="url(#${uid}b)" stroke="#7f828a" stroke-width=".55"/>` +
  `<ellipse cx="83" cy="37" rx="2.6" ry="5" fill="url(#${uid}b)" stroke="#7f828a" stroke-width=".5"/><ellipse cx="117" cy="37" rx="2.6" ry="5" fill="url(#${uid}b)" stroke="#7f828a" stroke-width=".5"/>` ;

const HEAD_BACK = (uid: string) =>
  `<ellipse cx="83" cy="37" rx="2.6" ry="5" fill="url(#${uid}b)" stroke="#7f828a" stroke-width=".5"/><ellipse cx="117" cy="37" rx="2.6" ry="5" fill="url(#${uid}b)" stroke="#7f828a" stroke-width=".5"/>` +
  `<ellipse cx="100" cy="34" rx="17" ry="23" fill="url(#${uid}b)" stroke="#7f828a" stroke-width=".55"/>`;

/** Fascia verticale (y da, y a) che contiene i muscoli evidenziati, con un po' di margine: inquadra la zona allenata. */
export function focusRange(ids: MuscleId[]): [number, number] {
  const want = new Set(ids);
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of [...FRONT, ...BACK]) {
    if (!p.id || !want.has(p.id)) continue;
    const nums = p.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    for (let i = 1; i < nums.length; i += 2) { lo = Math.min(lo, nums[i]); hi = Math.max(hi, nums[i]); }
  }
  if (!Number.isFinite(lo)) return [4, 416];
  let a = Math.max(4, lo - 30);
  let b = Math.min(416, hi + 30);
  const MIN = 230; // mai troppo stretta: si deve capire dove si trova sul corpo
  if (b - a < MIN) {
    const mid = (a + b) / 2;
    a = Math.max(4, mid - MIN / 2);
    b = Math.min(416, a + MIN);
    a = Math.max(4, b - MIN);
  }
  return [a, b];
}

export function bodySvg(view: 'front' | 'back', primary: MuscleId[], secondary: MuscleId[], uid = 'm', range: [number, number] = [4, 416]): string {
  const pri = new Set(primary);
  const sec = new Set(secondary.filter((m) => !pri.has(m)));
  const list = view === 'front' ? FRONT : BACK;
  const half = `<path d="${SILHOUETTE}" fill="url(#${uid}b)" stroke="#7f828a" stroke-width=".7"/>${parts(list, uid, pri, sec)}`;
  const spine = view === 'back' ? '<path d="M100,84 L100,226" stroke="#7f828a" stroke-width=".5"/>' : '<path d="M100,139 L100,240" stroke="#7f828a" stroke-width=".5"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="26 ${range[0]} 148 ${range[1] - range[0]}" role="img">${defs(uid)}` +
    `<g>${half}</g><g transform="${MIRROR}">${half}</g>${spine}${view === 'front' ? HEAD_FRONT(uid) : HEAD_BACK(uid)}</svg>`;
}
