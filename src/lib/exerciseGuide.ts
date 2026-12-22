import type { Exercise } from '../db';

/**
 * Guida da personal trainer per ogni esercizio fattibile con l'attrezzatura di casa
 * (multifunzione High Power con lat, cavo alto e basso, chest press, croci, leg extension/curl;
 * panca piana/inclinabile; sbarra e parallele; manubri componibili; bilancieri EZ, panca, military, stacchi).
 * Niente rack: niente squat o panca pesante senza supporti.
 */
export interface GuideEntry {
  key: string;
  name: string;
  /** altri nomi con cui l'esercizio può essere stato aggiunto a mano */
  match?: RegExp;
  muscles: string;
  howTo: string;
  tips: string[];
  /** esercizio nuovo da aggiungere al catalogo se manca */
  seed?: Omit<Exercise, 'id' | 'name' | 'substituteIds' | 'howTo' | 'tips' | 'muscles'> & { subs?: string[] };
}

type Seed = NonNullable<GuideEntry['seed']>;
const kg = (p: Partial<Seed> & Pick<Seed, 'group' | 'restSec' | 'cues'>): Seed => ({
  type: 'reps', unit: 'kg', bodyweight: false, isBarbell: false, barWeight: null, perHand: false,
  increment: 1, stackStep: null, barId: null, rankKey: null, ...p,
});
const stack = (p: Partial<Seed> & Pick<Seed, 'group' | 'restSec' | 'cues'>): Seed => kg({ unit: 'lb', stackStep: 15, increment: 15, ...p });
const body = (p: Partial<Seed> & Pick<Seed, 'group' | 'restSec' | 'cues'>): Seed => kg({ bodyweight: true, increment: 0, ...p });

export const GUIDE: GuideEntry[] = [
  // ---------------- PETTO ----------------
  {
    key: 'panca', name: 'Panca piana con bilanciere', muscles: 'Petto, tricipiti, deltoide anteriore',
    howTo: 'Sdraiati con gli occhi sotto il bilanciere. Stringi le scapole indietro e in basso, piedi ben piantati, un piccolo arco naturale della schiena. Presa poco più larga delle spalle. Stacca il bilanciere, portalo sopra le spalle, scendi controllato fino a sfiorare il petto all\'altezza dei capezzoli, poi spingi in su e leggermente verso la testa.',
    tips: [
      'Polsi: il bilanciere sta sulla base del palmo, non sulle dita. Polso dritto sopra il gomito: è la posizione che protegge di più i polsi.',
      'Gomiti a circa 45-60° dal busto, mai aperti a 90°: proteggi le spalle.',
      'Scendi in 2 secondi, una pausa leggerissima sul petto, poi spingi deciso. Niente rimbalzo.',
      'Senza rack e senza chi ti assiste: lascia sempre 2 ripetizioni nel serbatoio. L\'ultima serie non si porta mai al cedimento.',
      'Trucco: prima di staccare il bilanciere "piega" la sbarra con le mani verso i piedi. Si accendono i dorsali e la spalla resta stabile.',
    ],
  },
  {
    key: 'panca_man', name: 'Panca inclinata con manubri', muscles: 'Petto alto, deltoide anteriore, tricipiti',
    howTo: 'Panca a 30° (non di più, sopra i 45° diventa spalla). Porta i manubri sulle ginocchia, sdraiati e portali sopra il petto. Scapole strette, scendi aprendo i gomiti a circa 45° fino a sentire lo stiramento del petto, poi spingi in su avvicinando i manubri senza farli sbattere.',
    tips: [
      'Il manubrio scende in linea con la parte alta del petto, non verso il collo.',
      'I manubri permettono una discesa più profonda del bilanciere: sfruttala, è lì che il muscolo cresce.',
      'Per partire: appoggia i manubri sulle cosce e usa una spinta delle ginocchia per portarli su mentre ti sdrai.',
      'Trucco: pensa di "abbracciare un albero" mentre spingi. Il petto lavora di più delle spalle.',
    ],
  },
  {
    key: 'panca_piana_man', name: 'Panca piana con manubri', muscles: 'Petto, tricipiti, deltoide anteriore',
    howTo: 'Come la panca col bilanciere ma con un manubrio per mano. Scapole strette, piedi a terra, scendi fino a sentire lo stiramento del petto con i gomiti a 45°, poi spingi in su seguendo un piccolo arco verso il centro.',
    tips: [
      'Ottima alternativa quando i polsi danno fastidio: ruota i palmi leggermente verso l\'interno.',
      'Per finire la serie in sicurezza: porta i manubri sul petto, piega le gambe e tirati su seduto col loro slancio.',
      'Trucco: le ultime 2 ripetizioni fai una pausa di 1 secondo in basso. Stesso peso, più stimolo.',
    ],
    seed: kg({ group: 'spinta', perHand: true, restSec: 120, subs: ['Panca piana con bilanciere', 'Chest press'],
      cues: ['Scapole strette, gomiti a 45°', 'Scendi fino allo stiramento, spingi verso il centro'] }),
  },
  {
    key: 'panca_incl_bil', name: 'Panca inclinata con bilanciere', muscles: 'Petto alto, deltoide anteriore, tricipiti',
    howTo: 'Solo se la tua panca ha i supporti per il bilanciere in posizione inclinata. Schienale a 30°, scapole strette, presa poco più larga delle spalle. Scendi controllato fino alla parte alta del petto, sotto le clavicole, e spingi in verticale.',
    tips: [
      'Se la panca non ha i supporti in inclinata, usa la versione con manubri: è più sicura senza rack.',
      'Carico più basso della panca piana di circa il 20%: è normale.',
      'Trucco: tieni il bacino incollato alla seduta. Se si alza, il carico è troppo.',
    ],
    seed: kg({ group: 'spinta', isBarbell: true, barId: 'panca', restSec: 150, subs: ['Panca inclinata con manubri'],
      cues: ['Panca a 30°, scapole strette', 'Il bilanciere tocca sotto le clavicole'] }),
  },
  {
    key: 'chest', name: 'Chest press', muscles: 'Petto, tricipiti, deltoide anteriore',
    howTo: 'Regola la seduta in modo che le maniglie siano all\'altezza della metà del petto. Schiena e scapole contro lo schienale, spingi in avanti senza staccare le spalle, torna indietro lento fino a sentire lo stiramento del petto.',
    tips: [
      'Le macchine sono perfette per arrivare vicino al limite in sicurezza: nessun bilanciere che ti cade addosso.',
      'Non bloccare i gomiti in fondo: la tensione resta sul petto.',
      'Trucco: spingi con il palmo basso e pensa di avvicinare i gomiti tra loro, non solo di spingere in avanti.',
    ],
  },
  {
    key: 'croci_mac', name: 'Croci alla macchina', muscles: 'Petto (isolamento)',
    howTo: 'Seduta regolata con le maniglie all\'altezza del petto. Gomiti leggermente piegati e bloccati in quella posizione. Chiudi le braccia davanti a te come in un abbraccio, stringi un secondo, poi riapri lento fino a sentire lo stiramento senza che la spalla vada avanti.',
    tips: [
      'L\'angolo del gomito non cambia mai: se si piega di più, stai spingendo e non stai facendo una croce.',
      'Scapole schiacciate contro lo schienale per tutta la serie.',
      'Trucco: la fase che fa crescere è l\'apertura, falla in 3 secondi.',
    ],
  },
  {
    key: 'croci_man', name: 'Croci con manubri su panca inclinata', muscles: 'Petto (isolamento), soprattutto alto',
    howTo: 'Panca a 15-30°, manubri sopra il petto con i palmi che si guardano. Gomiti morbidi e fissi, apri le braccia in un grande arco fino a sentire lo stiramento del petto, poi chiudi seguendo lo stesso arco.',
    tips: [
      'Peso leggero: è un esercizio di stiramento, non di forza.',
      'Fermati quando i gomiti arrivano all\'altezza della panca, non sotto.',
      'Trucco: immagina di stringere un pallone da spiaggia tra le braccia.',
    ],
    seed: kg({ group: 'spinta', perHand: true, restSec: 60, subs: ['Croci alla macchina'],
      cues: ['Gomiti morbidi e fissi', 'Apri fino allo stiramento, non sotto la panca'] }),
  },
  {
    key: 'dip', name: 'Dip alle parallele', muscles: 'Petto basso, tricipiti, deltoide anteriore',
    howTo: 'Sali sulle parallele a braccia tese, spalle basse lontane dalle orecchie. Inclina il busto leggermente in avanti e scendi piegando i gomiti indietro finché le spalle arrivano circa all\'altezza dei gomiti, poi spingi su.',
    tips: [
      'Scendi solo fin dove le spalle stanno bene: niente dolore davanti alla spalla.',
      'Busto in avanti = più petto. Busto dritto = più tricipiti.',
      'Quando fai 12 ripetizioni pulite in tutte le serie, aggiungi un manubrio tra le gambe o un disco con una cintura.',
      'Trucco: se non riesci a fare tutte le ripetizioni, salta su e fai la discesa lentissima (5 secondi). Anche le negative fanno crescere.',
    ],
  },
  {
    key: 'push', name: 'Piegamenti', muscles: 'Petto, tricipiti, deltoide anteriore, core',
    howTo: 'Mani poco più larghe delle spalle, corpo rigido da testa a talloni. Scendi con i gomiti a 45° fino a sfiorare il pavimento con il petto, poi spingi.',
    tips: [
      'Glutei e addome stretti: il bacino non deve cedere.',
      'Per renderli più duri senza pesi: piedi sulla panca, oppure 3 secondi di discesa.',
      'Trucco: "avvita" le mani nel pavimento verso l\'esterno. Le spalle si stabilizzano subito.',
    ],
  },
  {
    key: 'pullover', name: 'Pullover con manubrio', muscles: 'Dorsali, petto, dentato',
    howTo: 'Sdraiato sulla panca piana, un manubrio tenuto con entrambe le mani sopra il petto. Gomiti leggermente piegati, porta il manubrio dietro la testa in un arco finché senti lo stiramento sotto le ascelle, poi riportalo sopra il petto.',
    tips: [
      'Non scendere oltre il punto in cui la spalla è a suo agio.',
      'Le costole restano giù: non inarcare la schiena per scendere di più.',
      'Trucco: pensa di tirare con i gomiti, non con le mani.',
    ],
    seed: kg({ group: 'tirata', restSec: 75, subs: ['Pulldown a braccia tese al cavo alto'],
      cues: ['Gomiti morbidi, arco dietro la testa', 'Costole giù, niente schiena arcuata'] }),
  },

  // ---------------- SCHIENA ----------------
  {
    key: 'lat', name: 'Lat machine', muscles: 'Dorsali, bicipiti, romboidi',
    howTo: 'Blocca le gambe sotto i cuscinetti. Presa poco più larga delle spalle, petto alto e leggermente all\'indietro. Prima abbassa le spalle (le scapole scendono), poi tira la barra al petto portando i gomiti verso i fianchi. Risali lento fino a braccia distese.',
    tips: [
      'Le mani sono ganci: tira con i gomiti, non con le braccia.',
      'La barra arriva sotto il mento o alla parte alta del petto, mai dietro la nuca.',
      'In alto lascia salire le spalle e senti lo stiramento dei dorsali: è metà dell\'esercizio.',
      'Trucco: con blocchi da 15 lb il salto è grande. Prima di aggiungere un blocco arriva in cima alla fascia di ripetizioni in tutte le serie.',
    ],
  },
  {
    key: 'trazioni', name: 'Trazioni alla sbarra', muscles: 'Dorsali, bicipiti, avambracci, core',
    howTo: 'Presa prona poco più larga delle spalle, braccia distese. Abbassa le spalle, stringi glutei e addome, poi tirati su portando il petto verso la sbarra finché il mento la supera. Scendi controllato fino a braccia distese.',
    tips: [
      'Niente slanci con le gambe: ogni ripetizione parte da ferma.',
      'Se ne fai poche, aggiungi ripetizioni negative: salta su e scendi in 4-5 secondi.',
      'Quando fai 10 ripetizioni pulite in tutte le serie, aggiungi zavorra (manubrio tra i piedi o disco con cintura).',
      'Trucco: pensa di "piegare la sbarra" verso i piedi. Si accendono i dorsali e sali più facilmente.',
    ],
  },
  {
    key: 'chin', name: 'Chin-up presa supina', muscles: 'Dorsali, bicipiti (molto)',
    howTo: 'Come le trazioni ma con i palmi verso di te e le mani alla larghezza delle spalle. Abbassa le spalle e tirati su portando il petto verso la sbarra, poi scendi controllato.',
    tips: [
      'Di solito se ne fanno 1-2 in più delle trazioni prone: ottimo per costruire forza.',
      'Scendi fino a braccia completamente distese per allenare il bicipite in allungamento.',
      'Trucco: gomiti verso le tasche dei pantaloni mentre sali.',
    ],
    seed: body({ group: 'tirata', restSec: 120, subs: ['Trazioni alla sbarra', 'Lat machine'],
      cues: ['Palmi verso di te, mani larghe come le spalle', 'Petto verso la sbarra, discesa lenta'] }),
  },
  {
    key: 'rematore', name: 'Rematore con manubrio', muscles: 'Dorsali, romboidi, deltoide posteriore, bicipiti',
    howTo: 'Mano e ginocchio dello stesso lato sulla panca, schiena piatta parallela al pavimento. Il manubrio pende sotto la spalla. Tira portando il gomito verso il fianco (non verso il soffitto), stringi un attimo e scendi lento lasciando allungare la spalla. Le ripetizioni indicate sono per braccio.',
    tips: [
      'Il busto non ruota: se ruota, il peso è troppo.',
      'Traiettoria ad arco: il manubrio va verso l\'anca, come se mettessi qualcosa in tasca.',
      'Trucco: usa una cinghia o stringi poco il manubrio, così lavora la schiena e non l\'avambraccio.',
    ],
  },
  {
    key: 'rem_incl', name: 'Rematore su panca inclinata con manubri', muscles: 'Dorsali, romboidi, trapezio medio, deltoide posteriore',
    howTo: 'Panca a 30-45°, sdraiati a pancia in giù con il petto sullo schienale e i piedi a terra. Un manubrio per mano a braccia distese. Tira i gomiti indietro verso i fianchi stringendo le scapole, poi scendi lento.',
    tips: [
      'Uno dei rematori migliori per l\'ipertrofia: il petto appoggiato elimina lo slancio e protegge la zona lombare.',
      'Il petto non si stacca mai dalla panca.',
      'Gomiti vicini al corpo = dorsali. Gomiti larghi = parte alta della schiena.',
      'Trucco: in alto tieni 1 secondo con le scapole strette.',
    ],
    seed: kg({ group: 'tirata', perHand: true, restSec: 120, subs: ['Rematore con manubrio', 'Pulley basso'],
      cues: ['Petto incollato alla panca', 'Gomiti verso i fianchi, 1 secondo in alto'] }),
  },
  {
    key: 'rem_bil', name: 'Rematore con bilanciere', muscles: 'Dorsali, romboidi, trapezio, lombari',
    howTo: 'In piedi, piedi alla larghezza delle anche, ginocchia morbide. Spingi il bacino indietro fino a portare il busto a circa 45°, schiena neutra. Tira il bilanciere verso l\'ombelico portando i gomiti indietro, poi scendi controllato.',
    tips: [
      'Più impegnativo per la zona lombare: tecnica prima del carico.',
      'Il busto resta fermo: se si alza a ogni ripetizione, stai usando lo slancio.',
      'Trucco: con presa supina (palmi in alto) sul bilanciere EZ senti di più i dorsali bassi.',
    ],
    seed: kg({ group: 'tirata', isBarbell: true, barId: 'panca', restSec: 120, subs: ['Rematore su panca inclinata con manubri'],
      cues: ['Busto a 45°, schiena neutra', 'Bilanciere verso l\'ombelico, busto fermo'] }),
  },
  {
    key: 'pulley', name: 'Pulley basso', muscles: 'Dorsali, romboidi, trapezio medio, bicipiti',
    howTo: 'Seduto, piedi sulla pedana, ginocchia leggermente piegate. Busto dritto, braccia tese in avanti. Tira la maniglia verso l\'ombelico portando i gomiti indietro e stringendo le scapole, poi torna lento lasciando che le scapole si aprano in avanti.',
    tips: [
      'Il busto si muove al massimo di pochi gradi: niente remata da canottiere.',
      'In avanti lascia allungare la schiena, ma senza curvarla.',
      'Trucco: pensa di portare i gomiti dietro di te, non le mani alla pancia.',
    ],
  },
  {
    key: 'straight_pd', name: 'Pulldown a braccia tese al cavo alto', muscles: 'Dorsali (isolamento)',
    howTo: 'In piedi davanti al cavo alto con la barra, braccia tese, busto leggermente in avanti. Gomiti morbidi e fissi, porta la barra in un arco fino alle cosce stringendo i dorsali, poi risali lento.',
    tips: [
      'Le braccia non si piegano: è un movimento di spalla, non di gomito.',
      'Ottimo come primo esercizio per "sentire" i dorsali prima della lat machine.',
      'Trucco: si fa bene anche con la corda, aprendola in fondo.',
    ],
    seed: stack({ group: 'tirata', restSec: 60, subs: ['Pullover con manubrio'],
      cues: ['Braccia tese, gomiti fermi', 'Arco fino alle cosce, risali lento'] }),
  },
  {
    key: 'face', name: 'Face pull al cavo alto', muscles: 'Deltoide posteriore, cuffia dei rotatori, trapezio medio',
    howTo: 'La carrucola del cavo alto è in alto: siediti sulla panca o mettiti in ginocchio davanti alla macchina, così la corda arriva all\'altezza della fronte. Presa con i pollici verso di te, braccia tese, tira la corda verso la fronte aprendo i gomiti in alto e ruotando le mani indietro, come per mostrare i bicipiti. Torna lento.',
    tips: [
      'Carico leggero e ripetizioni alte: è salute delle spalle, oltre che estetica.',
      'Fai una pausa di 1 secondo a fine movimento.',
      'Trucco: a fine movimento le mani stanno ai lati delle orecchie, più indietro dei gomiti.',
    ],
  },
  {
    key: 'stacco', name: 'Stacco da terra', muscles: 'Glutei, femorali, schiena, trapezi, presa',
    howTo: 'Bilanciere sopra la metà del piede, piedi alla larghezza delle anche. Piegati prendendo il bilanciere appena fuori dalle gambe. Petto alto, schiena neutra, spalle sopra il bilanciere. Spingi il pavimento con le gambe tenendo il bilanciere attaccato al corpo, finisci dritto stringendo i glutei. Scendi con lo stesso percorso.',
    tips: [
      'Schiena neutra sempre: se si curva, la serie è finita.',
      'Prima di tirare "togli il gioco": tira leggermente finché senti il bilanciere tendersi, poi parti.',
      'In alto non inarcare la schiena all\'indietro: basta stare dritti.',
      'Trucco: pensa di spingere via il pavimento, non di tirare su il bilanciere.',
    ],
  },
  {
    key: 'shrug', name: 'Scrollate con manubri', muscles: 'Trapezio superiore',
    howTo: 'In piedi, un manubrio per mano lungo i fianchi. Alza le spalle verso le orecchie dritto in verticale, tieni 1 secondo, scendi lento.',
    tips: [
      'Niente rotazioni delle spalle: solo su e giù.',
      'Braccia rilassate, come ganci.',
      'Trucco: un secondo di stretta in alto vale più di 10 kg in più.',
    ],
    seed: kg({ group: 'tirata', perHand: true, restSec: 60, subs: [],
      cues: ['Su e giù in verticale', '1 secondo in alto, discesa lenta'] }),
  },

  // ---------------- SPALLE ----------------
  {
    key: 'shoulder', name: 'Shoulder press con manubri da seduto', muscles: 'Deltoide anteriore e laterale, tricipiti',
    howTo: 'Panca a 80-90°, schiena appoggiata. Manubri all\'altezza delle spalle, gomiti leggermente in avanti rispetto al busto. Spingi in verticale fino quasi a distendere le braccia, poi scendi fino a quando i manubri arrivano all\'altezza del mento.',
    tips: [
      'Addome stretto: la zona lombare resta appoggiata, niente arco.',
      'I gomiti stanno sotto i polsi per tutto il movimento.',
      'Trucco: in alto non far toccare i manubri, così la tensione resta sulle spalle.',
    ],
  },
  {
    key: 'lento', name: 'Lento avanti con manubri in piedi', muscles: 'Deltoidi, tricipiti, core',
    howTo: 'In piedi, piedi alla larghezza delle anche, glutei e addome stretti. Spingi i manubri dalle spalle sopra la testa fino a portarli in linea con le orecchie, poi scendi controllato.',
    tips: [
      'Se la schiena si inarca, il peso è troppo: torna alla versione seduta.',
      'Testa che "passa" leggermente avanti in alto.',
      'Trucco: stringi forte i manubri, la spalla diventa più stabile.',
    ],
  },
  {
    key: 'military', name: 'Military press con bilanciere', muscles: 'Deltoidi, tricipiti, core',
    howTo: 'In piedi, bilanciere sulle clavicole, presa poco più larga delle spalle. Glutei e addome stretti, spingi in verticale spostando la testa indietro per far passare il bilanciere, poi riporta la testa sotto il bilanciere in alto.',
    tips: [
      'Senza rack devi portare il bilanciere sulle spalle da terra (girata): usa carichi che controlli.',
      'Niente spinta delle gambe: quello è un altro esercizio.',
      'Trucco: gomiti leggermente davanti al bilanciere alla partenza.',
    ],
  },
  {
    key: 'alzate', name: 'Alzate laterali con manubri', muscles: 'Deltoide laterale (spalle larghe)',
    howTo: 'In piedi, un manubrio per mano, busto leggermente in avanti. Gomiti morbidi, alza le braccia di lato fino all\'altezza delle spalle, guidando con i gomiti. Scendi in 2-3 secondi.',
    tips: [
      'È l\'esercizio che rende le spalle larghe: peso leggero, ripetizioni alte, tecnica perfetta.',
      'Mano neutra: non ruotare il pollice verso il basso (il vecchio "versare la bottiglia"), irrita la spalla.',
      'Niente slancio con il busto: se dondoli, scendi di peso.',
      'Trucco: immagina di spingere i manubri verso le pareti, non verso il soffitto.',
    ],
    seed: kg({ group: 'spinta', perHand: true, increment: 0.5, restSec: 60, subs: ['Alzate laterali al cavo basso'],
      cues: ['Guida con i gomiti fino all\'altezza delle spalle', 'Discesa in 2-3 secondi, niente slancio'] }),
  },
  {
    key: 'alzate_cavo', name: 'Alzate laterali al cavo basso', muscles: 'Deltoide laterale',
    howTo: 'In piedi di fianco al cavo basso, la maniglia nella mano lontana dalla macchina, il cavo passa davanti al corpo. Alza il braccio di lato fino all\'altezza della spalla e scendi lento. Un braccio alla volta: le ripetizioni indicate sono per braccio.',
    tips: [
      'Il cavo tiene tensione anche in basso, dove il manubrio non lavora.',
      'Con blocchi da 15 lb anche 1 blocco può essere tanto: allontanati o avvicinati alla macchina per regolare la difficoltà.',
      'Trucco: tieniti alla macchina con l\'altra mano e inclina leggermente il corpo lontano.',
    ],
    seed: stack({ group: 'spinta', perHand: true, restSec: 45, subs: ['Alzate laterali con manubri'],
      cues: ['Cavo davanti al corpo, un braccio alla volta', 'Fino all\'altezza della spalla, discesa lenta'] }),
  },
  {
    key: 'alzate_post', name: 'Alzate posteriori su panca inclinata', muscles: 'Deltoide posteriore, trapezio medio',
    howTo: 'Panca a 30-45°, sdraiato a pancia in giù. Un manubrio per mano a braccia distese, gomiti morbidi. Apri le braccia di lato fino all\'altezza delle spalle, poi scendi lento.',
    tips: [
      'Pesi molto leggeri: il deltoide posteriore è piccolo.',
      'Non stringere le scapole a fondo, altrimenti lavora il trapezio e non la spalla.',
      'Trucco: pensa di allontanare i manubri verso le pareti, non di tirarli verso l\'alto.',
    ],
    seed: kg({ group: 'tirata', perHand: true, increment: 0.5, restSec: 60, subs: ['Face pull al cavo alto'],
      cues: ['Petto sulla panca, gomiti morbidi', 'Apri fino all\'altezza delle spalle'] }),
  },

  // ---------------- BICIPITI ----------------
  {
    key: 'curl', name: 'Curl con bilanciere EZ', muscles: 'Bicipiti, brachiale',
    howTo: 'In piedi, presa sulle curve interne del bilanciere EZ. Gomiti fermi lungo i fianchi, piega le braccia fino a portare il bilanciere all\'altezza delle spalle, stringi, poi scendi lento fino a braccia distese.',
    tips: [
      'I gomiti non vanno avanti: se si spostano, lavorano le spalle.',
      'Niente slancio con la schiena. Schiena al muro se serve.',
      'Trucco: scendi in 3 secondi. Il bicipite cresce molto in discesa.',
    ],
  },
  {
    key: 'curl_incl', name: 'Curl con manubri su panca inclinata', muscles: 'Bicipiti (capo lungo, in allungamento)',
    howTo: 'Panca a 45-60°, schiena appoggiata, braccia che pendono dietro la linea del busto. Piega le braccia senza portare avanti i gomiti, poi scendi lento fino in fondo.',
    tips: [
      'L\'allungamento in basso è il punto forte di questo esercizio: scendi fino in fondo.',
      'Peso più basso del curl in piedi: è normale.',
      'Trucco: ruota il palmo verso l\'alto mentre sali.',
    ],
    seed: kg({ group: 'tirata', perHand: true, restSec: 60, subs: ['Curl con bilanciere EZ', 'Curl al cavo basso'],
      cues: ['Braccia dietro la linea del busto', 'Gomiti fermi, scendi fino in fondo'] }),
  },
  {
    key: 'hammer', name: 'Curl a martello con manubri', muscles: 'Brachiale, brachioradiale, bicipiti',
    howTo: 'In piedi, manubri con i palmi che si guardano. Gomiti fermi ai fianchi, piega le braccia mantenendo la presa neutra, poi scendi lento.',
    tips: [
      'Rende il braccio più spesso visto di fronte e rinforza l\'avambraccio.',
      'Si può fare alternato o insieme: insieme è più onesto.',
      'Trucco: porta il manubrio verso la spalla opposta (cross body) per sentire di più il brachiale.',
    ],
    seed: kg({ group: 'tirata', perHand: true, restSec: 60, subs: ['Curl con bilanciere EZ'],
      cues: ['Palmi che si guardano, gomiti fermi', 'Discesa lenta'] }),
  },
  {
    key: 'curl_cavo', name: 'Curl al cavo basso', muscles: 'Bicipiti',
    howTo: 'In piedi davanti al cavo basso con la barra dritta o EZ. Un passo indietro, gomiti fermi ai fianchi, piega le braccia fino a portare la barra al petto, poi scendi lento.',
    tips: [
      'Il cavo tiene tensione anche in basso: ottimo per finire la seduta.',
      'Un passo indietro dalla macchina rende l\'esercizio più duro in basso.',
      'Trucco: ultima serie, alla fine fai 3-4 mezze ripetizioni nella parte bassa.',
    ],
  },

  // ---------------- TRICIPITI ----------------
  {
    key: 'french_cavo', name: 'French press al cavo basso', match: /french|estension.*sopra|overhead/i,
    muscles: 'Tricipiti, soprattutto il capo lungo (quello più grande)',
    howTo: 'Aggancia la corda (o la barra EZ/dritta) al cavo basso. Prendila, girati di spalle alla macchina e fai un passo avanti, un piede davanti all\'altro per avere stabilità. Porta le mani dietro la testa con i gomiti piegati che puntano in alto, busto leggermente inclinato in avanti. Da qui distendi le braccia sopra la testa e in avanti, muovendo solo l\'avambraccio, poi torna indietro lento finché senti il tricipite allungarsi bene dietro la testa.',
    tips: [
      'Perché funziona: con le braccia sopra la testa il capo lungo del tricipite (il più grande) lavora in allungamento. Uno studio del 2023 (Maeo e colleghi) ha trovato circa una volta e mezza la crescita rispetto al pushdown.',
      'Gomiti fermi e stretti: puntano in avanti-alto e non si aprono a ventaglio. Se si aprono, il peso è troppo.',
      'Il braccio sopra il gomito non si muove: si piega e si distende solo il gomito.',
      'Discesa in 2-3 secondi e una mini pausa nel punto di massimo allungamento. Lì sta il lavoro.',
      'Addome stretto e costole giù: se la schiena si inarca, stai compensando con la schiena.',
      'Con la corda, in fondo apri leggermente le mani: contrazione più forte.',
      'Versione da seduto: panca dritta di schiena al cavo basso. Più stabile, e il carico va tutto sul tricipite.',
      'Blocchi da 15 lb: il salto è grande per un esercizio piccolo. Lavora tra 10 e 20 ripetizioni e aggiungi un blocco solo quando fai 20 in tutte le serie. Trucco da palestra: aggancia un disco da 1 kg al perno del pacco per fare un salto più piccolo.',
      'Se senti fastidio al gomito: più ripetizioni, meno carico, riscaldamento con una serie leggera da 20.',
    ],
    seed: stack({ group: 'spinta', restSec: 75, subs: ['Pushdown al cavo alto', 'French press con bilanciere EZ'],
      cues: ['Gomiti stretti che puntano in alto, fermi', 'Discesa lenta fino al massimo allungamento dietro la testa'] }),
  },
  {
    key: 'french_ez', name: 'French press con bilanciere EZ', muscles: 'Tricipiti',
    howTo: 'Sdraiato sulla panca piana con il bilanciere EZ a braccia tese sopra il petto. Inclina leggermente le braccia verso la testa. Piega solo i gomiti portando il bilanciere dietro la fronte, poi distendi.',
    tips: [
      'Portare il bilanciere dietro la testa (non sulla fronte) allunga di più il tricipite ed è più gentile per i gomiti.',
      'Gomiti stretti, non si aprono.',
      'Trucco: se senti il gomito, passa alla versione al cavo basso, che è più morbida sulle articolazioni.',
    ],
    seed: kg({ group: 'spinta', isBarbell: true, barId: 'ez', restSec: 75, subs: ['French press al cavo basso'],
      cues: ['Braccia leggermente inclinate verso la testa', 'Si piegano solo i gomiti, dietro la fronte'] }),
  },
  {
    key: 'pushdown', name: 'Pushdown al cavo alto', muscles: 'Tricipiti (capo laterale e mediale)',
    howTo: 'In piedi davanti al cavo alto con la corda o la barra. Gomiti incollati ai fianchi, spingi verso il basso fino a distendere del tutto le braccia, poi risali fino a quando l\'avambraccio supera l\'orizzontale.',
    tips: [
      'I gomiti non si muovono: se avanzano, stai usando le spalle.',
      'Con la corda apri le mani in fondo.',
      'Trucco: busto leggermente avanti e sguardo dritto, così non usi il peso del corpo.',
    ],
  },
  {
    key: 'panca_stretta', name: 'Panca presa stretta', muscles: 'Tricipiti, petto',
    howTo: 'Come la panca piana ma con le mani alla larghezza delle spalle. Gomiti vicini al busto, scendi al basso petto e spingi.',
    tips: [
      'Non stringere troppo le mani: larghezza spalle basta e salva i polsi.',
      'Ottima per spingere carichi buoni sui tricipiti.',
      'Trucco: pensa di "spezzare" il bilanciere verso l\'esterno.',
    ],
    seed: kg({ group: 'spinta', isBarbell: true, barId: 'panca', restSec: 120, subs: ['Dip alle parallele'],
      cues: ['Mani alla larghezza delle spalle', 'Gomiti vicini al busto, bilanciere al basso petto'] }),
  },

  // ---------------- GAMBE ----------------
  {
    key: 'goblet', name: 'Goblet squat', muscles: 'Quadricipiti, glutei, adduttori',
    howTo: 'In piedi con i piedi poco più larghi delle anche, punte leggermente in fuori. Tieni un manubrio verticale contro lo sterno. Scendi tra le gambe con il busto dritto finché i gomiti sfiorano le ginocchia, poi spingi su.',
    tips: [
      'Talloni sempre a terra. Se si alzano, metti un disco sotto i talloni.',
      'Le ginocchia seguono le punte dei piedi.',
      'Trucco: quando il manubrio diventa scomodo da tenere, passa allo split squat bulgaro: è lì che le gambe crescono senza rack.',
    ],
  },
  {
    key: 'bulgaro', name: 'Split squat bulgaro con manubri', muscles: 'Quadricipiti, glutei',
    howTo: 'Di spalle alla panca, appoggia il collo del piede posteriore sulla panca. Il piede anteriore è circa un passo grande avanti. Un manubrio per mano. Scendi in verticale finché il ginocchio posteriore quasi tocca terra, poi spingi con la gamba davanti. Le ripetizioni indicate sono per gamba.',
    tips: [
      'È il re delle gambe in casa senza rack: lavora come uno squat pesante con metà del carico.',
      'Piede avanti lontano = più glutei. Piede avanti vicino = più quadricipiti.',
      'Fai prima tutte le ripetizioni con la gamba più debole, poi le stesse con l\'altra.',
      'Trucco: le prime volte usa solo il corpo o manubri leggeri. L\'equilibrio arriva in 2-3 sedute.',
    ],
    seed: kg({ group: 'gambe', perHand: true, restSec: 120, subs: ['Split squat con manubri', 'Goblet squat'],
      cues: ['Piede dietro sulla panca, scendi in verticale', 'Spingi con la gamba davanti'] }),
  },
  {
    key: 'split', name: 'Split squat con manubri', muscles: 'Quadricipiti, glutei',
    howTo: 'In piedi in posizione di affondo, un piede avanti e uno indietro, entrambi a terra. Un manubrio per mano. Scendi in verticale fino a portare il ginocchio posteriore vicino al pavimento, poi risali. Le ripetizioni indicate sono per gamba.',
    tips: [
      'Busto dritto, il movimento è su e giù, non avanti e indietro.',
      'Ginocchio davanti in linea con il piede.',
      'Trucco: è la versione facile del bulgaro. Quando la padroneggi, alza il piede posteriore sulla panca.',
    ],
  },
  {
    key: 'affondi', name: 'Affondi indietro con manubri', muscles: 'Quadricipiti, glutei',
    howTo: 'In piedi con un manubrio per mano. Fai un passo indietro e scendi finché il ginocchio posteriore sfiora il pavimento, poi spingi con il piede davanti per tornare in piedi. Alterna le gambe: le ripetizioni indicate sono per gamba.',
    tips: [
      'Più gentile per le ginocchia degli affondi in avanti.',
      'Il peso resta sul tallone della gamba davanti.',
      'Trucco: dopo una partita di calcio scegli questi al posto del bulgaro, stancano meno.',
    ],
    seed: kg({ group: 'gambe', perHand: true, restSec: 90, subs: ['Split squat con manubri'],
      cues: ['Passo indietro, ginocchio vicino al pavimento', 'Spingi col tallone davanti'] }),
  },
  {
    key: 'step', name: 'Step-up sulla panca', muscles: 'Quadricipiti, glutei',
    howTo: 'Davanti alla panca piana, un manubrio per mano. Appoggia un piede intero sulla panca e sali spingendo solo con quella gamba, senza darti la spinta con il piede a terra. Scendi lento. Le ripetizioni indicate sono per gamba.',
    tips: [
      'Controlla che la panca sia stabile prima di salire.',
      'La gamba a terra è solo un appoggio, non spinge.',
      'Trucco: scendi in 3 secondi, è la parte più allenante.',
    ],
    seed: kg({ group: 'gambe', perHand: true, restSec: 90, subs: ['Split squat bulgaro con manubri'],
      cues: ['Piede intero sulla panca', 'Sali solo con la gamba sopra, scendi lento'] }),
  },
  {
    key: 'legext', name: 'Leg extension', muscles: 'Quadricipiti (isolamento, soprattutto il retto femorale)',
    howTo: 'Seduto con la schiena appoggiata, il ginocchio allineato al perno della macchina, il cuscinetto sopra le caviglie. Distendi le gambe fino in alto, tieni 1 secondo, scendi lento.',
    tips: [
      'Niente scatti: le ginocchia ringraziano.',
      'Tieniti alle maniglie per non sollevare il bacino.',
      'Trucco: punte dei piedi verso di te e un secondo di stretta in alto.',
    ],
  },
  {
    key: 'legcurl', name: 'Leg curl a una gamba', muscles: 'Femorali',
    howTo: 'Con l\'adattamento della leg extension per il leg curl, lavora una gamba alla volta. Bacino fermo, piega la gamba portando il tallone verso il gluteo, poi torna giù in 2-3 secondi. Le ripetizioni indicate sono per gamba.',
    tips: [
      'Il bacino non si alza e la schiena non si inarca.',
      'Punte verso di te: i femorali lavorano meglio.',
      'Trucco: fai prima la gamba più debole.',
    ],
  },
  {
    key: 'rdl', name: 'Stacco rumeno con manubri', muscles: 'Femorali, glutei, lombari',
    howTo: 'In piedi con un manubrio per mano davanti alle cosce. Ginocchia morbide e ferme, spingi il bacino indietro facendo scendere i manubri lungo le gambe con la schiena neutra, fino a sentire un forte allungamento dietro le cosce (di solito sotto il ginocchio). Torna su spingendo il bacino in avanti.',
    tips: [
      'Il movimento è del bacino che va indietro, non della schiena che si piega.',
      'I manubri sfiorano le gambe per tutto il tempo.',
      'Fermati dove senti l\'allungamento: scendere di più curvando la schiena non serve.',
      'Trucco: immagina di chiudere una porta dietro di te con il sedere.',
    ],
  },
  {
    key: 'rdl_bil', name: 'Stacco rumeno con bilanciere', muscles: 'Femorali, glutei, lombari',
    howTo: 'Come lo stacco rumeno con manubri, ma con il bilanciere tenuto davanti alle cosce. Si parte in piedi: prendi il bilanciere con uno stacco da terra, poi fai le ripetizioni dall\'alto.',
    tips: [
      'Permette di caricare di più quando i manubri non bastano più.',
      'Bilanciere attaccato alle gambe.',
      'Trucco: spalle indietro e "ascelle che stringono": il bilanciere resta vicino.',
    ],
    seed: kg({ group: 'gambe', isBarbell: true, barId: 'stacchi', restSec: 120, subs: ['Stacco rumeno con manubri'],
      cues: ['Bacino indietro, schiena neutra', 'Bilanciere attaccato alle gambe'] }),
  },
  {
    key: 'hipthrust', name: 'Hip thrust con bilanciere', muscles: 'Glutei, femorali',
    howTo: 'Seduto a terra con la parte alta della schiena appoggiata al lato lungo della panca. Bilanciere sopra il bacino (con un asciugamano arrotolato). Piedi a terra alla larghezza delle anche. Spingi il bacino verso l\'alto finché il busto è parallelo al pavimento, stringi i glutei, scendi.',
    tips: [
      'In alto le tibie sono verticali: se non lo sono, sposta i piedi.',
      'Mento verso il petto, sguardo in avanti: la schiena non si inarca.',
      'Senza rack e con dischi piccoli il bilanciere sta basso e non rotola sopra le cosce: da seduto prendilo con le mani, appoggialo sulle cosce e fallo scivolare sul bacino. Quando diventa troppo pesante da sollevare così, usa un manubrio pesante sul bacino.',
    ],
    seed: kg({ group: 'gambe', isBarbell: true, barId: 'stacchi', restSec: 90, subs: ['Stacco rumeno con manubri'],
      cues: ['Schiena alta sulla panca, tibie verticali in alto', 'Stringi i glutei, mento giù'] }),
  },
  {
    key: 'pullthrough', name: 'Pull-through al cavo basso', muscles: 'Glutei, femorali',
    howTo: 'Di spalle al cavo basso con la corda tra le gambe. Fai due passi avanti. Spingi il bacino indietro lasciando passare la corda tra le gambe, poi torna in piedi spingendo il bacino in avanti e stringendo i glutei.',
    tips: [
      'È uno stacco rumeno guidato dal cavo: ottimo per imparare a muovere il bacino.',
      'Le braccia non tirano, sono solo un collegamento.',
      'Trucco: utile il giorno dopo il calcio, quando la schiena è stanca.',
    ],
    seed: stack({ group: 'gambe', restSec: 75, subs: ['Stacco rumeno con manubri'],
      cues: ['Bacino indietro, corda tra le gambe', 'Torna su spingendo il bacino, stringi i glutei'] }),
  },
  {
    key: 'calf', name: 'Calf raise in piedi a una gamba', muscles: 'Polpacci',
    howTo: 'In piedi su un disco o un gradino con l\'avampiede, un manubrio nella mano dello stesso lato, l\'altra mano appoggiata al muro. Scendi con il tallone fino in fondo, tieni 1 secondo, poi sali sulle punte il più in alto possibile. Le ripetizioni indicate sono per gamba.',
    tips: [
      'La pausa in basso è fondamentale: toglie il rimbalzo del tendine.',
      'Ripetizioni lente, 10-20.',
      'Trucco: il calcio allena già i polpacci, quindi bastano 2-3 serie a settimana fatte bene.',
    ],
    seed: kg({ group: 'gambe', perHand: true, restSec: 45, subs: [],
      cues: ['Scendi fino in fondo e tieni 1 secondo', 'Sali sulle punte più in alto possibile'] }),
  },

  // ---------------- POLPACCIO: RINFORZO GRADUALE ----------------
  {
    key: 'calf_due', name: 'Calf raise a due gambe', muscles: 'Polpacci (gastrocnemio)',
    howTo: 'In piedi a terra, ginocchia tese, un dito al muro per l\'equilibrio. Sali sulle punte in 2 secondi, fermo 1 secondo in alto, scendi in 3 secondi. Il peso resta uguale sui due piedi.',
    tips: [
      'Controlla di non spostare il peso sul destro: il sinistro deve lavorare quanto lui.',
      'Niente rialzo sotto le punte: il polpaccio allungato sotto carico arriva solo più avanti.',
      'Quando 15 ripetizioni sono facili per due sedute, tieni due manubri leggeri.',
    ],
    seed: kg({ group: 'gambe', perHand: true, restSec: 60, subs: ['Calf isometrico a due gambe'],
      cues: ['2 secondi su, 1 fermo, 3 giù', 'Peso uguale su sinistro e destro'] }),
  },
  {
    key: 'calf_uno', name: 'Calf raise lento a una gamba', muscles: 'Polpacci (gastrocnemio)',
    howTo: 'In piedi a terra su una gamba, ginocchio teso, mani al muro. Sali in 2 secondi, fermo 1 secondo in alto, scendi in 3 secondi. Fai prima tutta la serie con il sinistro, poi il destro. Le ripetizioni sono per gamba.',
    tips: [
      'Comincia sempre dal sinistro. Il destro fa le stesse ripetizioni con lo stesso peso, mai di più.',
      'Fermati quando perdi altezza o quando ti restano 3 ripetizioni.',
      'Se tira in modo netto chiudi l\'esercizio: non è il giorno per insistere.',
    ],
    seed: kg({ group: 'gambe', perHand: true, restSec: 60, subs: ['Calf raise a due gambe', 'Calf isometrico a due gambe'],
      cues: ['Prima il sinistro, poi il destro uguale', '2 secondi su, 1 fermo, 3 giù'] }),
  },
  {
    key: 'soleo', name: 'Soleo seduto con manubrio', muscles: 'Polpacci (soleo)',
    howTo: 'Seduto sulla panca, ginocchia a 90 gradi, piedi a terra. Appoggia il manubrio sulla coscia vicino al ginocchio. Alza il tallone in 2 secondi, fermo 1 secondo, scendi in 3 secondi. Nella fase base lavorano le due gambe insieme, poi una alla volta: prima il sinistro.',
    tips: [
      'Con il ginocchio piegato lavora il soleo, il muscolo profondo del polpaccio che regge la corsa.',
      'Il peso indicato è quello su ogni gamba. Metti un asciugamano piegato sotto il manubrio.',
      'Si può fare tra una serie e l\'altra di panca e rematore, per risparmiare tempo.',
    ],
    seed: kg({ group: 'gambe', restSec: 60, subs: ['Calf raise a due gambe'],
      cues: ['Manubrio vicino al ginocchio', 'Lento: 2 su, 1 fermo, 3 giù'] }),
  },
  {
    key: 'calf_iso', name: 'Calf isometrico a due gambe', muscles: 'Polpacci',
    howTo: 'In piedi a terra, un dito al muro. Alza i talloni a metà altezza e resta fermo per il tempo indicato, con il peso uguale sui due piedi.',
    tips: [
      'È la versione più leggera: si fa anche prima del calcio o a due giorni dalla partita.',
      'Deve essere un lavoro tranquillo, senza dolore né tremori forti.',
    ],
    seed: kg({ group: 'gambe', type: 'time', bodyweight: true, increment: 0, restSec: 45, subs: [],
      cues: ['Talloni a metà altezza, fermo', 'Peso uguale sui due piedi'] }),
  },
  {
    key: 'calf_iso_uno', name: 'Calf isometrico a una gamba', muscles: 'Polpacci',
    howTo: 'In piedi a terra su una gamba, mani al muro. Alza il tallone a metà altezza e resta fermo per il tempo indicato. Prima il sinistro, poi il destro con lo stesso tempo.',
    tips: ['Se il tallone scende prima del tempo, fermati lì.', 'Il destro non fa mai più del sinistro.'],
    seed: kg({ group: 'gambe', type: 'time', bodyweight: true, increment: 0, restSec: 45, subs: ['Calf isometrico a due gambe'],
      cues: ['Tallone a metà altezza, fermo', 'Prima il sinistro, poi il destro uguale'] }),
  },

  // ---------------- CALCIO: POTENZA E PREVENZIONE ----------------
  {
    key: 'squat_jump', name: 'Squat jump', muscles: 'Quadricipiti, glutei, polpacci (potenza)',
    howTo: 'In piedi, piedi alla larghezza delle anche. Scendi veloce a un quarto di squat, braccia indietro, e salta più in alto che puoi spingendo con tutto il piede e lanciando le braccia in alto. Atterra morbido sugli avampiedi con le ginocchia piegate, fermati, risistemati e ripeti.',
    tips: [
      'Serve per lo scatto e il salto di testa: conta la velocità, non la fatica. Ogni salto al massimo, poi pausa.',
      'Si fa all\'inizio della seduta, da riposato, dopo il riscaldamento.',
      'Atterraggio silenzioso: ginocchia in linea con le punte, mai verso l\'interno.',
      'Trucco: se il soffitto è basso, salta a gambe tese con le punte (pogo) o fai salti in lungo da fermo.',
    ],
    seed: body({ group: 'gambe', restSec: 90, subs: ['Salti laterali (skater)'],
      cues: ['Mezzo squat veloce e salta al massimo', 'Atterra morbido, fermati, riparti'] }),
  },
  {
    key: 'skater', name: 'Salti laterali (skater)', muscles: 'Glutei, quadricipiti, adduttori (cambi di direzione)',
    howTo: 'In piedi su una gamba. Spingi di lato e atterra sull\'altra gamba, a 1-1,5 metri, ginocchio piegato e busto leggermente in avanti. Fermati un secondo in equilibrio e salta dall\'altra parte. Una ripetizione = un salto a destra e uno a sinistra.',
    tips: [
      'È il gesto del cambio di direzione nel calcio: allena la spinta laterale e l\'atterraggio su una gamba.',
      'Prima la stabilità: atterra fermo per 1 secondo. Quando sei solido, collega i salti senza pausa.',
      'Trucco: in poco spazio basta un metro, conta di più atterrare bene che saltare lontano.',
    ],
    seed: body({ group: 'gambe', restSec: 90, subs: ['Squat jump'],
      cues: ['Spingi di lato, atterra su una gamba', 'Fermo 1 secondo, ginocchio in linea'] }),
  },
  {
    key: 'nordic', name: 'Nordic curl', muscles: 'Femorali (prevenzione stiramenti)',
    howTo: 'In ginocchio su un cuscino, talloni bloccati (sotto il cuscinetto della leg extension se regge, o sotto un bilanciere carico con un asciugamano). Corpo dritto dalle ginocchia alla testa, glutei stretti. Scendi in avanti il più lentamente possibile frenando con i femorali, appoggia le mani a terra all\'ultimo, spingiti su con le mani e ripeti.',
    tips: [
      'È l\'esercizio con le prove più forti contro lo stiramento dei femorali nei calciatori: è nel programma FIFA 11+.',
      'Conta la discesa: 3-5 secondi. All\'inizio cadrai presto, è normale. Ogni settimana resisti un po\' più in basso.',
      'Mai il giorno prima della partita: lascia i femorali indolenziti per 1-2 giorni le prime volte.',
      'Trucco: le prime settimane fai solo 3-4 ripetizioni per serie. I femorali si adattano in fretta e il dolore del giorno dopo sparisce.',
    ],
    seed: body({ group: 'gambe', restSec: 120, subs: ['Leg curl a una gamba', 'Stacco rumeno con manubri'],
      cues: ['Talloni bloccati, corpo dritto', 'Scendi lentissimo, mani a terra all\'ultimo'] }),
  },
  {
    key: 'copenhagen', name: 'Copenhagen plank', muscles: 'Adduttori (inguine), obliqui',
    howTo: 'Plank laterale con l\'avambraccio a terra e la gamba di sopra appoggiata sulla panca (all\'inizio con il ginocchio sulla panca, poi con la caviglia). La gamba di sotto resta libera o sfiora il pavimento. Alza il bacino finché il corpo è in linea e tieni, spingendo la gamba di sopra contro la panca. Il tempo indicato è per lato: fai un lato, poi l\'altro.',
    tips: [
      'Riduce molto gli infortuni all\'inguine (pubalgia, adduttori), tra i più comuni nel calcio.',
      'Inizia con il ginocchio sulla panca: è molto più facile. Passa alla caviglia quando tieni 30 secondi per lato.',
      'Trucco: per renderlo più duro, alza e abbassa il bacino lentamente invece di tenere fermo.',
    ],
    seed: kg({ group: 'core', type: 'time', bodyweight: true, increment: 5, restSec: 60, subs: ['Plank laterale'],
      cues: ['Gamba di sopra sulla panca, bacino in linea', 'Spingi la gamba contro la panca e tieni'] }),
  },

  // ---------------- CORE ----------------
  {
    key: 'plank', name: 'Plank', muscles: 'Addominali, core',
    howTo: 'Avambracci a terra sotto le spalle, corpo in linea da testa a talloni. Stringi glutei e addome come se dovessi ricevere un pugno, respira con calma.',
    tips: [
      'Il bacino non cede e non sale.',
      'Meglio 30 secondi perfetti che 2 minuti con la schiena che cede.',
      'Trucco: spingi i gomiti verso i piedi senza muoverli. Diventa durissimo in 10 secondi.',
    ],
  },
  {
    key: 'plank_lat', name: 'Plank laterale', muscles: 'Obliqui, quadrato dei lombi, glutei',
    howTo: 'Di fianco, gomito sotto la spalla, piedi uno sopra l\'altro. Alza il bacino finché il corpo è in linea e tieni.',
    tips: ['Il bacino resta alto e non va indietro.', 'Trucco: alza la gamba sopra per renderlo più difficile.'],
  },
  {
    key: 'knee', name: 'Knee raise alla sbarra', muscles: 'Addominali bassi, flessori dell\'anca',
    howTo: 'Appeso alla sbarra con le spalle attive. Porta le ginocchia al petto arrotolando il bacino verso l\'alto, poi scendi lento senza dondolare.',
    tips: [
      'Il bacino deve arrotolarsi: alzare solo le ginocchia allena le anche, non l\'addome.',
      'Trucco: se la presa cede prima degli addominali, falli alle parallele dei dip, appoggiato sugli avambracci.',
    ],
  },
  {
    key: 'leg_raise', name: 'Leg raise alla sbarra', muscles: 'Addominali, flessori dell\'anca',
    howTo: 'Appeso alla sbarra, gambe tese. Alza le gambe fino all\'orizzontale o più in alto arrotolando il bacino, poi scendi lento.',
    tips: ['È la versione difficile del knee raise: passa qui quando fai 15 knee raise pulite.', 'Trucco: niente dondolio, ogni ripetizione parte da ferma.'],
    seed: body({ group: 'core', restSec: 60, subs: ['Knee raise alla sbarra'],
      cues: ['Gambe tese, bacino che si arrotola', 'Niente dondolio'] }),
  },
  {
    key: 'crunch_cavo', name: 'Crunch al cavo alto', muscles: 'Addominali (retto)',
    howTo: 'In ginocchio davanti al cavo alto, la corda tenuta ai lati della testa. Fianchi fermi, arrotola il busto portando i gomiti verso le cosce, contraendo gli addominali. Torna su lento.',
    tips: [
      'L\'addome è un muscolo come gli altri: con un carico che sale cresce di più degli esercizi a corpo libero.',
      'I fianchi non si muovono: se ti siedi sui talloni, stai usando il peso del corpo.',
      'Trucco: espira tutta l\'aria mentre scendi.',
    ],
    seed: stack({ group: 'core', restSec: 60, subs: ['Knee raise alla sbarra', 'Plank'],
      cues: ['Fianchi fermi, arrotola il busto', 'Gomiti verso le cosce, espira'] }),
  },
  {
    key: 'pallof', name: 'Pallof press al cavo', muscles: 'Core anti-rotazione, obliqui',
    howTo: 'In ginocchio di fianco alla multifunzione, il cavo deve tirarti di lato. Maniglia con due mani al centro del petto, spostati un po\' lontano dalla macchina finché senti la tensione. Spingi le braccia in avanti e resisti alla rotazione, tieni 2 secondi, torna. Fai tutte le ripetizioni su un lato, poi girati.',
    tips: ['Il busto non ruota mai verso la macchina.', 'Trucco: ottimo per il calcio, rinforza i cambi di direzione.'],
    seed: stack({ group: 'core', restSec: 45, subs: ['Plank laterale'],
      cues: ['In ginocchio di fianco al cavo alto, braccia avanti', 'Resisti alla rotazione, 2 secondi'] }),
  },
  {
    key: 'deadbug', name: 'Dead bug', muscles: 'Addominali profondi',
    howTo: 'Sdraiato sulla schiena, braccia verso il soffitto e ginocchia a 90°. Schiaccia la zona lombare a terra. Distendi un braccio e la gamba opposta lentamente senza staccare la schiena, torna e cambia lato.',
    tips: ['Lento è meglio.', 'Trucco: se la schiena si stacca, distendi meno la gamba.'],
  },
];

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Trova l'esercizio del catalogo che corrisponde a una voce della guida. */
export function findExercise<T extends Pick<Exercise, 'name'> & { archived?: boolean }>(list: T[], g: GuideEntry): T | undefined {
  const n = norm(g.name);
  const exact = list.find((e) => norm(e.name) === n);
  if (exact) return exact;
  if (g.match) {
    const re = g.match;
    // es. "French press al cavo" scritto a mano: deve parlare di french press e di cavo
    if (g.key === 'french_cavo') return list.find((e) => re.test(e.name) && /cavo|pulley|corda/i.test(e.name));
    return list.find((e) => re.test(e.name));
  }
  return undefined;
}

export function guideFor(name: string): GuideEntry | undefined {
  const n = norm(name);
  return GUIDE.find((g) => norm(g.name) === n) ?? GUIDE.find((g) => findExercise([{ name }], g));
}
