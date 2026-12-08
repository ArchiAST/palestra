/*
 * ALIMENTAZIONE · schema a moduli per la ricomposizione corporea
 * Grammi sempre A CRUDO. Valori indicativi (tabelle CREA/USDA arrotondate).
 *
 * FOODS: valori per 100 g (o 100 ml) →
 *   [kcal, proteine, carboidrati, grassi, di cui saturi, fibre]
 * Le voci "latte" e "yogurt" nelle ricette diventano magre o intere
 * in base alla scelta fatta sull'alimento (Magro | Intero).
 *
 * Voci dei pasti:
 *   ricetta / porzione fissa → ing: [[alimento, grammi], ...]
 *   alimento a peso          → i: alimento, g: quantità proposta
 *                              (unit: 'ml' o 'uova', per: grammi per unità, step: passo −/+)
 *   nei testi {latte} e {yogurt} diventano "parz. scremato"/"greco 0%" o "intero".
 */
window.DIET = {
  kcal: 2300,
  protein: 145,
  fatPct: 0.27,     // grassi ≈ 27% delle calorie
  satPct: 0.10,     // saturi sotto il 10% delle calorie
  fiber: 30,

  FOODS: {
    farina_int:   [340, 13, 65, 2.5, 0.4, 9],
    avena:        [370, 13, 60, 7, 1.2, 10],
    uovo:         [140, 12.5, 0.7, 9.5, 3.1, 0],
    albume:       [45, 10.7, 0.7, 0.2, 0, 0],
    latte_ps:     [46, 3.4, 5, 1.6, 1, 0],
    latte_int:    [64, 3.3, 4.9, 3.6, 2.3, 0],
    yog_0:        [55, 10, 3.5, 0.2, 0.1, 0],
    yog_int:      [93, 9, 3.2, 5, 3.3, 0],
    frutti_bosco: [45, 0.9, 9, 0.4, 0, 4],
    miele:        [304, 0.3, 82, 0, 0, 0],
    burro_arach:  [590, 25, 15, 49, 9, 6],
    banana:       [89, 1.1, 20, 0.3, 0.1, 2.6],
    frutta_secca: [610, 18, 8, 55, 5, 9],
    pane_int:     [240, 9, 45, 2.5, 0.5, 7],
    pane:         [275, 8.5, 56, 1.5, 0.3, 3.2],
    frutto:       [50, 0.5, 12, 0.2, 0, 2.2],
    bresaola:     [151, 32, 0.4, 2.6, 1, 0],
    olio:         [899, 0, 0, 99.9, 14, 0],
    spremuta:     [33, 0.5, 8, 0.1, 0, 0.2],
    whey:         [380, 78, 7, 5, 2.5, 0],
    gallette:     [380, 8, 80, 3, 0.6, 3],
    fiocchi_latte:[98, 12, 3.4, 4.3, 2.7, 0],
    fesa:         [105, 20, 1.5, 2, 0.6, 0],
    pasta:        [355, 12.5, 72, 1.5, 0.3, 3],
    riso:         [350, 7.5, 78, 0.6, 0.2, 1],
    farro:        [340, 12.5, 67, 2, 0.3, 7],
    gnocchi:      [150, 3.7, 33, 0.3, 0.1, 1.5],
    patate:       [80, 2, 17.5, 0.1, 0, 1.6],
    pollo:        [110, 23, 0, 1.5, 0.4, 0],
    tonno:        [105, 24, 0, 1, 0.3, 0],
    pesce:        [80, 17, 0, 1, 0.2, 0],
    salmone:      [208, 20.4, 0, 13.4, 3.1, 0],
    manzo:        [135, 21, 0, 5.5, 2.3, 0],
    legumi:       [330, 22, 51, 3.5, 0.4, 12],
    parmigiano:   [392, 33, 0, 28, 18, 0],
    cioccolato:   [580, 8, 35, 42, 25, 10],
    verdura:      [25, 1.5, 4, 0.2, 0, 2.5],
    cacao:        [355, 20, 11, 21, 13, 33],
    kiwi:         [61, 1.1, 12, 0.5, 0, 3]
  },

  /* CATALOGO per "Aggiungi alimento": [nome, categoria, kcal, P, C, G, saturi, fibre, porzione, unità]
     valori per 100 g (o 100 ml), porzione tipica proposta. Fonti: CREA, USDA (arrotondati). */
  CATALOG: [
    ["Kefir", "Latticini", 60, 3.5, 4.5, 3.3, 2.1, 0, 200, "ml"],
    ["Kefir magro", "Latticini", 41, 3.8, 4.5, 1, 0.6, 0, 200, "ml"],
    ["Latte intero", "Latticini", 64, 3.3, 4.9, 3.6, 2.3, 0, 200, "ml"],
    ["Latte parzialmente scremato", "Latticini", 46, 3.4, 5, 1.6, 1, 0, 200, "ml"],
    ["Latte scremato", "Latticini", 35, 3.4, 5, 0.2, 0.1, 0, 200, "ml"],
    ["Latte ad alta digeribilità (senza lattosio)", "Latticini", 46, 3.4, 5, 1.6, 1, 0, 200, "ml"],
    ["Bevanda di soia (senza zucchero)", "Latticini", 33, 3.3, 0.7, 1.8, 0.3, 0.5, 200, "ml"],
    ["Bevanda d'avena", "Latticini", 45, 0.5, 7, 1.5, 0.2, 0.8, 200, "ml"],
    ["Yogurt bianco intero", "Latticini", 66, 3.8, 4.3, 3.9, 2.5, 0, 125],
    ["Yogurt alla frutta", "Latticini", 95, 3.5, 15, 2.3, 1.5, 0.3, 125],
    ["Yogurt greco 0%", "Latticini", 55, 10, 3.5, 0.2, 0.1, 0, 170],
    ["Yogurt greco intero", "Latticini", 93, 9, 3.2, 5, 3.3, 0, 170],
    ["Skyr", "Latticini", 63, 11, 4, 0.2, 0.1, 0, 150],
    ["Yogurt proteico", "Latticini", 58, 10, 3.9, 0.2, 0.1, 0, 160],
    ["Budino proteico", "Latticini", 80, 10, 6, 1.5, 1, 0.5, 200],
    ["Yogurt proteico da bere", "Latticini", 60, 8.3, 5.5, 0.3, 0.2, 0, 300, "ml"],
    ["Fiocchi di latte", "Latticini", 98, 12, 3.4, 4.3, 2.7, 0, 150],
    ["Ricotta vaccina", "Latticini", 146, 9, 3.5, 10.9, 7, 0, 100],
    ["Ricotta light", "Latticini", 90, 10, 4, 4, 2.6, 0, 100],
    ["Mozzarella vaccina", "Latticini", 253, 18.7, 0.7, 19.5, 12.5, 0, 125],
    ["Mozzarella light", "Latticini", 160, 19, 1, 9, 6, 0, 125],
    ["Mozzarella di bufala", "Latticini", 288, 16.7, 0.4, 24.4, 17, 0, 125],
    ["Parmigiano Reggiano", "Latticini", 392, 33, 0, 28, 18, 0, 30],
    ["Grana Padano", "Latticini", 384, 33, 0, 28, 17, 0, 30],
    ["Pecorino", "Latticini", 387, 26, 0.2, 31.8, 20, 0, 30],
    ["Emmental", "Latticini", 380, 28, 0, 30, 18, 0, 30],
    ["Scamorza", "Latticini", 330, 25, 1, 25, 16, 0, 50],
    ["Stracchino / crescenza", "Latticini", 281, 16.4, 1.8, 23, 15, 0, 60],
    ["Formaggio spalmabile", "Latticini", 220, 5.5, 4, 20, 13, 0, 30],
    ["Formaggio spalmabile light", "Latticini", 140, 8, 5, 10, 6.5, 0, 30],
    ["Burro", "Latticini", 758, 0.8, 1.1, 83, 51, 0, 10],

    ["Uovo intero (1 uovo ≈ 55 g)", "Uova", 140, 12.5, 0.7, 9.5, 3.1, 0, 55],
    ["Albume", "Uova", 45, 10.7, 0.7, 0.2, 0, 0, 100],

    ["Petto di pollo", "Carne", 110, 23, 0, 1.5, 0.4, 0, 150],
    ["Coscia di pollo senza pelle", "Carne", 130, 19, 0, 6, 1.6, 0, 150],
    ["Fesa di tacchino", "Carne", 107, 24, 0, 1.2, 0.4, 0, 150],
    ["Manzo magro", "Carne", 135, 21, 0, 5.5, 2.3, 0, 150],
    ["Macinato di manzo 5% grassi", "Carne", 135, 21, 0, 5.5, 2.3, 0, 150],
    ["Macinato di manzo 15% grassi", "Carne", 215, 18.5, 0, 15, 6, 0, 150],
    ["Hamburger di bovino", "Carne", 215, 18.5, 0, 15, 6, 0, 120],
    ["Bistecca di manzo (controfiletto)", "Carne", 160, 22, 0, 8, 3.2, 0, 200],
    ["Vitello", "Carne", 92, 20.7, 0, 1, 0.4, 0, 150],
    ["Lonza di maiale", "Carne", 146, 21, 0, 6.5, 2.3, 0, 150],
    ["Salsiccia", "Carne", 304, 15.4, 0.6, 26.7, 9.5, 0, 100],
    ["Wurstel", "Carne", 270, 13.5, 2.5, 23, 8.5, 0, 100],

    ["Bresaola", "Salumi", 151, 32, 0.4, 2.6, 1, 0, 50],
    ["Prosciutto crudo", "Salumi", 268, 25.9, 0.3, 18.4, 6.3, 0, 50],
    ["Prosciutto cotto", "Salumi", 145, 19.5, 1, 7, 2.5, 0, 50],
    ["Fesa di tacchino affettata", "Salumi", 105, 20, 1.5, 2, 0.6, 0, 60],
    ["Speck", "Salumi", 303, 28, 0.5, 20.9, 7.5, 0, 40],
    ["Salame", "Salumi", 425, 26.7, 1.5, 34.7, 12, 0, 30],
    ["Mortadella", "Salumi", 317, 14.7, 1.5, 28.1, 10, 0, 40],

    ["Tonno al naturale (sgocciolato)", "Pesce", 105, 24, 0, 1, 0.3, 0, 80],
    ["Tonno sott'olio (sgocciolato)", "Pesce", 192, 25, 0, 10, 1.8, 0, 80],
    ["Salmone fresco", "Pesce", 208, 20.4, 0, 13.4, 3.1, 0, 150],
    ["Salmone affumicato", "Pesce", 170, 23, 0, 8.5, 1.8, 0, 50],
    ["Merluzzo / nasello", "Pesce", 71, 17, 0, 0.3, 0.1, 0, 200],
    ["Orata", "Pesce", 150, 19.5, 0, 8, 2, 0, 200],
    ["Branzino", "Pesce", 125, 19, 0, 5.5, 1.3, 0, 200],
    ["Pesce spada", "Pesce", 109, 16.9, 1, 4.2, 1, 0, 150],
    ["Sgombro", "Pesce", 170, 17, 0.5, 11, 2.6, 0, 150],
    ["Alici / sardine fresche", "Pesce", 96, 16.8, 1.5, 2.6, 0.8, 0, 150],
    ["Gamberi", "Pesce", 85, 20, 0.5, 0.5, 0.1, 0, 150],
    ["Calamari", "Pesce", 80, 15, 1.5, 1.4, 0.4, 0, 200],
    ["Polpo", "Pesce", 75, 14, 1.5, 1, 0.2, 0, 200],
    ["Surimi", "Pesce", 95, 8, 13, 0.9, 0.2, 0, 100],

    ["Ceci secchi", "Legumi", 340, 20.5, 50, 6, 0.6, 12, 70],
    ["Lenticchie secche", "Legumi", 325, 24, 52, 1.1, 0.2, 11, 70],
    ["Fagioli secchi", "Legumi", 300, 21, 47, 1.5, 0.3, 16, 70],
    ["Ceci in scatola (sgocciolati)", "Legumi", 120, 7, 15, 2.5, 0.3, 5, 120],
    ["Fagioli in scatola (sgocciolati)", "Legumi", 100, 6.5, 15, 0.5, 0.1, 6, 120],
    ["Piselli surgelati", "Legumi", 76, 5.5, 12, 0.4, 0.1, 5, 150],
    ["Edamame", "Legumi", 121, 11, 9, 5, 0.6, 5, 100],
    ["Tofu", "Legumi", 125, 13, 2, 7.5, 1.1, 1, 100],
    ["Hummus", "Legumi", 230, 7, 12, 17, 2, 5, 50],

    ["Pasta di semola", "Cereali e pane", 355, 12.5, 72, 1.5, 0.3, 3, 100],
    ["Pasta integrale", "Cereali e pane", 340, 13, 64, 2.5, 0.5, 8, 100],
    ["Pasta all'uovo", "Cereali e pane", 366, 13, 68, 4, 1.2, 3, 100],
    ["Riso bianco / basmati", "Cereali e pane", 350, 7.5, 78, 0.6, 0.2, 1, 100],
    ["Riso integrale", "Cereali e pane", 350, 7.5, 73, 2.7, 0.6, 3.5, 100],
    ["Farro", "Cereali e pane", 340, 12.5, 67, 2, 0.3, 7, 100],
    ["Orzo perlato", "Cereali e pane", 319, 10.4, 70.5, 1.4, 0.3, 9, 100],
    ["Cous cous", "Cereali e pane", 360, 12, 72, 1.5, 0.3, 5, 100],
    ["Quinoa", "Cereali e pane", 368, 14, 57, 6, 0.7, 7, 80],
    ["Polenta (farina di mais)", "Cereali e pane", 360, 8.7, 79, 2.7, 0.4, 3, 70],
    ["Fiocchi d'avena", "Cereali e pane", 370, 13, 60, 7, 1.2, 10, 40],
    ["Corn flakes", "Cereali e pane", 370, 7, 84, 0.9, 0.2, 3, 40],
    ["Muesli", "Cereali e pane", 370, 10, 62, 8, 1.5, 8, 50],
    ["Pane comune", "Cereali e pane", 275, 8.5, 56, 1.5, 0.3, 3.2, 80],
    ["Pane integrale", "Cereali e pane", 240, 9, 45, 2.5, 0.5, 7, 80],
    ["Pane in cassetta", "Cereali e pane", 270, 8, 48, 4.5, 1, 3, 50],
    ["Piadina", "Cereali e pane", 330, 8, 50, 10, 4, 2.5, 70],
    ["Fette biscottate", "Cereali e pane", 410, 11.3, 82, 6, 1.5, 3.5, 20],
    ["Gallette di riso", "Cereali e pane", 380, 8, 80, 3, 0.6, 3, 16],
    ["Crackers", "Cereali e pane", 430, 9.5, 72, 10, 2, 3, 30],
    ["Grissini", "Cereali e pane", 430, 12, 68, 12, 2, 3.5, 20],
    ["Gnocchi di patate", "Cereali e pane", 150, 3.7, 33, 0.3, 0.1, 1.5, 250],
    ["Patate", "Cereali e pane", 80, 2, 17.5, 0.1, 0, 1.6, 200],
    ["Patate dolci", "Cereali e pane", 86, 1.6, 20, 0.1, 0, 3, 200],

    ["Pizza margherita", "Pizza (porzione = pizza intera)", 250, 10.5, 33, 8, 3.8, 1.8, 330],
    ["Pizza marinara", "Pizza (porzione = pizza intera)", 210, 6, 37, 4, 0.7, 2, 300],
    ["Pizza prosciutto cotto", "Pizza (porzione = pizza intera)", 245, 12, 30, 8.5, 3.8, 1.6, 360],
    ["Pizza prosciutto crudo e rucola", "Pizza (porzione = pizza intera)", 255, 13, 29, 9.5, 4, 1.7, 360],
    ["Pizza diavola (salame piccante)", "Pizza (porzione = pizza intera)", 280, 12, 29, 13, 5.5, 1.6, 350],
    ["Pizza funghi", "Pizza (porzione = pizza intera)", 225, 9.5, 30, 7.5, 3.4, 2, 360],
    ["Pizza capricciosa", "Pizza (porzione = pizza intera)", 240, 11, 28, 9.5, 4, 2, 380],
    ["Pizza quattro formaggi", "Pizza (porzione = pizza intera)", 300, 14, 28, 15, 8.5, 1.5, 350],
    ["Pizza tonno e cipolla", "Pizza (porzione = pizza intera)", 245, 13, 29, 9, 2.8, 1.8, 370],
    ["Pizza wurstel e patatine", "Pizza (porzione = pizza intera)", 290, 10, 33, 13, 4.5, 2, 380],
    ["Pizza bufala", "Pizza (porzione = pizza intera)", 255, 11, 30, 10, 5.5, 1.7, 350],
    ["Pizza ortolana (verdure)", "Pizza (porzione = pizza intera)", 210, 8, 30, 6.5, 2.8, 2.5, 380],
    ["Pizza al taglio margherita (trancio)", "Pizza", 270, 9, 37, 9, 3.5, 2, 150],
    ["Focaccia", "Pizza", 330, 7, 46, 13, 2, 2, 100],
    ["Calzone (prosciutto e mozzarella)", "Pizza (porzione = pizza intera)", 260, 11.5, 31, 10, 4.5, 1.6, 350],

    ["Mela", "Frutta", 53, 0.3, 14, 0.2, 0, 2.4, 150],
    ["Banana", "Frutta", 89, 1.1, 20, 0.3, 0.1, 2.6, 120],
    ["Arancia", "Frutta", 45, 0.9, 9, 0.2, 0, 2, 150],
    ["Mandarini", "Frutta", 53, 0.8, 13, 0.3, 0, 1.8, 120],
    ["Kiwi", "Frutta", 61, 1.1, 12, 0.5, 0, 3, 75],
    ["Pera", "Frutta", 57, 0.4, 13, 0.1, 0, 3, 150],
    ["Fragole", "Frutta", 32, 0.7, 6, 0.3, 0, 2, 150],
    ["Frutti di bosco", "Frutta", 45, 0.9, 9, 0.4, 0, 4, 100],
    ["Uva", "Frutta", 69, 0.7, 16, 0.2, 0, 0.9, 150],
    ["Ananas", "Frutta", 50, 0.5, 12, 0.1, 0, 1.4, 150],
    ["Pesca", "Frutta", 39, 0.9, 9, 0.3, 0, 1.5, 150],
    ["Anguria", "Frutta", 30, 0.6, 7.5, 0.2, 0, 0.4, 300],
    ["Melone", "Frutta", 34, 0.8, 8, 0.2, 0, 0.9, 200],
    ["Datteri secchi", "Frutta", 282, 2.5, 63, 0.4, 0, 8, 30],
    ["Avocado", "Frutta", 160, 2, 2, 15, 2.1, 6.7, 100],

    ["Mandorle", "Frutta secca e semi", 579, 21, 9.5, 50, 3.8, 12.5, 30],
    ["Noci", "Frutta secca e semi", 654, 15, 7, 65, 6, 7, 30],
    ["Nocciole", "Frutta secca e semi", 628, 15, 7, 61, 4.5, 10, 30],
    ["Anacardi", "Frutta secca e semi", 553, 18, 27, 44, 7.8, 3.3, 30],
    ["Pistacchi", "Frutta secca e semi", 560, 20, 18, 45, 5.6, 10, 30],
    ["Arachidi", "Frutta secca e semi", 567, 26, 7.6, 49, 6.8, 8.5, 30],
    ["Burro d'arachidi", "Frutta secca e semi", 588, 25, 14, 50, 10, 6, 20],
    ["Semi di chia", "Frutta secca e semi", 486, 17, 8, 31, 3.3, 34, 15],
    ["Semi di lino", "Frutta secca e semi", 534, 18, 1.6, 42, 3.7, 27, 15],

    ["Insalata / lattuga", "Verdura", 15, 1.4, 2.2, 0.2, 0, 1.3, 100],
    ["Pomodori", "Verdura", 18, 0.9, 3.5, 0.2, 0, 1.2, 200],
    ["Zucchine", "Verdura", 17, 1.2, 3, 0.3, 0.1, 1, 200],
    ["Spinaci", "Verdura", 23, 2.9, 1.4, 0.4, 0.1, 2.2, 200],
    ["Broccoli", "Verdura", 34, 2.8, 4.4, 0.4, 0, 2.6, 200],
    ["Carote", "Verdura", 41, 0.9, 7.6, 0.2, 0, 2.8, 150],
    ["Peperoni", "Verdura", 26, 1, 4.5, 0.3, 0, 2, 150],
    ["Melanzane", "Verdura", 25, 1, 3, 0.2, 0, 2.5, 200],
    ["Funghi champignon", "Verdura", 22, 3.1, 1, 0.3, 0, 1, 150],
    ["Fagiolini", "Verdura", 31, 1.8, 4.5, 0.2, 0, 3, 150],
    ["Verdure miste", "Verdura", 25, 1.5, 4, 0.2, 0, 2.5, 200],

    ["Olio extravergine d'oliva", "Condimenti", 899, 0, 0, 99.9, 14, 0, 10],
    ["Passata di pomodoro", "Condimenti", 25, 1.3, 4.5, 0.2, 0, 1.3, 100],
    ["Pesto alla genovese", "Condimenti", 450, 5, 5, 45, 6, 2, 30],
    ["Maionese", "Condimenti", 680, 1, 1, 75, 11, 0, 15],
    ["Ketchup", "Condimenti", 110, 1.3, 25, 0.2, 0, 0.3, 15],
    ["Miele", "Condimenti", 304, 0.3, 82, 0, 0, 0, 10],
    ["Zucchero", "Condimenti", 392, 0, 100, 0, 0, 0, 5],
    ["Marmellata", "Condimenti", 250, 0.4, 60, 0, 0, 1, 20],

    ["Proteine in polvere (whey)", "Integratori e snack", 380, 78, 7, 5, 2.5, 0, 30],
    ["Barretta proteica", "Integratori e snack", 360, 33, 35, 11, 5, 5, 55],
    ["Cioccolato fondente 70%", "Integratori e snack", 580, 8, 31, 42, 25, 11, 20],
    ["Cioccolato al latte", "Integratori e snack", 545, 7.5, 57, 31, 19, 1.5, 20],
    ["Cacao amaro", "Integratori e snack", 355, 20, 11, 21, 13, 33, 10],
    ["Crema spalmabile nocciole e cacao", "Integratori e snack", 539, 6.3, 57.5, 30.9, 10.6, 3.4, 15],
    ["Biscotti secchi", "Integratori e snack", 440, 7, 72, 13, 5, 3, 30],
    ["Cornetto / croissant", "Integratori e snack", 420, 8, 46, 22, 13, 2, 60],
    ["Gelato alla crema", "Integratori e snack", 220, 4, 25, 11, 7, 0, 100],
    ["Patatine in busta", "Integratori e snack", 540, 6.5, 50, 34, 3.5, 4.5, 30],

    ["Spremuta d'arancia", "Bevande", 33, 0.5, 8, 0.1, 0, 0.2, 200, "ml"],
    ["Succo di frutta", "Bevande", 50, 0.3, 12, 0, 0, 0.2, 200, "ml"],
    ["Bibita zuccherata (cola)", "Bevande", 42, 0, 10.6, 0, 0, 0, 330, "ml"],
    ["Birra", "Bevande", 43, 0.3, 3.6, 0, 0, 0, 330, "ml"],
    ["Vino", "Bevande", 85, 0.1, 2.6, 0, 0, 0, 150, "ml"],
    ["Cappuccino (latte parz. scremato)", "Bevande", 35, 2.4, 3.5, 1.2, 0.8, 0, 150, "ml"]
  ],

  meals: [
    {
      id: "col", name: "Colazione", icon: "🥞",
      options: [
        { id: "pancake", name: "Pancake proteici",
          ing: [["farina_int", 50], ["uovo", 55], ["albume", 150], ["latte", 100], ["frutti_bosco", 100], ["miele", 10]],
          desc: "50 g farina integrale o d'avena, 1 uovo, 150 g albume, 100 ml {latte}, lievito e cannella. Padella antiaderente senza olio. Sopra 100 g frutti di bosco + 10 g miele (o 15 g burro d'arachidi)." },
        { id: "yogurt", name: "Yogurt bowl",
          ing: [["yogurt", 250], ["avena", 40], ["banana", 120], ["frutta_secca", 15]],
          desc: "250 g {yogurt}, 40 g fiocchi d'avena, 1 banana, 15 g noci o mandorle." },
        { id: "uova", name: "Uova e pane",
          ing: [["uovo", 110], ["albume", 100], ["pane_int", 80], ["frutto", 150]],
          desc: "2 uova + 100 g albume strapazzati, 80 g pane integrale tostato, 1 frutto." },
        { id: "salata", name: "Salata all'italiana",
          ing: [["pane_int", 80], ["bresaola", 70], ["olio", 5], ["spremuta", 200]],
          desc: "80 g pane integrale, 70 g bresaola, 1 cucchiaino d'olio, spremuta d'arancia." },
        { id: "porridge", name: "Porridge proteico",
          ing: [["avena", 50], ["latte", 250], ["whey", 20], ["frutti_bosco", 100]],
          desc: "50 g avena cotta in 250 ml {latte}; a fine cottura 20 g proteine in polvere, 100 g frutti di bosco, cannella." }
      ]
    },
    {
      id: "uov", name: "Uova sode", icon: "🥚", multi: true, note: "Quando vuoi durante la giornata. Ottime come spuntino proteico.",
      options: [
        { id: "sode", name: "Uova sode", i: "uovo", g: 2, unit: "uova", per: 55, step: 1 }
      ]
    },
    {
      id: "fru", name: "Frullati", icon: "🥤", multi: true, note: "Si bevono in 2 minuti: perfetti quando hai poco appetito. Frullatore, ghiaccio a piacere.",
      options: [
        { id: "proteico", name: "Proteico banana", ing: [["latte", 250], ["whey", 30], ["banana", 120]],
          desc: "250 ml {latte}, 30 g proteine in polvere, 1 banana. Il classico dopo l'allenamento." },
        { id: "cacao", name: "Cacao e banana", ing: [["latte", 250], ["whey", 30], ["banana", 120], ["cacao", 10]],
          desc: "250 ml {latte}, 30 g proteine, 1 banana, 10 g cacao amaro. Sa di gelato al cioccolato." },
        { id: "bosco", name: "Frutti di bosco e yogurt", ing: [["yogurt", 200], ["latte", 100], ["frutti_bosco", 150], ["miele", 10]],
          desc: "200 g {yogurt}, 100 ml {latte}, 150 g frutti di bosco (anche surgelati), 1 cucchiaino di miele. Tante fibre." },
        { id: "massa", name: "Avena e burro d'arachidi", ing: [["latte", 300], ["avena", 40], ["banana", 120], ["burro_arach", 20]],
          desc: "300 ml {latte}, 40 g fiocchi d'avena, 1 banana, 20 g burro d'arachidi. Tante calorie in poco volume: il migliore se mangi poco." },
        { id: "caffe", name: "Caffè proteico", ing: [["latte", 250], ["whey", 30]],
          desc: "250 ml {latte} freddo, 30 g proteine alla vaniglia, 1 caffè espresso. Leggero, quasi solo proteine." },
        { id: "kiwi", name: "Kiwi, banana e yogurt", ing: [["yogurt", 170], ["kiwi", 150], ["banana", 120], ["latte", 100]],
          desc: "170 g {yogurt}, 2 kiwi, 1 banana, 100 ml {latte}. Fresco, ricco di vitamina C e fibre." }
      ]
    },
    {
      id: "pra", name: "Pranzo", icon: "🍝", combo: true, note: "Il pasto principale. Con poco appetito meglio la pasta normale: sazia meno dell'integrale",
      base: { ing: [["verdura", 200], ["olio", 10]], text: "Verdura libera + 10 g olio (un cucchiaio scarso)" },
      carbs: [
        { id: "pasta", name: "Pasta", i: "pasta", g: 150 },
        { id: "riso", name: "Riso basmati", i: "riso", g: 150 },
        { id: "farro", name: "Farro, orzo o cous cous", i: "farro", g: 150 },
        { id: "gnocchi", name: "Gnocchi di patate", i: "gnocchi", g: 350 },
        { id: "pane", name: "Pane", i: "pane", g: 200 },
        { id: "patate", name: "Patate", i: "patate", g: 500 }
      ],
      proteins: [
        { id: "pollo", name: "Pollo o tacchino", i: "pollo", g: 130 },
        { id: "tonno", name: "Tonno al naturale (sgocciolato)", i: "tonno", g: 120 },
        { id: "pesce", name: "Merluzzo, nasello, orata", i: "pesce", g: 200 },
        { id: "salmone", name: "Salmone (olio solo 5 g)", i: "salmone", g: 120 },
        { id: "manzo", name: "Manzo o macinato magro", i: "manzo", g: 120 },
        { id: "uova", name: "2 uova + 100 g albume", ing: [["uovo", 110], ["albume", 100]] },
        { id: "legumi", name: "Ceci o lenticchie 50 g + 20 g parmigiano", ing: [["legumi", 50], ["parmigiano", 20]] }
      ],
      ideas: "Pasta al tonno e pomodorini · riso pollo e zucchine · pasta al ragù magro · farro salmone e rucola · pasta e ceci col parmigiano · gnocchi al pomodoro con tacchino"
    },
    {
      id: "spu", name: "Spuntino", icon: "🍎", note: "Ideale 1–2 ore prima dell'allenamento",
      options: [
        { id: "yogurt", name: "Yogurt greco + frutto + mandorle", ing: [["yogurt", 170], ["frutto", 150], ["frutta_secca", 10]], desc: "170 g {yogurt}, 1 frutto, 10 g mandorle." },
        { id: "bresaola", name: "Gallette e bresaola", ing: [["gallette", 16], ["bresaola", 60], ["frutto", 150]], desc: "2 gallette di riso, 60 g bresaola, 1 frutto." },
        { id: "shake", name: "Frullato proteico", ing: [["whey", 30], ["banana", 120], ["latte", 200]], desc: "30 g proteine in polvere, 1 banana, 200 ml {latte}." },
        { id: "fiocchi", name: "Fiocchi di latte e frutta", ing: [["fiocchi_latte", 200], ["frutto", 150], ["gallette", 16]], desc: "200 g fiocchi di latte, 1 frutto, 2 gallette." },
        { id: "panino", name: "Panino al tacchino", ing: [["pane", 50], ["fesa", 60], ["frutto", 150]], desc: "50 g pane, 60 g fesa di tacchino, 1 frutto." }
      ]
    },
    {
      id: "cen", name: "Cena", icon: "🍽️", combo: true, note: "Leggera: proteina piena, carboidrato poco o niente",
      base: { ing: [["verdura", 200], ["olio", 10]], text: "Verdura libera + 10 g olio" },
      carbs: [
        { id: "nessuno", name: "Niente carboidrato", ing: [] },
        { id: "pane", name: "Pane", i: "pane", g: 50 },
        { id: "patate", name: "Patate", i: "patate", g: 200 },
        { id: "cereali", name: "Riso, pasta o farro", i: "pasta", g: 40 }
      ],
      proteins: [
        { id: "pollo", name: "Pollo o tacchino", i: "pollo", g: 170 },
        { id: "pesce", name: "Merluzzo, nasello, orata", i: "pesce", g: 250 },
        { id: "salmone", name: "Salmone (olio solo 5 g)", i: "salmone", g: 150 },
        { id: "manzo", name: "Manzo o macinato magro", i: "manzo", g: 160 },
        { id: "frittata", name: "Frittata: 2 uova + 150 g albume", ing: [["uovo", 110], ["albume", 150]] },
        { id: "fiocchi", name: "Fiocchi di latte", i: "fiocchi_latte", g: 250 }
      ],
      ideas: "Frittata di albumi e verdure con una fetta di pane · orata al forno con poche patate · pollo alla piastra e verdure grigliate · salmone e insalata"
    },
    {
      id: "ext", name: "Extra", icon: "➕", multi: true, note: "Poco appetito? Frutta secca e olio danno calorie senza riempire",
      options: [
        { id: "frutto", name: "Frutto", i: "frutto", g: 150 },
        { id: "frutta-secca", name: "Frutta secca", i: "frutta_secca", g: 20, step: 5 },
        { id: "cioccolato", name: "Cioccolato fondente", i: "cioccolato", g: 20, step: 5 },
        { id: "latte", name: "Latte", i: "latte", g: 200, unit: "ml", step: 50 },
        { id: "parmigiano", name: "Parmigiano", i: "parmigiano", g: 20, step: 5 },
        { id: "olio", name: "Olio in più", i: "olio", g: 10, step: 5 }
      ]
    }
  ],
  free: "Pasto libero: 1 volta a settimana (es. pizza del sabato). Non serve contarlo."
};
