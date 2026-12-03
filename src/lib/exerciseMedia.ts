import { guideFor } from './exerciseGuide';

/**
 * Foto del movimento (inizio e fine) per le voci della guida.
 * Fonte: free-exercise-db (github.com/yuhonas/free-exercise-db), pubblico dominio (Unlicense).
 * File in public/esercizi/<chiave>-0.webp e -1.webp.
 * Il Copenhagen plank non ha foto nel database: resta solo il testo.
 */
const WITH_PHOTOS = new Set<string>(['affondi', 'alzate', 'alzate_cavo', 'alzate_post', 'bulgaro', 'calf', 'chest', 'chin', 'croci_mac', 'croci_man', 'crunch_cavo', 'curl', 'curl_cavo', 'curl_incl', 'deadbug', 'dip', 'face', 'french_cavo', 'french_ez', 'goblet', 'hammer', 'hipthrust', 'knee', 'lat', 'leg_raise', 'legcurl', 'legext', 'lento', 'military', 'nordic', 'pallof', 'panca', 'panca_incl_bil', 'panca_man', 'panca_piana_man', 'panca_stretta', 'plank', 'plank_lat', 'pulley', 'pullover', 'pullthrough', 'push', 'pushdown', 'rdl', 'rdl_bil', 'rem_bil', 'rem_incl', 'rematore', 'shoulder', 'shrug', 'skater', 'split', 'squat_jump', 'stacco', 'step', 'straight_pd', 'trazioni']);

export function exercisePhotos(name: string | undefined): [string, string] | null {
  if (!name) return null;
  const g = guideFor(name);
  if (!g || !WITH_PHOTOS.has(g.key)) return null;
  const base = `${import.meta.env.BASE_URL}esercizi/${g.key}`;
  return [`${base}-0.webp`, `${base}-1.webp`];
}

export const PHOTO_KEYS = WITH_PHOTOS;
