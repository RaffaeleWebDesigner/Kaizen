/**
 * Ogni account ha il suo archivio locale (database IndexedDB) su questo dispositivo.
 * L'archivio "kaizen" è quello originale; gli altri si chiamano "kaizen-<id account>".
 */
/*
 * Chiavi proprie dell'app personale. Kaizen-Gym sta sullo stesso indirizzo (raffaelewebdesigner.github.io)
 * e usava le stesse chiavi: su un browser dove giravano entrambe, l'app personale apriva l'account di Kaizen-Gym.
 */
const ACTIVE = 'kzp-active-db';
const REGISTRY = 'kzp-db-registry'; // { userId: nome archivio }
const FRESH = 'kzp-fresh-dbs'; // archivi creati per un account nuovo: partono da zero
export const AUTH_KEY = 'kzp-auth';
const PERSONAL_PROJECT = 'libcdxswodnjnombexgd';

function read<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* niente */
  }
}

/**
 * Una volta sola: porta le vecchie chiavi "kaizen-*" sulle nuove, ma solo se l'accesso salvato è di questa app
 * (o non c'è). Se è di Kaizen-Gym, l'app personale riparte da un archivio pulito: con l'accesso si riscarica dal cloud.
 */
function migrateKeys() {
  try {
    if (localStorage.getItem('kzp-migrated')) return;
    const oldAuth = localStorage.getItem('kaizen-auth');
    let ours = true;
    if (oldAuth) {
      try {
        const tok = JSON.parse(oldAuth)?.access_token as string | undefined;
        const iss = tok ? JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))?.iss : undefined;
        ours = typeof iss === 'string' ? iss.includes(PERSONAL_PROJECT) : false;
      } catch {
        ours = false;
      }
    }
    if (ours) {
      for (const [from, to] of [['kaizen-active-db', ACTIVE], ['kaizen-db-registry', REGISTRY], ['kaizen-fresh-dbs', FRESH], ['kaizen-auth', AUTH_KEY]]) {
        const v = localStorage.getItem(from);
        if (v !== null && localStorage.getItem(to) === null) localStorage.setItem(to, v);
      }
    } else if (localStorage.getItem(ACTIVE) === null) {
      localStorage.setItem(ACTIVE, JSON.stringify('kaizen-personale'));
      localStorage.setItem(FRESH, JSON.stringify(['kaizen-personale']));
    }
    localStorage.setItem('kzp-migrated', '1');
  } catch {
    /* niente */
  }
}
if (!import.meta.env?.VITE_PREVIEW && typeof localStorage !== 'undefined') migrateKeys();

export function activeDbName(): string {
  if (import.meta.env?.VITE_PREVIEW) return 'kaizen-anteprima';
  return read<string>(ACTIVE, 'kaizen');
}
export function isFreshDb(name = activeDbName()): boolean {
  return read<string[]>(FRESH, []).includes(name);
}
export function dbForUser(userId: string): string | undefined {
  return read<Record<string, string>>(REGISTRY, {})[userId];
}
export function registerDb(userId: string, name = activeDbName()) {
  const reg = read<Record<string, string>>(REGISTRY, {});
  if (reg[userId] !== name) write(REGISTRY, { ...reg, [userId]: name });
}
/** Cambia archivio. Serve ricaricare la pagina. */
export function switchDb(name: string, fresh: boolean) {
  if (fresh) write(FRESH, [...new Set([...read<string[]>(FRESH, []), name])]);
  write(ACTIVE, name);
}
export const dbNameForNewUser = (userId: string) => `kaizen-${userId}`;
