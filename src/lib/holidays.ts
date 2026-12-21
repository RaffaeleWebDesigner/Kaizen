import { isoRange } from './dates';

/** Feste fisse del periodo natalizio (mese-giorno → nome). */
export const XMAS_NAMED: Record<string, string> = {
  '12-24': 'Vigilia',
  '12-25': 'Natale',
  '12-26': 'Santo Stefano',
  '12-31': 'San Silvestro',
  '01-01': 'Capodanno',
  '01-06': 'Befana',
};

export const OTHER_HOLIDAY = 'Cena / impegno';

/** Periodo delle feste di Natale che contiene `today` (o il prossimo): dal 21/12 al 7/1. */
export function xmasWindow(today: string): { from: string; to: string } {
  const y = Number(today.slice(0, 4));
  const startYear = today.slice(5) <= '01-07' ? y - 1 : y;
  return { from: `${startYear}-12-21`, to: `${startYear + 1}-01-07` };
}

/** La scheda "Feste" in Oggi si vede dal 15/12 al 7/1. */
export function showXmasCard(today: string): boolean {
  const md = today.slice(5);
  return md >= '12-15' || md <= '01-07';
}

export function xmasDays(today: string): { date: string; name: string | null }[] {
  const w = xmasWindow(today);
  return isoRange(w.from, w.to).map((date) => ({ date, name: XMAS_NAMED[date.slice(5)] ?? null }));
}
