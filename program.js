/*
 * SCHEDA PERSONALE · Ipertrofia · rotazione A → B → C
 * Rientro dopo uno stop · priorità: petto, braccia, gambe · niente squat
 * Circa 75 minuti a seduta, recuperi pieni senza superserie
 *
 * La rotazione non è legata ai giorni della settimana: fai sempre l'allenamento
 * successivo a quello dell'ultima volta (A, B, C, A, ...). Ideale 3 volte a settimana;
 * se riesci ad andare 4 volte la rotazione continua da sola.
 *
 * Campi di ogni esercizio:
 *   id, name, muscle, sets, reps [min, max], rir, rest (s), inc (kg)
 *   technique "normal" | "ladder" (scala ascendente) | "drop" | "myo" | "partials"
 *   ladder    gradini della scala (es. [3,4,5,6,7]) · cycles: cicli · miniRest: pausa tra i gradini (s)
 *   unilateral  true = un braccio alla volta: scala completa con il sinistro, poi con il destro
 *   img       nome delle foto in img/ (<img>-0.jpg partenza, <img>-1.jpg arrivo)
 *   notes     indicazioni di esecuzione
 */
window.PROGRAM = {
  name: "Scheda ipertrofia · A/B/C",
  weeklySetTarget: [10, 20],
  // dopo uno stop: per 14 giorni l'app chiede 1 ripetizione in più in canna
  reentryDays: 14,
  days: [
    {
      id: "a",
      name: "Allenamento A",
      focus: "Petto · Quadricipiti · Braccia",
      exercises: [
        { id: "panca-piana", name: "Panca piana bilanciere", muscle: "Petto", sets: 3, reps: [6, 10], rir: 2, rest: 180, inc: 2.5, technique: "normal", img: "Barbell_Bench_Press_-_Medium_Grip",
          notes: "Scapole addotte e depresse, piedi spinti a terra. Scendi in 2 secondi fino a sfiorare il petto. Con polsi sottili usa i polsini: bilanciere sopra l'avambraccio, non sulle dita." },
        { id: "pressa", name: "Pressa 45°", muscle: "Quadricipiti", sets: 3, reps: [8, 12], rir: 2, rest: 180, inc: 5, technique: "normal", img: "Leg_Press",
          notes: "Piedi a metà pedana, larghezza spalle. Scendi più in basso che puoi senza staccare il bacino dallo schienale." },
        { id: "lat-presa-larga", name: "Lat machine classica (presa larga)", muscle: "Dorso", sets: 3, reps: [8, 12], rir: 1, rest: 120, inc: 2.5, technique: "normal", img: "Wide-Grip_Lat_Pulldown",
          notes: "Mani poco più larghe delle spalle, non all'estremità della barra: troppo larga accorcia il movimento. In alto lascia salire le spalle e allunga bene il dorsale; tira al petto alto con il petto in fuori." },
        { id: "croci-manubri-inclinata", name: "Croci manubri panca inclinata 30°", muscle: "Petto", sets: 2, reps: [10, 15], rir: 1, rest: 120, inc: 2, technique: "normal", img: "Incline_Dumbbell_Flyes",
          notes: "Ti basta una panca e due manubri, niente attesa ai cavi. Gomiti leggermente piegati e fermi; scendi finché senti il petto ben allungato, è lì che cresce di più. Risali fermandoti prima che i manubri si tocchino." },
        { id: "leg-extension", name: "Leg extension", muscle: "Quadricipiti", sets: 3, reps: [10, 15], rir: 1, rest: 120, inc: 2.5, technique: "normal", img: "Leg_Extensions",
          notes: "Schienale un po' reclinato se la macchina lo permette. Un secondo di pausa in alto, discesa lenta." },
        { id: "curl-panca-inclinata", name: "Curl manubri panca inclinata", muscle: "Bicipiti", sets: 2, cycles: 2, ladder: [3, 4, 5, 6, 7], miniRest: 15, reps: [3, 7], rir: 0, rest: 120, inc: 2, technique: "ladder", img: "Incline_Dumbbell_Curl",
          notes: "Scala ascendente con lo stesso paio di manubri. Braccia dietro il busto per allungare il bicipite; tra un gradino e l'altro resta seduto sulla panca." },
        { id: "french-press-cavo", name: "French press al cavo sopra la testa", muscle: "Tricipiti", sets: 3, reps: [10, 15], rir: 1, rest: 120, inc: 2.5, technique: "normal", img: "Cable_Rope_Overhead_Triceps_Extension",
          notes: "Con le braccia sopra la testa lavora il capo lungo, quello che dà più volume al braccio. Gomiti stretti e fermi." }
      ]
    },
    {
      id: "b",
      name: "Allenamento B",
      focus: "Femorali · Petto alto · Dorso · Spalle · Braccia",
      exercises: [
        { id: "stacco-rumeno", name: "Stacco rumeno bilanciere", muscle: "Femorali", sets: 3, reps: [8, 10], rir: 2, rest: 180, inc: 2.5, technique: "normal", img: "Romanian_Deadlift",
          notes: "Usa le fasce (straps): con polsi sottili la presa cede prima dei femorali. Ginocchia appena piegate, spingi il bacino indietro e scendi finché la schiena resta dritta." },
        { id: "panca-inclinata-manubri", name: "Panca inclinata manubri 30°", muscle: "Petto", sets: 3, reps: [8, 12], rir: 1, rest: 180, inc: 2, technique: "normal", img: "Incline_Dumbbell_Press",
          notes: "Panca a 30°, non di più, altrimenti lavorano le spalle. Se i polsi danno fastidio ruota leggermente i manubri verso l'interno." },
        { id: "leg-curl-seduto", name: "Leg curl seduto", muscle: "Femorali", sets: 3, reps: [10, 12], rir: 1, rest: 120, inc: 2.5, technique: "normal", img: "Seated_Leg_Curl",
          notes: "Da seduto il femorale è più allungato e cresce di più che da sdraiato. Busto in avanti, discesa lenta." },
        { id: "pulley", name: "Pulley basso presa stretta", muscle: "Dorso", sets: 3, reps: [8, 12], rir: 1, rest: 120, inc: 2.5, technique: "normal", img: "Seated_Cable_Rows",
          notes: "Allunga in avanti lasciando andare le scapole, poi tira al ventre con il petto alto." },
        { id: "alzate-laterali-manubri", name: "Alzate laterali manubri da seduto", muscle: "Spalle", sets: 2, cycles: 2, ladder: [3, 4, 5, 6, 7], miniRest: 15, reps: [3, 7], rir: 0, rest: 120, inc: 1, technique: "ladder", img: "Seated_Side_Lateral_Raise",
          notes: "Scala ascendente: è l'esercizio ideale, perché il peso è leggero e le spalle recuperano in fretta. Da seduto non puoi dare slancio con il corpo; busto leggermente in avanti, sali fino all'altezza delle spalle." },
        { id: "calf-pressa", name: "Polpacci alla pressa", muscle: "Polpacci", sets: 3, reps: [10, 15], rir: 1, rest: 120, inc: 5, technique: "partials", img: "Calf_Press_On_The_Leg_Press_Machine",
          notes: "Pausa di 2 secondi in basso, tallone ben allungato. A fine serie aggiungi qualche mezza ripetizione nella parte bassa." },
        { id: "curl-ez", name: "Curl bilanciere EZ", muscle: "Bicipiti", sets: 3, reps: [8, 12], rir: 1, rest: 120, inc: 2.5, technique: "normal", img: "EZ-Bar_Curl",
          notes: "Il bilanciere EZ carica meno i polsi del bilanciere dritto. Niente slancio con la schiena." },
        { id: "french-press-manubrio", name: "French press manubrio sopra la testa", muscle: "Tricipiti", sets: 3, reps: [10, 15], rir: 1, rest: 120, inc: 2, technique: "normal", img: "Seated_Triceps_Press",
          notes: "Seduto su panca con schienale, un manubrio tenuto a due mani. Scendi dietro la testa fino al massimo allungamento del tricipite, gomiti che puntano in alto. Rende più del pushdown proprio perché lavora in allungamento." }
      ]
    },
    {
      id: "c",
      name: "Allenamento C",
      focus: "Petto · Gambe · Braccia",
      exercises: [
        { id: "chest-press", name: "Chest press (macchina convergente)", muscle: "Petto", sets: 3, reps: [8, 12], rir: 1, rest: 180, inc: 2.5, technique: "normal", img: "Leverage_Chest_Press",
          notes: "Sedile regolato in modo che le maniglie siano all'altezza del petto medio-basso. Spingi fino quasi a distendere, ritorno lento e profondo." },
        { id: "hack-squat", name: "Hack squat (o pressa piedi bassi)", muscle: "Quadricipiti", sets: 3, reps: [8, 12], rir: 2, rest: 180, inc: 5, technique: "normal", img: "Hack_Squat",
          notes: "Alla macchina la tecnica è guidata. Se non c'è, fai la pressa con i piedi bassi e stretti sulla pedana. Scendi in profondità." },
        { id: "leg-extension-c", name: "Leg extension", muscle: "Quadricipiti", sets: 2, reps: [12, 15], rir: 0, rest: 120, inc: 2.5, technique: "normal", img: "Leg_Extensions",
          notes: "Ultima serie fino al cedimento." },
        { id: "leg-curl-seduto-c", name: "Leg curl seduto", muscle: "Femorali", sets: 3, reps: [12, 15], rir: 0, rest: 120, inc: 2.5, technique: "normal", img: "Seated_Leg_Curl",
          notes: "Rispetto all'allenamento B: più ripetizioni e ultima serie fino al cedimento. Busto in avanti per allungare di più il femorale." },
        { id: "lat-presa-neutra", name: "Lat machine presa stretta (triangolo)", muscle: "Dorso", sets: 3, reps: [8, 12], rir: 1, rest: 120, inc: 2.5, technique: "normal", img: "V-Bar_Pulldown",
          notes: "Con il triangolo i palmi si guardano (presa neutra): è la più comoda per i polsi e permette più escursione della presa larga. Allunga bene in alto, tira portando i gomiti verso i fianchi." },
        { id: "pec-deck", name: "Pectoral machine (pec deck)", muscle: "Petto", sets: 3, reps: [10, 15], rir: 1, rest: 120, inc: 2.5, technique: "normal", img: "Butterfly",
          notes: "Apri fino al massimo allungamento comodo, un secondo di pausa con il petto allungato, poi chiudi." },
        { id: "curl-cavo", name: "Curl al cavo a un braccio", muscle: "Bicipiti", unilateral: true, sets: 2, cycles: 2, ladder: [3, 4, 5, 6, 7], miniRest: 15, reps: [3, 7], rir: 0, rest: 120, inc: 1.25, technique: "ladder", img: "Standing_One-Arm_Cable_Curl",
          notes: "Scala ascendente un braccio alla volta: tutta la scala (3-4-5-6-7) con il sinistro, poi subito con il destro, mentre il sinistro recupera. Poi di nuovo sinistro e destro. Il doppio bip ti dice quando cambiare braccio. Mettiti di spalle al cavo con il braccio dietro il corpo (curl bayesian): bicipite allungato all'inizio del movimento." },
        { id: "dip-machine", name: "Dip alla macchina", muscle: "Tricipiti", sets: 3, reps: [8, 12], rir: 1, rest: 120, inc: 2.5, technique: "normal", img: "Dip_Machine",
          notes: "Busto dritto per caricare i tricipiti più del petto. Distendi completamente." }
      ]
    }
  ]
};
