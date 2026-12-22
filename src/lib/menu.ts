/** Mappa completa dell'app: ogni pagina con icona, descrizione e parole per trovarla dalla ricerca del Menu. */
export type MenuItem = { to: string; icon: string; title: string; text: string; words?: string };
export type MenuGroup = { title: string; items: MenuItem[] };

export const MENU: MenuGroup[] = [
  {
    title: 'Allenamento',
    items: [
      { to: '/', icon: '🏠', title: 'Oggi', text: 'La seduta di oggi e cosa c’è da fare', words: 'home inizio allenati' },
      { to: '/scheda', icon: '📋', title: 'Scheda della settimana', text: 'Che seduta fai ogni giorno, cambia un giorno', words: 'settimana programma piano giorni a b c' },
      { to: '/modelli', icon: '🏋️', title: 'Sedute ed esercizi', text: 'Seduta A, B, C, minima: esercizi, serie, foto e muscoli', words: 'modelli esercizio scheda serie ripetizioni carichi muscoli' },
      { to: '/polpaccio', icon: '🦵', title: 'Polpaccio', text: 'Fase di rinforzo, semaforo e quando partono gli sprint', words: 'calf soleo gamba sprint salti confronto dolore' },
      { to: '/calcio', icon: '⚽', title: 'Calcio', text: 'Allenamenti e partite della squadra', words: 'partita squadra calendario calcio' },
      { to: '/promemoria', icon: '⏰', title: 'Promemoria e piano', text: 'Giorni di palestra e "se… allora" nel calendario', words: 'notifiche orari giorni ics' },
      { to: '/suoni', icon: '🔊', title: 'Suoni', text: 'Clacson, fischietto o campana a fine recupero', words: 'recupero timer audio' },
      { to: '/attrezzatura', icon: '🔩', title: 'Attrezzatura', text: 'Dischi, bilancieri e pacco pesi', words: 'dischi bilanciere manubri lat machine pesi' },
    ],
  },
  {
    title: 'Corpo e alimentazione',
    items: [
      { to: '/corpo', icon: '⚖️', title: 'Peso e misure', text: 'Peso, grasso, circonferenze', words: 'pesata bilancia corpo misure kg grasso vita braccio' },
      { to: '/integratori', icon: '💊', title: 'Proteine e creatina', text: 'Quante proteine ti servono e le dosi di ogni giorno', words: 'integratori alimentazione cibo dieta mangiare' },
      { to: '/foto', icon: '📸', title: 'Foto dei progressi', text: 'Fronte, lato, schiena e confronto', words: 'foto fisico confronta' },
    ],
  },
  {
    title: 'Progressi',
    items: [
      { to: '/progressi', icon: '📈', title: 'Numeri e grafici', text: 'Carichi, volume e record per esercizio', words: 'progressi grafici record massimale statistiche' },
      { to: '/calendario', icon: '📅', title: 'Calendario', text: 'Tutte le sedute fatte e saltate', words: 'storico diario sedute fatte mese' },
      { to: '/revisioni', icon: '📝', title: 'Revisioni', text: 'Revisione della domenica e punto del mese', words: 'domenica settimana mese bilancio' },
      { to: '/saltate', icon: '🕳️', title: 'Sedute saltate', text: 'Perché salti e quando succede', words: 'saltate assenze motivi' },
    ],
  },
  {
    title: 'Stagione e motivazione',
    items: [
      { to: '/livello', icon: '⭐', title: 'Livello e barattolo', text: 'Livello, sedute totali, successi, medaglie e Sergente', words: 'sergente coach cookie jar xp medaglie contatore' },
      { to: '/stagione', icon: '🏆', title: 'Stagione', text: 'Missioni, boss e punti delle 12 settimane', words: 'boss livello punti gioco' },
      { to: '/sfide', icon: '🔥', title: 'Sfide', text: 'Le sfide Goggins', words: 'goggins sfida' },
      { to: '/obiettivi', icon: '🎯', title: 'Obiettivi', text: 'Obiettivi a tappe e ricompense', words: 'traguardi ricompense' },
      { to: '/successi', icon: '🫙', title: 'Successi', text: 'Il barattolo dei successi', words: 'barattolo trofei medaglie' },
      { to: '/rank', icon: '🎖️', title: 'Rank', text: 'Il tuo grado e come salire', words: 'grado livello' },
      { to: '/lettera', icon: '✉️', title: 'Lettera del giorno 1', text: 'Te la rimostro quando ti fermi troppo', words: 'lettera motivazione' },
    ],
  },
  {
    title: 'Account e dati',
    items: [
      { to: '/account', icon: '🔄', title: 'Account e sincronizzazione', text: 'Stessi progressi su iPhone e PC', words: 'sync accesso login supabase' },
      { to: '/dati', icon: '💾', title: 'Dati e backup', text: 'Riepilogo per il coach, JSON, CSV', words: 'backup esporta coach csv json' },
      { to: '/impostazioni', icon: '⚙️', title: 'Impostazioni', text: 'Obiettivo settimanale, soglie rank', words: 'impostazioni obiettivo settimanale' },
    ],
  },
];

export const ALL_ITEMS = MENU.flatMap((g) => g.items);

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Ricerca tollerante: ogni parola scritta deve comparire in titolo, descrizione o parole chiave. */
export function searchMenu(q: string): MenuItem[] {
  const parts = norm(q).split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  return ALL_ITEMS.filter((i) => {
    const hay = norm(`${i.title} ${i.text} ${i.words ?? ''}`);
    return parts.every((p) => hay.includes(p));
  });
}

/* Pagine più usate: contatore solo su questo dispositivo (non sincronizzato). */
const KEY = 'kz-visits';
type Visits = Record<string, number>;
function read(): Visits {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Visits; } catch { return {}; }
}
export function trackVisit(path: string) {
  if (path === '/' || path === '/altro') return;
  const item = ALL_ITEMS.find((i) => i.to === path);
  if (!item) return;
  const v = read();
  v[path] = (v[path] ?? 0) + 1;
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* spazio pieno: pazienza */ }
}
export function mostUsed(n = 4): MenuItem[] {
  const v = read();
  return ALL_ITEMS.filter((i) => (v[i.to] ?? 0) >= 2).sort((a, b) => (v[b.to] ?? 0) - (v[a.to] ?? 0)).slice(0, n);
}
