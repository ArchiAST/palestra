'use strict';
(() => {
  const KEY = 'palestra.v1';
  const VERSION = '1.0.0';
  const P = window.PROGRAM;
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
  const defaults = () => ({ tempo: 3, v: 1, sessions: [], active: null, body: [], timer: null, settings: { sound: true, vibrate: true, wake: true } });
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

  function suggest(ex) {
    const [lo, hi] = ex.reps;
    const tRir = tr(ex);
    const inc = ex.inc || 2.5;
    const h = history(ex.id);
    if (ex.technique === 'ladder') return suggestLadder(ex, h);
    if (!h.length) {
      return { w: null, reps: lo, status: 'new', why: `Prima seduta: scegli un carico con cui fai ${lo}–${hi} ripetizioni lasciandone ${tRir} in canna. Dalla prossima volta i carichi li calcolo io.` };
    }
    const last = h[0];
    const cb = comeback(ex, last);
    if (cb) return { w: cb.w, reps: clamp(cb.reps, lo, hi), status: 'down', why: cb.why, last };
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
    if (!prev || prev.type !== 'work') return { w: sug.w, r: sug.reps, rir };
    let w = prev.w;
    let r = clamp(prev.r, lo, hi);
    if (prev.r >= hi + 2 && (prev.rir ?? rir) >= rir) { w = r2(w + inc); r = hi; }
    else if (prev.r < lo - 1 && (prev.rir ?? rir) <= rir) { w = Math.max(0, r2(w - inc)); r = lo; }
    return { w, r, rir };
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
    if (won.length) { buzz([100, 60, 100, 60, 300]); toast(`🏅 Sfida completata: ${won.map(c => c.name).join(', ')}!`); }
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
      ${nxt ? `<button class="btn primary lad-auto" data-act="lad-auto">▶ Scala guidata · ${ex.unilateral ? 'tutti i blocchi' : 'ciclo ' + nxt.cyc}</button>
        <div class="lad-tempo"><span>Ritmo <b>${fmtN(S.tempo)} s</b> a ripetizione</span>
          <button class="btn small ghost" data-act="tempo" data-d="-0.5" aria-label="Ritmo più veloce">−</button><button class="btn small ghost" data-act="tempo" data-d="0.5" aria-label="Ritmo più lento">+</button></div>
        <p class="small muted lad-or">oppure a mano, un tocco per gradino:</p>` : ''}
      ${nxt
        ? `<button class="btn ghost lad-go" data-act="lad-done">✓ Fatte ${nxt.tr} ripetizioni</button>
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
      el.innerHTML = `<div class="g-top"><span class="g-title"></span><button class="g-exit" data-act="g-stop">✕ Esci</button></div>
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
      $('#t-lad').textContent = auto ? `▶ ${cycShort(sx.sets, lNext.cyc)}` : `✓ Fatte ${lNext.tr}`;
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
      $('#t-digits').textContent = 'Vai!';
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
      const dots = s.dots ? s.pts.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3.5" class="${s.dotCls || 'dot'}"/>`).join('') : '';
      return `<path d="${d}" class="${s.cls}"/>${dots}`;
    }).join('');
    const xl = `<text x="${pl}" y="${H - 6}" class="axis">${esc(new Date(x0).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }))}</text>
      <text x="${W - pr}" y="${H - 6}" text-anchor="end" class="axis">${esc(new Date(x1).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }))}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img">${grid}${lines}${xl}</svg>`;
  }

  /* ---------- viste ---------- */
  function go(v) { view = v; render(); window.scrollTo(0, 0); }
  function render() {
    document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.go === view || (view === 'workout' && b.dataset.go === 'home')));
    const main = $('#main');
    try {
      main.innerHTML = view === 'workout' && S.active ? vWorkout() : view === 'progress' ? vProgress() : view === 'body' ? vBody() : view === 'more' ? vMore() : vHome();
      updateTimer();
    } catch (err) {
      console.error(err);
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
      { id: 'costanza', icon: '🗓️', name: 'Costanza', desc: '12 allenamenti nel mese', n: ses.length, goal: 12 },
      { id: 'record', icon: '🏆', name: 'Record', desc: '10 record personali (massimale stimato o lavoro nella scala)', n: prs, goal: 10 },
      { id: 'carenti', icon: '🎯', name: 'Punti carenti', desc: '180 serie su petto, braccia e gambe', n: Math.round(weak * 10) / 10, goal: 180 },
      { id: 'scala', icon: '🪜', name: 'Scala perfetta', desc: 'Completa 2 volte tutti i gradini di entrambi i cicli', n: perfect, goal: 2 },
      { id: 'bilancia', icon: '⚖️', name: 'Bilancia', desc: 'Pesati almeno 12 volte', n: weigh, goal: 12 }
    ].map(c => ({ ...c, ok: c.n >= c.goal }));
  }
  function challengesCard() {
    const k = monthKey(Date.now());
    const cs = challenges(k);
    const won = cs.filter(c => c.ok).length;
    const d = new Date(), daysLeft = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate();
    const past = [...new Set(S.sessions.map(s => monthKey(s.start)))].filter(m => m < k).sort((a, b) => b - a).slice(0, 3)
      .map(m => { const w = challenges(m).filter(c => c.ok).length; return `<span>${esc(monthName(m))} <b>${w}/5</b>${w === 5 ? ' 🥇' : ''}</span>`; }).join('');
    return `<article class="card chal"><div class="chal-head"><h3>Sfide di ${esc(monthName(k))}</h3><b>${won}/5</b></div>
      <p class="small muted">${daysLeft ? `Mancano ${daysLeft} giorni` : 'Ultimo giorno del mese'} · si aggiornano da sole</p>
      ${cs.map(c => `<div class="chal-row ${c.ok ? 'ok' : ''}"><span class="chal-ic">${c.ok ? '✓' : c.icon}</span>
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
    const days = P.days.map(d => {
      const last = [...S.sessions].reverse().find(s => s.dayId === d.id);
      const next = d.id === nid;
      return `<article class="card day ${next ? 'next' : ''}">
        <div class="day-head"><div>${next ? '<span class="pill">Prossimo</span>' : ''}<h3>${esc(d.name)}</h3><p class="muted">${esc(d.focus || '')}</p></div>
        <button class="btn ${next ? 'primary' : 'ghost'}" data-act="start" data-id="${esc(d.id)}">Inizia</button></div>
        <p class="small muted">${d.exercises.length} esercizi · ${last ? 'ultima volta ' + ago(last.start) : 'mai fatto'}</p>
        <ul class="ex-list">${d.exercises.map(e => `<li>${esc(e.name)}<span>${e.sets}×${e.reps[0]}–${e.reps[1]}</span></li>`).join('')}</ul>
      </article>`;
    }).join('');
    return `<header class="top"><h1>Palestra</h1><p class="muted">${esc(P.name)}</p></header>
      ${active}
      ${S.active ? '' : reentryBanner()}
      ${S.active ? '' : backupCard()}
      <section class="stats">
        <div><b>${week.length}</b><span>allenamenti<br>ultimi 7 giorni</span></div>
        <div><b>${weekSets}</b><span>serie allenanti<br>ultimi 7 giorni</span></div>
        <div><b>${S.sessions.length}</b><span>allenamenti<br>totali</span></div>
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
      <button class="chk" data-act="set" aria-label="${s.done ? 'Annulla serie' : 'Completa serie'}">${s.done ? '✓' : ''}</button>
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
        <div class="sug-top"><span>${sug.status === 'up' ? '▲ Aumenta' : sug.status === 'down' ? '▼ Riduci' : sug.status === 'new' ? '● Nuovo' : '■ Mantieni'}</span>
        ${sug.w != null ? `<b>${kg(sug.w)} kg × ${sug.reps}</b>` : ''}</div>
        <p>${esc(sug.why)}</p>
        ${lastTxt ? `<p class="last">Ultima volta (${ago(sug.last.date)}): ${esc(lastTxt)}</p>` : ''}
        ${sug.stall ? '<p class="last warn-t">Stallo da 3 sedute: valuta scarico o variante.</p>' : ''}
      </div>
      ${ex.notes ? `<p class="notes">${esc(ex.notes)}</p>` : ''}
      ${isLadder ? ladderPanel(ex, sx, ei, sug) + `<details class="lad-help"><summary>Come fare la scala</summary>${ladderGuide(ex, sx, sug)}</details>` : `
      <div class="set head"><span></span><span>kg</span><span>reps</span><span>RIR</span><span></span></div>
      ${rows}
      ${ex.technique === 'drop' ? dropGuide(ex, sx, sug) : ''}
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
        <button class="btn primary" data-act="finish">Termina</button></header>
      ${reentryBanner()}
      <p class="hint small muted">Lascia i campi vuoti e tocca ✓ per usare i valori proposti. RIR = ripetizioni che avresti ancora potuto fare.</p>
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
    return `<header class="top"><h1>Progressi</h1></header>
      <article class="card"><h3>Serie per muscolo · ultimi 7 giorni</h3>
        <p class="small muted">Fascia evidenziata: ${lo}–${hi} serie allenanti a settimana, l’intervallo con più evidenze per l’ipertrofia.</p>${vol}</article>
      <article class="card"><h3>Andamento esercizio</h3>
        <select id="ex-pick" class="select">${opts}</select>
        ${chart([{ pts: chrono.map(x => [x.date, r2(x.best)]), cls: 'line', dots: true }])}
        <p class="small muted">${ex.technique === 'ladder' ? 'Lavoro totale della scala (kg × ripetizioni di tutti i gradini). Sale se completi più gradini o usi più peso.' : 'Massimale stimato (kg) dalla serie migliore di ogni seduta, corretto con il RIR. Sale se progredisci, anche cambiando peso o ripetizioni.'}</p>
        ${rows ? `<ul class="hist">${rows}</ul>` : '<p class="muted">Ancora nessuna seduta registrata per questo esercizio.</p>'}
      </article>`;
  }

  function vBody() {
    const b = [...S.body].sort((a, c) => a.d.localeCompare(c.d));
    const avg = (from, to) => {
      const xs = b.filter(x => x.d > isoDay(Date.now() - from * DAY) && x.d <= isoDay(Date.now() - to * DAY)).map(x => x.kg);
      return xs.length ? xs.reduce((a, c) => a + c, 0) / xs.length : null;
    };
    const a1 = avg(7, 0), a0 = avg(14, 7);
    let verdict = '<p class="small muted">Pesati ogni mattina a digiuno, dopo il bagno. Confronto le medie settimanali, non il singolo giorno.</p>';
    if (a1 != null && a0 != null) {
      const pct = (a1 - a0) / a0 * 100;
      const msg = pct < 0.1 ? ['low', 'Peso fermo o in calo: per crescere aggiungi circa 150–250 kcal al giorno.']
        : pct <= 0.6 ? ['ok', 'Ritmo giusto per una massa pulita (circa 0,25–0,5% del peso a settimana).']
          : ['high', 'Stai salendo troppo in fretta: rischi di accumulare più grasso. Togli circa 150–200 kcal.'];
      verdict = `<div class="verdict ${msg[0]}"><b>${pct >= 0 ? '+' : ''}${pct.toFixed(2).replace('.', ',')}% / settimana</b>
        <span>media 7 gg ${kg(r2(a1))} kg · settimana prima ${kg(r2(a0))} kg</span><p>${msg[1]}</p></div>`;
    }
    const ma = b.map((x, i) => {
      const win = b.filter(y => y.d <= x.d && y.d > isoDay(new Date(x.d).getTime() - 7 * DAY));
      return [new Date(x.d).getTime(), r2(win.reduce((a, c) => a + c.kg, 0) / win.length)];
    });
    const todayVal = b.find(x => x.d === isoDay());
    return `<header class="top"><h1>Peso corporeo</h1></header>
      <article class="card"><form id="bw-form" class="bw">
        <input id="bw" inputmode="decimal" placeholder="${todayVal ? kg(todayVal.kg) : 'kg di oggi'}" aria-label="Peso di oggi in kg">
        <button class="btn primary">${todayVal ? 'Aggiorna' : 'Salva'}</button></form>${verdict}</article>
      <article class="card"><h3>Andamento</h3>
        ${chart([{ pts: b.map(x => [new Date(x.d).getTime(), x.kg]), cls: 'line faint', dots: true, dotCls: 'dot muted-dot' }, { pts: ma, cls: 'line' }])}
        <p class="small muted">Punti: pesate giornaliere. Linea piena: media degli ultimi 7 giorni.</p>
        <ul class="hist">${[...b].reverse().slice(0, 20).map(x => `<li><span>${fmtDate(new Date(x.d))}</span><b>${kg(x.kg)} kg</b><button class="x" data-act="bw-del" data-d="${x.d}" aria-label="Elimina">×</button></li>`).join('')}</ul>
      </article>`;
  }

  function vMore() {
    const t = (k, label, sub) => `<label class="toggle"><span><b>${label}</b><small>${sub}</small></span><input type="checkbox" data-set="${k}" ${S.settings[k] ? 'checked' : ''}><i></i></label>`;
    return `<header class="top"><h1>Altro</h1></header>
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

  const SCIENCE = `
  <details open><summary>Come calcolo il peso consigliato</summary>
    <p><b>Doppia progressione con RIR.</b> Ogni esercizio ha un range di ripetizioni, per esempio 8–12. Resti sullo stesso peso e aggiungi ripetizioni; quando <i>tutte</i> le serie arrivano al massimo del range, il peso sale dell’incremento minimo dell’attrezzo. Se la prima serie esce sotto il minimo, il peso scende.</p>
    <p>Il <b>RIR</b> (ripetizioni in riserva) serve a capire se la serie era davvero impegnativa: se ne lasci troppe in canna l’app non scala il peso, ti chiede di spingere di più. Durante la seduta, se una serie va molto oltre o molto sotto il range, la serie dopo viene corretta.</p>
    <p>Il grafico usa il massimale stimato (formula di Epley corretta con il RIR): così vedi i progressi anche quando cambi peso e ripetizioni.</p></details>
  <details><summary>Volume: quante serie</summary>
    <p>Più serie settimanali per muscolo portano più crescita, con rendimenti decrescenti. Un buon intervallo è <b>10–20 serie allenanti a settimana</b> per muscolo. Contano solo le serie vicine al cedimento, non il riscaldamento.</p></details>
  <details><summary>Frequenza</summary>
    <p>A parità di volume la frequenza conta poco; allenare un muscolo <b>2 volte a settimana</b> serve soprattutto a distribuire le serie e mantenerle di qualità.</p></details>
  <details><summary>Vicinanza al cedimento</summary>
    <p>Più la serie si avvicina al cedimento, più stimolo ipertrofico. Lavora a <b>0–3 RIR</b>: 1–2 sui multiarticolari pesanti (più sicuri e meno faticosi), 0–1 sugli isolamenti.</p></details>
  <details><summary>Ripetizioni e recuperi</summary>
    <p>Da circa 6 a 30 ripetizioni la crescita è simile se arrivi vicino al cedimento; 6–15 è il range più pratico.</p>
    <p><b>Recuperi lunghi: 2 minuti sugli isolamenti, 3 minuti sui multiarticolari.</b> Nello studio su atleti allenati, 3 minuti tra le serie hanno dato più massa e più forza di 1 minuto. Le meta-analisi confermano un piccolo vantaggio sopra i 60 secondi e indicano che recuperi di 3 minuti o più possono fare un po’ meglio di quelli molto brevi. Il motivo principale: recuperando di più fai più ripetizioni con lo stesso peso, quindi più lavoro utile in ogni serie. Con il recupero breve si cresce comunque, ma non c’è motivo di accorciarlo se il tempo non manca.</p></details>
  <details><summary>La scala ascendente</summary>
    <p>Stesso peso, gradini da <b>3, 4, 5, 6 e 7 ripetizioni</b> con <b>15 secondi</b> di pausa, per <b>2 cicli</b> separati da un recupero pieno. Fa parte della famiglia delle serie a grappolo e del rest-pause: accumuli molte ripetizioni vicine al cedimento in poco tempo.</p>
    <p>Non esistono studi sulla scala in sé. I metodi più simili (serie a grappolo, rest-pause) danno una crescita <b>simile</b> alle serie classiche, con un possibile piccolo vantaggio in alcuni studi. Per questo la scheda la usa dove rende di più: su esercizi di isolamento (curl e alzate laterali), dove i pesi sono leggeri e la tecnica non peggiora con la fatica.</p>
    <p><b>Il punto chiave è il peso</b>: uno con cui faresti 12–15 ripetizioni in una serie normale. Troppo leggero e i primi gradini non servono a niente. Le ultime mini-serie del secondo ciclo devono essere durissime. Se completi tutti i gradini di entrambi i cicli, la volta dopo il peso sale; se un gradino non riesce, il ciclo si chiude lì. Ai fini del volume, un ciclo vale circa 2 serie normali.</p></details>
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
  <details><summary>Alimentazione per la massa</summary>
    <p>Surplus calorico moderato: obiettivo <b>+0,25–0,5% del peso corporeo a settimana</b>. Proteine <b>1,6–2,2 g per kg</b> al giorno. La sezione Peso ti dice se sei nel ritmo giusto.</p></details>
  <details><summary>Scarico</summary>
    <p>Se un esercizio non migliora da 3 sedute l’app lo segnala. Una settimana di scarico (metà serie, RIR 3–4) ogni 6–10 settimane o in caso di stallo diffuso è una prassi diffusa tra gli esperti, con evidenze ancora limitate.</p></details>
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
  </ul></details>`;

  /* ---------- eventi ---------- */
  document.addEventListener('click', async e => {
    const nav = e.target.closest('.nav button');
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
      return toast('Le serie completate non si rimuovono: tocca ✓ per annullarle');
    }
    if (act === 't-minus') return adjustTimer(-15);
    if (act === 't-plus') return adjustTimer(15);
    if (act === 't-skip') { if (S.timer?.mode === 'sw') return stopStopwatch(); S.timer = null; save(); return updateTimer(); }
    if (act === 'sw') {
      if (S.timer?.mode === 'sw') return stopStopwatch();
      return startStopwatch(`Scala · ${EX[S.active.exercises[ei].exId].name}`);
    }
    if (act === 'bw-del') { S.body = S.body.filter(x => x.d !== b.dataset.d); save(); return render(); }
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
  if (S.active) { computeSug(); wake(); }
  render();
})();
