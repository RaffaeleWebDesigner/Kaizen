import { db, type Exercise } from '../db';
import { GUIDE, findExercise, type GuideEntry } from './exerciseGuide';

/**
 * Ricontrollo degli esercizi (1/12/2026): testi della guida corretti e varianti sbagliate.
 * Gira una volta per archivio (flag exerciseReview1). Non tocca carichi, sedute o modelli.
 * Un testo viene aggiornato solo se è ancora quello vecchio: se Raffa l'ha modificato a mano, resta il suo.
 */

/** Testi della guida prima del ricontrollo, per riconoscere quelli mai modificati. */
const OLD_TEXT: Record<string, { howTo: string; tips: string[] }> = {
  "panca": {
    "howTo": "Sdraiati con gli occhi sotto il bilanciere. Stringi le scapole indietro e in basso, piedi ben piantati, un piccolo arco naturale della schiena. Presa poco più larga delle spalle. Stacca il bilanciere, portalo sopra le spalle, scendi controllato fino a sfiorare il petto all'altezza dei capezzoli, poi spingi in su e leggermente verso la testa.",
    "tips": [
      "Polsi: il bilanciere sta sulla base del palmo, non sulle dita. Polso dritto sopra il gomito, così il dolore ai polsi sparisce.",
      "Gomiti a circa 45-60° dal busto, mai aperti a 90°: proteggi le spalle.",
      "Scendi in 2 secondi, una pausa leggerissima sul petto, poi spingi deciso. Niente rimbalzo.",
      "Senza rack e senza chi ti assiste: lascia sempre 2 ripetizioni nel serbatoio. L'ultima serie non si porta mai al cedimento.",
      "Trucco: prima di staccare il bilanciere \"piega\" la sbarra con le mani verso i piedi. Si accendono i dorsali e la spalla resta stabile."
    ]
  },
  "rem_incl": {
    "howTo": "Panca a 30-45°, sdraiati a pancia in giù con il petto sullo schienale e i piedi a terra. Un manubrio per mano a braccia distese. Tira i gomiti indietro verso i fianchi stringendo le scapole, poi scendi lento.",
    "tips": [
      "È il miglior rematore per l'ipertrofia: il petto appoggiato elimina lo slancio e protegge la zona lombare.",
      "Il petto non si stacca mai dalla panca.",
      "Gomiti vicini al corpo = dorsali. Gomiti larghi = parte alta della schiena.",
      "Trucco: in alto tieni 1 secondo con le scapole strette."
    ]
  },
  "face": {
    "howTo": "Cavo all'altezza della fronte, corda con presa a pollici verso di te. Fai un passo indietro, tira la corda verso la fronte aprendo i gomiti in alto e ruotando le mani indietro, come per mostrare i bicipiti. Torna lento.",
    "tips": [
      "Carico leggero e ripetizioni alte: è salute delle spalle, oltre che estetica.",
      "Fai una pausa di 1 secondo a fine movimento.",
      "Trucco: se il cavo alto parte troppo in alto, inginocchiati: la traiettoria torna giusta."
    ]
  },
  "pallof": {
    "howTo": "In ginocchio di fianco al cavo alto, così la maniglia arriva circa all'altezza del petto. Maniglia con due mani al centro del petto, spostati un po' lontano dalla macchina. Spingi le braccia in avanti e resisti alla rotazione, tieni 2 secondi, torna.",
    "tips": [
      "Il busto non ruota mai verso la macchina.",
      "Trucco: ottimo per il calcio, rinforza i cambi di direzione."
    ]
  },
  "skater": {
    "howTo": "In piedi su una gamba. Spingi di lato e atterra sull'altra gamba, a 1-1,5 metri, ginocchio piegato e busto leggermente in avanti. Fermati un secondo in equilibrio e salta dall'altra parte. Ogni atterraggio conta come una ripetizione.",
    "tips": [
      "È il gesto del cambio di direzione nel calcio: allena la spinta laterale e l'atterraggio su una gamba.",
      "Prima la stabilità: atterra fermo per 1 secondo. Quando sei solido, collega i salti senza pausa.",
      "Trucco: in poco spazio basta un metro, conta di più atterrare bene che saltare lontano."
    ]
  },
  "copenhagen": {
    "howTo": "Plank laterale con l'avambraccio a terra e la gamba di sopra appoggiata sulla panca (all'inizio con il ginocchio sulla panca, poi con la caviglia). La gamba di sotto resta libera o sfiora il pavimento. Alza il bacino finché il corpo è in linea e tieni, spingendo la gamba di sopra contro la panca.",
    "tips": [
      "Riduce molto gli infortuni all'inguine (pubalgia, adduttori), tra i più comuni nel calcio.",
      "Inizia con il ginocchio sulla panca: è molto più facile. Passa alla caviglia quando tieni 30 secondi per lato.",
      "Trucco: per renderlo più duro, alza e abbassa il bacino lentamente invece di tenere fermo."
    ]
  },
  "calf": {
    "howTo": "In piedi su un disco o un gradino con l'avampiede, un manubrio nella mano dello stesso lato, l'altra mano appoggiata al muro. Scendi con il tallone fino in fondo, tieni 1 secondo, poi sali sulle punte il più in alto possibile.",
    "tips": [
      "La pausa in basso è fondamentale: toglie il rimbalzo del tendine.",
      "Ripetizioni lente, 10-20.",
      "Trucco: il calcio allena già i polpacci, quindi bastano 2-3 serie a settimana fatte bene."
    ]
  },
  "legcurl": {
    "howTo": "Con l'adattamento della leg extension per il leg curl, lavora una gamba alla volta. Bacino fermo, piega la gamba portando il tallone verso il gluteo, poi torna giù in 2-3 secondi.",
    "tips": [
      "Il bacino non si alza e la schiena non si inarca.",
      "Punte verso di te: i femorali lavorano meglio.",
      "Trucco: fai prima la gamba più debole."
    ]
  },
  "bulgaro": {
    "howTo": "Di spalle alla panca, appoggia il collo del piede posteriore sulla panca. Il piede anteriore è circa un passo grande avanti. Un manubrio per mano. Scendi in verticale finché il ginocchio posteriore quasi tocca terra, poi spingi con la gamba davanti.",
    "tips": [
      "È il re delle gambe in casa senza rack: lavora come uno squat pesante con metà del carico.",
      "Piede avanti lontano = più glutei. Piede avanti vicino = più quadricipiti.",
      "Fai prima tutte le ripetizioni con la gamba più debole, poi le stesse con l'altra.",
      "Trucco: le prime volte usa solo il corpo o manubri leggeri. L'equilibrio arriva in 2-3 sedute."
    ]
  },
  "step": {
    "howTo": "Davanti alla panca piana, un manubrio per mano. Appoggia un piede intero sulla panca e sali spingendo solo con quella gamba, senza darti la spinta con il piede a terra. Scendi lento.",
    "tips": [
      "Controlla che la panca sia stabile prima di salire.",
      "La gamba a terra è solo un appoggio, non spinge.",
      "Trucco: scendi in 3 secondi, è la parte più allenante."
    ]
  },
  "split": {
    "howTo": "In piedi in posizione di affondo, un piede avanti e uno indietro, entrambi a terra. Un manubrio per mano. Scendi in verticale fino a portare il ginocchio posteriore vicino al pavimento, poi risali.",
    "tips": [
      "Busto dritto, il movimento è su e giù, non avanti e indietro.",
      "Ginocchio davanti in linea con il piede.",
      "Trucco: è la versione facile del bulgaro. Quando la padroneggi, alza il piede posteriore sulla panca."
    ]
  },
  "affondi": {
    "howTo": "In piedi con un manubrio per mano. Fai un passo indietro e scendi finché il ginocchio posteriore sfiora il pavimento, poi spingi con il piede davanti per tornare in piedi.",
    "tips": [
      "Più gentile per le ginocchia degli affondi in avanti.",
      "Il peso resta sul tallone della gamba davanti.",
      "Trucco: dopo una partita di calcio scegli questi al posto del bulgaro, stancano meno."
    ]
  },
  "alzate_cavo": {
    "howTo": "In piedi di fianco al cavo basso, la maniglia nella mano lontana dalla macchina, il cavo passa davanti al corpo. Alza il braccio di lato fino all'altezza della spalla e scendi lento. Un braccio alla volta.",
    "tips": [
      "Il cavo tiene tensione anche in basso, dove il manubrio non lavora.",
      "Con blocchi da 15 lb anche 1 blocco può essere tanto: allontanati o avvicinati alla macchina per regolare la difficoltà.",
      "Trucco: tieniti alla macchina con l'altra mano e inclina leggermente il corpo lontano."
    ]
  },
  "rematore": {
    "howTo": "Mano e ginocchio dello stesso lato sulla panca, schiena piatta parallela al pavimento. Il manubrio pende sotto la spalla. Tira portando il gomito verso il fianco (non verso il soffitto), stringi un attimo e scendi lento lasciando allungare la spalla.",
    "tips": [
      "Il busto non ruota: se ruota, il peso è troppo.",
      "Traiettoria ad arco: il manubrio va verso l'anca, come se mettessi qualcosa in tasca.",
      "Trucco: usa una cinghia o stringi poco il manubrio, così lavora la schiena e non l'avambraccio."
    ]
  },
  "hipthrust": {
    "howTo": "Seduto a terra con la parte alta della schiena appoggiata al lato lungo della panca. Bilanciere sopra il bacino (con un asciugamano arrotolato). Piedi a terra alla larghezza delle anche. Spingi il bacino verso l'alto finché il busto è parallelo al pavimento, stringi i glutei, scendi.",
    "tips": [
      "In alto le tibie sono verticali: se non lo sono, sposta i piedi.",
      "Mento verso il petto, sguardo in avanti: la schiena non si inarca.",
      "Trucco: si carica facilmente anche senza rack, facendo rotolare il bilanciere sulle gambe."
    ]
  }
};

/** Varianti: [esercizio, varianti da togliere, varianti da aggiungere] (chiavi della guida). */
export const SUB_FIXES: [key: string, remove: string[], add: string[]][] = [
  ['curl', ['rematore'], ['curl_incl', 'hammer', 'curl_cavo']],
  ['rdl', ['goblet'], ['rdl_bil', 'pullthrough', 'legcurl']],
  ['goblet', ['rdl'], ['bulgaro', 'split']],
  ['face', ['rematore'], ['alzate_post']],
  ['rematore', ['face'], ['rem_incl', 'pulley']],
  ['trazioni', [], ['chin', 'lat']],
  ['legcurl', [], ['nordic', 'rdl']],
  ['pushdown', [], ['french_cavo']],
];

const byKey = new Map(GUIDE.map((g) => [g.key, g]));
const sameTips = (a: string[] | undefined, b: string[]) => !!a && a.length === b.length && a.every((t, i) => t === b[i]);

export async function ensureExerciseReview(): Promise<void> {
  if (await db.settings.get('exerciseReview1')) return;
  await db.transaction('rw', [db.settings, db.exercises], async () => {
    if (await db.settings.get('exerciseReview1')) return;
    const all = await db.exercises.toArray();
    const find = (key: string) => {
      const g = byKey.get(key) as GuideEntry;
      return findExercise(all.filter((e) => !e.archived), g) ?? findExercise(all, g);
    };

    for (const [key, old] of Object.entries(OLD_TEXT)) {
      const ex = find(key);
      const g = byKey.get(key)!;
      if (!ex) continue;
      const patch: Partial<Exercise> = {};
      if (ex.howTo === old.howTo && g.howTo !== old.howTo) patch.howTo = g.howTo;
      if (sameTips(ex.tips, old.tips) && !sameTips(g.tips, old.tips)) patch.tips = g.tips;
      if (Object.keys(patch).length) { await db.exercises.update(ex.id!, patch); Object.assign(ex, patch); }
    }

    for (const [key, remove, add] of SUB_FIXES) {
      const ex = find(key);
      if (!ex) continue;
      const drop = new Set(remove.map((k) => find(k)?.id).filter((x): x is number => typeof x === 'number'));
      const next = ex.substituteIds.filter((id) => !drop.has(id));
      for (const k of add) {
        const id = find(k)?.id;
        if (typeof id === 'number' && id !== ex.id && !next.includes(id)) next.push(id);
      }
      if (next.length !== ex.substituteIds.length || next.some((id, i) => id !== ex.substituteIds[i])) {
        await db.exercises.update(ex.id!, { substituteIds: next });
        ex.substituteIds = next;
      }
    }
    await db.settings.put({ key: 'exerciseReview1', value: true });
  });
}
