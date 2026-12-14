'use strict';
(() => {
  const KEY = 'palestra.v1';
  const VERSION = '1.0.0';
  const P = window.PROGRAM;
  const DIET = window.DIET || { meals: [] };
  const EX = {};
  P.days.forEach(d => d.exercises.forEach(e => { if (!EX[e.id]) EX[e.id] = e; }));

  /* ---------- utility ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => {
    if (v === null || v === undefined) return null;
    const s = String(v).trim().replace(',', '.');
    if (s === '') return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };
  const r2 = n => Math.round(n * 100) / 100;
  const roundTo = (w, inc) => r2(Math.round(w / inc) * inc);
  const kg = w => (w == null ? '' : String(r2(w)).replace('.', ','));
  // 1RM stimato (Epley corretto con le ripetizioni in riserva)
  const e1rm = (w, r, rir) => w * (1 + (r + (rir ?? 0)) / 30);
  const repsAt = (e1, w, rir) => (w > 0 ? 30 * (e1 / w - 1) - rir : null);
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const isoDay = (t = Date.now()) => new Date(t).toLocaleDateString('sv-SE');
  const DAY = 864e5;
  const fmtDate = t => new Date(t).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
  const ago = t => {
    const d = Math.round((new Date(isoDay()) - new Date(isoDay(t))) / DAY);
    return d === 0 ? 'oggi' : d === 1 ? 'ieri' : `${d} giorni fa`;
  };
  const TECH = { ladder: 'Scala ascendente', drop: 'Drop set', myo: 'Myo-reps', partials: 'Parziali in allungamento' };
  // quanto vale ogni tipo di serie nel conteggio delle serie allenanti:
  // un ciclo di scala (5 mini-serie) vale circa 2 serie normali
  const SET_EQ = { work: 1, myo: 1, drop: 0, ladder: 0.4 };
  const setEq = sets => sets.reduce((n, x) => n + (x.done ? (x.arm ? 0.2 : SET_EQ[x.type] ?? 1) : 0), 0);
  const fmtN = n => String(Math.round(n * 10) / 10).replace('.', ',');

  /* ---------- stato ---------- */
  const defaults = () => ({ tempo: 3, phase: 'ricomp', v: 1, sessions: [], active: null, body: [], timer: null, settings: { sound: true, vibrate: true, wake: true } });
  // ripulisce i dati (salvati o importati): scarta solo le parti rovinate, tiene il resto
  const clampT = t => Math.min(6, Math.max(1.5, Math.round(t * 2) / 2));
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  const fin = x => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null);
  const SET_TYPES = ['work', 'ladder', 'drop', 'myo'];
  function cleanSets(sets) {
    return (Array.isArray(sets) ? sets : []).filter(isObj).map(x => ({
      ...x, type: SET_TYPES.includes(x.type) ? x.type : 'work',
      w: fin(x.w), r: fin(x.r), rir: fin(x.rir), tr: fin(x.tr) ?? undefined, cyc: fin(x.cyc) ?? undefined,
      done: x.done === true && fin(x.w) != null && fin(x.r) != null, skip: x.skip === true
    }));
  }
  function cleanSession(s, active = false) {
    if (!isObj(s) || !Number.isFinite(s.start) || typeof s.dayId !== 'string' || !Array.isArray(s.exercises)) return null;
    const exercises = s.exercises.filter(e => isObj(e) && typeof e.exId === 'string').map(e => ({ ...e, sets: cleanSets(e.sets) }));
    return { ...s, end: Number.isFinite(s.end) ? s.end : undefined, exercises: active ? exercises : exercises.filter(e => e.sets.some(x => x.done)) };
  }
  // alimento libero: { n: nome, v: [kcal, P, C, G, saturi, fibre] per 100, g: quantità, u: 'g' | 'ml' }
  function cleanFood(x) {
    if (!isObj(x) || typeof x.n !== 'string' || !x.n.trim() || !Array.isArray(x.v)) return null;
    const v = [0, 1, 2, 3, 4, 5, 6].map(i => Math.max(0, Math.min(1000, fin(x.v[i]) || 0)));
    if (fin(x.v[6]) == null) { const r = (window.DIET?.CATALOG || []).find(r => r[0] === x.n.trim()); if (r) v[6] = r[8] || 0; }
    v[6] = Math.min(v[6], v[2]);
    return { n: x.n.trim().slice(0, 60), v, g: Math.max(0, Math.min(3000, fin(x.g) ?? 100)), u: x.u === 'ml' ? 'ml' : 'g', ...(x.mine ? { mine: true } : {}), ...(typeof x.m === 'string' ? { m: x.m.slice(0, 12) } : {}), ...(/^\d{6,14}$/.test(x.bc || '') ? { bc: x.bc } : {}) };
  }
  function clean(s) {
    if (!isObj(s) || s.v !== 1) return null;
    const d = defaults();
    const timer = isObj(s.timer) && (Number.isFinite(s.timer.end) || Number.isFinite(s.timer.start)) ? s.timer : null;
    return {
      ...d, ...s,
      sessions: (Array.isArray(s.sessions) ? s.sessions : []).map(x => cleanSession(x)).filter(Boolean).sort((a, b) => a.start - b.start),
      active: cleanSession(s.active, true),
      body: (Array.isArray(s.body) ? s.body : []).filter(b => isObj(b) && /^\d{4}-\d{2}-\d{2}$/.test(b.d) && fin(b.kg) > 0).map(b => ({ d: b.d, kg: fin(b.kg) })),
      timer,
      phase: s.phase === 'massa' ? 'massa' : 'ricomp',
      kcalT: Number.isFinite(s.kcalT) ? Math.min(4000, Math.max(1500, s.kcalT)) : undefined,
      foodLog: (Array.isArray(s.foodLog) ? s.foodLog : []).filter(x => isObj(x) && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && fin(x.kcal) >= 0)
        .map(x => ({ d: x.d, kcal: Math.round(fin(x.kcal)), p: Math.round(fin(x.p) || 0), ...Object.fromEntries(['c', 'f', 'sf', 'fib', 'sug'].filter(k => fin(x[k]) != null).map(k => [k, Math.round(fin(x[k]))])), items: (Array.isArray(x.items) ? x.items : []).filter(i => typeof i === 'string').slice(0, 30) }))
        .sort((a, c) => a.d.localeCompare(c.d)).slice(-400),
      dairy: undefined,
      customFoods: (Array.isArray(s.customFoods) ? s.customFoods : []).map(cleanFood).filter(Boolean).slice(0, 300),
      recipes: (Array.isArray(s.recipes) ? s.recipes : []).filter(r => isObj(r) && typeof r.n === 'string' && r.n.trim() && Array.isArray(r.items))
        .map(r => ({ id: String(r.id || '').slice(0, 20) || Math.random().toString(36).slice(2, 10), n: r.n.trim().slice(0, 40), m: typeof r.m === 'string' ? r.m.slice(0, 12) : 'ext',
          items: r.items.map(cleanFood).filter(Boolean).map(({ n, v, g, u }) => ({ n, v, g, u })).slice(0, 30), c: Math.max(0, Math.round(fin(r.c) || 0)), t: fin(r.t) || 0 }))
        .filter(r => r.items.length).slice(0, 100),
      recentFoods: (Array.isArray(s.recentFoods) ? s.recentFoods : []).filter(x => typeof x === 'string').slice(0, 10),
      dairyPick: Object.fromEntries(Object.entries(isObj(s.dairyPick) ? s.dairyPick : {}).filter(([, v]) => v === 'full' || v === 'light')),
      grams: Object.fromEntries(Object.entries(isObj(s.grams) ? s.grams : {}).filter(([k, v]) => typeof k === 'string' && Number.isFinite(v) && v >= 0 && v <= 2000)),
      food: isObj(s.food) && typeof s.food.d === 'string' && isObj(s.food.picks) ? s.food : null,
      water: isObj(s.water) && /^\d{4}-\d{2}-\d{2}$/.test(s.water.d) ? { d: s.water.d, ml: Math.max(0, Math.min(20000, Math.round(fin(s.water.ml) || 0))),
        log: (Array.isArray(s.water.log) ? s.water.log : []).filter(x => isObj(x) && fin(x.ml) > 0 && fin(x.t) > 0).map(x => ({ t: fin(x.t), ml: Math.min(3000, Math.round(fin(x.ml))) })).slice(-60) } : null,
      waterLog: (Array.isArray(s.waterLog) ? s.waterLog : []).filter(x => isObj(x) && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && fin(x.ml) >= 0).map(x => ({ d: x.d, ml: Math.round(fin(x.ml)), ...(fin(x.g) ? { g: Math.round(fin(x.g)) } : {}) })).sort((a, c) => a.d.localeCompare(c.d)).slice(-120),
      waterGoal: Number.isFinite(s.waterGoal) ? Math.min(6000, Math.max(1000, s.waterGoal)) : undefined,
      waterRem: isObj(s.waterRem) ? { on: !!s.waterRem.on,
        wake: (m => Math.min(660, Math.max(300, m)))(((v) => (v == null || v <= 24 ? 510 : v))(fin(s.waterRem.wake))),
        bed: (m => Math.min(1500, Math.max(1200, m)))(((v) => (v == null || v <= 25 ? 1380 : v))(fin(s.waterRem.bed))),
        morning: [0, 250, 270, 500, 540].includes(s.waterRem.morning) ? s.waterRem.morning : 540,
        sweat: ['low', 'mid', 'high'].includes(s.waterRem.sweat) ? s.waterRem.sweat : 'low',
        sent: isObj(s.waterRem.sent) && typeof s.waterRem.sent.d === 'string' && Number.isInteger(s.waterRem.sent.i) ? s.waterRem.sent : null } : undefined,
      lastBackup: Number.isFinite(s.lastBackup) ? s.lastBackup : undefined,
      backupSnooze: Number.isFinite(s.backupSnooze) ? s.backupSnooze : undefined,
      tempo: Number.isFinite(s.tempo) ? clampT(s.tempo) : 3,
      settings: { ...d.settings, ...Object.fromEntries(Object.entries(isObj(s.settings) ? s.settings : {}).filter(([, v]) => typeof v === 'boolean')) }
    };
  }
  let S = (() => {
    try {
      const s = clean(JSON.parse(localStorage.getItem(KEY)));
      if (s) return s;
    } catch { /* dati assenti o illeggibili */ }
    return defaults();
  })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('Impossibile salvare i dati'); } };
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

  let view = S.active ? 'workout' : 'home';
  let progressEx = null;

  /* ---------- fase di rientro dopo uno stop ---------- */
  const GAP = 21 * DAY; // oltre 3 settimane senza allenarsi = nuovo rientro
  function reentryUntil() {
    const days = P.reentryDays || 0;
    if (!days) return null;
    const ts = S.sessions.map(s => s.start);
    if (S.active) ts.push(S.active.start);
    if (!ts.length) return Date.now() + days * DAY;
    if (!S.active && Date.now() - ts[ts.length - 1] > GAP) return Date.now() + days * DAY;
    let st = ts[ts.length - 1];
    for (let i = ts.length - 1; i > 0; i--) { if (ts[i] - ts[i - 1] > GAP) break; st = ts[i - 1]; }
    const until = st + days * DAY;
    return until > Date.now() ? until : null;
  }
  // RIR obiettivo: durante il rientro una ripetizione in più in canna
  const tr = ex => (reentryUntil() ? Math.min(3, ex.rir + 1) : ex.rir);

  /* ---------- storico e progressione ---------- */
  function history(exId) { // dalla più recente
    const out = [];
    for (let i = S.sessions.length - 1; i >= 0; i--) {
      const s = S.sessions[i];
      const e = s.exercises.find(x => x.exId === exId);
      if (!e) continue;
      const ladder = e.sets.filter(x => x.done && x.type === 'ladder');
      const work = ladder.length ? ladder : e.sets.filter(x => x.done && x.type === 'work');
      if (!work.length) continue;
      // scala: si misura il lavoro totale (kg × ripetizioni); altrimenti il massimale stimato
      const best = ladder.length ? ladder.reduce((n, x) => n + x.w * x.r, 0) : Math.max(...work.map(x => e1rm(x.w, x.r, x.rir)));
      out.push({ date: s.start, sets: e.sets.filter(x => x.done), work, best, ladder: !!ladder.length });
    }
    return out;
  }

  // stallo: almeno 5 sedute in 3+ settimane e le ultime 3 tutte sotto le 2 precedenti
  // (con meno dati le oscillazioni normali sembrerebbero stalli)
  function isStall(h) {
    if (h.length < 5 || h[0].date - h[4].date < 21 * DAY) return false;
    const before = Math.max(h[3].best, h[4].best);
    return h.slice(0, 3).every(x => x.best <= before * 1.01);
  }
  const LADDER = ex => ex.ladder || [3, 4, 5, 6, 7];
  // un braccio alla volta: ogni ciclo diventa 2 blocchi (sinistro, poi destro), ognuno con la sua scala completa
  const BLOCKS = ex => (ex.cycles || 2) * (ex.unilateral ? 2 : 1);
  const SWITCH = 10; // secondi per passare la maniglia all'altro braccio
  const cycName = (sets, c) => { const x = sets.find(s => s.cyc === c); return x?.arm ? `Ciclo ${Math.ceil(c / 2)} · ${x.arm.toLowerCase()}` : `Ciclo ${c}`; };
  const cycShort = (sets, c) => { const x = sets.find(s => s.cyc === c); return x?.arm ? `${Math.ceil(c / 2)}° ${x.arm === 'Sinistro' ? 'Sx' : 'Dx'}` : `Ciclo ${c}`; };
  // dopo più di 3 settimane senza fare l'esercizio la forza cala un po': si riparte più leggeri
  function comeback(ex, last) {
    const weeks = (Date.now() - last.date) / (7 * DAY);
    if (weeks * 7 * DAY <= GAP) return null;
    const cut = weeks > 6 ? 0.10 : 0.05;
    const w = last.work[0].w;
    const nw = Math.max(0, Math.min(r2(w - (ex.inc || 2.5)), roundTo(w * (1 - cut), ex.inc || 2.5)));
    return { w: nw, reps: last.work[0].r, why: `Non fai questo esercizio da ${Math.round(weeks)} settimane: riparti da ${kg(nw)} kg (${kg(r2(nw - w))} kg) per riprendere la mano. In 2–3 sedute torni ai carichi di prima.` };
  }
  function suggestLadder(ex, h) {
    const steps = LADDER(ex), inc = ex.inc || 2.5;
    // sedute registrate prima del "un braccio alla volta" non hanno il braccio: si confrontano con lo schema di allora
    const blocks = h[0] && ex.unilateral && !h[0].work.some(x => x.arm) ? (ex.cycles || 2) : BLOCKS(ex);
    const total = steps.reduce((a, b) => a + b, 0) * blocks;
    const range = `${steps[0]}→${steps[steps.length - 1]}`;
    if (!h.length) {
      return { w: null, reps: range, status: 'new', why: `Prima volta: scegli un peso con cui faresti 12–15 ripetizioni in una serie normale. Le ultime mini-serie del secondo ciclo devono essere durissime.` };
    }
    const last = h[0];
    const cb = comeback(ex, last);
    if (cb) return { w: cb.w, reps: range, status: 'down', why: cb.why, last };
    const sets = last.work;
    const w = sets[0].w;
    const done = sets.reduce((n, x) => n + x.r, 0);
    const complete = sets.length >= steps.length * blocks && sets.every(x => x.r >= (x.tr ?? 0));
    let out;
    if (complete) {
      const nw = r2(w + inc);
      out = { w: nw, reps: range, status: 'up', why: `Hai completato tutti i gradini${ex.unilateral ? ' con entrambe le braccia' : ''} (${total} ripetizioni): sali a ${kg(nw)} kg.` };
    } else if (done < total * 0.4) {
      const nw = Math.max(0, r2(w - inc));
      out = nw === w
        ? { w, reps: range, status: 'hold', why: `Stesso peso: punta a completare più gradini.` }
        : { w: nw, reps: range, status: 'down', why: `Hai fatto ${done} ripetizioni su ${total}: il peso era troppo alto, scendi a ${kg(nw)} kg.` };
    } else {
      out = { w, reps: range, status: 'hold', why: `Hai fatto ${done} ripetizioni su ${total}. Stesso peso finché non completi entrambi i cicli fino a ${steps[steps.length - 1]}, poi sale.` };
    }
    if (isStall(h)) out.stall = true;
    out.last = last;
    return out;
  }

  /* ---------- modello di forza: impara dalle tue sedute ----------
   * 1. Da ogni serie stima il massimale (Epley corretto con il RIR: ripetizioni fatte + in canna).
   *    Le serie con più di 4 ripetizioni in canna non contano: lì la stima del RIR è poco affidabile.
   * 2. Forza attuale: se l'ultima seduta è la migliore vale quella; se è peggiore si fa la media con
   *    la precedente, così una giornata storta non fa crollare i carichi.
   * 3. Ritmo di crescita: pendenza dei massimali delle tue ultime 6 sedute (tra 0 e 2,5% a seduta).
   * 4. Fatica tra le serie: quante ripetizioni perdi da una serie all'altra allo stesso peso,
   *    misurata sulle tue sedute; finché non ci sono dati dipende dal recupero.
   * Le prime 2 sedute di ogni esercizio sono di prova: servono a raccogliere questi numeri. */
  const CALIB = 2;
  function sessE(x, ex) {
    const ok = x.work.filter(s => s.type === 'work' && s.w > 0 && s.r > 0 && s.r <= 20 && (s.rir ?? ex.rir) <= 4);
    return ok.length ? Math.max(...ok.map(s => e1rm(s.w, s.r, s.rir ?? ex.rir))) : null;
  }
  const restFatigue = ex => (ex.rest >= 180 ? 0.7 : ex.rest >= 120 ? 1 : 1.5);
  function model(ex, h) {
    const es = h.map(x => sessE(x, ex)).filter(Boolean);
    if (!es.length) return null;
    const e = es.length > 1 && es[0] < es[1] ? (es[0] + es[1]) / 2 : es[0];
    let g = 0.015, own = false;
    const pts = es.slice(0, 6).reverse();
    if (pts.length >= 4) {
      const n = pts.length, mx = (n - 1) / 2, ys = pts.map(Math.log), my = ys.reduce((a, b) => a + b, 0) / n;
      let num_ = 0, den = 0;
      ys.forEach((y, i) => { num_ += (i - mx) * (y - my); den += (i - mx) ** 2; });
      g = clamp(num_ / den, 0, 0.025); own = true;
    }
    const drops = [];
    h.slice(0, 6).forEach(x => {
      const w = x.work.filter(s => s.type === 'work');
      for (let i = 1; i < w.length; i++) if (w[i].w === w[0].w) drops.push(((w[0].r + (w[0].rir ?? ex.rir)) - (w[i].r + (w[i].rir ?? ex.rir))) / i);
    });
    const fat = drops.length >= 3 ? clamp(drops.reduce((a, b) => a + b, 0) / drops.length, 0, 3) : restFatigue(ex);
    return { e, g, own, fat, ownFat: drops.length >= 3, n: es.length };
  }
  // serie previste per oggi: stesso peso, ripetizioni che calano con la fatica
  function setList(ex, w, reps, fat) {
    const n = ex.technique === 'myo' ? 1 : ex.sets;
    return Array.from({ length: n }, (_, i) => ({ w, r: Math.max(1, Math.round(reps - fat * i)) }));
  }
  const pctTxt = x => (x * 100).toFixed(1).replace('.', ',').replace(',0', '');

  function suggest(ex) {
    const [lo, hi] = ex.reps;
    const tRir = tr(ex);
    const inc = ex.inc || 2.5;
    const h = history(ex.id);
    if (ex.technique === 'ladder') return suggestLadder(ex, h);
    const mid = Math.round((lo + hi) / 2);
    if (!h.length) {
      return { w: null, reps: mid, status: 'new', why: `Seduta di prova 1 di ${CALIB}. Scegli un carico con cui pensi di fare circa ${mid} ripetizioni lasciandone ${tRir} in canna. Scrivi sempre ripetizioni e RIR veri: da questi numeri calcolo la tua forza, e dalla terza seduta ti propongo io peso e ripetizioni di ogni serie.` };
    }
    const last = h[0];
    const cb = comeback(ex, last);
    if (cb) return { w: cb.w, reps: clamp(cb.reps, lo, hi), status: 'down', why: cb.why, last };
    const M = model(ex, h);
    if (M && last.work[0].w > 0) {
      if (h.length < CALIB) {
        const w = Math.max(inc, roundTo(M.e / (1 + (mid + tRir) / 30), inc));
        const reps = clamp(Math.round(repsAt(M.e, w, tRir)), lo, hi);
        return { w, reps, status: 'calib', list: setList(ex, w, reps, M.fat), fat: M.fat, last,
          why: `Seduta di prova ${h.length + 1} di ${CALIB}. Dalla prima seduta stimo un massimale di ${kg(Math.round(M.e))} kg: prova ${kg(w)} kg e segna il RIR con sincerità, serve a tarare i calcoli.` };
      }
      const eT = M.e * (1 + M.g);                       // forza attesa oggi
      const cap = w => repsAt(eT, w, tRir);              // ripetizioni possibili al RIR richiesto
      const w0 = last.work[0].w;
      let w = w0, status = 'hold', why;
      const grow = M.own && M.g < 0.005 ? 'Ultimamente la forza è ferma: provo a spingerti di una ripetizione.' : `${M.own ? 'Il tuo ritmo' : 'Ritmo di partenza'}: +${pctTxt(M.g)}% di forza a seduta.`;
      if (Math.round(cap(w0)) > hi) {
        // troppo facile: il peso più alto (max +10%) con cui resti dentro il range
        w = r2(w0 + inc);
        for (let x = r2(w0 + 2 * inc); x <= roundTo(w0 * 1.1, inc) + 1e-9; x = r2(x + inc)) if (Math.round(cap(x)) >= lo + 1) w = x;
        status = 'up';
      } else if (Math.round(cap(w0)) < lo) {
        w = Math.max(0, Math.min(r2(w0 - inc), roundTo(eT / (1 + (lo + 1 + tRir) / 30), inc)));
        status = 'down';
      }
      let reps = clamp(Math.round(cap(w)), lo, hi);
      // se l'ultima volta hai rispettato il RIR, almeno una ripetizione in più (sovraccarico progressivo)
      const top = last.work[0], push = status === 'hold' && (top.rir ?? tRir) >= tRir && reps <= top.r;
      if (push) reps = clamp(top.r + 1, lo, hi);
      const list = setList(ex, w, reps, M.fat);
      const est = `Massimale stimato ${kg(Math.round(M.e))} kg.`;
      if (status === 'up') why = `${est} Con ${kg(w0)} kg faresti più di ${hi} ripetizioni: sali a ${kg(w)} kg (+${kg(r2(w - w0))}). ${grow}`;
      else if (status === 'down') why = `${est} Con ${kg(w0)} kg resteresti sotto le ${lo} ripetizioni: scendi a ${kg(w)} kg per lavorare nel range giusto.`;
      else why = `${est} ${grow} Oggi punta a ${reps} ripetizioni sulla prima serie con ${tRir} in canna; quando arrivi a ${hi} il peso sale.`;
      const out = { w, reps, status, why, list, fat: M.fat, last };
      if (isStall(h)) out.stall = true;
      return out;
    }
    const top = last.work[0];
    const w = top.w;
    const need = ex.technique === 'myo' ? 1 : ex.sets;
    const considered = last.work.slice(0, need);
    const topRir = top.rir ?? tRir;
    // se durante la seduta l'app ti ha fatto salire di peso, riparti da lì
    const heavy = considered.filter(s => s.r >= lo).sort((a, b) => b.w - a.w || b.r - a.r)[0];
    // doppia progressione: sale quando la prima serie arriva in cima al range
    // al RIR previsto e la seconda non crolla (la fatica sulle ultime serie è normale)
    const second = considered[1];
    const topHit = top.r >= hi && topRir >= tRir - 1 && (!second || second.w > top.w || second.r >= hi - 2);
    let out;

    if (heavy && heavy.w > w) {
      const pr = repsAt(e1rm(heavy.w, heavy.r, heavy.rir ?? tRir), heavy.w, tRir);
      const reps = clamp(Math.floor(pr ?? heavy.r + 1), lo, hi);
      out = { w: heavy.w, reps, status: 'up', why: `L'ultima volta sei salito a ${kg(heavy.w)} kg durante l'esercizio (${heavy.r} ripetizioni): riparti da lì e punta a ${reps}.` };
    } else if (topHit) {
      let nw = r2(w + inc);
      const e = e1rm(top.w, top.r, topRir);
      if (w > 0 && (top.r >= hi + 2 || topRir >= tRir + 2)) {
        // se eri molto sopra il range, salto più ampio guidato dall'1RM stimato (max +10%)
        const ideal = roundTo(e / (1 + ((lo + hi) / 2 + tRir) / 30), inc);
        nw = Math.max(nw, Math.min(ideal, roundTo(w * 1.1, inc)));
      }
      const pr = repsAt(e, nw, tRir);
      const reps = pr == null ? lo : clamp(Math.floor(pr), lo, hi);
      out = { w: nw, reps, status: 'up', why: `Prima serie a ${top.r} ripetizioni, in cima al range: sali a ${kg(nw)} kg (+${kg(nw - w)}) e punta a ${reps} ripetizioni.` };
    } else if (top.r < lo) {
      const nw = Math.max(0, r2(w - Math.max(inc, roundTo(w * 0.05, inc))));
      if (topRir > tRir + 1 || nw === w) {
        out = { w, reps: lo, status: 'hold', why: `Sotto il range ma lontano dal cedimento (RIR ${topRir}): stesso carico, spingi fino a RIR ${tRir}.` };
      } else {
        out = { w: nw, reps: lo, status: 'down', why: `La prima serie è uscita sotto le ${lo} ripetizioni: scendi a ${kg(nw)} kg per rientrare nel range.` };
      }
    } else {
      const target = Math.min(hi, top.r + 1);
      const easy = topRir >= tRir + 2;
      out = {
        w, reps: target, status: 'hold',
        why: easy
          ? `Ti sono rimaste troppe ripetizioni in canna (RIR ${topRir}): stesso carico, punta a ${target}+ avvicinandoti a RIR ${tRir}.`
          : `Stesso carico, punta a ${target} ripetizioni sulla prima serie. Quando la prima serie arriva a ${hi}, salgo il peso.`
      };
    }
    if (isStall(h)) out.stall = true;
    out.last = last;
    return out;
  }

  // valori proposti per una singola serie, con autoregolazione dentro la seduta
  function plan(ex, sets, i, sug) {
    const set = sets[i];
    const [lo, hi] = ex.reps;
    const inc = ex.inc || 2.5;
    let prev = null;
    for (let j = i - 1; j >= 0; j--) if (sets[j].done) { prev = sets[j]; break; }
    const base = prev ? prev.w : sug.w;
    if (set.type === 'ladder') return { w: base, r: set.tr, rir: null };
    if (set.type === 'drop') {
      const d = dropChain(ex, sets, sug)?.drops.find(x => x.i === i);
      return { w: d?.w ?? null, r: d?.r ?? null, rir: 0 };
    }
    if (set.type === 'myo') return { w: base, r: 5, rir: 1 };
    // la serie subito prima della scala si porta a cedimento
    const rir = sets[i + 1]?.type === 'drop' ? 0 : tr(ex);
    const k = sets.slice(0, i).filter(x => x.type === 'work').length;   // posizione tra le serie normali
    if (!prev || prev.type !== 'work') return { w: sug.list?.[k]?.w ?? sug.w, r: sug.list?.[k]?.r ?? sug.reps, rir };
    if (!(prev.w > 0)) return { w: prev.w, r: clamp(prev.r, lo, hi), rir };
    // autoregolazione: la forza di oggi si legge dalla serie appena fatta, poi si toglie la fatica
    const fat = sug.fat ?? restFatigue(ex);
    // le serie non ancora fatte seguono la serie prima (che a sua volta segue l'ultima fatta)
    if (sets[i - 1] !== prev && sets[i - 1]?.type === 'work') { const pp = plan(ex, sets, i - 1, sug); return { w: pp.w, r: Math.max(1, Math.round(pp.r - fat)), rir }; }
    const eToday = e1rm(prev.w, prev.r, prev.rir ?? rir);
    const kp = sets.slice(0, sets.indexOf(prev)).filter(x => x.type === 'work').length;
    const reps = w => repsAt(eToday, w, rir) - fat * (k - kp);
    let w = prev.w;
    if (Math.round(reps(w)) > hi) w = r2(w + inc);
    else if (Math.round(reps(w)) < lo) { while (w - inc > 0 && Math.round(reps(w)) < lo) w = r2(w - inc); }
    return { w, r: Math.max(1, Math.round(reps(w))), rir };
  }

  /* ---------- scala (drop set) ----------
   * Regole: ultima serie normale a cedimento, poi ogni scalata −25% del peso
   * (almeno un incremento in meno), subito, a cedimento. Ripetizioni attese
   * circa due terzi della serie precedente. Usa i valori reali appena inseriti. */
  function dropChain(ex, sets, sug) {
    const fi = sets.findIndex((s, i) => s.type === 'work' && sets[i + 1]?.type === 'drop');
    if (fi < 0) return null;
    const inc = ex.inc || 2.5;
    const fs = sets[fi];
    const fp = plan(ex, sets, fi, sug);
    let w = fs.done ? fs.w : (fs.w ?? fp.w);
    let r = fs.done ? fs.r : (fs.r ?? fp.r);
    const out = { fi, fail: { w, r, done: fs.done }, drops: [] };
    for (let i = fi + 1; i < sets.length && sets[i].type === 'drop'; i++) {
      const s = sets[i];
      const pw = w == null ? null : Math.max(0, Math.min(r2(w - inc), roundTo(w * 0.75, inc)));
      const pr = r == null ? null : Math.max(3, Math.round(r * 0.65));
      out.drops.push({ i, w: pw, r: pr, done: s.done, real: s.done ? s : null });
      w = s.done ? s.w : (s.w ?? pw);
      r = s.done ? s.r : (s.r ?? pr);
    }
    return out;
  }
  function dropGuide(ex, sx, sug) {
    const c = dropChain(ex, sx.sets, sug);
    if (!c) return '';
    const n = sx.sets.slice(0, c.fi + 1).filter(s => s.type === 'work').length;
    const kgTxt = w => (w == null ? '' : ` con <b>${kg(w)} kg</b>`);
    const steps = [`<li class="${c.fail.done ? 'ok' : ''}"><b>Serie ${n} a cedimento</b>${kgTxt(c.fail.w)}: fai tutte le ripetizioni che riesci (RIR 0).</li>`];
    c.drops.forEach((d, j) => {
      const txt = d.done
        ? `<b>Scala ${j + 1}</b>: fatta, ${kg(d.real.w)} kg × ${d.real.r}.`
        : `<b>Scala ${j + 1}</b>: subito, entro 10 secondi, scendi${d.w == null ? '' : ` a <b>${kg(d.w)} kg</b>`} (−25%) e vai a cedimento${d.r ? `: circa <b>${d.r} ripetizioni</b>` : ''}.`;
      steps.push(`<li class="${d.done ? 'ok' : ''}">${txt}</li>`);
    });
    steps.push(`<li><b>Recupero ${mmss(ex.rest)}</b>: parte da solo dopo l’ultima scalata.</li>`);
    return `<div class="drop-guide"><h4>Come fare la scala</h4><ol>${steps.join('')}</ol>
      <p>Il cronometro arancione parte da solo e misura tutta la scala. Prepara prima i manubri o il perno già nella posizione giusta.</p></div>`;
  }

  /* ---------- sessione ---------- */
  const newSet = type => ({ type, w: null, r: null, rir: null, done: false });
  function buildSets(ex) {
    const sets = [];
    if (ex.technique === 'ladder') {
      let k = 0;
      for (let c = 1; c <= (ex.cycles || 2); c++) for (const arm of ex.unilateral ? ['Sinistro', 'Destro'] : [null]) {
        k++;
        LADDER(ex).forEach(r => sets.push({ ...newSet('ladder'), tr: r, cyc: k, ...(arm ? { arm } : {}) }));
      }
    } else if (ex.technique === 'myo') {
      sets.push(newSet('work'));
      for (let i = 1; i < ex.sets; i++) sets.push(newSet('myo'));
    } else {
      for (let i = 0; i < ex.sets; i++) sets.push(newSet('work'));
      if (ex.technique === 'drop') for (let i = 0; i < (ex.drops || 2); i++) sets.push(newSet('drop'));
    }
    return sets;
  }
  let SUG = {}; // suggerimenti calcolati all'inizio della seduta
  function computeSug() {
    SUG = {};
    if (S.active) S.active.exercises.forEach(e => { if (EX[e.exId]) SUG[e.exId] = suggest(EX[e.exId]); });
  }
  async function startDay(dayId) {
    if (S.active) {
      if (!(await ask('C’è già un allenamento in corso. Vuoi riprenderlo?', 'Riprendi'))) return;
      return go('workout');
    }
    const day = P.days.find(d => d.id === dayId);
    S.active = { id: Date.now().toString(36), dayId, start: Date.now(), exercises: day.exercises.map(e => ({ exId: e.id, sets: buildSets(e) })) };
    S.timer = null;
    save();
    computeSug();
    go('workout');
    wake();
  }
  async function finish() {
    const A = S.active;
    const done = A.exercises.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
    if (!done) {
      if (await ask('Nessuna serie completata. Vuoi annullare l’allenamento?', 'Annulla allenamento', true)) close();
      return;
    }
    if (!(await ask(`Salvare l’allenamento? Hai completato ${done} serie.`, 'Salva e termina'))) return;
    A.end = Date.now();
    const k = monthKey(A.start);
    const before = new Set(challenges(k).filter(c => c.ok).map(c => c.id));
    A.exercises = A.exercises.map(e => ({ exId: e.exId, sets: e.sets.filter(s => s.done) })).filter(e => e.sets.length);
    S.sessions.push(A);
    close();
    const won = challenges(k).filter(c => c.ok && !before.has(c.id));
    if (won.length) { buzz([100, 60, 100, 60, 300]); toast(`Sfida completata: ${won.map(c => c.name).join(', ')}`); }
    else toast(`Allenamento salvato · ${done} serie`);
  }
  async function discard() {
    if (await ask('Eliminare l’allenamento in corso? Le serie inserite andranno perse.', 'Elimina', true)) close();
  }
  function close() { S.active = null; S.timer = null; save(); unwake(); go('home'); }

  function toggleSet(ei, si) {
    const sx = S.active.exercises[ei];
    const ex = EX[sx.exId];
    const s = sx.sets[si];
    if (s.skip) return;
    if (s.done) {
      s.done = false;
      // riaprendo un gradino della scala si riaprono anche quelli saltati del ciclo
      if (s.type === 'ladder') sx.sets.forEach(x => { if (x.type === 'ladder' && x.cyc === s.cyc) x.skip = false; });
      save(); renderCard(ei); return;
    }
    const row = document.querySelector(`.set[data-e="${ei}"][data-s="${si}"]`);
    const p = plan(ex, sx.sets, si, SUG[ex.id]);
    const w = num(row.querySelector('.in-w').value) ?? p.w;
    const r = num(row.querySelector('.in-r').value) ?? p.r;
    const rir = num(row.querySelector('.in-rir').value) ?? p.rir;
    if (w == null || w < 0) { toast('Inserisci il peso'); row.querySelector('.in-w').focus(); return; }
    if (r == null || r <= 0) { toast('Inserisci le ripetizioni'); row.querySelector('.in-r').focus(); return; }
    Object.assign(s, { w: r2(w), r: Math.round(r), rir: rir == null ? null : Math.round(rir), done: true, t: Date.now() });
    save();
    if (s.type === 'ladder') { ladderStep(ex, sx, ei, s); return; }
    const next = sx.sets[si + 1];
    const sw = S.timer?.mode === 'sw';
    if (next?.type === 'drop') {
      // scala: niente recupero, parte (o continua) il cronometro della scala
      if (!sw) startStopwatch(`Scala · ${ex.name}`);
      const np = plan(ex, sx.sets, si + 1, SUG[ex.id]);
      const k = sx.sets.slice(0, si + 2).filter(x => x.type === 'drop').length;
      toast(`Scala ${k}: subito a ${kg(np.w)} kg, a cedimento${np.r ? ` (~${np.r} rip.)` : ''}`);
      buzz([80, 60, 80]);
    } else {
      if (s.type === 'drop' && sw) toast(`Scala completata in ${mmss((Date.now() - S.timer.start) / 1000)}`);
      const rest = next?.type === 'myo' ? 20 : ex.rest;
      const partner = ex.pair && EX[ex.pair];
      const label = partner ? `Ora: ${partner.name}` : next ? `${ex.name} · serie successiva` : 'Prossimo esercizio';
      startTimer(rest, label);
    }
    afterSet(sx, ei);
  }
  function afterSet(sx, ei) {
    renderCard(ei);
    if (sx.sets.every(x => x.done || x.skip)) {
      const nextCard = document.querySelector(`.card[data-e="${ei + 1}"]`);
      if (nextCard) setTimeout(() => nextCard.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    }
  }
  // scala ascendente: 15 s tra i gradini, recupero pieno tra i cicli.
  // Se un gradino non riesce, il ciclo finisce lì.
  function ladderStep(ex, sx, ei, s) {
    const missed = s.r < s.tr;
    if (missed) sx.sets.forEach(x => { if (x.type === 'ladder' && x.cyc === s.cyc && !x.done) x.skip = true; });
    save();
    const nxt = sx.sets.find(x => !x.done && !x.skip);
    if (nxt && nxt.cyc === s.cyc) {
      startTimer(ex.miniRest || 15, `Poi ${nxt.tr} ripetizioni`, ei);
    } else {
      const cycReps = sx.sets.filter(x => x.cyc === s.cyc && x.done).reduce((n, x) => n + x.r, 0);
      toast(`${cycName(sx.sets, s.cyc)}: ${missed ? 'chiuso a ' : ''}${cycReps} ripetizioni`);
      if (nxt && ex.unilateral) startTimer(SWITCH, `Cambia braccio · ${nxt.arm.toLowerCase()}`, ei);
      else startTimer(ex.rest, nxt ? `Recupero · poi ${cycName(sx.sets, nxt.cyc).toLowerCase()}` : 'Prossimo esercizio', nxt ? ei : null);
    }
    afterSet(sx, ei);
  }
  const ladderNext = sx => sx?.sets.find(x => x.type === 'ladder' && !x.done && !x.skip) || null;
  const ladderWeight = (sx, sug) => sx.lw ?? sx.sets.find(x => x.type === 'ladder' && x.done)?.w ?? sug?.w ?? null;
  // un tocco = gradino fatto con le ripetizioni previste (o quelle indicate)
  function ladderDone(ei, reps = null) {
    const sx = S.active.exercises[ei];
    const ex = EX[sx.exId];
    const s = ladderNext(sx);
    if (!s) return;
    const inp = document.querySelector(`.card[data-e="${ei}"] .lad-w`);
    const w = (inp ? num(inp.value) : null) ?? ladderWeight(sx, SUG[ex.id]);
    if (w == null || w < 0) { toast('Scegli prima il peso della scala'); inp?.focus(); return; }
    sx.lw = r2(w);
    Object.assign(s, { w: sx.lw, r: reps ?? s.tr, rir: null, done: true, t: Date.now() });
    save();
    ladderStep(ex, sx, ei, s);
  }
  function ladderUndo(ei) {
    const sx = S.active.exercises[ei];
    const done = sx.sets.filter(x => x.type === 'ladder' && x.done);
    const s = done[done.length - 1];
    if (!s) return;
    s.done = false;
    sx.sets.forEach(x => { if (x.type === 'ladder' && x.cyc === s.cyc) x.skip = false; });
    S.timer = null;
    save(); updateTimer(); renderCard(ei);
  }
  function ladderMiss(ei) {
    const s = ladderNext(S.active.exercises[ei]);
    if (!s) return;
    const m = $('#modal');
    const opts = Array.from({ length: s.tr }, (_, i) => i).map(n => `<button class="btn ${n ? 'ghost' : 'ghost danger-t'}" data-n="${n}">${n}</button>`).join('');
    m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><p>Quante ripetizioni sei riuscito a fare su ${s.tr}?</p>
      <div class="pick">${opts}</div><div class="row"><button class="btn ghost" data-n="x">Annulla</button></div></div>`;
    m.hidden = false;
    m.onclick = e => {
      const n = e.target.closest('[data-n]')?.dataset.n;
      if (n == null && e.target !== m) return;
      m.hidden = true; m.innerHTML = '';
      if (n != null && n !== 'x') ladderDone(ei, Number(n));
    };
  }
  function ladderPanel(ex, sx, ei, sug) {
    const nxt = ladderNext(sx);
    const w = ladderWeight(sx, sug);
    const started = sx.sets.some(x => x.type === 'ladder' && x.done);
    const cycles = [...new Set(sx.sets.map(x => x.cyc))];
    const track = cycles.map(c => `<div class="lad-cyc"><span>${cycShort(sx.sets, c)}</span><div class="lad-steps">${sx.sets.filter(x => x.cyc === c).map(x =>
      `<i class="${x.done ? (x.r < x.tr ? 'miss' : 'ok') : x.skip ? 'skip' : x === nxt ? 'now' : ''}">${x.done ? x.r : x.tr}</i>`).join('')}</div></div>`).join('');
    return `<div class="lad">
      <label class="lad-wrow"><span>Peso per tutta la scala</span>
        <input class="lad-w" inputmode="decimal" aria-label="Peso della scala in kg" value="${sx.lw != null ? esc(kg(sx.lw)) : ''}" placeholder="${w != null ? esc(kg(w)) : 'kg'}"><b>kg</b></label>
      ${track}
      ${nxt ? `<button class="btn primary lad-auto" data-act="lad-auto">${ic('play', 'ic-fill')}Scala guidata · ${ex.unilateral ? 'tutti i blocchi' : 'ciclo ' + nxt.cyc}</button>
        <div class="lad-tempo"><span>Ritmo <b>${fmtN(S.tempo)} s</b> a ripetizione</span>
          <button class="btn small ghost" data-act="tempo" data-d="-0.5" aria-label="Ritmo più veloce">−</button><button class="btn small ghost" data-act="tempo" data-d="0.5" aria-label="Ritmo più lento">+</button></div>
        <p class="small muted lad-or">oppure a mano, un tocco per gradino:</p>` : ''}
      ${nxt
        ? `<button class="btn ghost lad-go" data-act="lad-done">${ic('check')}Fatte ${nxt.tr} ripetizioni</button>
           <div class="row"><button class="btn small ghost" data-act="lad-miss">Non ci sono arrivato</button>${started ? '<button class="btn small ghost" data-act="lad-undo">↶ Annulla ultimo</button>' : ''}</div>`
        : `<p class="lad-end">Scala completata.</p><div class="row end"><button class="btn small ghost" data-act="lad-undo">↶ Annulla ultimo</button></div>`}
    </div>`;
  }
  /* ---------- scala guidata: bip e numeri grandi, nessun tocco durante il ciclo ---------- */
  let G = null;
  function tone(freq = 880, dur = 0.12, vol = 0.35, delay = 0) {
    if (!S.settings.sound || !audio) return;
    const o = audio.createOscillator(), g = audio.createGain();
    const t = audio.currentTime + delay;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function guidedStart(ei, chain = null) {
    const sx = S.active.exercises[ei], ex = EX[sx.exId];
    const inp = document.querySelector(`.card[data-e="${ei}"] .lad-w`);
    const w = (inp ? num(inp.value) : null) ?? ladderWeight(sx, SUG[ex.id]);
    if (w == null || w < 0) { toast('Scegli prima il peso della scala'); inp?.focus(); return; }
    sx.lw = r2(w);
    sx.guided = true;
    const first = ladderNext(sx);
    if (!first) return;
    const steps = sx.sets.filter(x => x.type === 'ladder' && x.cyc === first.cyc && !x.done && !x.skip);
    const T = S.tempo;
    const seg = [{ k: 'ready', dur: chain ? SWITCH : 6, arm: first.arm, sw: !!chain }];
    steps.forEach((st, i) => {
      seg.push({ k: 'work', dur: st.tr * T, reps: st.tr, arm: st.arm, st, last: true });
      if (i < steps.length - 1) seg.push({ k: 'pause', dur: ex.miniRest || 15, nextSt: steps[i + 1] });
    });
    S.timer = null; save(); updateTimer();
    unlockAudio(); wake();
    G = { ei, cyc: first.cyc, cycs: [...(chain || []), first.cyc], seg, t0: performance.now(), pausedFor: 0, pausedAt: null, cur: -1, lastRep: 0, lastCount: null };
    $('#guide').hidden = false; $('#guide').innerHTML = '';
    document.body.classList.add('guiding');
    G.iv = setInterval(guidedTick, 50);
    guidedTick();
  }
  function guidedTick() {
    if (!G) return;
    const now = G.pausedAt ?? performance.now();
    let t = (now - G.t0 - G.pausedFor) / 1000, i = 0;
    while (i < G.seg.length && t >= G.seg[i].dur) { t -= G.seg[i].dur; i++; }
    if (i >= G.seg.length) { const end = G.seg[G.seg.length - 1]; if (end.k === 'work') markStep(end.st); return guidedEnd(true); }
    const sg = G.seg[i], left = sg.dur - t;
    if (i !== G.cur) { // nuovo segmento
      const prev = G.seg[G.cur];
      if (prev?.k === 'work' && prev.last) markStep(prev.st);
      G.cur = i; G.lastRep = 0; G.lastCount = null;
      // suoni diversi per ogni fase: via (acuto lungo), cambio braccio (doppio), pausa (grave)
      if (sg.k === 'work') { tone(1320, 0.3, 0.5); buzz(250); }
      if (sg.k === 'ready' && sg.sw) { tone(660, 0.12, 0.4); tone(660, 0.12, 0.4, 0.18); buzz([80, 60, 80]); }
      if (sg.k === 'pause') { tone(520, 0.45, 0.45); buzz(120); }
    }
    if (sg.k === 'work') { // un bip a ogni ripetizione, più acuto sull'ultima
      const rep = Math.min(sg.reps, Math.floor(t / S.tempo) + 1);
      if (rep !== G.lastRep) { G.lastRep = rep; if (rep > 1) tone(rep === sg.reps ? 1100 : 880, 0.08, 0.3); }
    } else { // conto alla rovescia sugli ultimi 3 secondi
      const c = Math.ceil(left);
      if (c <= 3 && c !== G.lastCount) { G.lastCount = c; tone(740, 0.09, 0.3); }
    }
    guidedDraw(sg, t, left);
  }
  function markStep(st) {
    if (st.done) return;
    Object.assign(st, { w: S.active.exercises[G.ei].lw, r: st.tr, rir: null, done: true, skip: false, t: Date.now() });
    save();
  }
  // la schermata si costruisce una volta per blocco e poi si aggiornano solo testi e colori:
  // ricrearla 20 volte al secondo faceva perdere i tocchi sul telefono (es. "Esci")
  function guidedDraw(sg, t, left) {
    const el = $('#guide'); if (!el || !G) return;
    const sx = S.active.exercises[G.ei], ex = EX[sx.exId];
    const steps = sx.sets.filter(x => x.type === 'ladder' && x.cyc === G.cyc);
    if (!G.built) {
      el.innerHTML = `<div class="g-top"><span class="g-title"></span><button class="g-exit" data-act="g-stop">${ic('x')}Esci</button></div>
        <div class="g-steps">${steps.map(x => `<i>${x.tr}</i>`).join('')}</div>
        <div class="g-mid"><div class="g-label"></div><div class="g-big"></div></div>
        <div class="g-bar"><i></i></div>
        <p class="g-hint"></p>`;
      el.querySelector('.g-title').textContent = `${ex.name} · ${kg(sx.lw)} kg · ${cycName(sx.sets, G.cyc).toLowerCase()}`;
      G.built = true;
    }
    const cur = sg.st || sg.nextSt;
    const paused = !!G.pausedAt;
    const set = (sel, prop, v) => { const n = el.querySelector(sel); if (n && n[prop] !== v) n[prop] = v; };
    const cls = `guide g-${sg.k}${paused ? ' paused' : ''}`;
    if (el.className !== cls) el.className = cls;
    el.querySelectorAll('.g-steps i').forEach((n, i) => { const c = steps[i].done ? 'ok' : steps[i] === cur ? 'now' : ''; if (n.className !== c) n.className = c; });
    const label = paused ? 'IN PAUSA' : sg.k === 'work' ? (sg.arm ? sg.arm.toUpperCase() : 'VAI') : sg.k === 'pause' ? `PAUSA · poi ${sg.nextSt.tr}` : sg.sw ? `CAMBIA BRACCIO: ${sg.arm.toUpperCase()}` : sg.arm ? `PRONTO · ${sg.arm.toUpperCase()}` : 'PRONTO';
    set('.g-label', 'textContent', label);
    set('.g-big', 'innerHTML', sg.k === 'work' ? `${Math.min(sg.reps, Math.floor(t / S.tempo) + 1)}<small>/${sg.reps}</small>` : String(Math.ceil(left)));
    const bar = el.querySelector('.g-bar i'); if (bar) bar.style.transform = `scaleX(${Math.max(0, Math.min(1, left / sg.dur))})`;
    set('.g-hint', 'textContent', paused ? 'Tocca lo schermo per riprendere' : 'Tocca un punto qualsiasi per mettere in pausa');
  }
  function guidedPause() {
    if (!G) return;
    if (G.pausedAt) { G.pausedFor += performance.now() - G.pausedAt; G.pausedAt = null; tone(1320, 0.15); }
    else { G.pausedAt = performance.now(); tone(440, 0.25); }
    guidedTick();
  }
  function guidedEnd(finished) {
    if (!G) return;
    clearInterval(G.iv);
    const { ei, cycs } = G; G = null;
    $('#guide').hidden = true; $('#guide').innerHTML = '';
    document.body.classList.remove('guiding');
    const sx = S.active.exercises[ei], ex = EX[sx.exId];
    save();
    const nxt = ladderNext(sx);
    // un braccio alla volta: finito un braccio si passa subito all'altro (il primo intanto recupera)
    if (finished && ex.unilateral && nxt) { guidedStart(ei, cycs); return; }
    if (finished) {
      tone(1320, 0.15, 0.4); tone(1760, 0.3, 0.4, 0.18); buzz([200, 100, 200]);
      startTimer(ex.rest, nxt ? `Recupero · poi ${cycName(sx.sets, nxt.cyc).toLowerCase()}` : 'Prossimo esercizio', nxt ? ei : null);
    }
    if (cycs.some(c => sx.sets.some(x => x.cyc === c && x.done))) guidedReview(ei, cycs, !finished);
    afterSet(sx, ei);
  }
  // a fine ciclo, a pesi appoggiati: conferma o correggi il gradino dove ti sei fermato
  function guidedReview(ei, cycs, stopped = false) {
    const sx = S.active.exercises[ei];
    const all = sx.sets.filter(x => x.type === 'ladder' && cycs.includes(x.cyc));
    let steps = all;
    const m = $('#modal');
    const draw = () => {
      m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><h3>${stopped ? 'Scala interrotta' : cycs.length > 1 ? 'Scala finita' : esc(cycName(sx.sets, cycs[0])) + ' finito'}</h3>
        <p>${stopped ? 'I gradini completati sono salvati e puoi ripartire dal successivo. ' : ''}Se ti sei fermato prima, tocca il gradino dove hai ceduto.</p>
        ${cycs.map(c => `${cycs.length > 1 ? `<p class="small muted review-h">${esc(cycName(sx.sets, c))}</p>` : ''}<div class="lad-steps review">${all.map((x, i) => x.cyc !== c ? '' : `<button class="${x.done ? (x.r < x.tr ? 'miss' : 'ok') : 'skip'}" data-i="${i}">${x.done ? x.r : '—'}<small>${x.tr}</small></button>`).join('')}</div>`).join('')}
        <div class="row"><button class="btn primary" data-a="ok">Confermo</button></div></div>`;
    };
    draw(); m.hidden = false;
    m.onclick = e => {
      if (e.target.closest('[data-a="ok"]')) { m.hidden = true; m.innerHTML = ''; save(); renderCard(ei); return; }
      const b = e.target.closest('[data-i]');
      if (b && !b.dataset.n) {
        const st = steps[Number(b.dataset.i)];
        m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><p>Gradino da ${st.tr}: quante ripetizioni hai fatto?</p>
          <div class="pick">${Array.from({ length: st.tr + 1 }, (_, n) => `<button class="btn ghost" data-n="${n}" data-i="${b.dataset.i}">${n}</button>`).join('')}</div></div>`;
        return;
      }
      if (b?.dataset.n != null) {
        const k = Number(b.dataset.i), n = Number(b.dataset.n);
        steps.forEach((x, i) => {
          if (x.cyc !== steps[k].cyc) return; // la correzione vale solo per quel braccio/ciclo
          if (i < k) { if (!x.done) Object.assign(x, { done: true, w: sx.lw, r: x.tr, rir: null, skip: false }); }
          else if (i === k) Object.assign(x, { done: true, w: sx.lw, r: n, rir: null, skip: false });
          else if (n < steps[k].tr) Object.assign(x, { done: false, skip: true });
          else Object.assign(x, { done: true, w: sx.lw, r: x.tr, rir: null, skip: false });
        });
        save(); draw();
      }
    };
  }

  function draft(ei, si, field, value) {
    const s = S.active?.exercises[ei]?.sets[si];
    if (!s || s.done) return;
    const n = num(value);
    s[field] = n;
    save();
  }

  /* ---------- timer di recupero ---------- */
  let audio = null;
  const unlockAudio = () => {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch { /* audio non disponibile */ }
  };
  document.addEventListener('pointerdown', unlockAudio, { passive: true });
  const buzz = p => { if (S.settings.vibrate && navigator.vibrate) navigator.vibrate(p); };
  function beep() {
    if (!S.settings.sound || !audio) return;
    [0, 0.25, 0.5].forEach((d, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = i === 2 ? 1320 : 880;
      const t = audio.currentTime + d;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 0.2);
    });
  }
  function startTimer(sec, label, ladderEi = null) {
    S.timer = { end: Date.now() + sec * 1000, total: sec, label, ladder: ladderEi };
    save();
    updateTimer();
  }
  function startStopwatch(label) {
    S.timer = { mode: 'sw', start: Date.now(), label };
    save();
    updateTimer();
  }
  function stopStopwatch() {
    const t = S.timer;
    if (t?.mode !== 'sw') return;
    toast(`Scala: ${mmss((Date.now() - t.start) / 1000)}`);
    S.timer = null; save(); updateTimer();
  }
  function adjustTimer(d) {
    const t = S.timer;
    if (!t || t.mode === 'sw') return;
    if (t.fired) { S.timer = { end: Date.now() + Math.max(0, d) * 1000, total: Math.max(15, d), label: t.label, ladder: t.ladder }; }
    else { t.end = Math.max(Date.now() + 1000, t.end + d * 1000); t.total = Math.max(t.total + d, 15); }
    save(); updateTimer();
  }
  function updateTimer() {
    const bar = $('#timer');
    const t = S.timer;
    if (!t || !S.active) { bar.hidden = true; document.body.classList.remove('has-timer'); return; }
    bar.hidden = false;
    document.body.classList.add('has-timer');
    const isSw = t.mode === 'sw';
    bar.classList.toggle('sw', isSw);
    // scala ascendente: il pulsante del gradino successivo sta anche nella barra
    const lNext = t.ladder != null ? ladderNext(S.active.exercises[t.ladder]) : null;
    bar.classList.toggle('lad', !!lNext);
    if (lNext) {
      const sx = S.active.exercises[t.ladder];
      const cycStart = !sx.sets.some(x => x.cyc === lNext.cyc && (x.done || x.skip));
      const auto = sx.guided && cycStart;
      $('#t-lad').innerHTML = auto ? `${ic('play', 'ic-fill')}${esc(cycShort(sx.sets, lNext.cyc))}` : `${ic('check')}Fatte ${lNext.tr}`;
      $('#t-lad').dataset.act = auto ? 'lad-auto' : 'lad-done';
      $('#t-lad').dataset.e = t.ladder;
    }
    $('#t-skip').textContent = isSw ? 'Stop' : 'Salta';
    $('#t-label').textContent = t.label || 'Recupero';
    if (isSw) {
      bar.classList.remove('over');
      $('#t-digits').textContent = mmss((Date.now() - t.start) / 1000);
      $('#t-fill').style.transform = 'scaleX(1)';
      return;
    }
    const left = Math.min((t.end - Date.now()) / 1000, t.total);
    if (left <= 0) {
      if (!t.fired) { t.fired = true; save(); buzz([400, 150, 400, 150, 400]); beep(); }
      bar.classList.add('over');
      $('#t-digits').textContent = 'Vai';
      $('#t-fill').style.transform = 'scaleX(0)';
      if (left < -6 && !lNext) { S.timer = null; save(); bar.classList.remove('over'); updateTimer(); }
    } else {
      bar.classList.remove('over');
      $('#t-digits').textContent = mmss(left);
      $('#t-fill').style.transform = `scaleX(${clamp(left / t.total, 0, 1)})`;
    }
  }
  setInterval(() => {
    updateTimer();
    const el = $('#elapsed');
    if (el && S.active) el.textContent = mmss((Date.now() - S.active.start) / 1000);
  }, 250);

  /* ---------- schermo sempre acceso ---------- */
  let lock = null;
  async function wake() {
    if (!S.settings.wake || !S.active || lock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { lock = null; }
  }
  function unwake() { lock?.release().catch(() => {}); lock = null; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake(); updateTimer(); } });

  /* ---------- UI comuni ---------- */
  let toastH;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastH);
    toastH = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function ask(msg, okLabel = 'Conferma', danger = false) {
    return new Promise(res => {
      const m = $('#modal');
      m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><p>${esc(msg)}</p>
        <div class="row"><button class="btn ghost" data-a="no">Indietro</button>
        <button class="btn ${danger ? 'danger' : 'primary'}" data-a="ok">${esc(okLabel)}</button></div></div>`;
      m.hidden = false;
      const done = v => { m.hidden = true; m.innerHTML = ''; res(v); };
      m.onclick = e => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a) done(a === 'ok'); else if (e.target === m) done(false);
      };
    });
  }
  function chart(series, labelFmt = v => kg(v)) {
    const pts = series.flatMap(s => s.pts);
    if (pts.length < 2) return '<p class="muted small">Il grafico compare dalla seconda registrazione.</p>';
    const W = 340, H = 170, pl = 40, pr = 10, pt = 12, pb = 24;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x1 === x0) x1 = x0 + 1;
    const pad = (y1 - y0) * 0.12 || Math.max(1, y1 * 0.05);
    y0 -= pad; y1 += pad;
    const X = x => pl + ((x - x0) / (x1 - x0)) * (W - pl - pr);
    const Y = y => pt + (1 - (y - y0) / (y1 - y0)) * (H - pt - pb);
    const grid = [0, 0.5, 1].map(f => {
      const v = y0 + (y1 - y0) * f;
      return `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end" class="axis">${esc(labelFmt(y1 - y0 >= 4 ? Math.round(v) : Math.round(v * 10) / 10))}</text>`;
    }).join('');
    const lines = series.map(s => {
      const d = s.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
      const area = s.cls === 'line' && s.pts.length > 1 ? `<path d="${d}L${X(s.pts.at(-1)[0]).toFixed(1)},${H - pb}L${X(s.pts[0][0]).toFixed(1)},${H - pb}Z" class="area"/>` : '';
      const dots = s.dots ? s.pts.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3.5" class="${s.dotCls || 'dot'}"/>`).join('') : '';
      return `${area}<path d="${d}" class="${s.cls}"/>${dots}`;
    }).join('');
    const xl = `<text x="${pl}" y="${H - 6}" class="axis">${esc(new Date(x0).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }))}</text>
      <text x="${W - pr}" y="${H - 6}" text-anchor="end" class="axis">${esc(new Date(x1).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }))}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.14"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient></defs>${grid}${lines}${xl}</svg>`;
  }

  /* ---------- viste ---------- */
  function go(v) {
    if (editMeal) { editMeal = null; searchMeal = null; recSaveOpen = null; if (window.history.state?.sheet) window.history.replaceState(null, ''); }
    const changed = v !== view; view = v; render(); window.scrollTo(0, 0);
    if (changed && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const m = $('#main'); m.classList.remove('enter'); void m.offsetWidth; m.classList.add('enter'); }
  }
  function render() {
    document.querySelectorAll('.nav button').forEach(b => { const on = b.dataset.go === view || (view === 'workout' && b.dataset.go === 'home'); b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
    const main = $('#main');
    const sb = $('.sheet-body'), sbTop = sb?.scrollTop, sbM = sb?.dataset.meal;
    try {
      main.innerHTML = view === 'workout' && S.active ? vWorkout() : view === 'progress' ? vProgress() : view === 'body' ? vBody() : view === 'diet' ? vDiet() : view === 'water' ? vWater() : view === 'more' ? vMore() : vHome();
      updateTimer();
      // il pannello del pasto sta fuori da #main: dentro un elemento animato "position: fixed" non copre lo schermo
      let root = $('#sheet-root');
      if (!root) { root = document.createElement('div'); root.id = 'sheet-root'; document.body.appendChild(root); }
      const sh = main.querySelector('.msheet'); root.replaceChildren(...(sh ? [sh] : []));
      const nb = $('.sheet-body');
      if (nb && nb.dataset.meal === sbM) nb.scrollTop = sbTop;
      document.documentElement.classList.toggle('sheet-open', !!nb);
    } catch (err) {
      console.error(err);
      $('#sheet-root')?.replaceChildren(); editMeal = null;
      // mai uno schermo vuoto: si può sempre salvare i dati e ripartire
      main.innerHTML = `<header class="top"><h1>Qualcosa non va</h1></header>
        <article class="card warn"><h3>Questa schermata non si è caricata</h3>
        <p class="small">I tuoi dati sono ancora salvati. Prima scarica una copia, poi prova a tornare alla home.</p>
        <div class="row"><button class="btn primary" data-act="export">Salva una copia</button><button class="btn ghost" data-act="safe-home">Torna alla home</button></div>
        <p class="small muted">Dettaglio: ${esc(err?.message || err)}</p></article>`;
    }
  }

  function nextDayId() {
    const last = S.sessions[S.sessions.length - 1];
    if (!last) return P.days[0].id;
    const i = P.days.findIndex(d => d.id === last.dayId);
    return P.days[(i + 1) % P.days.length].id;
  }

  /* ---------- sfide del mese ---------- */
  // tutte calcolate dai dati che inserisci già: nessun input in più
  const CARENTI = ['Petto', 'Bicipiti', 'Tricipiti', 'Quadricipiti', 'Femorali'];
  const monthKey = t => { const d = new Date(t); return d.getFullYear() * 12 + d.getMonth(); };
  const monthName = k => new Date(Math.floor(k / 12), k % 12, 1).toLocaleDateString('it-IT', { month: 'long' });
  function challenges(k) {
    const inM = t => monthKey(t) === k;
    const ses = S.sessions.filter(s => inM(s.start));
    // record: massimale stimato (o lavoro totale nella scala) migliore di sempre su un esercizio
    let prs = 0;
    for (const id of Object.keys(EX)) {
      let best = null;
      for (const x of history(id).reverse()) {
        if (best != null && x.best > best * 1.005 && inM(x.date)) prs++;
        best = Math.max(best ?? 0, x.best);
      }
    }
    let weak = 0, perfect = 0;
    for (const s of ses) for (const e of s.exercises) {
      const ex = EX[e.exId];
      if (!ex) continue;
      if (CARENTI.includes(ex.muscle)) weak += setEq(e.sets);
      if (ex.technique === 'ladder') {
        const lad = e.sets.filter(x => x.type === 'ladder' && x.done);
        if (lad.length >= LADDER(ex).length * BLOCKS(ex) && lad.every(x => x.r >= (x.tr ?? 0))) perfect++;
      }
    }
    const weigh = new Set(S.body.filter(b => monthKey(new Date(b.d + 'T12:00')) === k).map(b => b.d)).size;
    return [
      { id: 'costanza', icon: 'calendar', name: 'Costanza', desc: '12 allenamenti nel mese', n: ses.length, goal: 12 },
      { id: 'record', icon: 'trophy', name: 'Record', desc: '10 record personali (massimale stimato o lavoro nella scala)', n: prs, goal: 10 },
      { id: 'carenti', icon: 'target', name: 'Punti carenti', desc: '180 serie su petto, braccia e gambe', n: Math.round(weak * 10) / 10, goal: 180 },
      { id: 'scala', icon: 'ladder', name: 'Scala perfetta', desc: 'Completa 2 volte tutti i gradini di entrambi i cicli', n: perfect, goal: 2 },
      { id: 'bilancia', icon: 'scale', name: 'Bilancia', desc: 'Pesati almeno 12 volte', n: weigh, goal: 12 }
    ].map(c => ({ ...c, ok: c.n >= c.goal }));
  }
  function challengesCard() {
    const k = monthKey(Date.now());
    const cs = challenges(k);
    const won = cs.filter(c => c.ok).length;
    const d = new Date(), daysLeft = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate();
    const past = [...new Set(S.sessions.map(s => monthKey(s.start)))].filter(m => m < k).sort((a, b) => b - a).slice(0, 3)
      .map(m => { const w = challenges(m).filter(c => c.ok).length; return `<span>${esc(monthName(m))} <b>${w}/5</b>${w === 5 ? ic('medal', 'ic-in') : ''}</span>`; }).join('');
    return `<article class="card chal"><div class="chal-head"><h3>Sfide di ${esc(monthName(k))}</h3><b>${won}/5</b></div>
      <p class="small muted">${daysLeft ? `Mancano ${daysLeft} giorni` : 'Ultimo giorno del mese'} · si aggiornano da sole</p>
      ${cs.map(c => `<div class="chal-row ${c.ok ? 'ok' : ''}"><span class="chal-ic">${ic(c.ok ? 'check' : c.icon)}</span>
        <div><div class="chal-t"><strong>${esc(c.name)}</strong><span>${fmtN(Math.min(c.n, c.goal))}/${c.goal}</span></div>
        <div class="bar"><i class="fill ${c.ok ? 'ok' : 'go'}" style="width:${Math.min(100, c.n / c.goal * 100)}%"></i></div>
        <p class="small muted">${esc(c.desc)}</p></div></div>`).join('')}
      ${past ? `<p class="chal-past small muted">${past}</p>` : ''}</article>`;
  }
  function backupDue() {
    if (!S.sessions.length || (S.backupSnooze || 0) > Date.now()) return false;
    return Date.now() - (S.lastBackup || S.sessions[0].start) > 28 * DAY;
  }
  function backupCard() {
    if (!backupDue()) return '';
    const since = S.lastBackup ? `L'ultimo backup è di ${ago(S.lastBackup)}` : 'Non hai ancora mai fatto un backup';
    return `<article class="card warn"><h3>È ora del backup</h3>
      <p class="small">${since}. I dati stanno solo su questo telefono: salva una copia su Google Drive, ci vogliono 10 secondi.</p>
      <div class="row"><button class="btn primary" data-act="export">Fai il backup</button><button class="btn ghost" data-act="backup-later">Tra una settimana</button></div></article>`;
  }

  /* ---------- icone: set Lucide (lucide.dev, licenza ISC: Copyright (c) Lucide Contributors 2022,
     parti (c) Cole Bemis 2013-2022 / Feather, MIT). 24×24, a tratto, colore del testo ---------- */
  const ICONS = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18"/> <path d="m6 6 12 12"/>',
    plus: '<path d="M5 12h14"/> <path d="M12 5v14"/>',
    search: '<circle cx="11" cy="11" r="8"/> <path d="m21 21-4.3-4.3"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/> <circle cx="12" cy="13" r="3"/>',
    pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/> <path d="m15 5 4 4"/>',
    save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/> <path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/> <path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
    doc: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/> <path d="M14 2v4a2 2 0 0 0 2 2h4"/> <path d="M10 9H8"/> <path d="M16 13H8"/> <path d="M16 17H8"/>',
    star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/> <path d="M12 9v4"/> <path d="M12 17h.01"/>',
    bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/> <path d="M9 18h6"/> <path d="M10 22h4"/>',
    calendar: '<path d="M8 2v4"/> <path d="M16 2v4"/> <rect width="18" height="18" x="3" y="4" rx="2"/> <path d="M3 10h18"/>',
    bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/> <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
    pizza: '<path d="m12 14-1 1"/> <path d="m13.75 18.25-1.25 1.42"/> <path d="M17.775 5.654a15.68 15.68 0 0 0-12.121 12.12"/> <path d="M18.8 9.3a1 1 0 0 0 2.1 7.7"/> <path d="M21.964 20.732a1 1 0 0 1-1.232 1.232l-18-5a1 1 0 0 1-.695-1.232A19.68 19.68 0 0 1 15.732 2.037a1 1 0 0 1 1.232.695z"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/> <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/> <path d="M4 22h16"/> <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/> <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/> <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    target: '<circle cx="12" cy="12" r="10"/> <circle cx="12" cy="12" r="6"/> <circle cx="12" cy="12" r="2"/>',
    ladder: '<line x1="12" x2="12" y1="20" y2="10"/> <line x1="18" x2="18" y1="20" y2="4"/> <line x1="6" x2="6" y1="20" y2="16"/>',
    scale: '<circle cx="12" cy="5" r="3"/> <path d="M6.5 8a2 2 0 0 0-1.905 1.46L2.1 18.5A2 2 0 0 0 4 21h16a2 2 0 0 0 1.925-2.54L19.4 9.5A2 2 0 0 0 17.48 8Z"/>',
    medal: '<path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/> <path d="M11 12 5.12 2.2"/> <path d="m13 12 5.88-9.8"/> <path d="M8 7h8"/> <circle cx="12" cy="17" r="5"/> <path d="M12 18v-2h-.5"/>',
    drop: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    sun: '<circle cx="12" cy="12" r="4"/> <path d="M12 2v2"/> <path d="M12 20v2"/> <path d="m4.93 4.93 1.41 1.41"/> <path d="m17.66 17.66 1.41 1.41"/> <path d="M2 12h2"/> <path d="M20 12h2"/> <path d="m6.34 17.66-1.41 1.41"/> <path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    cup: '<path d="M10 2v2"/> <path d="M14 2v2"/> <path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/> <path d="M6 2v2"/>',
    shake: '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"/> <path d="M5 8h14"/> <path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/> <path d="m12 8 1-6h2"/>',
    fork: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/> <path d="M7 2v20"/> <path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    apple: '<path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z"/> <path d="M10 2c1 .5 2 2 2 5"/>',
    bowl: '<path d="M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z"/> <path d="M7 21h10"/> <path d="M19.5 12 22 6"/> <path d="M16.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.73 1.62"/> <path d="M11.25 3c.27.1.8.53.74 1.36-.05.83-.93 1.2-.98 2.02-.06.78.33 1.24.72 1.62"/> <path d="M6.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.74 1.62"/>',
    egg: '<path d="M12 22c6.23-.05 7.87-5.57 7.5-10-.36-4.34-3.95-9.96-7.5-10-3.55.04-7.14 5.66-7.5 10-.37 4.43 1.27 9.95 7.5 10z"/>',
    dumbbell: '<path d="M6.5 6.5v11"/><path d="M17.5 6.5v11"/><path d="M3.5 9.5v5"/><path d="M20.5 9.5v5"/><path d="M6.5 12h11"/>',
    chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/> <path d="m19 9-5 5-4-4-3 3"/>',
    dots: '<circle cx="12" cy="12" r="1"/> <circle cx="19" cy="12" r="1"/> <circle cx="5" cy="12" r="1"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    undo: '<path d="M9 14 4 9l5-5"/> <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
    sub: '<polyline points="15 10 20 15 15 20"/> <path d="M4 4v7a4 4 0 0 0 4 4h12"/>',
    exit: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/> <polyline points="16 17 21 12 16 7"/> <line x1="21" x2="9" y1="12" y2="12"/>',
  };
  const ic = (n, cls = '') => `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  // colpo d'occhio sulla giornata: calorie, proteine, acqua, peso (tocchi e vai alla sezione)
  function todayCard() {
    const t = dayTotal(food()), G = macroTargets(), w = water(), WG = waterGoal();
    const wt = [...S.body].sort((a, c) => a.d.localeCompare(c.d)), td = wt.find(x => x.d === isoDay());
    const ring = (v, max, color) => {
      const R = 21, C = 2 * Math.PI * R, p = Math.max(0, Math.min(1, max ? v / max : 0));
      return `<svg viewBox="0 0 50 50" class="mini-ring" aria-hidden="true"><circle cx="25" cy="25" r="${R}" class="mr-bg"/><circle cx="25" cy="25" r="${R}" class="mr-fg" style="stroke:${color}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p)).toFixed(1)}" transform="rotate(-90 25 25)"/><text x="25" y="29" text-anchor="middle">${Math.round(p * 100)}%</text></svg>`;
    };
    const cell = (go, r, val, lab) => `<button class="tc" data-go="${go}">${r}<span class="tc-v">${val}</span><span class="tc-l">${lab}</span></button>`;
    return `<article class="card today-card"><div class="tc-head"><h3>Oggi</h3><span class="small muted">tocca per aprire</span></div><div class="tc-grid">
      ${cell('diet', ring(t.kcal, G.kcal, 'var(--accent)'), `${t.kcal}<small>/${G.kcal}</small>`, 'kcal')}
      ${cell('diet', ring(t.p, G.p, 'var(--c-prot)'), `${t.p}<small>/${G.p} g</small>`, 'proteine')}
      ${cell('water', ring(w.ml, WG, 'var(--water)'), `${(w.ml / 1000).toLocaleString('it-IT', { maximumFractionDigits: 2 })}<small>/${(WG / 1000).toLocaleString('it-IT', { maximumFractionDigits: 2 })} L</small>`, 'acqua')}
      ${cell('body', `<span class="tc-big ${td ? 'ok' : ''}">${ic(td ? 'check' : 'scale')}</span>`, td ? `${fmtN(td.kg)}<small> kg</small>` : 'Pesati', td ? 'peso di oggi' : wt.length ? `ultimo ${fmtN(wt.at(-1).kg)} kg` : 'al mattino')}
    </div></article>`;
  }
  function vHome() {
    const nid = nextDayId();
    const week = S.sessions.filter(s => s.start > Date.now() - 7 * DAY);
    const weekSets = fmtN(week.reduce((n, s) => n + s.exercises.reduce((m, e) => m + setEq(e.sets), 0), 0));
    const stalls = Object.values(EX).filter(ex => isStall(history(ex.id)));
    const active = S.active ? (() => {
      const d = P.days.find(x => x.id === S.active.dayId);
      return `<button class="card resume" data-act="resume"><span class="pill live">In corso</span>
        <strong>${esc(d?.name)}</strong><span class="muted">Iniziato ${new Date(S.active.start).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} · tocca per riprendere</span></button>`;
    })() : '';
    const order = [...P.days].sort((a, b) => (b.id === nid) - (a.id === nid));
    const days = order.map(d => {
      const last = [...S.sessions].reverse().find(s => s.dayId === d.id);
      const next = d.id === nid;
      const list = `<ul class="ex-list">${d.exercises.map(e => `<li>${esc(e.name)}<span>${e.sets}×${e.reps[0]}–${e.reps[1]}</span></li>`).join('')}</ul>`;
      const chips = (d.focus || '').split('·').map(x => x.trim()).filter(Boolean).map(x => `<span class="chip">${esc(x)}</span>`).join('');
      return `<article class="card day ${next ? 'next' : ''}">
        <div class="day-head"><div>${next ? '<span class="pill">Prossimo</span>' : ''}<h3>${esc(d.name)}</h3></div>
        ${next ? '' : `<button class="btn ghost small" data-act="start" data-id="${esc(d.id)}">Inizia</button>`}</div>
        <div class="chips">${chips}</div>
        <p class="small muted day-meta">${d.exercises.length} esercizi · ${last ? 'ultima volta ' + ago(last.start) : 'mai fatto'}</p>
        ${next ? `${list}<button class="btn primary wide start-big" data-act="start" data-id="${esc(d.id)}">${ic('play', 'ic-fill')}Inizia allenamento</button>` : `<details class="ex-more"><summary>Vedi esercizi</summary>${list}</details>`}
      </article>`;
    }).join('');
    const today = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
    return `<header class="top home-top"><span class="eyebrow">${esc(today)}</span><h1>Palestra</h1><p class="muted">${esc(P.name)}</p></header>
      ${active}
      ${S.active ? '' : reentryBanner()}
      ${S.active ? '' : backupCard()}
      ${todayCard()}
      <section class="stats">
        <div><b>${week.length}</b><span>allenamenti</span><small>ultimi 7 giorni</small></div>
        <div><b>${weekSets}</b><span>serie allenanti</span><small>ultimi 7 giorni</small></div>
        <div><b>${S.sessions.length}</b><span>allenamenti</span><small>in totale</small></div>
      </section>
      ${stalls.length ? `<article class="card warn"><h3>Stallo su ${stalls.length === 1 ? '1 esercizio' : stalls.length + ' esercizi'}</h3>
        <p class="small">${stalls.map(e => esc(e.name)).join(', ')}: nessun progresso da 3 sedute. Valuta una settimana di scarico (metà serie, RIR 3–4) oppure una variante dell’esercizio.</p></article>` : ''}
      ${days}
      ${challengesCard()}`;
  }

  function setRow(ex, sx, ei, si, sug) {
    const s = sx.sets[si];
    const p = plan(ex, sx.sets, si, sug);
    const workIdx = sx.sets.slice(0, si + 1).filter(x => x.type === s.type).length;
    const label = s.type === 'ladder' ? String(sx.sets.slice(0, si + 1).filter(x => x.cyc === s.cyc).length) : s.type === 'drop' ? 'S' + workIdx : s.type === 'myo' ? 'M' + workIdx : ex.technique === 'myo' ? 'A' : String(workIdx);
    const fail = s.type === 'work' && sx.sets[si + 1]?.type === 'drop';
    const v = (val, ph) => s.skip ? 'value="" placeholder="—" disabled' : `value="${s.done || val != null ? esc(kg(val)) : ''}" placeholder="${esc(ph == null ? '' : kg(ph))}"`;
    return `<div class="set t-${s.type} ${fail ? 't-fail' : ''} ${s.done ? 'done' : ''} ${s.skip ? 'skip' : ''}" data-e="${ei}" data-s="${si}">
      <span class="lbl" title="${s.type === 'drop' ? 'Scalata' : s.type === 'myo' ? 'Mini-serie' : 'Serie'}">${label}</span>
      <input class="in-w" inputmode="decimal" enterkeyhint="next" aria-label="Peso kg" ${v(s.w, p.w)} ${s.done ? 'readonly' : ''}>
      <input class="in-r" inputmode="numeric" enterkeyhint="next" aria-label="Ripetizioni" ${v(s.r, p.r)} ${s.done ? 'readonly' : ''}>
      <input class="in-rir" inputmode="numeric" enterkeyhint="done" aria-label="RIR" ${v(s.rir, p.rir)} ${s.done ? 'readonly' : ''}>
      <button class="chk" data-act="set" aria-label="${s.done ? 'Annulla serie' : 'Completa serie'}">${ic('check')}</button>
    </div>`;
  }

  function card(ei) {
    const sx = S.active.exercises[ei];
    const ex = EX[sx.exId];
    if (!ex) return '';
    const sug = SUG[ex.id] || (SUG[ex.id] = suggest(ex));
    const isLadder = ex.technique === 'ladder';
    const doneN = sx.sets.filter(s => s.done).length;
    const totN = sx.sets.filter(s => !s.skip).length;
    const complete = sx.sets.every(s => s.done || s.skip);
    const lastTxt = !sug.last ? '' : sug.last.ladder
      ? `${kg(sug.last.work[0].w)} kg · ` + [...new Set(sug.last.work.map(s => s.cyc))].map(c => `${cycShort(sug.last.work, c)}: ${sug.last.work.filter(s => s.cyc === c).map(s => s.r).join('-')}`).join(' · ')
      : sug.last.sets.map(s => `${kg(s.w)}×${s.r}${s.type === 'drop' ? 'ˢ' : ''}`).join(' · ');
    const target = isLadder
      ? ex.unilateral
        ? `${ex.cycles || 2} cicli per braccio · gradini ${LADDER(ex).join('-')} rip. · ${ex.miniRest || 15} s tra i gradini · tutta la scala con il sinistro, poi con il destro`
        : `${ex.cycles || 2} cicli · gradini ${LADDER(ex).join('-')} rip. · ${ex.miniRest || 15} s tra i gradini · ${mmss(ex.rest)} tra i cicli`
      : `${ex.technique === 'myo' ? `1 attivazione + ${ex.sets - 1} mini` : ex.sets + ' serie'} · ${ex.reps[0]}–${ex.reps[1]} reps · RIR ${tr(ex)} · rec. ${mmss(ex.rest)}`;
    const rows = sx.sets.map((s, si) => {
      let head = '';
      if (s.type === 'drop' && sx.sets[si - 1]?.type !== 'drop') head = '<div class="drop-head">Scala · senza recupero, a cedimento</div>';
      if (s.type === 'ladder' && sx.sets[si - 1]?.cyc !== s.cyc) head = `<div class="drop-head ladder-head">Ciclo ${s.cyc} di ${ex.cycles || 2} · ${ex.miniRest || 15} s tra i gradini</div>`;
      return head + setRow(ex, sx, ei, si, sug);
    }).join('');
    return `<article class="card ex ${complete ? 'complete' : ''}" data-e="${ei}">
      <div class="ex-head">
        <div><h3>${esc(ex.name)}</h3>
          <p class="meta"><span class="chip">${esc(ex.muscle)}</span>${TECH[ex.technique] ? `<span class="chip tech">${TECH[ex.technique]}</span>` : ''}${ex.pair && EX[ex.pair] ? `<span class="chip pair">⇄ Superserie con ${esc(EX[ex.pair].name)}</span>` : ''}</p></div>
        <span class="count">${doneN}/${totN}</span>
      </div>
      ${ex.img ? `<button class="pics" data-act="pics" aria-label="Ingrandisci le foto"><img src="img/${esc(ex.img)}-0.jpg" alt="${esc(ex.name)}: posizione di partenza" loading="lazy" width="520" height="347"><img src="img/${esc(ex.img)}-1.jpg" alt="${esc(ex.name)}: posizione di arrivo" loading="lazy" width="520" height="347"></button>` : ''}
      <p class="target">${target}</p>
      <div class="sug s-${sug.status}">
        <div class="sug-top"><span>${{ up: 'Aumenta', down: 'Riduci', new: 'Seduta di prova', calib: 'Seduta di prova' }[sug.status] || 'Mantieni'}</span>
        ${sug.w != null ? `<b>${kg(sug.w)} kg × ${sug.reps}</b>` : ''}</div>
        <p>${esc(sug.why)}</p>
        ${sug.list?.length > 1 ? `<ol class="sug-list" aria-label="Serie previste oggi">${sug.list.map(x => `<li><span>${kg(x.w)}</span> kg × <span>${x.r}</span></li>`).join('')}</ol><p class="last">RIR ${tr(ex)} su ogni serie. Le ripetizioni calano un po' per la fatica; dopo ogni serie ricalcolo la successiva da quello che hai fatto.</p>` : ''}
        ${lastTxt ? `<p class="last">Ultima volta (${ago(sug.last.date)}): ${esc(lastTxt)}</p>` : ''}
        ${sug.stall ? '<p class="last warn-t">Stallo da 3 sedute: valuta scarico o variante.</p>' : ''}
      </div>
      ${ex.notes ? `<p class="notes">${esc(ex.notes)}</p>` : ''}
      ${isLadder ? ladderPanel(ex, sx, ei, sug) + `<details class="lad-help"><summary>Come fare la scala</summary>${ladderGuide(ex, sx, sug)}</details>` : `
      <div class="set head"><span></span><span>kg</span><span>reps</span><span>RIR</span><span></span></div>
      ${rows}
      ${ex.technique === 'drop' ? dropGuide(ex, sx, sug) : ''}
      <details class="lad-help rir-help"><summary>Come stimo il RIR</summary>${RIR_HELP}</details>
      <div class="row end">${ex.technique === 'drop' ? '<button class="btn small ghost sw-btn" data-act="sw">⏱ Cronometro</button>' : ''}<button class="btn small ghost" data-act="rm-set">− serie</button><button class="btn small ghost" data-act="add-set">+ serie</button></div>`}
    </article>`;
  }
  function ladderGuide(ex, sx, sug) {
    const steps = LADDER(ex), cycles = ex.cycles || 2;
    const w = sx.sets.find(s => s.done)?.w ?? sug.w;
    return `<div class="drop-guide ladder-guide"><h4>Come fare la scala</h4><ol>
      <li>Usa <b>${w != null ? kg(w) + ' kg' : 'lo stesso peso'}</b> per tutti i gradini${w == null ? ': uno con cui faresti 12–15 ripetizioni in una serie normale' : ''}.</li>
      <li>Fai <b>${steps.join(', ')}</b> ripetizioni, con <b>${ex.miniRest || 15} secondi</b> di pausa tra un gradino e l’altro: il timer parte da solo.</li>
      <li>Se a un gradino non arrivi alle ripetizioni previste, scrivi quante ne hai fatte: il ciclo si chiude lì.</li>
      ${ex.unilateral
        ? `<li>Un braccio alla volta: <b>tutta la scala con il sinistro, poi subito con il destro</b>. Mentre un braccio lavora l’altro recupera, quindi non serve altra pausa. In tutto <b>${cycles} cicli per braccio</b>: sinistro, destro, sinistro, destro.</li>`
        : `<li>Dopo il ciclo <b>recupero ${mmss(ex.rest)}</b>, poi ripeti: in tutto <b>${cycles} cicli</b>.</li>`}
    </ol><p>Quando completi tutti i gradini di entrambi i cicli, la volta dopo il peso sale da solo.</p></div>`;
  }
  function renderCard(ei) {
    const el = document.querySelector(`.card[data-e="${ei}"]`);
    if (!el) return render();
    el.outerHTML = card(ei);
    const prog = $('#w-prog');
    if (prog) prog.textContent = progressText();
    const wb = $('#w-bar'); if (wb) wb.style.width = progressPct() + '%';
  }
  function progressPct() {
    const all = S.active.exercises.flatMap(e => e.sets).filter(s => !s.skip);
    return all.length ? Math.round(all.filter(s => s.done).length / all.length * 100) : 0;
  }
  function progressText() {
    const all = S.active.exercises.flatMap(e => e.sets).filter(s => !s.skip);
    return `${all.filter(s => s.done).length}/${all.length} serie`;
  }
  function reentryBanner() {
    const u = reentryUntil();
    if (!u) return '';
    return `<article class="card reentry"><h3>Fase di rientro</h3><p class="small">Fino al ${new Date(u).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })} lascia 1 ripetizione in più in canna: tendini e articolazioni si riabituano più lentamente dei muscoli. Il RIR proposto è già aggiornato.</p></article>`;
  }
  function vWorkout() {
    if (!Object.keys(SUG).length) computeSug();
    const d = P.days.find(x => x.id === S.active.dayId);
    return `<header class="top sticky"><div><h1>${esc(d?.name || 'Allenamento')}</h1>
        <p class="muted"><span id="elapsed">${mmss((Date.now() - S.active.start) / 1000)}</span> · <span id="w-prog">${progressText()}</span></p></div>
        <button class="btn primary" data-act="finish">Termina</button><div class="w-bar"><i id="w-bar" style="width:${progressPct()}%"></i></div></header>
      ${reentryBanner()}
      <p class="hint small muted">Lascia i campi vuoti e tocca la spunta per usare i valori proposti. RIR = ripetizioni che avresti ancora potuto fare.</p>
      ${S.active.exercises.map((_, i) => card(i)).join('')}
      <button class="btn ghost danger-t wide" data-act="discard">Elimina allenamento</button>`;
  }

  function vProgress() {
    const muscles = [...new Set(Object.values(EX).map(e => e.muscle))];
    const since = Date.now() - 7 * DAY;
    const cnt = Object.fromEntries(muscles.map(m => [m, 0]));
    const all = [...S.sessions, ...(S.active ? [S.active] : [])];
    all.filter(s => s.start > since).forEach(s => s.exercises.forEach(e => {
      const m = EX[e.exId]?.muscle;
      if (m) cnt[m] = (cnt[m] || 0) + setEq(e.sets);
    }));
    const [lo, hi] = P.weeklySetTarget || [10, 20];
    const max = Math.max(hi + 4, ...Object.values(cnt));
    const vol = muscles.map(m => {
      const n = cnt[m];
      const cls = n < lo ? 'low' : n > hi ? 'high' : 'ok';
      return `<div class="vol"><span>${esc(m)}</span><div class="bar"><i class="band" style="left:${lo / max * 100}%;width:${(hi - lo) / max * 100}%"></i><i class="fill ${cls}" style="width:${n / max * 100}%"></i></div><b>${fmtN(n)}</b></div>`;
    }).join('');

    const withHist = Object.values(EX).filter(e => history(e.id).length);
    if (!progressEx || !EX[progressEx]) progressEx = (withHist[0] || Object.values(EX)[0]).id;
    const ex = EX[progressEx];
    const h = history(ex.id);
    const chrono = [...h].reverse();
    const pr = h.length ? Math.max(...h.map(x => x.best)) : 0;
    const opts = Object.values(EX).map(e => `<option value="${esc(e.id)}" ${e.id === ex.id ? 'selected' : ''}>${esc(e.name)}${history(e.id).length ? '' : ' (nessun dato)'}</option>`).join('');
    const rows = h.slice(0, 12).map(x => `<li><span>${fmtDate(x.date)}</span><span>${x.sets.map(s => `${kg(s.w)}×${s.r}${s.type === 'drop' ? 'ˢ' : ''}`).join(' · ')}</span><b class="${x.best === pr ? 'pr' : ''}">${kg(Math.round(x.best * 10) / 10)}</b></li>`).join('');
    return `<header class="top"><span class="eyebrow">${S.sessions.length} allenamenti registrati</span><h1>Progressi</h1></header>
      <article class="card"><h3>Serie per muscolo · ultimi 7 giorni</h3>
        <p class="small muted">Fascia evidenziata: ${lo}–${hi} serie allenanti a settimana, l’intervallo con più evidenze per l’ipertrofia.</p>${vol}</article>
      <article class="card"><h3>Andamento esercizio</h3>
        <select id="ex-pick" class="select">${opts}</select>
        ${chart([{ pts: chrono.map(x => [x.date, r2(x.best)]), cls: 'line', dots: true }])}
        <p class="small muted">${ex.technique === 'ladder' ? 'Lavoro totale della scala (kg × ripetizioni di tutti i gradini). Sale se completi più gradini o usi più peso.' : 'Massimale stimato (kg) dalla serie migliore di ogni seduta, corretto con il RIR. Sale se progredisci, anche cambiando peso o ripetizioni.'}</p>
        ${rows ? `<ul class="hist">${rows}</ul>` : '<p class="muted">Ancora nessuna seduta registrata per questo esercizio.</p>'}
      </article>`;
  }

  /* ---------- andamento del peso: lo stesso consiglio in Peso e in Dieta ---------- */
  const PHASES = { ricomp: 'Ricomposizione', massa: 'Massa pulita' };
  const kcalTarget = () => S.kcalT ?? (S.phase === 'massa' ? (DIET.kcal || 2300) + 450 : DIET.kcal || 2300);
  function weightTrend() {
    const b = S.body;
    const avg = (from, to) => {
      const xs = b.filter(x => x.d > isoDay(Date.now() - from * DAY) && x.d <= isoDay(Date.now() - to * DAY)).map(x => x.kg);
      return xs.length >= 2 ? xs.reduce((a, c) => a + c, 0) / xs.length : null;
    };
    const a1 = avg(7, 0), a0 = avg(14, 7);
    if (a1 == null || a0 == null) return null;
    const pct = (a1 - a0) / a0 * 100, kgW = a1 - a0;
    const msg = S.phase === 'massa'
      ? pct < 0.1 ? ['low', 'Peso fermo o in calo: per crescere aggiungi circa 150–250 kcal al giorno.', 150]
        : pct <= 0.6 ? ['ok', 'Ritmo giusto per una massa pulita (circa 0,25–0,5% del peso a settimana).', 0]
          : ['high', 'Stai salendo troppo in fretta: rischi di accumulare più grasso. Togli circa 150–200 kcal.', -150]
      : pct < -0.7 ? ['high', 'Stai calando troppo in fretta: rischi di perdere muscolo. Aggiungi circa 150 kcal (es. +40 g di pasta o un frutto e 20 g di frutta secca).', 150]
        : pct <= -0.1 ? ['ok', 'Ritmo giusto per la ricomposizione: perdi grasso senza intaccare il muscolo. Non cambiare niente.', 0]
          : ['low', 'Peso fermo: se i carichi in palestra salgono va bene così (stai mettendo muscolo). Se vuoi far scendere i fianchi, togli circa 150 kcal (es. −5 g olio e −20 g di pasta).', -150];
    return { a1, a0, pct, kgW, cls: msg[0], text: msg[1], adj: msg[2] };
  }
  function trendBox(t) {
    return `<div class="verdict ${t.cls}"><b>${t.kgW >= 0 ? '+' : ''}${t.kgW.toFixed(2).replace('.', ',')} kg / settimana (${t.pct >= 0 ? '+' : ''}${t.pct.toFixed(2).replace('.', ',')}%)</b>
      <span>${PHASES[S.phase]} · media 7 gg ${kg(r2(t.a1))} kg · settimana prima ${kg(r2(t.a0))} kg</span><p>${t.text}</p></div>`;
  }

  let bwArm = null, bwArmTimer = 0, bwAll = false;
  function vBody() {
    const b = [...S.body].sort((a, c) => a.d.localeCompare(c.d));
    const t = weightTrend();
    const verdict = t ? trendBox(t) : '<p class="small muted">Pesati ogni mattina a digiuno, dopo il bagno. Confronto le medie settimanali, non il singolo giorno.</p>';
    const ma = b.map((x, i) => {
      const win = b.filter(y => y.d <= x.d && y.d > isoDay(new Date(x.d).getTime() - 7 * DAY));
      return [new Date(x.d).getTime(), r2(win.reduce((a, c) => a + c.kg, 0) / win.length)];
    });
    const todayVal = b.find(x => x.d === isoDay());
    return `<header class="top"><span class="eyebrow">${(() => { const b = [...S.body].sort((a, c) => a.d.localeCompare(c.d)).at(-1); return b ? (b.d === isoDay() ? 'pesato oggi · ' : 'ultima pesata ' + fmtDate(new Date(b.d)) + ' · ') + fmtN(b.kg) + ' kg' : 'pesati la mattina, a digiuno'; })()}</span><h1>Peso corporeo</h1></header>
      <article class="card"><form id="bw-form" class="bw">
        <input id="bw" inputmode="decimal" placeholder="${todayVal ? kg(todayVal.kg) : 'kg di oggi'}" aria-label="Peso di oggi in kg">
        <button class="btn primary">${todayVal ? 'Aggiorna' : 'Salva'}</button></form>${verdict}</article>
      <article class="card"><h3>Andamento</h3>
        ${chart([{ pts: b.map(x => [new Date(x.d).getTime(), x.kg]), cls: 'line faint', dots: true, dotCls: 'dot muted-dot' }, { pts: ma, cls: 'line' }])}
        <p class="small muted">Punti: pesate giornaliere. Linea piena: media degli ultimi 7 giorni.</p>
        ${(() => {
          const rows = [...b].reverse(), li = x => `<li><span>${fmtDate(new Date(x.d))}</span><b>${kg(x.kg)} kg</b>${bwArm === x.d
            ? `<button class="btn small danger bw-confirm" data-act="bw-del" data-d="${x.d}">Elimina</button>`
            : `<button class="x" data-act="bw-del" data-d="${x.d}" aria-label="Elimina la pesata del ${fmtDate(new Date(x.d))}">${ic('x')}</button>`}</li>`;
          return `<ul class="hist">${rows.slice(0, 7).map(li).join('')}</ul>${rows.length > 7 ? `<details class="more-list" ${bwAll ? 'open' : ''}><summary>Mostra tutte le pesate (${rows.length})</summary><ul class="hist">${rows.slice(7).map(li).join('')}</ul></details>` : ''}`;
        })()}
      </article>`;
  }

  /* ---------- alimentazione: moduli da combinare + contatore del giorno ---------- */
  let resetArm = false, resetTimer = 0;
  function food() {
    if (S.food && !S.food.v2) { migrateFood(S.food); delete S.grams; delete S.dairyPick; save(); }
    if (!S.food || S.food.d !== isoDay()) {
      // rete di sicurezza: se ieri hai dimenticato di premere Salva, la giornata non va persa
      if (S.food && !S.food.saved && dayTotal(S.food).kcal > 0) logFood(S.food);
      S.food = { d: isoDay(), picks: {}, rec: {}, v2: true, saved: false };
      save();
    }
    return S.food;
  }
  /* valori nutrizionali: tutto si calcola dagli ingredienti (DIET.FOODS, per 100 g) */
  const NK = ['kcal', 'p', 'c', 'f', 'sf', 'fib', 'sug'];
  const zeroN = () => ({ kcal: 0, p: 0, c: 0, f: 0, sf: 0, fib: 0, sug: 0 });
  const addN = (a, b) => { for (const k of NK) a[k] += b[k]; return a; };
  // vecchi pasti pronti (fino alla v45): servono solo per convertire una giornata già iniziata
  const OLD_N = { uovo: 'Uovo intero (1 uovo ≈ 55 g)', albume: 'Albume', bosco: 'Frutti di bosco', miele: 'Miele', avena: "Fiocchi d'avena", banana: 'Banana', secca: 'Mandorle', paneint: 'Pane integrale', pane: 'Pane comune', frutto: 'Mela', bresaola: 'Bresaola', olio: "Olio extravergine d'oliva", spremuta: "Spremuta d'arancia", whey: 'Proteine in polvere (whey)', gallette: 'Gallette di riso', fiocchi: 'Fiocchi di latte', fesa: 'Fesa di tacchino affettata', pasta: 'Pasta di semola', riso: 'Riso bianco / basmati', farro: 'Farro', gnocchi: 'Gnocchi di patate', patate: 'Patate', pollo: 'Petto di pollo', tonno: 'Tonno al naturale (sgocciolato)', pesce: 'Merluzzo / nasello', salmone: 'Salmone fresco', manzo: 'Manzo magro', legumi: 'Ceci secchi', parmigiano: 'Parmigiano Reggiano', cioccolato: 'Cioccolato fondente 70%', verdura: 'Verdure miste', cacao: 'Cacao amaro', kiwi: 'Kiwi', burro: "Burro d'arachidi" };
  const OLD = { 'col.pancake': 'farina:50 uovo:55 albume:150 latte:100 bosco:100 miele:10', 'col.yogurt': 'yogurt:250 avena:40 banana:120 secca:15', 'col.uova': 'uovo:110 albume:100 paneint:80 frutto:150', 'col.salata': 'paneint:80 bresaola:70 olio:5 spremuta:200', 'col.porridge': 'avena:50 latte:250 whey:20 bosco:100',
    'fru.proteico': 'latte:250 whey:30 banana:120', 'fru.cacao': 'latte:250 whey:30 banana:120 cacao:10', 'fru.bosco': 'yogurt:200 latte:100 bosco:150 miele:10', 'fru.massa': 'latte:300 avena:40 banana:120 burro:20', 'fru.caffe': 'latte:250 whey:30', 'fru.kiwi': 'yogurt:170 kiwi:150 banana:120 latte:100',
    'pra.c.pasta': 'pasta:150', 'pra.c.riso': 'riso:150', 'pra.c.farro': 'farro:150', 'pra.c.gnocchi': 'gnocchi:350', 'pra.c.pane': 'pane:200', 'pra.c.patate': 'patate:500', 'pra.p.pollo': 'pollo:130', 'pra.p.tonno': 'tonno:120', 'pra.p.pesce': 'pesce:200', 'pra.p.salmone': 'salmone:120', 'pra.p.manzo': 'manzo:120', 'pra.p.uova': 'uovo:110 albume:100', 'pra.p.legumi': 'legumi:50 parmigiano:20',
    'spu.yogurt': 'yogurt:170 frutto:150 secca:10', 'spu.bresaola': 'gallette:16 bresaola:60 frutto:150', 'spu.shake': 'whey:30 banana:120 latte:200', 'spu.fiocchi': 'fiocchi:200 frutto:150 gallette:16', 'spu.panino': 'pane:50 fesa:60 frutto:150',
    'cen.c.nessuno': '', 'cen.c.pane': 'pane:50', 'cen.c.patate': 'patate:200', 'cen.c.cereali': 'pasta:40', 'cen.p.pollo': 'pollo:170', 'cen.p.pesce': 'pesce:250', 'cen.p.salmone': 'salmone:150', 'cen.p.manzo': 'manzo:160', 'cen.p.frittata': 'uovo:110 albume:150', 'cen.p.fiocchi': 'fiocchi:250',
    'ext.frutto': 'frutto:150', 'ext.frutta-secca': 'secca:20', 'ext.cioccolato': 'cioccolato:20', 'ext.latte': 'latte:200', 'ext.parmigiano': 'parmigiano:20', 'ext.olio': 'olio:10' };
  function migrateFood(f) {
    if (!f || f.v2) return;
    const out = extras(f), full = k => S.dairyPick?.[k] === 'full';
    const add = (key, mid) => {
      const spec = OLD[key]; if (spec == null) return;
      const parts = spec.split(' ').filter(Boolean), g0 = S.grams?.[key];
      parts.forEach(p => {
        let [k, g] = p.split(':'); g = parts.length === 1 && g0 != null ? g0 : Number(g);
        const n = k === 'latte' ? (full(key) ? 'Latte intero' : 'Latte parzialmente scremato') : k === 'yogurt' ? (full(key) ? 'Yogurt greco intero' : 'Yogurt greco 0%') : OLD_N[k];
        const x = k === 'farina' ? { n: 'Farina integrale', v: [340, 13, 65, 2.5, 0.4, 9, 2], u: 'g' } : findFood(n);
        if (x && g > 0) out.push({ n: x.n, v: x.v.slice(0, 7), g, u: x.u, m: mid });
      });
    };
    for (const [mid, pk] of Object.entries(isObj(f.picks) ? f.picks : {})) {
      if (!pk) continue;
      if (mid === 'pra' || mid === 'cen') {
        if (pk.c) add(`${mid}.c.${pk.c}`, mid);
        if (pk.p) add(`${mid}.p.${pk.p}`, mid);
        if (pk.c && pk.p) { out.push(...['verdura:200', 'olio:10'].map(p => { const [k, g] = p.split(':'), x = findFood(OLD_N[k]); return { n: x.n, v: x.v.slice(0, 7), g: Number(g), u: x.u, m: mid }; })); }
      } else (Array.isArray(pk) ? pk : [pk]).forEach(id => add(`${mid}.${id}`, mid));
    }
    for (const [mid, n] of Object.entries(isObj(f.eggs) ? f.eggs : {})) {
      const x = findFood(OLD_N.uovo), k = Math.round(fin(n) || 0);
      if (x && k > 0) out.push({ n: x.n, v: x.v.slice(0, 7), g: k * 55, u: 'g', m: mid === 'ext' || DIET.meals.some(m => m.id === mid) ? mid : 'ext' });
    }
    f.extra = out.map(cleanFood).filter(Boolean); f.picks = {}; delete f.eggs; f.rec = {}; f.v2 = true;
  }
  const extraN = x => { const n = zeroN(); NK.forEach((k, i) => { n[k] = (x.v[i] || 0) * x.g / 100; }); return n; };
  const extras = f => (Array.isArray(f.extra) ? f.extra.map(cleanFood).filter(Boolean) : []);
  function dayTotal(f) {
    const t = DIET.meals.reduce((a, m) => { const x = mealTotalAll(m, f); return x ? addN(a, x) : a; }, zeroN());
    for (const k of NK) t[k] = Math.round(t[k]);
    return t;
  }
  const mealOf = x => (DIET.meals.some(m => m.id === x.m) ? x.m : 'ext');
  const mealExtras = (f, mid) => extras(f).map((x, i) => [x, i]).filter(([x]) => mealOf(x) === mid);
  function mealTotalAll(m, f) {
    const xs = mealExtras(f, m.id);
    return xs.length ? xs.reduce((a, [x]) => addN(a, extraN(x)), zeroN()) : null;
  }
  const recOf = id => (S.recipes || []).find(r => r.id === id);
  // cosa è stato scelto in un pasto, in una riga ('' se niente)
  function mealSummary(f, m) {
    const xs = mealExtras(f, m.id); if (!xs.length) return '';
    const r = recOf(f.rec?.[m.id]);
    return r ? `${r.n} (${xs.map(([x]) => `${x.n.replace(/ \(.*\)$/, '')} ${x.g} ${x.u}`).join(', ')})` : xs.map(([x]) => `${x.n} ${x.g} ${x.u}`).join(', ');
  }
  function dayItems(f) {
    return DIET.meals.map(m => { const t = mealSummary(f, m); return t ? `${m.name}: ${t}` : null; }).filter(Boolean);
  }
  let editMeal = null, sheetY = 0, sheetAnim = false;   // pasto aperto nel pannello
  function logFood(f = food()) {
    const t = dayTotal(f);
    f.saved = true;
    S.foodLog = (S.foodLog || []).filter(x => x.d !== f.d);
    if (t.kcal > 0) S.foodLog.push({ d: f.d, ...t, items: dayItems(f) });
    S.foodLog.sort((a, c) => a.d.localeCompare(c.d));
    if (S.foodLog.length > 400) S.foodLog = S.foodLog.slice(-400);
  }
  function macroTargets() {
    const T = kcalTarget(), p = DIET.protein || 145;
    const f = Math.round(T * (DIET.fatPct || 0.27) / 9), sf = Math.round(T * (DIET.satPct || 0.1) / 9);
    return { kcal: T, p, f, sf, c: Math.max(0, Math.round((T - p * 4 - f * 9) / 4)), fib: DIET.fiber || 30, sug: DIET.sugar || 90 };
  }
  function foodHistory(G) {
    const past = (S.foodLog || []).filter(x => x.d < isoDay());
    if (!past.length) return '';
    const week = past.filter(x => x.d >= isoDay(Date.now() - 7 * DAY));
    const avg = k => Math.round(week.reduce((n, x) => n + (x[k] || 0), 0) / week.length);
    const hasMacro = week.some(x => x.c != null);
    return `<article class="card"><h3>Giorni passati</h3>
      ${week.length ? `<p class="small">Media ultimi 7 giorni (${week.length} ${week.length === 1 ? 'giorno segnato' : 'giorni segnati'}): <b>${avg('kcal')} kcal · ${avg('p')} g proteine</b>${hasMacro ? `<br><span class="muted">Carboidrati ${avg('c')} g · grassi ${avg('f')} g (saturi ${avg('sf')} g) · fibre ${avg('fib')} g${week.some(x => x.sug != null) ? ` · zuccheri ${avg('sug')} g` : ''}</span>` : ''}</p>` : ''}
      <ul class="hist food-hist">${[...past].reverse().slice(0, 14).map(x => `<li><details><summary><span>${fmtDate(new Date(x.d))}</span><b class="${x.kcal > G.kcal * 1.1 ? 'warn-t' : ''}">${x.kcal} kcal · ${x.p} g${x.p >= G.p ? ic('check', 'ic-in ic-ok ic-after') : ''}</b></summary>
        ${x.c != null ? `<p class="small muted">C ${x.c} g · G ${x.f} g (saturi ${x.sf} g) · fibre ${x.fib} g${x.sug != null ? ` · zuccheri ${x.sug} g` : ''}</p>` : ''}
        ${x.items.length ? `<ul class="small muted">${x.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}</details></li>`).join('')}</ul></article>`;
  }
  function statsBlock(t, G) {
    const pctW = (v, max) => (max ? Math.min(100, v / max * 100) : 0);
    const mc = (k, label, v, max, atLeast) => {
      const over = !atLeast && v > max * 1.1, done = atLeast ? v >= max : Math.abs(v - max) <= max * 0.1;
      return `<div class="mc mc-${k} ${over ? 'over' : done ? 'done' : ''}"><span class="mc-l">${label}</span><b>${v}<small> g</small></b>
        <div class="mc-bar"><i style="width:${pctW(v, max)}%"></i></div><span class="mc-s">${done && atLeast ? `${ic('check', 'ic-in')}${max} g` : over ? `+${v - max} oltre` : `di ${max}`}</span></div>`;
    };
    const left = G.kcal - t.kcal;
    return `<div class="kc-big"><b>${t.kcal}</b><span>/ ${G.kcal} kcal</span><em class="${left < -100 ? 'warn-t' : ''}">${t.kcal === 0 ? 'niente segnato' : left > 0 ? `rimangono ${left}` : `+${-left} oltre`}</em></div>
      <div class="bar big"><i class="fill ${t.kcal > G.kcal * 1.05 ? 'warn' : 'go'}" style="width:${pctW(t.kcal, G.kcal)}%"></i></div>
      <div class="macros">${mc('p', 'Proteine', t.p, G.p, true)}${mc('c', 'Carboidrati', t.c, G.c)}${mc('f', 'Grassi', t.f, G.f)}${mc('fib', 'Fibre', t.fib, G.fib, true)}</div>
      <p class="mc-meta"><span class="${t.sf > G.sf ? 'warn-t' : ''}">Grassi saturi ${t.sf} di ${G.sf} g</span><span class="${t.sug > G.sug ? 'warn-t' : ''}">Zuccheri ${t.sug} di ${G.sug} g</span></p>`;
  }
  function openSheet(id) {
    if (!DIET.meals.some(m => m.id === id)) return;
    sheetY = window.scrollY; editMeal = id; sheetAnim = true; newFoodOpen = false; recSaveOpen = null;
    searchMeal = mealExtras(food(), id).length || (S.recipes || []).some(r => r.m === id) ? null : id;   // pasto vuoto: ricerca già aperta
    window.history.pushState({ sheet: id }, '');
    render(); sheetAnim = false;
  }
  function closeSheet(fromPop = false) {
    if (!editMeal) return;
    editMeal = null; searchMeal = null; newFoodOpen = false; recSaveOpen = null; pendingBc = null;
    render(); window.scrollTo(0, sheetY);
    if (!fromPop && window.history.state?.sheet) window.history.back();
  }
  window.addEventListener('popstate', () => { if (editMeal) closeSheet(true); });
  const shortSum = (f, m) => { const xs = mealExtras(f, m.id); if (!xs.length) return ''; const r = recOf(f.rec?.[m.id]); return r ? r.n : xs.map(([x]) => x.n.replace(/ \(.*\)$/, '')).join(', '); };
  function mealSheet(m, f) {
    const t = mealTotalAll(m, f) || zeroN(), r = Math.round;
    return `<div class="msheet ${sheetAnim ? 'enter' : ''}" role="dialog" aria-modal="true" aria-labelledby="sh-t">
      <div class="sheet-bar"><button class="x sheet-x" data-act="meal-close" aria-label="Chiudi">${ic('x')}</button>
        <div class="sh-title"><h2 id="sh-t"><span class="mi">${ic(m.icon)}</span>${esc(m.name)}</h2></div>
        <div class="sh-k"><b>${r(t.kcal)}</b><small>kcal</small></div></div>
      <div class="sh-macros"><span><i class="dot-k dot-p"></i>P ${r(t.p)} g</span><span><i class="dot-k dot-c"></i>C ${r(t.c)} g</span><span><i class="dot-k dot-f"></i>G ${r(t.f)} g</span><span><i class="dot-k dot-fib"></i>Fibre ${r(t.fib)} g</span></div>
      <div class="sheet-body meal" data-meal="${m.id}">
        ${m.note ? `<p class="small muted sh-note">${esc(m.note)}</p>` : ''}
        ${recipeBar(m, f)}
        <p class="food-k">Ingredienti di oggi</p>
        ${mealAdd(m, f)}${tipBox(m, f)}${recipeSave(m, f)}
      </div>
      <div class="sheet-foot"><button class="btn primary wide" data-act="meal-close">Fatto</button></div></div>`;
  }
  function weekChart(G) {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = isoDay(Date.now() - i * DAY);
      const x = d === isoDay() ? { ...dayTotal(food()), today: true } : (S.foodLog || []).find(y => y.d === d);
      days.push({ d, x });
    }
    if (days.filter(z => z.x && z.x.kcal > 0).length < 2) return '';
    const max = Math.max(G.kcal * 1.2, ...days.map(z => z.x?.kcal || 0));
    return `<p class="sub-h">Ultimi 7 giorni</p><div class="week">${days.map(({ d, x }) => {
      const k = x?.kcal || 0, h = Math.round(k / max * 100), ok = k && Math.abs(k - G.kcal) <= G.kcal * 0.1;
      return `<div class="wd ${x?.today ? 'today' : ''}"><span class="wv">${k || ''}</span><div class="wb"><i class="${!k ? '' : ok ? 'ok' : k > G.kcal ? 'warn' : 'go'}" style="height:${h}%"></i><u style="bottom:${Math.round(G.kcal / max * 100)}%"></u></div>
        <span class="wp">${x && x.p >= G.p ? '<i class="dot-k dot-p"></i>' : ''}</span><span class="wl">${new Date(d).toLocaleDateString('it-IT', { weekday: 'narrow' })}</span></div>`;
    }).join('')}</div><p class="small muted">Linea tratteggiata: obiettivo ${G.kcal} kcal · arancione = oltre il 10% · pallino = proteine raggiunte</p>`;
  }
  /* consigli: cosa aggiungere oggi in base a quello che manca */
  /* ---------- ricette salvate e consigli per bilanciare i pasti ---------- */
  // minimi per pasto: proteine ~0,4 g per kg a pasto, fibre per arrivare a 30 g al giorno,
  // carboidrati per l'energia dell'allenamento, un po' di grassi insaturi nei pasti principali
  const NEED = {
    breakfast: { p: 25, fib: 5, c: 30, f: 0 },
    shake: { p: 25, fib: 4, c: 35, f: 0 },
    main: { p: 30, fib: 6, c: 40, f: 8 },
    light: { p: 30, fib: 6, c: 0, f: 8 },
    snack: { p: 15, fib: 3, c: 15, f: 0 }
  };
  const GAIN = { p: 'proteine', fib: 'fibre', c: 'carboidrati', f: 'grassi buoni' };
  const MISS = { p: 'poche proteine', fib: 'poche fibre', c: 'pochi carboidrati', f: 'pochi grassi buoni' };
  const sumItems = xs => xs.reduce((a, x) => addN(a, extraN(x)), zeroN());
  function mealTips(m, f) {
    const kind = m.light ? 'light' : m.kind, need = NEED[kind];
    const xs = mealExtras(f, m.id).map(([x]) => x);
    if (!need || !xs.length) return null;
    const t = sumItems(xs);
    if (t.kcal < 100) return null;
    // quello che manca al pasto, ma solo se manca anche alla giornata: se le fibre di oggi sono a posto non le propone
    const D = dayTotal(f), G = macroTargets();
    const gap = Object.fromEntries(Object.keys(need).map(k => [k, Math.min(need[k] - t[k], G[k] - D[k])]));
    const W = { p: 1, fib: 2, c: 0.4, f: 1 };
    const has = new Set(xs.map(x => x.n)), no = new Set(f.noTip?.[m.id] || []);
    const cands = (DIET.balance?.[kind === 'light' ? 'main' : kind] || []).map(([n, g]) => {
      const x = findFood(n); if (!x || has.has(x.n) || no.has(x.n)) return null;
      const v = extraN({ v: x.v, g }), gains = [];
      let score = 0;
      for (const k of ['p', 'fib', 'c', 'f']) if (gap[k] > 0) { const sc = Math.min(v[k], gap[k]) * W[k]; if (sc >= 1) { score += sc; gains.push(`+${Math.round(v[k])} g ${GAIN[k]}`); } }
      // niente proposte che fanno sforare la giornata
      score -= v.sf * 0.5 + Math.max(0, t.sug + v.sug - 40) * 0.3 + Math.max(0, D.kcal + v.kcal - G.kcal) * 0.05
        + Math.max(0, D.c + v.c - G.c) * 0.3 + Math.max(0, D.f + v.f - G.f) * 0.8;
      return { x, g, score, gains };
    }).filter(c => c && c.score >= 3).sort((a, b) => b.score - a.score).slice(0, 2);
    const miss = ['p', 'fib', 'c', 'f'].filter(k => gap[k] > { p: 5, fib: 1.5, c: 10, f: 3 }[k]).map(k => `${MISS[k]} (${Math.round(t[k])} g)`);
    const warn = [];
    if (t.sf > 10) warn.push(`Tanti grassi saturi (${Math.round(t.sf)} g): latticini magri e olio d'oliva ne tolgono buona parte.`);
    if (t.sug > 40) warn.push(`Tanti zuccheri (${Math.round(t.sug)} g): meglio frutta intera che miele, succhi o dolci.`);
    if (!cands.length && !warn.length) return null;
    return { cands, miss, warn };
  }
  function tipBox(m, f) {
    const T = mealTips(m, f); if (!T) return '';
    return `<div class="mtip"><p class="mtip-h">${ic('bulb')}<b>Per un pasto più equilibrato</b>${T.cands.length ? `<button class="x" data-act="tip-no" data-m="${m.id}" data-n="${esc(T.cands.map(c => c.x.n).join('|'))}" aria-label="Altre idee">${ic('x')}</button>` : ''}</p>
      ${T.cands.length && T.miss.length ? `<p class="small muted">Ha ${T.miss.join(' e ')}. Potresti aggiungere:</p>` : ''}
      ${T.cands.map(c => `<div class="tip"><div><b>${esc(c.x.n)} · ${c.g} ${c.x.u}</b><span class="small muted">${c.gains.join(' · ')}</span></div><button class="btn small ghost" data-act="tip-add" data-m="${m.id}" data-n="${esc(c.x.n)}" data-g="${c.g}">Aggiungi</button></div>`).join('')}
      ${T.warn.map(w => `<p class="small warn-t">${w}</p>`).join('')}</div>`;
  }
  let recArm = null, recArmTimer = 0, recSaveOpen = null;
  function recipeBar(m, f) {
    const rs = (S.recipes || []).filter(r => r.m === m.id).sort((a, b) => b.c - a.c || b.t - a.t);
    if (!rs.length) return '';
    return `<p class="food-k">Le tue ricette</p><div class="rec-list">${rs.map(r => {
      const t = sumItems(r.items), on = f.rec?.[m.id] === r.id, arm = recArm === r.id;
      return `<div class="rec ${on ? 'on' : ''}"><button class="rec-use" data-act="rec-use" data-id="${r.id}" data-m="${m.id}" aria-pressed="${on}"><b>${esc(r.n)}</b><small>${r.items.map(x => x.n.replace(/ \(.*\)$/, '')).join(', ')}</small><small class="rec-k">${Math.round(t.kcal)} kcal · ${Math.round(t.p)} g P</small></button>
        <button class="x rec-del ${arm ? 'armed' : ''}" data-act="rec-del" data-id="${r.id}" aria-label="${arm ? 'Tocca di nuovo per eliminare' : `Elimina ${esc(r.n)}`}">${arm ? 'Elimina' : ic('x')}</button></div>`;
    }).join('')}</div>`;
  }
  function recipeSave(m, f) {
    const xs = mealExtras(f, m.id); if (!xs.length) return '';
    const r = recOf(f.rec?.[m.id]);
    if (recSaveOpen === m.id) return `<div class="rec-save"><input id="rec-n" maxlength="40" enterkeyhint="done" autocomplete="off" placeholder="Nome, es. Frullato dopo palestra" aria-label="Nome della ricetta"><button class="btn primary small" data-act="rec-save" data-m="${m.id}">Salva</button><button class="btn ghost small" data-act="rec-save-open" data-m="${m.id}">Annulla</button></div>`;
    return `<div class="rec-actions">${r ? `<button class="btn ghost small" data-act="rec-upd" data-m="${m.id}">${ic('save')}Aggiorna ricetta</button>` : ''}<button class="btn ghost small" data-act="rec-save-open" data-m="${m.id}">${ic('star')}${r ? 'Salva come nuova' : 'Salva come ricetta'}</button></div>`;
  }
  function useRecipe(r, mid) {
    const f = food(), was = mealExtras(f, mid).length;
    if (f.rec?.[mid] === r.id && was) return false;
    f.extra = [...extras(f), ...r.items.map(x => ({ ...x, v: x.v.slice(0, 7), m: mid }))];
    f.rec = { ...(f.rec || {}), [mid]: was ? f.rec?.[mid] : r.id };
    if (was) delete f.rec[mid];
    r.c = (r.c || 0) + 1; r.t = Date.now();
    f.saved = false; save(); return true;
  }

  // consigli per la giornata: ricette salvate (o alimenti singoli) per chiudere calorie e proteine
  function suggestions(t, G, f) {
    const r = { kcal: G.kcal - t.kcal, p: G.p - t.p, fib: G.fib - t.fib };
    if (t.kcal === 0 || r.kcal < 150) return '';
    const used = new Set(Object.values(f.rec || {}));
    const pool = (S.recipes || []).filter(x => !used.has(x.id)).map(x => ({ name: x.n, meal: DIET.meals.find(m => m.id === x.m), n: sumItems(x.items), btn: `data-act="rec-use" data-id="${x.id}" data-m="${x.m}"` }));
    if (r.p > 15) [['Yogurt greco 0%', 170], ['Proteine in polvere (whey)', 30], ['Bresaola', 60], ['Fiocchi di latte', 200]].forEach(([n, g]) => {
      const x = findFood(n); if (x) pool.push({ name: `${x.n} · ${g} ${x.u}`, meal: DIET.meals.find(m => m.id === 'spu'), n: extraN({ v: x.v, g }), btn: `data-act="tip-add" data-m="spu" data-n="${esc(x.n)}" data-g="${g}"` });
    });
    const top = pool.filter(x => x.meal && x.n.kcal >= 60 && x.n.kcal <= r.kcal + 120).map(x => {
      const n = x.n, overF = Math.max(0, t.f + n.f - G.f), overS = Math.max(0, t.sf + n.sf - G.sf), overZ = Math.max(0, t.sug + n.sug - G.sug);
      const why = [];
      if (r.p > 10 && n.p >= 15) why.push(`+${Math.round(n.p)} g proteine`);
      if (r.fib > 5 && n.fib >= 4) why.push(`+${Math.round(n.fib)} g fibre`);
      return { ...x, why: why.length ? why.join(' · ') : `${Math.round(n.kcal)} kcal`, score: 3 * Math.min(n.p, Math.max(0, r.p)) + 6 * Math.min(n.fib, Math.max(0, r.fib)) + 0.08 * Math.min(n.kcal, r.kcal) - 6 * overF - 15 * overS - 4 * overZ };
    }).sort((a, b) => b.score - a.score).slice(0, 3);
    if (!top.length) return '';
    const msg = r.p > 25 ? `Ti mancano ${r.p} g di proteine e ${r.kcal} kcal.` : `Ti mancano circa ${r.kcal} kcal.`;
    return `<article class="card tips"><h3>${ic('bulb')}Consigli per oggi</h3><p class="small muted">${msg} Con un tocco li aggiungi:</p>
      ${top.map(x => `<div class="tip"><div><b>${esc(x.name)}</b><span class="small muted tip-m">${esc(x.meal.name)}</span><span class="small muted">${Math.round(x.n.kcal)} kcal · ${x.why}</span></div>
        <button class="btn small primary" ${x.btn}>Aggiungi</button></div>`).join('')}</article>`;
  }

  /* ---------- aggiungi alimento: catalogo + alimenti creati da te ---------- */
  // ridisegna mantenendo l'elemento toccato nello stesso punto dello schermo
  function keepPos(el, fn, sel) {
    const ds = el?.dataset || {};
    sel = sel || (el ? (el.tagName.toLowerCase() + Object.entries(ds).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('')) : null);
    let src = el; if (sel && el) { try { src = document.querySelector(sel) || el; } catch {} }
    const AN = '.food-item, .xi, .rec, .mtip, .ml-row';
    const anchor = src && src.isConnected ? (src.closest(AN) || src) : null;
    const top = anchor ? anchor.getBoundingClientRect().top : null, y = window.scrollY;
    fn();   // render() conserva già lo scorrimento del pannello del pasto
    const sb = document.querySelector('.sheet-body');
    if (!sb) window.scrollTo(0, y);
    if (top == null || !sel) return;
    let ne = null; try { ne = document.querySelector(sel); } catch {}
    const na = ne ? (ne.closest(AN) || ne) : null;
    if (na) { const d = na.getBoundingClientRect().top - top; sb ? (sb.scrollTop += d) : window.scrollBy(0, d); }
  }
  let newFoodOpen = false, searchMeal = null;
  const normS = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function allFoods() {
    const cat = (DIET.CATALOG || []).map(r => ({ n: r[0], cat: r[1], v: r.slice(2, 9), g: r[9], u: r[10] === 'ml' ? 'ml' : 'g' }));
    return [...(S.customFoods || []).map(x => ({ ...x, cat: 'Creati da te', mine: true })), ...cat];
  }
  const findFood = n => allFoods().find(x => x.n === n);
  function foodResults(q, mid) {
    const nq = normS(q).trim();
    const row = x => `<div class="fr"><button class="fr-add" data-act="x-add" data-m="${mid}" data-n="${esc(x.n)}"><span><b>${x.mine ? ic('star', 'ic-in ic-star') : ''}${esc(x.n)}</b><small>${esc(x.cat)} · ${Math.round(x.v[0])} kcal · ${fmtN(x.v[1])} g P per 100 ${x.u}</small></span><i>＋</i></button>${x.mine ? `<button class="x fr-del" data-act="x-delc" data-m="${mid}" data-n="${esc(x.n)}" aria-label="Elimina alimento creato">×</button>` : ''}</div>`;
    if (!nq) {
      const rec = (S.recentFoods || []).map(findFood).filter(Boolean);
      return rec.length ? `<p class="sub-h">Usati di recente</p>${rec.map(row).join('')}` : '<p class="small muted">Scrivi per cercare tra oltre 150 alimenti: kefir, mozzarella, prosciutto, banana…</p>';
    }
    const words = nq.split(/\s+/);
    const res = allFoods().filter(x => { const h = normS(x.n + ' ' + x.cat); return words.every(w => h.includes(w)); })
      .sort((a, b) => (normS(b.n).startsWith(nq) - normS(a.n).startsWith(nq)) || a.n.length - b.n.length).slice(0, 12);
    return res.length ? res.map(row).join('') : `<p class="small muted">Nessun risultato per "${esc(q)}". Crealo qui sotto con i valori dell'etichetta.</p>`;
  }
  // alimenti aggiunti a un pasto + pulsante/ricerca per aggiungerne altri
  function mealAdd(m, f) {
    const xs = mealExtras(f, m.id);
    const list = xs.length ? `<div class="xlist">${xs.map(([x, i]) => {
      const n = extraN(x), st = x.u === 'ml' ? 50 : x.g >= 100 ? 10 : 5;
      return `<div class="xi"><div class="xi-t"><b>${esc(x.n)}</b><span>${Math.round(n.kcal)} kcal · ${Math.round(n.p)} g P</span></div>
        <div class="xi-g"><button class="g-btn" data-act="x-g" data-i="${i}" data-d="-${st}" aria-label="Meno ${st}">−</button>
        <label><input class="x-gi" inputmode="numeric" enterkeyhint="done" data-i="${i}" value="${x.g}" aria-label="Quantità di ${esc(x.n)}"><span>${x.u}</span></label>
        <button class="g-btn" data-act="x-g" data-i="${i}" data-d="${st}" aria-label="Più ${st}">+</button></div>
        <button class="x xi-del" data-act="x-del" data-i="${i}" aria-label="Togli ${esc(x.n)}">${ic('x')}</button></div>`;
    }).join('')}</div>` : '';
    const empty = xs.length ? '' : `<p class="small muted meal-empty">Componi il pasto: cerca gli ingredienti e scrivi i grammi di oggi. Poi salvalo come ricetta e la prossima volta basta un tocco.</p>`;
    if (searchMeal !== m.id) return `${list}${empty}<button class="btn ghost wide add-food" data-act="x-open" data-m="${m.id}">${ic(xs.length ? 'plus' : 'search')}${xs.length ? 'Aggiungi un ingrediente' : 'Cerca un ingrediente'}</button>`;
    const nf = newFoodOpen ? `<div class="nf">
        <label class="nf-full">Nome<input id="nf-n" maxlength="60" placeholder="es. Kefir Fattorie X" autocomplete="off"></label>
        <p class="small muted nf-full">Valori per 100 g (o 100 ml) dall'etichetta:</p>
        ${[['k', 'Calorie (kcal)'], ['p', 'Proteine'], ['c', 'Carboidrati'], ['sug', 'di cui zuccheri'], ['f', 'Grassi'], ['sf', 'di cui saturi'], ['fib', 'Fibre']].map(([id, l]) => `<label>${l}<input id="nf-${id}" inputmode="decimal" placeholder="0"></label>`).join('')}
        <label>Porzione tipica<input id="nf-g" inputmode="numeric" placeholder="100"></label>
        <label>Unità<select id="nf-u"><option value="g">grammi</option><option value="ml">ml</option></select></label>
        <button class="btn primary nf-full" data-act="x-create" data-m="${m.id}">Salva e aggiungi</button></div>` : '';
    return `${list}<div class="search-panel" id="sp-${m.id}">
      <div class="sp-head"><input class="fsearch" data-m="${m.id}" type="search" enterkeyhint="search" autocomplete="off" placeholder="Cerca: kefir, mozzarella, pane…" aria-label="Cerca alimento"><button class="btn ghost small" data-act="x-open" data-m="${m.id}">Chiudi</button></div>
      <button class="btn primary wide scan-btn" data-act="scan" data-m="${m.id}">${ic('camera')}Scansiona codice a barre</button>
      <div class="fresults" id="fres-${m.id}">${foodResults('', m.id)}</div>
      <button class="btn ghost wide nf-toggle" data-act="x-new" data-m="${m.id}">${newFoodOpen ? 'Annulla' : `${ic('pencil')}Non lo trovi? Crea un alimento`}</button>${nf}</div>`;
  }
  // ---- codice a barre: fotocamera (BarcodeDetector di Chrome) + Open Food Facts ----
  let scanStream = null, scanTimer = null, scanCtx = null, pendingBc = null;
  const OFF_URL = c => `https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=product_name,product_name_it,brands,nutriments,serving_quantity,quantity,image_front_url,image_nutrition_url,selected_images,last_modified_t,data_quality_errors_tags`;
  function scanStop() {
    clearTimeout(scanTimer); scanTimer = null;
    if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
  }
  function scanClose() { scanStop(); const m = $('#modal'); m.hidden = true; m.innerHTML = ''; m.onclick = null; m.classList.remove('scan-modal'); }
  function scanSheet(html) {
    const m = $('#modal');
    m.classList.add('scan-modal');
    m.innerHTML = `<div class="sheet scan-sheet" role="dialog" aria-modal="true">${html}</div>`;
    m.hidden = false;
    m.onclick = e => {
      const a = e.target.closest('[data-sc]')?.dataset.sc;
      if (e.target === m || a === 'close') return scanClose();
      if (a === 'code') { const c = ($('#sc-code')?.value || '').replace(/\D/g, ''); if (c.length < 6) return toast('Codice troppo corto'); return scanLookup(c); }
      if (a === 'again') return scanOpen(scanCtx.mid);
      if (a === 'add') return scanAdd();
      if (a === 'manual') {
        pendingBc = scanCtx.code; scanClose(); searchMeal = scanCtx.mid; newFoodOpen = true;
        scanRender(); $('#nf-n')?.focus({ preventScroll: true }); $('#nf-n')?.scrollIntoView({ block: 'center' });
      }
    };
    m.querySelectorAll('img').forEach(i => i.addEventListener('error', () => (i.closest('.sc-nut') || i).remove()));
    m.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'sc-code') { e.preventDefault(); m.querySelector('[data-sc="code"]').click(); } };
  }
  // ridisegna la Dieta lasciando il pasto nello stesso punto dello schermo
  function scanRender() {
    const y = window.scrollY; render(); window.scrollTo(0, y);
    const btn = document.querySelector(`[data-act="x-open"][data-m="${scanCtx.mid}"]`);
    const card = btn?.closest('.meal');
    if (card && scanCtx.top != null) window.scrollBy(0, card.getBoundingClientRect().top - scanCtx.top);
  }
  const manualBox = `<div class="sc-manual"><input id="sc-code" inputmode="numeric" enterkeyhint="search" autocomplete="off" placeholder="oppure scrivi il codice" aria-label="Codice a barre"><button class="btn ghost" data-sc="code">Cerca</button></div>`;
  async function scanOpen(mid) {
    scanStop();
    const card = document.querySelector(`[data-act="x-open"][data-m="${mid}"]`)?.closest('.meal');
    scanCtx = { mid, top: card ? card.getBoundingClientRect().top : null };
    const can = 'BarcodeDetector' in window && navigator.mediaDevices?.getUserMedia;
    scanSheet(`<h3>Inquadra il codice a barre</h3>
      ${can ? '<div class="sc-cam"><video id="sc-video" playsinline muted autoplay></video><i class="sc-line"></i></div><p class="small muted" id="sc-msg">Tieni il codice dritto e ben illuminato, a 10–15 cm.</p>'
        : '<p class="small muted">Questo browser non legge i codici dalla fotocamera: apri l\'app con Chrome, oppure scrivi il codice qui sotto.</p>'}
      ${manualBox}<button class="btn ghost wide" data-sc="close">Annulla</button>`);
    if (!can) return;
    let det;
    try {
      const ok = await BarcodeDetector.getSupportedFormats?.() || [];
      const want = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(f => !ok.length || ok.includes(f));
      det = new BarcodeDetector({ formats: want });
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
    } catch (err) {
      const msg = $('#sc-msg'); if (msg) msg.textContent = err?.name === 'NotAllowedError' ? 'Permesso fotocamera negato: abilitalo nelle impostazioni del sito, o scrivi il codice qui sotto.' : 'Fotocamera non disponibile: scrivi il codice qui sotto.';
      $('.sc-cam')?.remove(); return;
    }
    const v = $('#sc-video'); if (!v) return scanStop();
    v.srcObject = scanStream; try { await v.play(); } catch {}
    const tick = async () => {
      if (!scanStream || !v.isConnected) return;
      try {
        if (v.readyState >= 2) {
          const r = await det.detect(v);
          const c = r.map(x => x.rawValue).find(x => /^\d{6,14}$/.test(x));
          if (c) { buzz(40); return scanLookup(c); }
        }
      } catch {}
      scanTimer = setTimeout(tick, 180);
    };
    tick();
  }
  function offFood(code, p) {
    const n = p.nutriments || {}, g = k => fin(n[k + '_100g']);
    let k = g('energy-kcal'); if (k == null && g('energy-kj') != null) k = g('energy-kj') / 4.184;
    const pr = g('proteins'), c = g('carbohydrates'), f = g('fat');
    if (k == null && pr != null && c != null && f != null) k = pr * 4 + c * 4 + f * 9;
    const name = (p.product_name_it || p.product_name || '').trim(), brand = (p.brands || '').split(',')[0].replace(/\b(s\.?p\.?a\.?|s\.?r\.?l\.?|technical services|italia)\b/gi, '').replace(/\s+/g, ' ').trim().slice(0, 22);
    const full = (name ? name + (brand && !name.toLowerCase().includes(brand.toLowerCase()) ? ` (${brand})` : '') : brand || `Prodotto ${code}`).slice(0, 60);
    const ml = /\bm?l\b|cl\b/i.test(p.quantity || '') && !/\bk?g\b/i.test(p.quantity || '');
    const sq = fin(p.serving_quantity);
    // foto: prima quella italiana, poi quella predefinita (solo dal server immagini di Open Food Facts)
    const pic = (kind, def) => { const d = p.selected_images?.[kind]?.display || {}; const u = d.it || def || Object.values(d)[0] || ''; return /^https:\/\/images\.openfoodfacts\.org\//.test(u) ? u : ''; };
    const v = [k, pr, c, f, g('saturated-fat'), g('fiber'), g('sugars')];
    // coerenza: le calorie devono tornare con proteine, carboidrati e grassi (4/4/9 + 2 per le fibre)
    const calc = pr != null && c != null && f != null ? pr * 4 + c * 4 + f * 9 + (g('fiber') || 0) * 2 : null;
    const odd = (k != null && calc != null && k > 20 && Math.abs(calc - k) / k > 0.15) || (p.data_quality_errors_tags || []).some(t => /energy|protein|carbohydrate|fat|fiber|sugars|sum-of/.test(t) && !/salt|sodium/.test(t));
    const upd = fin(p.last_modified_t);
    return { n: full, bc: code, u: ml ? 'ml' : 'g', g: sq && sq > 0 && sq < 2000 ? Math.round(sq) : 100, v,
      img: pic('front', p.image_front_url), imgN: pic('nutrition', p.image_nutrition_url), odd,
      upd: upd ? new Date(upd * 1000).toLocaleDateString('it-IT', { month: 'short', year: 'numeric' }) : '',
      miss: ['kcal', 'proteine', 'carboidrati', 'grassi', 'saturi', 'fibre', 'zuccheri'].filter((_, i) => v[i] == null) };
  }
  async function scanLookup(code) {
    scanStop(); scanCtx.code = code;
    const mine = (S.customFoods || []).find(x => x.bc === code);
    if (mine) { scanCtx.prod = { ...mine, miss: [] }; return scanShow(true); }
    scanSheet(`<h3>Cerco ${esc(code)}…</h3><p class="small muted">Sto chiedendo a Open Food Facts</p><div class="sc-spin"></div><button class="btn ghost wide" data-sc="close">Annulla</button>`);
    let p = null, fail = false;
    try {
      const ac = new AbortController(), to = setTimeout(() => ac.abort(), 12000);
      const r = await fetch(OFF_URL(code), { signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      clearTimeout(to);
      if (r.status === 404) p = null; else if (!r.ok) fail = true; else { const j = await r.json(); p = j?.status === 1 && j.product ? j.product : null; }
    } catch { fail = true; }
    if ($('#modal').hidden) return;
    if (fail) return scanSheet(`<h3>Connessione non riuscita</h3><p class="small muted">Controlla internet e riprova.</p>
      <div class="row"><button class="btn ghost" data-sc="close">Chiudi</button><button class="btn primary" data-sc="again">Riprova</button></div>`);
    if (!p) return scanSheet(`<h3>Prodotto non trovato</h3><p class="small muted">Il codice ${esc(code)} non è ancora in Open Food Facts. Crealo con i valori dell'etichetta: la prossima volta lo riconosco subito.</p>
      <button class="btn primary wide" data-sc="manual">${ic('pencil')}Crea con l'etichetta</button><div class="row"><button class="btn ghost" data-sc="close">Chiudi</button><button class="btn ghost" data-sc="again">Scansiona un altro</button></div>`);
    scanCtx.prod = offFood(code, p);
    scanShow(false);
  }
  function scanShow(saved) {
    const x = scanCtx.prod, lab = ['Calorie (kcal)', 'Proteine', 'Carboidrati', 'Grassi', 'di cui saturi', 'Fibre', 'di cui zuccheri'];
    const meal = DIET.meals.find(m => m.id === scanCtx.mid);
    scanSheet(`<div class="sc-head">${x.img ? `<img class="sc-img" src="${esc(x.img)}" alt="" referrerpolicy="no-referrer" loading="eager">` : ''}<h3>${esc(x.n)}</h3></div>
      <p class="small muted">${saved ? 'Già tra i tuoi alimenti' : `Dati e foto: Open Food Facts${x.upd ? ' · aggiornato ' + esc(x.upd) : ''}`} · valori per 100 ${x.u}. Controllali con l'etichetta e correggi se serve.</p>
      ${x.odd ? `<p class="small warn-t note-ic">${ic('alert')}<span>Le calorie non tornano con proteine, carboidrati e grassi: probabilmente c'è un errore nel database. ${x.imgN ? 'Confronta con la foto della tabella qui sotto.' : "Controlla l'etichetta."}</span></p>` : ''}
      ${x.miss.length ? `<p class="small warn-t">Mancano: ${x.miss.join(', ')}. Se li hai sull'etichetta scrivili.</p>` : ''}
      ${x.imgN ? `<details class="sc-nut"${x.odd ? ' open' : ''}><summary>Foto della tabella nutrizionale</summary><img src="${esc(x.imgN)}" alt="Tabella nutrizionale del prodotto" referrerpolicy="no-referrer" loading="lazy"></details>` : ''}
      <div class="nf sc-vals">${[0, 1, 2, 6, 3, 4, 5].map(i => [lab[i], i]).map(([l, i]) => `<label>${l}<input class="sc-v" data-i="${i}" inputmode="decimal" value="${x.v[i] == null ? '' : String(Math.round(x.v[i] * 10) / 10).replace('.', ',')}" placeholder="0"></label>`).join('')}
        <label>Quantità<input id="sc-g" inputmode="numeric" value="${x.g}"></label>
        <label>Unità<select id="sc-u"><option value="g"${x.u === 'g' ? ' selected' : ''}>grammi</option><option value="ml"${x.u === 'ml' ? ' selected' : ''}>ml</option></select></label></div>
      <button class="btn primary wide" data-sc="add">＋ Aggiungi a ${esc(meal ? meal.name : 'Extra')}</button>
      <div class="row"><button class="btn ghost" data-sc="close">Annulla</button><button class="btn ghost" data-sc="again">Scansiona un altro</button></div>`);
  }
  function scanAdd() {
    const x = scanCtx.prod, vals = [0, 0, 0, 0, 0, 0, 0];
    document.querySelectorAll('.sc-v').forEach(i => { vals[Number(i.dataset.i)] = Math.max(0, num(i.value) ?? 0); });
    if (!(vals[0] > 0)) return toast('Scrivi almeno le calorie per 100 g');
    vals[4] = Math.min(vals[4], vals[3]); vals[6] = Math.min(vals[6], vals[2]);
    const food = cleanFood({ n: x.n, v: vals, g: num($('#sc-g')?.value) || 100, u: $('#sc-u')?.value, mine: true, bc: x.bc });
    S.customFoods = [food, ...(S.customFoods || []).filter(y => y.bc !== food.bc && y.n.toLowerCase() !== food.n.toLowerCase())].slice(0, 300);
    addExtra(food, scanCtx.mid);
    scanClose(); searchMeal = null; newFoodOpen = false; scanRender();
    buzz(30); toast(`${food.n} aggiunto: ${food.g} ${food.u}`);
  }
  addEventListener('pagehide', scanStop);
  document.addEventListener('visibilitychange', () => { if (document.hidden && scanStream) scanClose(); });

  function addExtra(x, mid, g) {
    const f = food();
    f.extra = [...extras(f), { n: x.n, v: x.v.slice(0, 7), g: g || x.g || 100, u: x.u, m: mid }];
    S.recentFoods = [x.n, ...(S.recentFoods || []).filter(n => n !== x.n)].slice(0, 10);
    f.saved = false; save();
  }

  function vDiet() {
    const f = food(), G = macroTargets(), T = G.kcal, PT = G.p;
    const tot = dayTotal(f);
    const bar = (v, max, cls) => `<div class="bar"><i class="fill ${cls}" style="width:${Math.min(100, v / max * 100)}%"></i></div>`;
    const tr = weightTrend();
    const meals = `<article class="card meals">${DIET.meals.map(m => {
      const t = mealTotalAll(m, f), sum = shortSum(f, m);
      return `<button class="ml-row ${t ? '' : 'empty'}" data-act="meal-open" data-m="${m.id}"><span class="mi">${ic(m.icon)}</span>
        <span class="ml-t"><b>${esc(m.name)}</b><small>${sum ? esc(sum) : 'Tocca per comporlo'}</small></span>
        ${t ? `<span class="ml-k"><b>${Math.round(t.kcal)}</b><small>${Math.round(t.p)} g P</small></span>` : `<span class="ml-add">${ic('plus')}</span>`}</button>`;
    }).join('')}</article>`;
    const edit = editMeal ? DIET.meals.find(m => m.id === editMeal) : null;
    return `<header class="top"><span class="eyebrow">${esc(new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }))}</span><h1>Dieta</h1></header>
      <article class="card diet-today">
        ${statsBlock(tot, G)}
        ${tot.sf > G.sf ? '<p class="small warn-t">Grassi saturi oltre il limite: preferisci olio, pesce e latticini magri.</p>' : ''}
        ${tot.sug > G.sug ? `<p class="small warn-t">Zuccheri oltre il limite di ${G.sug} g: meno dolci, succhi e bibite; la frutta intera va bene.</p>` : ''}
      </article>
      <h2 class="sec-h">Pasti di oggi</h2>
      ${meals}
      ${suggestions(tot, G, f)}
      <h2 class="sec-h">Obiettivo e andamento</h2>
      <article class="card goal-card">
        <div class="phase">${Object.entries(PHASES).map(([k, v]) => `<button class="${S.phase === k ? 'on' : ''}" data-act="phase" data-p="${k}">${v}</button>`).join('')}</div>
        <div class="row kc-row"><span class="kc-l"><b>${G.kcal}</b> kcal al giorno</span><button class="btn small ghost" data-act="kcal" data-d="-50" aria-label="Meno 50 kcal">−50</button><button class="btn small ghost" data-act="kcal" data-d="50" aria-label="Più 50 kcal">+50</button></div>
        ${tr?.adj ? `<p class="small muted goal-why">Dalla tendenza del peso (${tr.kgW >= 0 ? '+' : ''}${tr.kgW.toFixed(2).replace('.', ',')} kg a settimana) ti consiglio di ${tr.adj > 0 ? 'aggiungere' : 'togliere'} ${Math.abs(tr.adj)} kcal. I dettagli sono nella sezione Peso.</p>
          <button class="btn ghost wide" data-act="kcal" data-d="${tr.adj}">${tr.adj > 0 ? 'Aggiungi' : 'Togli'} ${Math.abs(tr.adj)} kcal all'obiettivo</button>` : tr ? '' : '<p class="small muted goal-why">Con almeno 2 pesate in ognuna delle ultime 2 settimane ti dico se le calorie vanno ritoccate.</p>'}
        ${weekChart(G)}
      </article>
      ${foodHistory(G)}
      <div class="save-space"></div>
      <div class="save-bar">
        <button class="btn ghost reset-btn ${resetArm ? 'armed' : ''}" data-act="food-reset" ${tot.kcal || resetArm ? '' : 'disabled'}>${resetArm ? 'Sicuro? Tocca' : 'Azzera'}</button>
        ${f.saved && tot.kcal
          ? `<button class="btn ghost save-btn" data-act="food-save" disabled>${ic('check')}Salvata</button>`
          : `<button class="btn primary save-btn" data-act="food-save" ${tot.kcal || (S.foodLog || []).some(x => x.d === f.d) ? '' : 'disabled'}>${ic('save')}Salva${tot.kcal ? ` · ${tot.kcal} kcal` : ''}</button>`}
      </div>
      ${edit ? mealSheet(edit, f) : ''}`;
  }

  /* ================= ACQUA ================= */
  const L = ml => (ml / 1000).toLocaleString('it-IT', { minimumFractionDigits: ml % 1000 ? 1 : 0, maximumFractionDigits: 2 }) + ' L';
  const WREM = () => S.waterRem || { on: false, wake: 510, bed: 1380, morning: 540, sweat: 'low', sent: null };
  const SWEAT = { low: 250, mid: 500, high: 750 };
  const trainExtra = () => SWEAT[WREM().sweat] || 250;
  const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  function water() {
    if (!S.water || S.water.d !== isoDay()) {
      if (S.water && S.water.ml > 0) S.waterLog = [...(S.waterLog || []).filter(x => x.d !== S.water.d), { d: S.water.d, ml: S.water.ml, g: waterGoal(S.water.d) }].sort((a, c) => a.d.localeCompare(c.d)).slice(-120);
      S.water = { d: isoDay(), ml: 0, log: [] };
      save();
    }
    return S.water;
  }
  const trainedOn = d => S.sessions.some(x => isoDay(x.start) === d) || (d === isoDay() && !!S.active);
  // peso di riferimento: quello scritto oggi (la mattina), altrimenti l'ultima pesata
  function waterWeight() {
    const b = [...S.body].sort((a, c) => a.d.localeCompare(c.d)), today = b.find(x => x.d === isoDay());
    return today ? { kg: today.kg, today: true } : b.length ? { kg: b.at(-1).kg, today: false, d: b.at(-1).d } : null;
  }
  // da BERE: ~30 ml per kg (il resto dei 2,5 L totali EFSA arriva dal cibo), a passi di 250 ml; +500 ml se ti alleni
  function waterBase() {
    if (S.waterGoal) return S.waterGoal;
    const w = waterWeight();
    return w ? Math.min(4000, Math.max(1500, Math.round(w.kg * 30 / 250) * 250)) : 2250;
  }
  const waterGoal = (d = isoDay()) => waterBase() + (trainedOn(d) ? trainExtra() : 0);
  /* piano della giornata: tanto al mattino e nel pomeriggio, poco la sera.
     Quote sul totale (senza la parte per l'allenamento): risveglio 20%, metà mattina 15%,
     pranzo 15%, primo pomeriggio 15%, tardo pomeriggio 15%, cena 12%, dopo cena 8%; nelle ultime 2 ore solo sorsi. */
  function waterPlan(d = isoDay()) {
    const R = WREM(), wake = R.wake, bed = R.bed, span = bed - wake, base = waterBase();
    const morning = Math.min(R.morning, base);
    // il resto dopo le tazze del risveglio: di più fino al tardo pomeriggio, poco la sera
    const P = [
      [60 / span, 0.10, 'cup', 'Colazione', ''],
      [0.18, 0.18, 'drop', 'Metà mattina', 'tieni una bottiglia sulla scrivania'],
      [0.32, 0.18, 'fork', 'Pranzo', 'un bicchiere mezz\'ora prima, il resto durante'],
      [0.48, 0.18, 'drop', 'Primo pomeriggio', ''],
      [0.62, 0.18, 'drop', 'Tardo pomeriggio', 'è il momento in cui si beve di più'],
      [0.77, 0.11, 'bowl', 'Cena', ''],
      [0.84, 0.07, 'moon', 'Dopo cena', 'ultimo bicchiere: poi solo sorsi, così non ti svegli la notte']
    ];
    const rest = base - morning, slots = [];
    if (morning) slots.push({ t: wake, ml: morning, ic: 'sun', label: 'Al risveglio', tip: morning === 540 ? '2 tazze grandi da 270 ml, prima di uscire' : 'prima di uscire di casa' });
    let used = 0;
    P.forEach(([at, q, ic, label, tip], i) => {
      const ml = i === P.length - 1 ? rest - used : Math.round(rest * q / 50) * 50;
      used += ml;
      if (ml > 0) slots.push({ t: Math.round((wake + span * at) / 15) * 15, ml, ic, label, tip });
    });
    if (trainedOn(d)) { const x = trainExtra(); slots.push({ t: null, ml: x, ic: 'dumbbell', label: 'Allenamento', tip: x <= 250 ? 'durante, a sorsi tra una serie e l\'altra' : x <= 500 ? '250 ml 1–2 ore prima + 250 ml durante, a sorsi' : '250 ml prima + 500 ml durante, a sorsi', train: true }); }
    const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
    let cum = 0;
    slots.forEach(s => { if (s.t != null) { cum += s.ml; s.cum = cum; } });
    return { slots, stopAt: bed - 120, nowM };
  }
  function addWater(ml) {
    const w = water();
    w.ml = Math.max(0, Math.min(20000, w.ml + ml));
    w.log = [...w.log, { t: Date.now(), ml }].slice(-60);
    save();
    const G = waterGoal();
    if (w.ml >= G && w.ml - ml < G) { buzz([60, 40, 60]); toast('Obiettivo dell’acqua raggiunto'); }
    else toast(`+${ml} ml · oggi ${L(w.ml)}`);
  }
  function waterRing(ml, goal) {
    const R = 86, C = 2 * Math.PI * R, p = Math.min(1, ml / goal);
    return `<svg class="w-ring" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="${R}" class="wr-bg"/><circle cx="100" cy="100" r="${R}" class="wr-fg ${p >= 1 ? 'done' : ''}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p)).toFixed(1)}" transform="rotate(-90 100 100)"/></svg>`;
  }
  // icone: bicchiere e bottiglietta trasparenti con acqua azzurra
  const ICON_GLASS = '<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="wgW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ad6f4"/><stop offset="1" stop-color="#2a86c2"/></linearGradient><linearGradient id="wgG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient></defs><path d="M7.5 4.5h17l-2.2 22.6a2.2 2.2 0 0 1-2.2 2h-8.2a2.2 2.2 0 0 1-2.2-2z" fill="url(#wgG)" stroke="#dfeaf2" stroke-opacity=".85" stroke-width="1.3" stroke-linejoin="round"/><path d="M8.5 14h15l-1.9 12.9a1.4 1.4 0 0 1-1.4 1.2h-8.4a1.4 1.4 0 0 1-1.4-1.2z" fill="url(#wgW)"/><ellipse cx="16" cy="14" rx="7.5" ry="1.2" fill="#c4e8f8"/><path d="M10.6 7.5l1.5 16.5" stroke="#fff" stroke-opacity=".5" stroke-width="1.2" stroke-linecap="round"/></svg>';
  const ICON_BOTTLE = '<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="wbW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ad6f4"/><stop offset="1" stop-color="#2a86c2"/></linearGradient><linearGradient id="wbG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient></defs><rect x="12" y="1.8" width="8" height="3.8" rx="1.2" fill="#2a86c2"/><path d="M14 2.6v2.2M16 2.6v2.2M18 2.6v2.2" stroke="#9ad6f4" stroke-opacity=".7" stroke-width=".8" stroke-linecap="round"/><path d="M12.8 6.6h6.4v1.6c2.7 1.2 4 3.2 4 5.8V27a3 3 0 0 1-3 3h-8.4a3 3 0 0 1-3-3V14c0-2.6 1.3-4.6 4-5.8z" fill="url(#wbG)" stroke="#dfeaf2" stroke-opacity=".85" stroke-width="1.3" stroke-linejoin="round"/><path d="M9.6 16h12.8v11a2.4 2.4 0 0 1-2.4 2.4h-8a2.4 2.4 0 0 1-2.4-2.4z" fill="url(#wbW)"/><ellipse cx="16" cy="16" rx="6.4" ry="1" fill="#c4e8f8"/><rect x="9.6" y="19.6" width="12.8" height="4.4" fill="#fff" fill-opacity=".18"/><path d="M11.8 12.2v13" stroke="#fff" stroke-opacity=".5" stroke-width="1.2" stroke-linecap="round"/></svg>';
  function vWater() {
    const w = water(), G = waterGoal(), left = Math.max(0, G - w.ml), R = WREM(), trained = trainedOn(isoDay()), ww = waterWeight();
    const plan = waterPlan(), nowM = plan.nowM;
    // quanto dovresti aver bevuto adesso (quote degli orari già passati)
    const due = plan.slots.filter(s => s.t != null && s.t <= nowM).reduce((a, s) => a + s.ml, 0);
    const cur = plan.slots.filter(s => s.t != null && s.t <= nowM).at(-1), next = plan.slots.find(s => s.t != null && s.t > nowM);
    const behind = Math.max(0, due - w.ml);
    const advice = w.ml >= G ? 'Obiettivo raggiunto: da qui in poi bevi solo se hai sete.'
      : nowM >= plan.stopAt ? `Ultime 2 ore prima di dormire: solo qualche sorso. ${left ? `Domani recupera partendo con ${plan.slots[0].ml} ml al risveglio.` : ''}`
      : behind >= 200 ? behind > 500 ? `Sei indietro di ${behind} ml: bevi ora 500 ml e recupera il resto un bicchiere alla volta nelle prossime ore (non tutto insieme).` : `Sei indietro di ${behind} ml: bevi ora ${behind >= 400 ? '2 bicchieri' : 'un bicchiere'}, senza aspettare la sete.`
      : next ? `Sei in linea. Prossimo: ${hhmm(next.t)} · ${next.ml} ml (${next.label.toLowerCase()}).` : 'Sei in linea';
    const days = [];
    for (let i = 6; i >= 0; i--) { const d = isoDay(Date.now() - i * DAY); const x = d === isoDay() ? { ml: w.ml, g: G } : (S.waterLog || []).find(y => y.d === d); days.push({ d, ml: x?.ml || 0, g: x?.g || waterBase() }); }
    const mx = Math.max(...days.map(z => Math.max(z.ml, z.g)), 1);
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    const hrs = (a, lo, hi) => Array.from({ length: (hi - lo) / 30 + 1 }, (_, i) => lo + i * 30).map(m => `<option value="${m}"${m === a ? ' selected' : ''}>${hhmm(m)}</option>`).join('');
    const nowLog = [...w.log].reverse().slice(0, 8);
    const slotRow = s => {
      const st = s.train ? '' : s.cum <= w.ml ? 'done' : s === cur ? 'now' : s.t < nowM ? 'late' : '';
      return `<li class="ws ${st}"><span class="ws-t">${s.t != null ? hhmm(s.t) : ''}</span><span class="ws-i">${ic(s.ic)}</span>
        <span class="ws-l"><b>${s.label}</b>${s.tip ? `<small>${s.tip}</small>` : ''}</span>
        ${st === 'done' ? `<span class="ws-ml">${ic('check', 'ic-in')}${s.ml} ml</span>` : `<button class="ws-add" data-act="w-add" data-ml="${s.ml}" aria-label="Segna ${s.ml} ml bevuti">＋${s.ml}</button>`}</li>`;
    };
    return `<header class="top"><span class="eyebrow">${trained ? 'giorno di allenamento' : 'giorno di riposo'} · obiettivo ${L(G)}</span><h1>Acqua</h1><p class="muted">Tocca un bicchiere ogni volta che bevi</p></header>
      <article class="card water-today">
        <div class="w-hero">${waterRing(w.ml, G)}<div class="w-mid"><b>${L(w.ml)}</b><span>su ${L(G)}</span><em class="${left ? '' : 'ok-t'}">${left ? `mancano ${L(left)}` : 'obiettivo raggiunto'}</em></div></div>
        <p class="w-advice ${behind >= 200 && w.ml < G && nowM < plan.stopAt ? 'behind' : ''}">${advice}</p>
        <div class="w-add">${[[250, ICON_GLASS, 'Bicchiere'], [500, ICON_BOTTLE, 'Bottiglietta']].map(([ml, ic, l]) => `<button class="w-btn" data-act="w-add" data-ml="${ml}"><i class="w-ic">${ic}</i><span><b>+${ml} ml</b><small>${l}</small></span></button>`).join('')}</div>
        <div class="w-custom"><input id="w-ml" inputmode="numeric" enterkeyhint="done" placeholder="Altra quantità (ml)" aria-label="Millilitri bevuti"><button class="btn ghost" data-act="w-custom">Aggiungi</button></div>
        ${w.log.length ? `<button class="btn ghost wide small" data-act="w-undo">${ic('undo')}Annulla l'ultimo (${w.log.at(-1).ml} ml)</button>` : ''}
      </article>
      <article class="card"><h3>${ic('calendar')}Quando bere oggi</h3>
        <p class="small muted">Di più al mattino e al pomeriggio, poco la sera: dopo le ${hhmm(plan.stopAt)} solo sorsi, così non ti svegli la notte per andare in bagno.</p>
        <ul class="w-plan">${plan.slots.map(slotRow).join('')}</ul>
        <div class="w-rem w-rem3"><label>Sveglia<select data-wrem="wake">${hrs(R.wake, 300, 660)}</select></label><label>A letto<select data-wrem="bed">${hrs(R.bed, 1200, 1500)}</select></label>
          <label>Appena sveglio<select data-wrem="morning">${[[0, 'niente'], [250, '1 bicchiere'], [270, '1 tazza grande'], [500, '500 ml'], [540, '2 tazze grandi']].map(([v, l]) => `<option value="${v}"${v === R.morning ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
      </article>
      <article class="card"><h3>Quanto bere</h3>
        <p class="w-goal-big"><b>${L(waterBase())}</b> al giorno${trained ? ` <span class="pill">+${trainExtra()} ml oggi: ti alleni</span>` : ''}</p>
        <p class="small muted">${S.waterGoal ? 'Impostato da te.' : ww ? `Circa 30 ml per kg ${ww.today ? '<b>del peso di stamattina</b>' : `dell'ultima pesata (${fmtDate(new Date(ww.d))})`}: ${fmtN(ww.kg)} kg. Pesati la mattina nella sezione Peso e il calcolo si aggiorna.` : 'Scrivi il peso nella sezione Peso: calcolo circa 30 ml per kg.'}
          Sono le bevande: il resto dell'acqua che serve (circa 2,5 L in tutto per un uomo, secondo l'EFSA) arriva dal cibo. Nei giorni di allenamento +${trainExtra()} ml per il sudore.</p>
        <div class="w-rem w-sweat"><label>Quanto sudi in palestra<select data-wrem="sweat">${[['low', 'Poco · +250 ml'], ['mid', 'Normale · +500 ml'], ['high', 'Molto · +750 ml']].map(([v, l]) => `<option value="${v}"${v === R.sweat ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
        <div class="row kc-row"><span class="kc-l small muted">Correggi</span><button class="btn small ghost" data-act="w-goal" data-d="-250">−250</button><button class="btn small ghost" data-act="w-goal" data-d="250">+250</button></div>
        ${S.waterGoal ? '<button class="btn ghost wide small" data-act="w-goal-auto">Torna al calcolo sul peso</button>' : ''}
        <p class="small muted note-ic">${ic('bulb')}<span>Controllo semplice: urina giallo chiaro = sei idratato; giallo scuro = bevi di più. Tè, tisane e caffè lungo contano.</span></p>
      </article>
      ${nowLog.length ? `<article class="card"><h3>Bevuto oggi</h3><ul class="w-log">${nowLog.map(x => `<li><span>${new Date(x.t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</span><b>${x.ml} ml</b></li>`).join('')}</ul></article>` : ''}
      <article class="card"><h3>Ultimi 7 giorni</h3>
        <div class="week w-week">${days.map(z => `<div class="wd ${z.d === isoDay() ? 'today' : ''}"><span class="wv">${z.ml ? fmtN(z.ml / 1000) : ''}</span><div class="wb"><i class="${!z.ml ? '' : z.ml >= z.g ? 'ok' : 'go'}" style="height:${Math.round(z.ml / mx * 100)}%"></i><u style="bottom:${Math.round(z.g / mx * 100)}%"></u></div><span class="wl">${new Date(z.d).toLocaleDateString('it-IT', { weekday: 'narrow' })}</span></div>`).join('')}</div>
        <p class="small muted">Litri bevuti · linea = obiettivo · verde = raggiunto</p>
      </article>
      <article class="card"><h3>${ic('bell')}Promemoria</h3>
        ${perm === 'unsupported' ? '<p class="small muted">Questo browser non supporta le notifiche: apri l\'app installata da Chrome.</p>' : `
        <label class="toggle"><span><b>Avvisami agli orari del piano</b><small>${perm === 'denied' ? 'Notifiche bloccate: abilitale in Impostazioni › App › Chrome (o Palestra) › Notifiche' : 'Solo se sei indietro rispetto al piano; mai nelle ultime 2 ore prima di dormire'}</small></span><input type="checkbox" data-wrem="on" ${R.on && perm === 'granted' ? 'checked' : ''}><i></i></label>
        ${R.on && perm === 'granted' ? '<button class="btn ghost wide small" data-act="w-test">Prova una notifica</button>' : ''}
        <p class="small muted note-ic">${ic('alert')}<span>Le notifiche partono dall'app: arrivano mentre è aperta o appena messa in secondo piano. Se Android la chiude del tutto, i promemoria si fermano finché non la riapri.</span></p>`}
      </article>`;
  }
  // promemoria agli orari del piano, solo se sei indietro
  async function waterNotify(test, slot) {
    const w = water(), G = waterGoal();
    const title = test ? '💧 Prova promemoria acqua' : `💧 ${slot ? slot.label : 'È ora di bere'}: ${slot ? slot.ml + ' ml' : 'un bicchiere'}`;
    const body = `Oggi ${L(w.ml)} su ${L(G)}${w.ml < G ? ` · mancano ${L(G - w.ml)}` : ''}`;
    const opts = { body, tag: 'water', renotify: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', vibrate: [80, 40, 80],
      actions: [{ action: 'w250', title: '＋250 ml' }, { action: 'w500', title: '＋500 ml' }] };
    try { const r = await navigator.serviceWorker?.ready; if (r) return r.showNotification(title, opts); } catch {}
    try { new Notification(title, { body, tag: 'water', icon: 'icons/icon-192.png' }); } catch {}
  }
  function waterTick() {
    const R = WREM();
    if (!R.on || !('Notification' in window) || Notification.permission !== 'granted') return;
    const w = water(), plan = waterPlan(), nowM = plan.nowM;
    if (w.ml >= waterGoal() || nowM >= plan.stopAt) return;
    const idx = plan.slots.reduce((a, s, i) => (s.t != null && s.t <= nowM ? i : a), -1);
    if (idx < 0) return;
    const sent = R.sent && R.sent.d === isoDay() ? R.sent.i : -1;
    if (idx <= sent) return;
    const s = plan.slots[idx];
    S.waterRem = { ...R, sent: { d: isoDay(), i: idx } }; save();
    if (nowM - s.t > 45) return;                 // orario passato da troppo: non disturbare in ritardo
    if (w.ml >= s.cum - 100) return;             // sei già in linea
    waterNotify(false, s);
  }
  setInterval(waterTick, 60000);
  document.addEventListener('visibilitychange', waterTick);

  function vMore() {
    const t = (k, label, sub) => `<label class="toggle"><span><b>${label}</b><small>${sub}</small></span><input type="checkbox" data-set="${k}" ${S.settings[k] ? 'checked' : ''}><i></i></label>`;
    return `<header class="top"><span class="eyebrow">impostazioni · backup · guida</span><h1>Altro</h1></header>
      <article class="card"><h3>Impostazioni</h3>
        ${t('sound', 'Suono a fine recupero', 'Tre bip quando il timer arriva a zero')}
        ${t('vibrate', 'Vibrazione', 'Vibra a fine recupero')}
        ${t('wake', 'Schermo sempre acceso', 'Durante l’allenamento lo schermo non si spegne')}
      </article>
      <article class="card"><h3>Backup</h3>
        <p class="small muted">I dati restano solo su questo telefono. Ogni 4 settimane l'app ti ricorda di salvare una copia: tocca Esporta e scegli Google Drive.</p>
        <p class="small">${S.lastBackup ? `Ultimo backup: ${esc(fmtDate(S.lastBackup))} (${ago(S.lastBackup)})` : 'Nessun backup ancora fatto'}</p>
        <div class="row"><button class="btn ghost" data-act="export">Esporta</button>
        <label class="btn ghost">Importa<input type="file" id="import" accept="application/json,.json" hidden></label></div>
      </article>
      <article class="card science"><h3>Come funziona e su cosa si basa</h3>${SCIENCE}</article>
      <article class="card"><button class="btn ghost danger-t wide" data-act="reset">Cancella tutti i dati</button>
        <p class="small muted center">Versione ${VERSION}</p></article>`;
  }

  const RIR_HELP = `<div class="drop-guide"><p>RIR = ripetizioni che ti restavano in canna. Non devi farle: le stimi guardando la <b>velocità dell'ultima ripetizione</b>.</p>
    <ul class="rir-scale"><li><b>4+</b>Sale veloce come la prima</li><li><b>3</b>Inizi appena a rallentare</li><li><b>2</b>L'ultima è chiaramente più lenta</li><li><b>1</b>Lentissima: un'altra forse, ma solo una</li><li><b>0</b>Un'altra non la completeresti</li></ul>
    <p>Quasi tutti all'inizio si sottovalutano. Per tararti: ogni tanto, sull'ultima serie di un esercizio alla macchina, decidi quante ne hai in canna e poi continua fino a non riuscire più. Se pensavi 2 e ne fai 5, sai che devi spingere di più. Mai da solo su panca o pressa.</p>
    <p>Conta più essere costante che perfetto: l'app impara dal tuo modo di stimare.</p></div>`;
  const SCIENCE = `
  <h4 class="sci-h">L'app</h4>
  <details><summary>Come calcolo peso e ripetizioni</summary>
    <p><b>Le prime 2 sedute di ogni esercizio sono di prova.</b> Scegli tu il carico e scrivi ripetizioni e RIR (ripetizioni in riserva) veri. Da ogni serie stimo il tuo massimale con la formula di Epley corretta con il RIR: ripetizioni fatte più quelle che avevi ancora in canna. Le serie con più di 4 ripetizioni in canna non le uso, perché lì la sensazione è poco precisa.</p>
    <p><b>Dalla terza seduta propongo io peso e ripetizioni di ogni serie.</b> Parto dalla tua forza attuale: se l'ultima seduta è la migliore vale quella, se è andata peggio faccio la media con la precedente, così una giornata storta non abbassa i carichi. Ci aggiungo il tuo ritmo di crescita, cioè la pendenza dei massimali delle ultime 6 sedute (all'inizio +1,5% a seduta, poi il tuo). Da qui calcolo quante ripetizioni puoi fare con il peso dell'ultima volta lasciandone in canna quelle richieste.</p>
    <p>Se superi il massimo del range il peso sale, del salto più grande (fino a +10%) che ti lascia comunque dentro il range. Se non arrivi al minimo, scende. Altrimenti resti sul peso e aumentano le ripetizioni: è la <b>doppia progressione</b>, guidata però dai tuoi numeri.</p>
    <p><b>Serie per serie.</b> Allo stesso peso si perde qualche ripetizione da una serie all'altra per la fatica. Misuro quante ne perdi tu (finché non ho dati: circa 0,7 con 3 minuti di recupero, 1 con 2 minuti). Dopo ogni serie ricalcolo la successiva da quello che hai appena fatto: se è andata molto meglio il peso sale, se è andata molto peggio scende.</p>
    <p>Il grafico dei progressi usa lo stesso massimale stimato: così vedi i miglioramenti anche quando cambi peso e ripetizioni.</p></details>
  <details><summary>La scala ascendente</summary>
    <p>Stesso peso, gradini da <b>3, 4, 5, 6 e 7 ripetizioni</b> con <b>15 secondi</b> di pausa, per <b>2 cicli</b> separati da un recupero pieno. Fa parte della famiglia delle serie a grappolo e del rest-pause: accumuli molte ripetizioni vicine al cedimento in poco tempo.</p>
    <p>Non esistono studi sulla scala in sé. I metodi più simili (serie a grappolo, rest-pause) danno una crescita <b>simile</b> alle serie classiche, con un possibile piccolo vantaggio in alcuni studi. Per questo la scheda la usa dove rende di più: su esercizi di isolamento (curl e alzate laterali), dove i pesi sono leggeri e la tecnica non peggiora con la fatica.</p>
    <p><b>Il punto chiave è il peso</b>: uno con cui faresti 12–15 ripetizioni in una serie normale. Troppo leggero e i primi gradini non servono a niente. Le ultime mini-serie del secondo ciclo devono essere durissime. Se completi tutti i gradini di entrambi i cicli, la volta dopo il peso sale; se un gradino non riesce, il ciclo si chiude lì. Ai fini del volume, un ciclo vale circa 2 serie normali.</p></details>
  <details><summary>Scarico</summary>
    <p>Se un esercizio non migliora da 3 sedute l’app lo segnala. Una settimana di scarico (metà serie, RIR 3–4) ogni 6–10 settimane o in caso di stallo diffuso è una prassi diffusa tra gli esperti, con evidenze ancora limitate.</p></details>
  <h4 class="sci-h">Allenamento: cosa dicono gli studi</h4>
  <details><summary>Volume: quante serie</summary>
    <p>Più serie settimanali per muscolo portano più crescita, con rendimenti decrescenti. Un buon intervallo è <b>10–20 serie allenanti a settimana</b> per muscolo. Contano solo le serie vicine al cedimento, non il riscaldamento.</p></details>
  <details><summary>Frequenza</summary>
    <p>A parità di volume la frequenza conta poco; allenare un muscolo <b>2 volte a settimana</b> serve soprattutto a distribuire le serie e mantenerle di qualità.</p></details>
  <details><summary>Vicinanza al cedimento</summary>
    <p>Più la serie si avvicina al cedimento, più stimolo ipertrofico. Lavora a <b>0–3 RIR</b>: 1–2 sui multiarticolari pesanti (più sicuri e meno faticosi), 0–1 sugli isolamenti.</p></details>
  <details><summary>Ripetizioni e recuperi</summary>
    <p>Da circa 6 a 30 ripetizioni la crescita è simile se arrivi vicino al cedimento; 6–15 è il range più pratico.</p>
    <p><b>Recuperi lunghi: 2 minuti sugli isolamenti, 3 minuti sui multiarticolari.</b> Nello studio su atleti allenati, 3 minuti tra le serie hanno dato più massa e più forza di 1 minuto. Le meta-analisi confermano un piccolo vantaggio sopra i 60 secondi e indicano che recuperi di 3 minuti o più possono fare un po’ meglio di quelli molto brevi. Il motivo principale: recuperando di più fai più ripetizioni con lo stesso peso, quindi più lavoro utile in ogni serie. Con il recupero breve si cresce comunque, ma non c’è motivo di accorciarlo se il tempo non manca.</p></details>
  <details><summary>Perché niente drop set</summary>
    <p>Le meta-analisi mostrano che il drop set (scalare il peso senza pausa) dà una crescita <b>simile</b> alle serie normali in meno tempo, ma con più fatica. Con recuperi lunghi e tempo a disposizione non porta vantaggi, quindi non è in scheda.</p></details>
  <details><summary>Muscolo in allungamento</summary>
    <p>Gli esercizi che caricano il muscolo quando è allungato (curl su panca inclinata, french press sopra la testa, stacco rumeno, leg curl seduto) e le parziali nella parte allungata sembrano dare un vantaggio, anche se i risultati non sono tutti concordi.</p></details>
  <details><summary>Perché niente superserie</summary>
    <p>Secondo la meta-analisi più recente le superserie danno una crescita simile alle serie classiche: servono a risparmiare tempo, non a crescere di più. In compenso aumentano fatica percepita e danno muscolare, e richiedono più recupero tra le sedute. Con il tempo a disposizione la scheda usa serie classiche con recuperi pieni: 3 minuti sui multiarticolari, 2 sugli altri.</p></details>
  <details><summary>Durata della seduta e testosterone</summary>
    <p>I picchi e i cali di ormoni durante l’allenamento <b>non influenzano la crescita muscolare</b>: gli studi non trovano legami tra questi sbalzi e l’ipertrofia. L’ora resta un buon limite per un motivo pratico: oltre, calano la concentrazione e la qualità delle serie.</p></details>
  <details><summary>Panca piana o inclinata?</summary>
    <p>Servono entrambe. L’inclinata a circa 30° lavora di più la parte alta del petto, la piana è ottima per il petto nel suo insieme. In scheda trovi la piana nell’allenamento A e l’inclinata nel B.</p></details>
  <h4 class="sci-h">Alimentazione</h4>
  <details><summary>Alimentazione per la massa</summary>
    <p>Surplus calorico moderato: obiettivo <b>+0,25–0,5% del peso corporeo a settimana</b>. Proteine <b>1,6–2,2 g per kg</b> al giorno. La sezione Peso ti dice se sei nel ritmo giusto.</p></details>
  <h4 class="sci-h">Fonti</h4>
  <details><summary>Fonti</summary><ul class="src">
    <li><a href="https://pubmed.ncbi.nlm.nih.gov/27433992/" target="_blank" rel="noopener">Schoenfeld et al. 2017 · volume e ipertrofia</a></li>
    <li><a href="https://sportrxiv.org/index.php/server/preprint/view/460" target="_blank" rel="noopener">Pelland et al. 2024 · volume e frequenza (preprint)</a></li>
    <li><a href="https://pubmed.ncbi.nlm.nih.gov/27102172/" target="_blank" rel="noopener">Schoenfeld et al. 2016 · frequenza</a></li>
    <li><a href="https://rke.abertay.ac.uk/en/publications/exploring-the-dose-response-relationship-between-estimated-resist/" target="_blank" rel="noopener">Robinson et al. 2024 · vicinanza al cedimento</a></li>
    <li><a href="https://pubmed.ncbi.nlm.nih.gov/26605807/" target="_blank" rel="noopener">Schoenfeld et al. 2016 · recupero 3 min vs 1 min</a></li>
    <li><a href="https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11349676/" target="_blank" rel="noopener">Singer et al. 2024 · recuperi (meta-analisi)</a></li>
    <li><a href="https://pubmed.ncbi.nlm.nih.gov/35622106/" target="_blank" rel="noopener">Longo et al. 2022 · conta il volume di lavoro</a></li>
    <li><a href="https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10390395/" target="_blank" rel="noopener">Sødal et al. 2023 · drop set</a></li>
    <li><a href="https://vuir.vu.edu.au/46296/" target="_blank" rel="noopener">Coleman et al. 2022 · drop set</a></li>
    <li><a href="https://peerj.com/articles/18904" target="_blank" rel="noopener">Wolf et al. 2025 · parziali in allungamento</a></li>
    <li><a href="https://pubmed.ncbi.nlm.nih.gov/28698222/" target="_blank" rel="noopener">Morton et al. 2018 · proteine</a></li>
    <li><a href="https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12011898/" target="_blank" rel="noopener">Zhang et al. 2025 · superserie vs serie classiche</a></li>
    <li><a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener">Foto degli esercizi: free-exercise-db (Unlicense)</a></li>
  </ul></details>
`;

  /* ---------- eventi ---------- */
  document.addEventListener('click', async e => {
    const nav = e.target.closest('.nav button, .tc[data-go]');
    if (nav) return go(nav.dataset.go === 'home' && S.active ? 'workout' : nav.dataset.go);
    const b = e.target.closest('[data-act]');
    if (G && e.target.closest('#guide') && !b) return guidedPause();
    if (!b) return;
    const act = b.dataset.act;
    const cardEl = b.closest('.card[data-e]');
    const ei = cardEl ? Number(cardEl.dataset.e) : null;
    if (act === 'start') return startDay(b.dataset.id);
    if (act === 'resume') return go('workout');
    if (act === 'finish') return finish();
    if (act === 'discard') return discard();
    if (act === 'pics') { b.classList.toggle('big'); return; }
    if (act === 'lad-auto') return guidedStart(ei ?? Number(b.dataset.e));
    if (act === 'g-stop') return guidedEnd(false);
    if (act === 'tempo') { S.tempo = clampT(S.tempo + Number(b.dataset.d)); save(); return renderCard(ei); }
    if (act === 'lad-done') return ladderDone(ei ?? Number(b.dataset.e));
    if (act === 'lad-miss') return ladderMiss(ei);
    if (act === 'lad-undo') return ladderUndo(ei);
    if (act === 'set') { const row = b.closest('.set'); return toggleSet(Number(row.dataset.e), Number(row.dataset.s)); }
    if (act === 'add-set') {
      const sx = S.active.exercises[ei];
      const type = EX[sx.exId].technique === 'myo' ? 'myo' : 'work';
      const at = type === 'work' ? sx.sets.filter(s => s.type === 'work').length : sx.sets.length;
      sx.sets.splice(at, 0, newSet(type)); save(); return renderCard(ei);
    }
    if (act === 'rm-set') {
      const sx = S.active.exercises[ei];
      for (let i = sx.sets.length - 1; i >= 0; i--) if (!sx.sets[i].done) { sx.sets.splice(i, 1); save(); return renderCard(ei); }
      return toast('Le serie completate non si rimuovono: tocca la spunta per annullarle');
    }
    if (act === 't-minus') return adjustTimer(-15);
    if (act === 't-plus') return adjustTimer(15);
    if (act === 't-skip') { if (S.timer?.mode === 'sw') return stopStopwatch(); S.timer = null; save(); return updateTimer(); }
    if (act === 'sw') {
      if (S.timer?.mode === 'sw') return stopStopwatch();
      return startStopwatch(`Scala · ${EX[S.active.exercises[ei].exId].name}`);
    }
    if (act === 'rec-use') {
      const r = recOf(b.dataset.id), mid = b.dataset.m; if (!r) return;
      if (!useRecipe(r, mid)) return toast(`${r.n} è già nel pasto`);
      keepPos(b, () => render(), editMeal ? `[data-act="rec-use"][data-id="${r.id}"]` : null); buzz(20);
      return toast(`${r.n} aggiunta: cambia i grammi se oggi sono diversi`);
    }
    if (act === 'rec-del') {
      const id = b.dataset.id;
      if (recArm !== id) { recArm = id; clearTimeout(recArmTimer); recArmTimer = setTimeout(() => { recArm = null; if (view === 'diet') keepPos(null, () => render()); }, 3000); keepPos(b, () => render()); return; }
      recArm = null; clearTimeout(recArmTimer);
      const r = recOf(id); S.recipes = (S.recipes || []).filter(x => x.id !== id);
      const f = food(); for (const k in (f.rec || {})) if (f.rec[k] === id) delete f.rec[k];
      save(); keepPos(b, () => render(), `[data-act="x-open"][data-m="${r?.m}"]`); return toast('Ricetta eliminata');
    }
    if (act === 'rec-save-open') {
      recSaveOpen = recSaveOpen === b.dataset.m ? null : b.dataset.m;
      keepPos(b, () => render(), `[data-act="x-open"][data-m="${b.dataset.m}"]`);
      if (recSaveOpen) $('#rec-n')?.focus({ preventScroll: true });
      return;
    }
    if (act === 'rec-save' || act === 'rec-upd') {
      const f = food(), mid = b.dataset.m, items = mealExtras(f, mid).map(([x]) => ({ n: x.n, v: x.v.slice(0, 7), g: x.g, u: x.u }));
      if (!items.length) return;
      let r;
      if (act === 'rec-upd') { r = recOf(f.rec?.[mid]); if (!r) return; r.items = items; }
      else {
        const n = ($('#rec-n')?.value || '').trim().slice(0, 40);
        if (!n) { $('#rec-n')?.focus(); return toast('Scrivi il nome della ricetta'); }
        r = (S.recipes || []).find(x => x.m === mid && x.n.toLowerCase() === n.toLowerCase());
        if (r) r.items = items;
        else { r = { id: Date.now().toString(36), n, m: mid, items, c: 1, t: Date.now() }; S.recipes = [r, ...(S.recipes || [])].slice(0, 100); }
      }
      f.rec = { ...(f.rec || {}), [mid]: r.id }; recSaveOpen = null;
      save(); keepPos(b, () => render(), `[data-act="x-open"][data-m="${mid}"]`); buzz(30);
      return toast(act === 'rec-upd' ? `${r.n} aggiornata` : `Ricetta salvata: la ritrovi in ${DIET.meals.find(m => m.id === mid)?.name || 'questo pasto'}`);
    }
    if (act === 'tip-add') {
      const x = findFood(b.dataset.n); if (!x) return;
      const mid = b.dataset.m, g = Number(b.dataset.g) || x.g;
      addExtra(x, mid, g);
      keepPos(b, () => render(), `[data-act="x-open"][data-m="${mid}"]`); buzz(20);
      return toast(`${x.n} aggiunto: ${g} ${x.u}`);
    }
    if (act === 'tip-no') {
      const f = food(), mid = b.dataset.m;
      f.noTip = { ...(f.noTip || {}), [mid]: [...(f.noTip?.[mid] || []), ...b.dataset.n.split('|')] };
      save(); keepPos(b, () => render(), `[data-act="x-open"][data-m="${mid}"]`); return;
    }
    if (act === 'scan') { scanOpen(b.dataset.m); return; }
    if (act === 'meal-open') { openSheet(b.dataset.m); return; }
    if (act === 'meal-close') { closeSheet(); return; }
    if (act === 'x-open') {
      searchMeal = searchMeal === b.dataset.m ? null : b.dataset.m; newFoodOpen = false; pendingBc = null;
      keepPos(b, () => render(), `[data-act="x-open"][data-m="${b.dataset.m}"]`);
      if (searchMeal) { const sp = $('#sp-' + searchMeal); sp?.querySelector('.fsearch')?.focus({ preventScroll: true }); sp?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      return;
    }
    if (act === 'x-add') {
      const x = findFood(b.dataset.n); if (!x) return;
      const mid = b.dataset.m || 'ext';
      addExtra(x, mid); searchMeal = null; newFoodOpen = false;
      render();
      [...document.querySelectorAll('.sheet-body .xi')].pop()?.scrollIntoView({ block: 'center' });
      return toast(`${x.n} aggiunto: ${x.g} ${x.u}`);
    }
    if (act === 'x-del' || act === 'x-g') {
      const f = food(), xs = extras(f), i = Number(b.dataset.i); if (!xs[i]) return;
      const mid = mealOf(xs[i]);
      if (act === 'x-del') xs.splice(i, 1); else xs[i].g = Math.max(0, Math.min(3000, xs[i].g + Number(b.dataset.d)));
      f.extra = xs; if (f.rec?.[mid] && !mealExtras(f, mid).length) delete f.rec[mid]; f.saved = false; save(); keepPos(b, () => render(), act === 'x-del' ? `[data-act="x-open"][data-m="${mid}"]` : null); return;
    }
    if (act === 'x-new') { newFoodOpen = !newFoodOpen; if (!newFoodOpen) pendingBc = null; keepPos(b, () => render()); if (newFoodOpen) $('#nf-n')?.focus({ preventScroll: true }); return; }
    if (act === 'x-create') {
      const v = id => Math.max(0, num($('#nf-' + id)?.value) ?? 0);
      const n = ($('#nf-n')?.value || '').trim();
      if (!n) return toast('Scrivi il nome');
      if (!(v('k') > 0)) return toast('Scrivi almeno le calorie per 100 g');
      if (allFoods().some(x => x.n.toLowerCase() === n.toLowerCase() && !x.mine)) return toast('Esiste già nel catalogo: cercalo');
      const x = cleanFood({ n, v: [v('k'), v('p'), v('c'), v('f'), Math.min(v('sf'), v('f')), v('fib'), Math.min(v('sug'), v('c'))], g: v('g') || 100, u: $('#nf-u')?.value, mine: true, bc: pendingBc });
      pendingBc = null;
      S.customFoods = [x, ...(S.customFoods || []).filter(y => y.n.toLowerCase() !== n.toLowerCase())];
      const mid = b.dataset.m || searchMeal || 'ext';
      newFoodOpen = false; searchMeal = null; addExtra(x, mid); keepPos(b, () => render(), `[data-act="x-open"][data-m="${mid}"]`);
      return toast(`${n} salvato: lo ritrovi nella ricerca con la stellina`);
    }
    if (act === 'x-delc') {
      S.customFoods = (S.customFoods || []).filter(x => x.n !== b.dataset.n);
      S.recentFoods = (S.recentFoods || []).filter(x => x !== b.dataset.n);
      save(); const r = $('#fres-' + b.dataset.m); if (r) r.innerHTML = foodResults($(`.fsearch[data-m="${b.dataset.m}"]`)?.value || '', b.dataset.m); return toast('Alimento eliminato');
    }
    if (act === 'food-save') { logFood(); save(); const y = window.scrollY; render(); window.scrollTo(0, y); buzz(30); return toast(dayTotal(food()).kcal ? 'Giornata salvata' : 'Giornata tolta dallo storico'); }
    if (act === 'food-reset') {
      const y = window.scrollY;
      if (!resetArm) { resetArm = true; clearTimeout(resetTimer); resetTimer = setTimeout(() => { resetArm = false; if (view === 'diet') { const yy = window.scrollY; render(); window.scrollTo(0, yy); } }, 3000); render(); window.scrollTo(0, y); return; }
      resetArm = false; clearTimeout(resetTimer);
      S.food = { d: isoDay(), picks: {}, rec: {}, v2: true, saved: false }; save(); render(); window.scrollTo(0, y); return toast('Giornata azzerata');
    }
    if (act === 'w-add') { addWater(Number(b.dataset.ml)); buzz(20); keepPos(b, () => render()); return; }
    if (act === 'w-custom') {
      const v = Math.round(num($('#w-ml')?.value) ?? 0);
      if (!(v > 0 && v <= 3000)) return toast('Scrivi i millilitri (1–3000)');
      addWater(v); keepPos(b, () => render(), '[data-act="w-custom"]'); return;
    }
    if (act === 'w-undo') {
      const w = water(), x = w.log.pop(); if (!x) return;
      w.ml = Math.max(0, w.ml - x.ml); save(); keepPos(b, () => render(), '[data-act="w-add"][data-ml="250"]'); return toast(`Tolti ${x.ml} ml`);
    }
    if (act === 'w-goal') { S.waterGoal = Math.min(6000, Math.max(1000, waterBase() + Number(b.dataset.d))); save(); keepPos(b, () => render()); return; }
    if (act === 'w-goal-auto') { S.waterGoal = undefined; save(); keepPos(b, () => render(), '[data-act="w-goal"][data-d="250"]'); return; }
    if (act === 'w-test') { waterNotify(true); return toast('Notifica inviata'); }
    if (act === 'phase') { S.phase = b.dataset.p; S.kcalT = undefined; save(); return render(); }
    if (act === 'kcal') { S.kcalT = Math.min(4000, Math.max(1500, kcalTarget() + Number(b.dataset.d))); save(); const y = window.scrollY; render(); window.scrollTo(0, y); return toast(`Obiettivo: ${S.kcalT} kcal`); }
    if (act === 'bw-del') {
      const y = window.scrollY, d = b.dataset.d;
      bwAll = !!b.closest('.more-list');
      clearTimeout(bwArmTimer);
      if (bwArm !== d) { bwArm = d; bwArmTimer = setTimeout(() => { bwArm = null; if (view === 'body') { const yy = window.scrollY; render(); window.scrollTo(0, yy); } }, 3000); }
      else { bwArm = null; S.body = S.body.filter(x => x.d !== d); save(); toast('Pesata eliminata'); }
      render(); return window.scrollTo(0, y);
    }
    if (act === 'safe-home') { S.active = null; S.timer = null; save(); view = 'home'; return render(); }
    if (act === 'backup-later') { S.backupSnooze = Date.now() + 7 * DAY; save(); return render(); }
    if (act === 'export') {
      const name = `palestra-backup-${isoDay()}.json`;
      const blob = new Blob([JSON.stringify({ ...S, lastBackup: Date.now() }, null, 1)], { type: 'application/json' });
      const done = () => { S.lastBackup = Date.now(); S.backupSnooze = 0; save(); render(); };
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Backup palestra' }); done(); return toast('Backup salvato'); }
        catch (err) { if (err?.name === 'AbortError') return; }
      }
      done();
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return toast('Backup esportato');
    }
    if (act === 'reset') {
      if (await ask('Cancellare tutti gli allenamenti, le pesate e le impostazioni? Non si può annullare.', 'Cancella tutto', true)) {
        S = defaults(); save(); unwake(); toast('Dati cancellati'); go('home');
      }
    }
  });
  document.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.wrem) {
      const R = { ...WREM() }, k = t.dataset.wrem;
      if (k === 'on') {
        if (t.checked && 'Notification' in window && Notification.permission !== 'granted') {
          const p = await Notification.requestPermission().catch(() => 'denied');
          if (p !== 'granted') { t.checked = false; toast('Permesso notifiche negato'); const y = window.scrollY; render(); window.scrollTo(0, y); return; }
        }
        R.on = t.checked;
        if (R.on) { const pl = waterPlan(); R.sent = { d: isoDay(), i: pl.slots.reduce((a, x, i) => (x.t != null && x.t <= pl.nowM ? i : a), -1) }; }
      } else R[k] = k === 'sweat' ? t.value : Number(t.value);
      S.waterRem = R; save(); const y = window.scrollY; render(); window.scrollTo(0, y);
      if (k === 'on' && R.on) toast('Promemoria attivi agli orari del piano');
      return;
    }
    if (t.classList.contains('x-gi')) {
      const f = food(), xs = extras(f), i = Number(t.dataset.i), v = num(t.value);
      if (xs[i] && v != null && v >= 0) { xs[i].g = Math.min(3000, Math.round(v)); f.extra = xs; f.saved = false; save(); }
      keepPos(t, () => render()); return;
    }
    if (t.classList.contains('lad-w') && S.active) {
      const sx = S.active.exercises[Number(t.closest('.card[data-e]').dataset.e)];
      const v = num(t.value);
      sx.lw = v == null ? null : r2(v);
      save(); return;
    }
    const row = t.closest('.set[data-e]');
    if (row && S.active) {
      const field = t.classList.contains('in-w') ? 'w' : t.classList.contains('in-r') ? 'r' : 'rir';
      return draft(Number(row.dataset.e), Number(row.dataset.s), field, t.value);
    }
    if (t.id === 'ex-pick') { progressEx = t.value; return render(); }
    if (t.dataset.set) { S.settings[t.dataset.set] = t.checked; save(); if (t.dataset.set === 'wake') t.checked ? wake() : unwake(); return; }
    if (t.id === 'import' && t.files[0]) {
      try {
        const raw = JSON.parse(await t.files[0].text());
        const data = clean(raw);
        if (!data || !Array.isArray(raw.sessions)) throw new Error('formato');
        const lost = raw.sessions.length - data.sessions.length;
        if (await ask(`Importare il backup con ${data.sessions.length} allenamenti${lost > 0 ? ` (${lost} rovinati verranno scartati)` : ''}? I dati attuali verranno sostituiti.`, 'Importa', true)) {
          S = data;
          save(); SUG = {}; toast('Backup importato'); go(S.active ? 'workout' : 'home');
        }
      } catch { toast('File di backup non valido'); }
      t.value = '';
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'rec-n') { e.preventDefault(); document.querySelector('[data-act="rec-save"]')?.click(); return; } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'w-ml') { e.preventDefault(); document.querySelector('[data-act="w-custom"]')?.click(); return; } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.target.classList?.contains('x-gi') || e.target.classList?.contains('fsearch'))) e.target.blur(); });
  document.addEventListener('input', e => {
    if (e.target.classList?.contains('fsearch')) { const m = e.target.dataset.m, r = $('#fres-' + m); if (r) r.innerHTML = foodResults(e.target.value, m); }
  });
  document.addEventListener('submit', e => {
    if (e.target.id !== 'bw-form') return;
    e.preventDefault();
    const v = num($('#bw').value);
    if (v == null || v < 30 || v > 300) return toast('Inserisci un peso valido');
    const d = isoDay();
    S.body = S.body.filter(x => x.d !== d).concat({ d, kg: r2(v) });
    save(); render(); toast('Peso salvato');
  });
  // invio sulla tastiera: passa al campo successivo della serie
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.closest('.set')) return;
    e.preventDefault();
    const ins = [...e.target.closest('.set').querySelectorAll('input')];
    const i = ins.indexOf(e.target);
    if (i < ins.length - 1) ins[i + 1].focus(); else e.target.blur();
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  // aperta da una notifica dell'acqua (?view=water&water=250) o messaggio dal service worker
  function fromNotif(add) { if (add > 0 && add <= 1000) addWater(add); view = 'water'; render(); window.scrollTo(0, 0); }
  {
    const q = new URLSearchParams(location.search);
    if (q.get('view') === 'water') { const add = Number(q.get('water')) || 0; window.history.replaceState(null, '', location.pathname); if (!S.active) { view = 'water'; if (add > 0 && add <= 1000) addWater(add); } else if (add > 0 && add <= 1000) addWater(add); }
  }
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data && typeof e.data.water === 'number') fromNotif(e.data.water); });
  if (S.active) { computeSug(); wake(); }
  render();
  waterTick();
})();
