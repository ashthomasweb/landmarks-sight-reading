/* Landmarks: grand-staff note → keyboard placement trainer */
(() => {
  'use strict';
  const VF = Vex.Flow;
  const $ = (id) => document.getElementById(id);
  const DEBUG = /[?&]debug/.test(location.search);
  const APP_VERSION = '2.1';
  document.querySelectorAll('.ver').forEach((el) => (el.textContent = 'v' + APP_VERSION));

  // ---------- music helpers ----------
  const LETTERS = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
  const isWhite = (m) => [0, 2, 4, 5, 7, 9, 11].includes(((m % 12) + 12) % 12);
  const nameOf = (m) => LETTERS[m % 12].toUpperCase() + (Math.floor(m / 12) - 1);
  const vfKey = (m) => LETTERS[m % 12] + '/' + (Math.floor(m / 12) - 1);
  const LOW = 36, HIGH = 84; // C2..C6
  const WHITES = []; for (let m = LOW; m <= HIGH; m++) if (isWhite(m)) WHITES.push(m);
  const wIndex = (m) => WHITES.indexOf(m);
  const wStep = (m, k) => WHITES[wIndex(m) + k];
  const RH_MIN = 53, LH_MAX = 67; // "Either" span: Bass F (F3) .. Treble G (G4)

  const LANDMARKS = {
    36: 'Low C, 2 ledger lines below the bass staff',
    43: 'Bass G, bottom line of the bass staff',
    48: 'Bass C, 2nd space of the bass staff',
    53: 'Bass F, the line between the F-clef dots',
    60: 'Middle C',
    67: 'Treble G, the line the G-clef curls around',
    72: 'Treble C, 3rd space of the treble staff',
    77: 'Top F, top line of the treble staff',
    84: 'High C, 2 ledger lines above the treble staff',
  };
  const LM = Object.keys(LANDMARKS).map(Number);
  const lmShort = (m) => LANDMARKS[m].split(',')[0];

  const around = (set, d) => {
    const out = new Set(set);
    for (const m of set) for (let k = -d; k <= d; k++) { const n = wStep(m, k); if (n !== undefined) out.add(n); }
    return [...out].sort((a, b) => a - b);
  };
  const PRESETS = [
    { id: 'anchors', label: 'Anchors', notes: [53, 60, 67] },
    { id: 'cs', label: '+ the Cs', notes: [48, 53, 60, 67, 72] },
    { id: 'guides', label: 'Outer guides', notes: LM },
    { id: 'steps', label: 'Landmark ±1', notes: around(LM, 1) },
    { id: 'skips', label: 'Landmark ±2', notes: around(LM, 2) },
    { id: 'all', label: 'Everything', notes: WHITES.slice() },
  ];

  function nearestLandmarks(m) {
    let best = Infinity, out = [];
    for (const l of LM) {
      const d = Math.abs(wIndex(m) - wIndex(l));
      if (d < best) { best = d; out = [l]; } else if (d === best) out.push(l);
    }
    return out;
  }
  function describe(m) {
    if (LANDMARKS[m]) return LANDMARKS[m];
    const l = nearestLandmarks(m)[0], d = wIndex(m) - wIndex(l), n = Math.abs(d);
    return `${n === 1 ? 'a step' : n === 2 ? 'a skip (3rd)' : n + ' steps'} ${d > 0 ? 'above' : 'below'} ${lmShort(l)}`;
  }
  const IV = ['', '2nd', '3rd', '4th', '5th', '6th', '7th', 'octave'];
  const HAND = { R: { short: 'RH', long: 'Right hand', color: '#c2571f' }, L: { short: 'LH', long: 'Left hand', color: '#2a6f9b' } };

  // ---------- storage ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('landmarks.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('landmarks.' + k, JSON.stringify(v)); } catch {} },
  };
  const S = Object.assign(
    { input: 'mic', notes: 'single', levels: null, catSort: 'pitch', showLM: true, midC: true, sens: 'mid', hands: 'off', fingers: false, weakN: '6' },
    store.get('settings', {})
  );
  let stats = store.get('stats', {}); // card id -> {n, miss, ema, last}
  let sets = store.get('sets', []);   // [{id, name, notes, auto?, made?, weak?}]
  let fstats = store.get('fstats', {}); // card id + '/' + fingers (e.g. "53@b#R/4", "60+64@t#R/1-3") -> {n, miss, ema, last}
  const saveS = () => store.set('settings', S);
  const saveStats = () => store.set('stats', stats);
  const saveSets = () => store.set('sets', sets);
  const saveF = () => store.set('fstats', fstats);
  // Older versions stored a single selected set in S.level
  if (!Array.isArray(S.levels) || !S.levels.length) { S.levels = [S.level || 'anchors']; delete S.level; saveS(); }

  // ---------- cards ----------
  function resolveSet(id) {
    if (id.startsWith('set:')) { const st = sets.find((x) => 'set:' + x.id === id); return st ? { label: st.name, notes: st.notes } : null; }
    const p = PRESETS.find((l) => l.id === id);
    return p ? { label: p.label, notes: p.notes } : null;
  }
  // Every selected set's notes, merged (a note in two sets is just one card).
  function source() {
    let parts = S.levels.map(resolveSet).filter(Boolean);
    if (parts.length !== S.levels.length) { S.levels = S.levels.filter(resolveSet); if (!S.levels.length) S.levels = ['anchors']; saveS(); parts = S.levels.map(resolveSet); }
    const notes = [...new Set(parts.flatMap((p) => p.notes))].sort((a, b) => a - b);
    const label = parts.length <= 2 ? parts.map((p) => p.label).join(' + ') : `${parts.length} sets (${notes.length} notes)`;
    return { label, notes };
  }
  const selectOnly = (id) => { S.levels = [id]; saveS(); };
  // Fingerings need a hand, so the two settings are kept consistent in the UI (see the Hands and
  // Fingerings handlers): Hands Off always means no hands and no fingerings.
  if (S.hands === 'off' && S.fingers) { S.fingers = false; saveS(); }
  const handMode = () => S.hands;
  function handsFor(keys, clef) {
    const lo = keys[0], hi = keys[keys.length - 1], natural = clef === 'treble' ? 'R' : 'L';
    const canR = lo >= RH_MIN, canL = hi <= LH_MAX;
    switch (handMode()) {
      case 'staff': return [natural];
      case 'either': { const h = []; if (canR) h.push('R'); if (canL) h.push('L'); return h.length ? h : [natural]; }
      case 'R': return canR || clef === 'treble' ? ['R'] : [];
      case 'L': return canL || clef === 'bass' ? ['L'] : [];
      default: return [null];
    }
  }
  function buildItems() {
    const src = source(), base = [];
    if (S.notes !== 'dyad') for (const m of src.notes) {
      if (m === 60) { base.push({ keys: [60], clef: 'treble' }); if (S.midC) base.push({ keys: [60], clef: 'bass' }); }
      else base.push({ keys: [m], clef: m > 60 ? 'treble' : 'bass' });
    }
    if (S.notes !== 'single') {
      const maxIv = S.input === 'mic' ? 6 : 7;
      for (const a of src.notes) for (let iv = 1; iv <= maxIv; iv++) {
        const b = wStep(a, iv);
        if (b === undefined) continue;
        if (a >= 60) base.push({ keys: [a, b], clef: 'treble', iv });
        else if (b <= 60) base.push({ keys: [a, b], clef: 'bass', iv });
      }
    }
    const out = [];
    for (const b of base) for (const hand of handsFor(b.keys, b.clef)) {
      const pos = b.keys.join('+') + '@' + b.clef[0];
      out.push(Object.assign({}, b, { hand, pos, id: pos + (hand ? '#' + hand : '') }));
    }
    return out;
  }
  let items = [];
  const recentPos = [];

  // 0 for a fluent card, up to 3 for a slow, often-missed one; 1 if never played.
  const weakness = (s) => (!s || s.ema == null ? 1
    : Math.min(1.5, Math.max(0, (s.ema - 1.2) / 1.5)) + 1.5 * (s.miss / Math.max(1, s.n)));
  function weightedPick(list, w) {
    let tot = 0; const cum = list.map((x) => (tot += w(x)));
    const r = Math.random() * tot;
    return list[cum.findIndex((c) => c >= r)] || list[list.length - 1];
  }
  // Even coverage first, weak spots second. Within a session, no card gets more than about one rep
  // ahead of the least-practiced card. Among the cards allowed next, slow or missed ones are likelier,
  // and so are cards with fewer all-time reps than the set's average, so lifetime counts even out too.
  // The last staff position (last 2 in bigger sets) is never repeated straight away.
  function pick() {
    const distinct = new Set(items.map((i) => i.pos)).size;
    const hold = distinct <= 1 ? 0 : distinct <= 8 ? 1 : 2;
    const blocked = new Set(recentPos.slice(recentPos.length - hold));
    let list = items.filter((it) => !blocked.has(it.pos));
    if (!list.length) list = items;
    const sc = (it) => session.count[it.id] || 0;
    const minC = Math.min(...list.map(sc));
    list = list.filter((it) => sc(it) <= minC + 1);
    const life = (it) => (stats[it.id] ? stats[it.id].n : 0);
    const mean = items.reduce((t, it) => t + life(it), 0) / items.length;
    const it = weightedPick(list, (x) => (1 + weakness(stats[x.id])) * (1 + Math.min(1, Math.max(0, (mean - life(x)) / (mean + 1)))));
    session.count[it.id] = sc(it) + 1;
    recentPos.push(it.pos); if (recentPos.length > 4) recentPos.shift();
    return it;
  }
  const mastered = (it) => { const s = stats[it.id]; return s && s.n >= 3 && s.ema < 1.5 && s.miss / s.n < 0.2; };

  // Comfortable finger pairs for a dyad, right hand, [lower, upper]; the left hand mirrors them.
  const DYAD_FINGERS = {
    1: [[1, 2], [2, 3], [3, 4], [4, 5], [1, 3]],
    2: [[1, 3], [2, 4], [3, 5], [1, 2]],
    3: [[1, 4], [2, 5], [1, 3]],
    4: [[1, 5], [1, 4], [2, 5]],
    5: [[1, 5], [1, 4], [2, 5]],
    6: [[1, 5], [1, 4]],
    7: [[1, 5], [1, 4]],
  };
  const fKey = (it, f) => it.id + '/' + f.join('-');
  function fingerOptions(it) {
    if (it.keys.length === 1) return [[1], [2], [3], [4], [5]];
    return DYAD_FINGERS[it.iv].map(([a, b]) => (it.hand === 'R' ? [a, b] : [b, a])); // aligned with keys, low → high
  }
  // Same rule for fingerings, counted all-time per card: no fingering gets more than about one rep ahead
  // of the least-practiced one on that card. Within that, slow or missed fingerings come up more often.
  function fingersFor(it) {
    if (!S.fingers || !it.hand) return null;
    const opts = fingerOptions(it);
    const n = (f) => (fstats[fKey(it, f)] ? fstats[fKey(it, f)].n : 0);
    const minN = Math.min(...opts.map(n));
    return weightedPick(opts.filter((f) => n(f) <= minN + 1), (f) => 1 + weakness(fstats[fKey(it, f)]));
  }

  // ---------- session ----------
  const session = { n: 0, ok: 0, times: [], count: {} };
  function bump(table, key, t, ok) {
    const s = table[key] || { n: 0, miss: 0, ema: null, last: 0 };
    s.ema = s.ema == null ? t : 0.65 * s.ema + 0.35 * t;
    s.n++; if (!ok) s.miss++; s.last = Date.now();
    table[key] = s;
  }
  function record(it, secs, ok) {
    session.n++; if (ok) { session.ok++; session.times.push(secs); }
    if (secs > 20) return; // probably stepped away: don't let it skew the map
    const t = ok ? secs : Math.max(secs, 4);
    bump(stats, it.id, t, ok); saveStats();
    if (it.fingers) { bump(fstats, fKey(it, it.fingers), t, ok); saveF(); }
  }

  // ---------- staff ----------
  const SW = 224, SH = 262;
  // One fixed drawing area in every mode, so the staff never changes size. It leaves just enough
  // room for fingerings on the most extreme cards (RH above a C6 dyad, LH below C2).
  const STAFF_BOX = [3, 251];
  const staffBox = () => STAFF_BOX;
  const VX = 8, VW = 180; // horizontal crop: brace to right barline
  function drawStaff(it, color) {
    const el = $('staff'); el.innerHTML = '';
    const r = new VF.Renderer(el, VF.Renderer.Backends.SVG);
    r.resize(SW, SH);
    const ctx = r.getContext();
    const x = 24, w = 158;
    const treble = new VF.Stave(x, 18, w).addClef('treble');
    const bass = new VF.Stave(x, 118, w).addClef('bass');
    treble.setContext(ctx).draw(); bass.setContext(ctx).draw();
    new VF.StaveConnector(treble, bass).setType('brace').setContext(ctx).draw();
    new VF.StaveConnector(treble, bass).setType('singleLeft').setContext(ctx).draw();
    new VF.StaveConnector(treble, bass).setType('singleRight').setContext(ctx).draw();
    const svg = el.querySelector('svg');
    if (it) {
      const note = new VF.StaveNote({ clef: it.clef, keys: it.keys.map(vfKey), duration: 'w', align_center: true });
      if (color) note.setStyle({ fillStyle: color, strokeStyle: color });
      VF.Formatter.FormatAndDraw(ctx, it.clef === 'treble' ? treble : bass, [note]);
      if (it.fingers) drawFingers(svg, note, it);
    }
    const [y0, y1] = staffBox();
    svg.setAttribute('viewBox', `${VX} ${y0} ${VW} ${y1 - y0}`);
    svg.removeAttribute('width'); svg.removeAttribute('height');
    svg.style.aspectRatio = `${VW} / ${y1 - y0}`;
    svg.style.setProperty('--ar', ((y1 - y0) / VW).toFixed(4));
  }
  // Piano convention: RH fingering stacked above the notes, LH below; the top number belongs to the top note.
  function drawFingers(svg, note, it) {
    const bb = note.getBoundingBox();
    const cx = bb.getX() + bb.getW() / 2;
    const ys = note.getYs(), top = Math.min(...ys), bottom = Math.max(...ys);
    const col = HAND[it.hand].color;
    const lines = it.hand === 'R'
      ? it.fingers.map((f, i) => ({ f, y: top - 8 - 12 * i }))                                     // low note's finger nearest
      : it.fingers.slice().reverse().map((f, i) => ({ f, y: bottom + 17 + 12 * i }));              // high note's finger nearest
    for (const { f, y } of lines) {
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('x', cx); t.setAttribute('y', y); t.setAttribute('text-anchor', 'middle');
      t.setAttribute('font-family', '-apple-system, Helvetica, Arial, sans-serif');
      t.setAttribute('font-size', '13'); t.setAttribute('font-weight', '700'); t.setAttribute('fill', col);
      t.textContent = f; svg.appendChild(t);
    }
  }
  function setHand(it) {
    const el = $('hand');
    if (it && it.hand) { el.className = 'hand ' + it.hand; el.textContent = HAND[it.hand].long; }
    else { el.className = 'hand'; el.textContent = ''; }
  }

  // ---------- keyboard ----------
  function keyboardSVG(opts) {
    const { target = [], wrong = [], heat = null, landmarks = false } = opts;
    const n = WHITES.length, kw = 10, kh = 40, bw = 6.4, bh = 25;
    let s = `<svg viewBox="0 0 ${n * kw} ${kh + 1}" xmlns="http://www.w3.org/2000/svg">`;
    const fillFor = (m, base) => target.includes(m) ? 'var(--ok)' : wrong.includes(m) ? 'var(--bad)' : heat && heat[m] ? heat[m] : base;
    WHITES.forEach((m, i) => {
      s += `<rect x="${i * kw + 0.3}" y="0.5" width="${kw - 0.6}" height="${kh}" rx="1.4" fill="${fillFor(m, '#e9e3d6')}" />`;
      if (landmarks && LANDMARKS[m] && !target.includes(m)) s += `<circle cx="${i * kw + kw / 2}" cy="${kh - 6}" r="1.6" fill="${m === 60 ? '#e3a83b' : '#8a8273'}"/>`;
    });
    for (let m = LOW; m <= HIGH; m++) {
      if (isWhite(m)) continue;
      const i = wIndex(m - 1);
      s += `<rect x="${(i + 1) * kw - bw / 2}" y="0.5" width="${bw}" height="${bh}" rx="1" fill="${fillFor(m, '#26241f')}" />`;
    }
    return s + '</svg>';
  }
  function drawKbd(o = {}) { $('kbd').innerHTML = keyboardSVG(Object.assign({ landmarks: S.showLM }, o)); }

  // ---------- flow ----------
  // phase: idle (start screen) | ready (Start session) | countdown | await | fix | done | reveal
  let cur = null, shownAt = 0, phase = 'idle', missed = false, timer = null;
  const inSession = () => ['countdown', 'await', 'fix', 'done', 'reveal'].includes(phase);
  const clearTimer = () => { clearTimeout(timer); clearInterval(timer); timer = null; };

  function setStatus(big, small, cls) {
    const b = $('big'); b.textContent = big || ' '; b.className = 'big ' + (cls || '');
    $('small').textContent = small || ' ';
  }
  function modeLabel() {
    const src = source();
    const notes = S.notes === 'single' ? '' : S.notes === 'dyad' ? ' · dyads' : ' · mix';
    const hm = handMode();
    const hands = hm === 'off' ? '' : hm === 'staff' ? ' · hands by staff' : hm === 'either' ? ' · either hand' : ' · ' + HAND[hm].short + ' only';
    return src.label + notes + hands + (S.fingers ? ' · fingers' : '');
  }
  function updateChrome() {
    $('mastery').textContent = items.length ? `${items.filter(mastered).length}/${items.length} fluent` : '';
    const t = session.times.slice().sort((a, b) => a - b);
    const med = t.length ? ' · ' + t[t.length >> 1].toFixed(1) + ' s median' : '';
    $('session').textContent = (session.n ? `${session.ok}/${session.n}${med} · ` : '') + modeLabel();
    const tap = S.input === 'tap', live = inSession();
    $('listenRow').style.display = tap ? 'none' : 'flex';
    $('skip').style.display = live && phase !== 'countdown' ? '' : 'none';
    $('endSession').style.display = live ? '' : 'none';
    $('tapReveal').style.display = tap && phase === 'await' ? 'flex' : 'none';
    $('tapGrade').style.display = tap && phase === 'reveal' ? 'flex' : 'none';
  }

  function showReady(msg) {
    clearTimer();
    phase = 'ready'; cur = null;
    $('card').className = 'card';
    drawStaff(null); setHand(null); drawKbd();
    $('count').style.display = 'none';
    $('startSession').style.display = '';
    $('overlaySub').textContent = msg || 'Timing starts when the first note appears.';
    $('startSession').disabled = !items.length;
    $('overlay').classList.add('show');
    updateChrome();
  }
  async function startSession() {
    if (!items.length) return;
    if (S.input === 'mic' && !micHealthy()) {
      $('overlaySub').textContent = 'Connecting the mic…';
      try { await startMic(); }
      catch (e) {
        $('overlaySub').textContent = (e && e.name === 'NotAllowedError')
          ? 'Microphone access is blocked. Allow it in Settings, then tap Start again.' : 'Could not start the mic: ' + (e.message || e);
        return;
      }
    }
    session.n = 0; session.ok = 0; session.times = []; session.count = {};
    recentPos.length = 0;
    phase = 'countdown';
    setStatus('', S.input === 'mic' ? 'Get your hands ready. The mic is on.' : 'Get your hands ready.');
    $('startSession').style.display = 'none';
    $('overlaySub').textContent = 'Hands on your lap or on the fallboard. Eyes on the staff.';
    const c = $('count'); c.style.display = ''; let n = 5; c.textContent = n;
    updateChrome();
    timer = setInterval(() => {
      n--;
      if (n > 0) { c.textContent = n; return; }
      clearTimer();
      $('overlay').classList.remove('show');
      next();
    }, 1000);
  }
  function endSession(msg) {
    if (!inSession()) return;
    const t = session.times.slice().sort((a, b) => a - b);
    const summary = session.n
      ? [`${session.ok}/${session.n} correct`, (t.length ? `${t[t.length >> 1].toFixed(1)} s median · ` : '') + 'session ended']
      : ['', 'Session ended'];
    showReady(msg);
    setStatus(summary[0], summary[1]);
  }
  function next() {
    if (!items.length) return endSession();
    cur = Object.assign({}, pick());
    cur.fingers = fingersFor(cur);
    missed = false; phase = 'await';
    $('card').className = 'card';
    drawStaff(cur); setHand(cur); drawKbd();
    setStatus('', S.input === 'mic' ? 'Listening…' : S.input === 'midi' ? 'Play it on your keyboard' : 'Find it and play it, then check');
    shownAt = performance.now();
    updateChrome();
  }
  function answerText(it) {
    const h = it.hand ? HAND[it.hand].short + (it.fingers ? ' ' + it.fingers.join('-') : '') + ' · ' : '';
    if (it.keys.length === 1) return `${h}${nameOf(it.keys[0])} · ${describe(it.keys[0])}`;
    return `${h}${it.keys.map(nameOf).join(' + ')} · a ${IV[it.iv]} up from ${describe(it.keys[0])}`;
  }
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  // played: sorted midi array; tOnset: performance.now() of the attack
  function judge(played, tOnset) {
    if (!cur || (phase !== 'await' && phase !== 'fix')) return;
    if (!played.length) { if (phase === 'await') setStatus('', "Didn't catch that. Try again"); return; }
    const secs = Math.max(0, (tOnset - shownAt) / 1000);
    if (same(played, cur.keys)) {
      if (phase === 'await') record(cur, secs, true);
      phase = 'done';
      $('card').className = 'card ok';
      drawStaff(cur, '#2f8f5b'); drawKbd({ target: cur.keys });
      setStatus(missed ? 'Got it' : `${secs.toFixed(1)} s`, answerText(cur), 'ok');
      updateChrome();
      timer = setTimeout(next, missed ? 1400 : 900);
    } else {
      if (phase === 'await') { record(cur, secs, false); missed = true; }
      phase = 'fix';
      $('card').className = 'card bad';
      drawKbd({ target: cur.keys, wrong: played.filter((m) => !cur.keys.includes(m)) });
      setStatus(`Heard ${played.map(nameOf).join(' + ')}`, `It's ${answerText(cur)}. Play it to continue.`, 'bad');
      updateChrome();
    }
  }

  // ---------- mic input ----------
  const SENS = { low: 9, mid: 6, high: 3.5 };
  let ac = null, analyser = null, buf = null, micStream = null, noise = 0.002, refractoryUntil = 0;
  let lastSignal = 0, looping = false, micSilent = false;
  // Always called from a tap. iOS cuts a web app's mic when it goes to the background or the phone locks,
  // and the restored page keeps a dead stream (pure zeros) or a stuck AudioContext. So this builds a fresh
  // context and a fresh stream every time. The context is created before the first await so iOS lets it run.
  async function startMic() {
    const old = { ac, micStream };
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const resumed = ac.resume();
    try { if (old.micStream) old.micStream.getTracks().forEach((t) => t.stop()); } catch {}
    try { if (old.ac) old.ac.close(); } catch {}
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
    await resumed;
    const src = ac.createMediaStreamSource(micStream);
    analyser = ac.createAnalyser();
    analyser.fftSize = 8192; analyser.smoothingTimeConstant = 0;
    src.connect(analyser);
    buf = new Float32Array(analyser.fftSize);
    noise = 0.002; lastSignal = performance.now(); setMicSilent(false);
    if (!looping) { looping = true; requestAnimationFrame(loop); }
    keepAwake();
  }
  function micHealthy() {
    const t = micStream && micStream.getAudioTracks()[0];
    return !!(t && t.readyState === 'live' && !t.muted && ac && ac.state === 'running' && performance.now() - lastSignal < 1500);
  }
  function setMicSilent(v) {
    if (v === micSilent) return;
    micSilent = v;
    $('reconnect').style.display = v ? '' : 'none';
    $('listenRow').classList.toggle('silent', v);
    if (v && inSession()) setStatus('No sound from the mic', 'Tap Reconnect mic to turn it back on.', 'bad');
  }
  async function reconnectMic() {
    try { await startMic(); if (inSession() && phase === 'await') setStatus('', 'Listening…'); }
    catch (e) { setStatus('Mic unavailable', (e && e.name === 'NotAllowedError') ? 'Allow microphone access in Settings, then try again.' : (e.message || String(e)), 'bad'); }
  }
  const rms = (a, s, e) => { let t = 0; for (let i = s; i < e; i++) t += a[i] * a[i]; return Math.sqrt(t / (e - s)); };
  function loop() {
    requestAnimationFrame(loop);
    if (!analyser) return;
    analyser.getFloatTimeDomainData(buf);
    const N = buf.length;
    const now = rms(buf, N - 1024, N), before = rms(buf, N - 4096, N - 3072);
    $('meter').style.width = Math.min(100, Math.sqrt(now) * 260) + '%';
    const t = performance.now();
    // A live mic is never perfectly silent. Exact zeros mean iOS has cut the stream.
    let peak = 0; for (let i = N - 1024; i < N; i++) { const v = buf[i] < 0 ? -buf[i] : buf[i]; if (v > peak) peak = v; }
    if (peak > 1e-7) lastSignal = t;
    setMicSilent(S.input === 'mic' && phase !== 'idle' && t - lastSignal > 2000);
    const thr = Math.max(0.004, noise * SENS[S.sens]);
    if (t > refractoryUntil && now > thr && now > before * 2.2) {
      refractoryUntil = t + 380;
      onset(t);
    } else if (t > refractoryUntil && now < noise * 3 + 0.002) {
      noise = noise * 0.97 + now * 0.03;
    }
  }
  function analyzeNow(n) {
    const frame = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(frame);
    const r = PianoDetector.detect(frame, ac.sampleRate, n);
    if (DEBUG) console.log('detect', n, r.map(nameOf).join('+'), 'sr', ac.sampleRate);
    return r;
  }
  function onset(t) {
    if (!cur || (phase !== 'await' && phase !== 'fix')) return;
    const want = cur.keys.length, target = cur.keys, card = cur;
    setTimeout(() => {
      if (cur !== card) return;
      const a = analyzeNow(want);
      if (same(a, target)) return judge(a, t);
      setTimeout(() => {
        if (cur !== card) return;
        const b = analyzeNow(want);
        judge(same(b, target) ? b : (b.length ? b : a), t);
      }, 120);
    }, 220);
  }
  let wakeLock = null;
  async function keepAwake() { try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch {} }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') endSession('Paused while the app was in the background.');
    else { if (ac && ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => {}); if (ac) keepAwake(); }
  });

  // ---------- MIDI input ----------
  let midiChord = null;
  async function startMidi() {
    if (!navigator.requestMIDIAccess) throw new Error('This browser has no Web MIDI. Use Chrome on Android or desktop. iPhone and iPad browsers do not support it.');
    const access = await navigator.requestMIDIAccess();
    const attach = () => access.inputs.forEach((inp) => (inp.onmidimessage = onMidi));
    attach(); access.onstatechange = attach;
    if (!access.inputs.size) setStatus('', 'Waiting for a MIDI keyboard. Plug it in.');
  }
  function onMidi(e) {
    const [st, note, vel] = e.data;
    if ((st & 0xf0) !== 0x90 || vel === 0) return;
    if (!midiChord) {
      midiChord = { t: performance.now(), notes: new Set() };
      setTimeout(() => { const c = midiChord; midiChord = null; judge([...c.notes].sort((a, b) => a - b), c.t); }, 90);
    }
    midiChord.notes.add(note);
  }

  // ---------- self-check (no audio) ----------
  let revealT = 0;
  $('reveal').onclick = () => {
    if (phase !== 'await') return;
    revealT = performance.now(); phase = 'reveal';
    drawKbd({ target: cur.keys }); setStatus(`${((revealT - shownAt) / 1000).toFixed(1)} s`, answerText(cur)); updateChrome();
  };
  $('gradeOk').onclick = () => { if (phase !== 'reveal') return; record(cur, (revealT - shownAt) / 1000, true); next(); };
  $('gradeMiss').onclick = () => { if (phase !== 'reveal') return; record(cur, (revealT - shownAt) / 1000, false); next(); };
  $('skip').onclick = () => { if (['await', 'fix', 'done', 'reveal'].includes(phase)) { clearTimer(); next(); } };
  $('startSession').onclick = startSession;
  $('endSession').onclick = () => endSession();
  $('endSession2').onclick = () => endSession();
  $('reconnect').onclick = reconnectMic;

  // ---------- chips, sheets, settings ----------
  function renderLevels() {
    const chip = (id, label, cls = '') => `<button class="chip ${cls} ${S.levels.includes(id) ? 'on' : ''}" data-id="${id}">${esc(label)}</button>`;
    $('levels').innerHTML =
      PRESETS.map((l) => chip(l.id, l.label)).join('') +
      sets.map((st) => chip('set:' + st.id, st.name, 'mine')).join('') +
      '<button class="chip add" id="chipSets">＋ Sets</button>';
    // Tap to add or remove a set. At least one set always stays selected.
    $('levels').querySelectorAll('.chip[data-id]').forEach((b) => (b.onclick = () => {
      const id = b.dataset.id;
      if (S.levels.includes(id)) { if (S.levels.length === 1) return; S.levels = S.levels.filter((x) => x !== id); }
      else S.levels = [...S.levels, id];
      saveS(); settingsChanged();
    }));
    $('chipSets').onclick = () => { renderSets(); openSheet('sets'); };
    const on = $('levels').querySelector('.chip.on'); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Any change to what's being drilled ends the session, so the next one starts clean with a count-in.
  function settingsChanged() {
    items = buildItems(); recentPos.length = 0;
    renderLevels(); repaintControls();
    if (phase === 'idle') return updateChrome();
    const empty = !items.length
      ? `No cards fit this combination. ${handMode() === 'R' || handMode() === 'L' ? 'This set is out of reach for that hand. ' : ''}Try another set or hand mode.`
      : null;
    if (inSession()) { endSession(empty || 'Settings changed. Start a new session when you’re ready.'); }
    else showReady(empty);
  }

  const segKeys = { segInput: 'input', segNotes: 'notes', segSens: 'sens', segHands: 'hands', segWeakN: 'weakN', segSort: 'catSort' };
  function repaintControls() {
    for (const [id, key] of Object.entries(segKeys)) $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(S[key])));
    $('tLandmarks').classList.toggle('on', !!S.showLM); $('tMidC').classList.toggle('on', !!S.midC); $('tFingers').classList.toggle('on', !!S.fingers);
  }
  function seg(id, after) {
    const key = segKeys[id];
    $(id).querySelectorAll('button').forEach((b) => (b.onclick = async () => {
      const prev = S[key]; S[key] = b.dataset.v; saveS(); repaintControls();
      if (after) { try { await after(prev); } catch (e) { S[key] = prev; saveS(); repaintControls(); alert(e.message || e); } }
    }));
  }
  function toggle(id, key, after) { $(id).onclick = () => { S[key] = !S[key]; saveS(); repaintControls(); after && after(); }; }

  const inputNotes = {
    mic: 'Uses the phone microphone. Put the phone on the music stand. Single notes are reliable across the whole C2–C6 range. Dyads are reliable too, though less so in the lowest octave.',
    midi: 'Exact detection over USB or Bluetooth MIDI. Works in Chrome on Android and on desktop. Safari on iPhone and iPad has no MIDI support.',
    tap: 'No audio. Play the note, tap to see the answer, and grade yourself.',
  };
  async function switchInput() {
    $('inputNote').textContent = inputNotes[S.input];
    if (phase !== 'idle') {
      if (S.input === 'mic' && !micHealthy()) await startMic();
      if (S.input === 'midi') await startMidi();
    }
    settingsChanged();
  }
  seg('segInput', switchInput);
  seg('segNotes', settingsChanged);
  seg('segHands', () => {
    if (S.hands === 'off' && S.fingers) { S.fingers = false; saveS(); flashNote('Fingerings turned off, because they need a hand.'); }
    settingsChanged();
  });
  seg('segSens');
  seg('segWeakN');
  seg('segSort', renderCatalog);
  toggle('tLandmarks', 'showLM', () => { if (phase === 'await' || phase === 'ready') drawKbd(); });
  toggle('tMidC', 'midC', settingsChanged);
  toggle('tFingers', 'fingers', () => {
    if (S.fingers && S.hands === 'off') { S.hands = 'staff'; saveS(); flashNote('Hands set to By staff, because fingerings need a hand.'); }
    settingsChanged();
  });
  function flashNote(msg) { const el = $('handsNote'); el.textContent = msg; el.style.display = ''; clearTimeout(flashNote.t); flashNote.t = setTimeout(() => (el.style.display = 'none'), 5000); }
  $('inputNote').textContent = inputNotes[S.input];

  function openSheet(id) { closeSheets(); $('scrim').style.display = 'block'; $(id).classList.add('open'); }
  function closeSheets() { $('scrim').style.display = 'none'; document.querySelectorAll('.sheet').forEach((s) => s.classList.remove('open')); }
  $('scrim').onclick = closeSheets;
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = closeSheets));
  $('openSettings').onclick = () => openSheet('settings');
  $('openStats').onclick = () => { renderStats(); openSheet('stats'); };

  // ---------- full map (every white key, single notes, all clefs and hands) ----------
  function masterMap() {
    const per = {};
    for (const [id, s] of Object.entries(stats)) {
      const k = id.split('@')[0]; if (k.includes('+') || !s.n || s.ema == null) continue;
      const p = per[k] || (per[k] = { n: 0, miss: 0, emaSum: 0 });
      p.n += s.n; p.miss += s.miss; p.emaSum += s.ema * s.n;
    }
    for (const p of Object.values(per)) { p.ema = p.emaSum / p.n; p.missRate = p.miss / p.n; }
    return per;
  }
  function renderStats() {
    const per = masterMap(), heat = {};
    for (const [m, p] of Object.entries(per)) heat[m] = heatColor(p.ema, p.missRate);
    $('heat').innerHTML = keyboardSVG({ heat, landmarks: true });
    renderSummary(per); renderCatalog(); renderFingers();
  }
  function renderSummary(per) {
    const ps = Object.values(per), reps = ps.reduce((t, p) => t + p.n, 0), miss = ps.reduce((t, p) => t + p.miss, 0);
    const tile = (v, l) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`;
    $('sumrow').innerHTML = tile(`${ps.length}/${WHITES.length}`, 'notes played') + tile(reps, 'reps') +
      tile(reps ? Math.round(100 * (reps - miss) / reps) + '%' : '–', 'correct');
  }

  // One row per white key (single notes, all staves and hands combined). Tap a row for its breakdown.
  const openRows = new Set();
  function renderCatalog() {
    const per = masterMap();
    const parts = {}; // midi -> [{id, staff, hand, s}]
    for (const [id, s] of Object.entries(stats)) {
      const [pos, hand] = id.split('#'); const [k, c] = pos.split('@');
      if (k.includes('+') || !s.n || s.ema == null) continue;
      (parts[k] || (parts[k] = [])).push({ id, staff: c === 't' ? 'Treble staff' : 'Bass staff', hand, s });
    }
    const score = (m) => per[m].ema + 3 * per[m].missRate;
    let order = WHITES.slice();
    if (S.catSort === 'weak') order.sort((a, b) => (per[b] ? score(b) : -1) - (per[a] ? score(a) : -1));
    if (S.catSort === 'most') order.sort((a, b) => (per[b] ? per[b].n : 0) - (per[a] ? per[a].n : 0));
    let h = '<span class="ch">Note</span><span class="ch">Reps</span><span class="ch">✓</span><span class="ch">✗</span><span class="ch">Correct</span><span class="ch">Avg</span>';
    for (const m of order) {
      const p = per[m], lm = LANDMARKS[m] ? ' lm' : '';
      if (!p) { h += `<span class="cn dim${lm}">${nameOf(m)}</span><span class="dim">–</span><span class="dim">–</span><span class="dim">–</span><span class="dim">–</span><span class="dim">–</span>`; continue; }
      const pct = Math.round(100 * (p.n - p.miss) / p.n);
      h += `<button class="crow" data-m="${m}"><span class="cn${lm}"><i style="background:${heatColor(p.ema, p.missRate)}"></i>${nameOf(m)}<em>${openRows.has(m) ? '▾' : '▸'}</em></span>` +
        `<span>${p.n}</span><span class="okc">${p.n - p.miss}</span><span class="${p.miss ? 'badc' : ''}">${p.miss}</span><span>${pct}%</span><span>${p.ema.toFixed(1)} s</span></button>`;
      if (openRows.has(m)) h += `<div class="cdetail">${detailFor(parts[m] || [])}</div>`;
    }
    $('catalog').innerHTML = h;
    $('catalog').querySelectorAll('.crow').forEach((b) => (b.onclick = () => { const m = +b.dataset.m; openRows.has(m) ? openRows.delete(m) : openRows.add(m); renderCatalog(); }));
  }
  function detailFor(list) {
    list.sort((a, b) => a.staff.localeCompare(b.staff) || String(a.hand).localeCompare(String(b.hand)));
    return list.map(({ id, staff, hand, s }) => {
      const head = `<div class="dl"><span>${staff}${hand ? ' · ' + HAND[hand].short : ''}</span><span>${s.n} reps · ${s.n - s.miss} ✓ · ${s.miss} ✗ · ${s.ema.toFixed(1)} s</span></div>`;
      const fs = Object.entries(fstats).filter(([k]) => k.startsWith(id + '/')).sort();
      const fl = fs.length ? `<div class="df">Fingers: ${fs.map(([k, f]) => `<span>${k.split('/')[1]}: ${f.n - f.miss}/${f.n}</span>`).join('')}</div>` : '';
      return head + fl;
    }).join('') || '<div class="dl"><span>No detail yet</span></div>';
  }
  const heatColor = (ema, missRate) => (missRate > 0.25 ? '#d9705f' : ema < 1.5 ? '#6cc092' : ema < 3 ? '#e3b45a' : '#d98a4f');
  function renderFingers() {
    const entries = Object.entries(fstats).filter(([, s]) => s.n > 0 && s.ema != null);
    $('fingerData').style.display = entries.length ? '' : 'none';
    $('fingerEmpty').style.display = entries.length ? 'none' : '';
    $('fingerEmpty').textContent = S.fingers
      ? 'No finger data yet. Play a session with fingerings on and each finger + note combination will show up here.'
      : 'Finger tracking is off. Turn on Show fingerings in Settings, then play a session. Every finger + note combination is tracked from then on.';
    if (!entries.length) return;
    // single notes, per hand and finger
    const agg = {};
    for (const [k, s] of entries) {
      const [card, f] = k.split('/'); if (card.includes('+')) continue;
      const hand = card.split('#')[1]; if (!hand) continue; const a = agg[hand + f] || (agg[hand + f] = { n: 0, miss: 0, emaSum: 0 });
      a.n += s.n; a.miss += s.miss; a.emaSum += s.ema * s.n;
    }
    let g = '<span></span>' + [1, 2, 3, 4, 5].map((f) => `<span class="fh">${f}</span>`).join('');
    for (const h of ['R', 'L']) {
      g += `<span class="fh" style="color:${HAND[h].color === '#c2571f' ? '#e08a5a' : '#6aa8d0'}">${HAND[h].short}</span>`;
      for (let f = 1; f <= 5; f++) {
        const a = agg[h + f];
        g += a ? `<span class="fc" style="background:${heatColor(a.emaSum / a.n, a.miss / a.n)}">${(a.emaSum / a.n).toFixed(1)}s<small>${a.n} reps</small></span>`
               : '<span class="fc empty">–</span>';
      }
    }
    $('fgrid').innerHTML = g;
    if (!$('fslow')) return;
    const rows = entries.map(([k, s]) => ({ k, s, score: s.ema + 3 * (s.miss / s.n) })).sort((a, b) => b.score - a.score).slice(0, 8);
    $('fslow').innerHTML = '<span class="h">Note + finger</span><span class="h">avg</span><span class="h">misses</span>' +
      rows.map(({ k, s }) => {
        const [card, f] = k.split('/'); const [pos, hand] = card.split('#'); const keys = pos.split('@')[0].split('+').map(Number);
        return `<span>${keys.map(nameOf).join(' + ')} <span style="color:var(--dim)">${hand ? HAND[hand].short + ' ' + f : 'finger ' + f}</span></span><span>${s.ema.toFixed(1)} s</span><span>${s.miss}/${s.n}</span>`;
      }).join('');
  }
  $('resetStats').onclick = () => { if (confirm('Reset all progress?')) { stats = {}; fstats = {}; saveStats(); saveF(); renderStats(); updateChrome(); } };

  // ---------- training sets ----------
  const fmtNotes = (ns) => ns.slice().sort((a, b) => a - b).map(nameOf).join(' ');
  function renderSets() {
    $('setlist').innerHTML = sets.length
      ? sets.map((st) => `<div class="setrow"><div class="nm">${esc(st.name)}<small>${st.notes.length} notes${st.auto && st.made ? ' · built ' + new Date(st.made).toLocaleDateString() : ''}${st.weak ? ' · weak: ' + fmtNotes(st.weak) : ''}</small></div>
          <button class="linkbtn" data-use="${st.id}">Use only</button><button class="linkbtn" data-edit="${st.id}">Edit</button><button class="linkbtn del" data-del="${st.id}">Delete</button></div>`).join('')
      : '<p class="note" style="margin:0">No sets yet. Build your own, or let the app build one from your weak spots.</p>';
    $('setlist').querySelectorAll('[data-use]').forEach((b) => (b.onclick = () => { selectOnly('set:' + b.dataset.use); closeSheets(); settingsChanged(); }));
    $('setlist').querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => openBuilder(sets.find((s) => s.id === b.dataset.edit))));
    $('setlist').querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => {
      const st = sets.find((s) => s.id === b.dataset.del);
      if (!confirm(`Delete "${st.name}"? Your progress on its notes is kept.`)) return;
      sets = sets.filter((s) => s !== st); saveSets();
      S.levels = S.levels.filter((x) => x !== 'set:' + st.id); if (!S.levels.length) S.levels = ['anchors']; saveS();
      renderSets(); settingsChanged();
    }));
  }

  let editing = null, picked = new Set();
  function openBuilder(st) {
    editing = st || null;
    picked = new Set(st ? st.notes : []);
    $('builderTitle').textContent = st ? 'Edit set' : 'New set';
    $('setName').value = st ? st.name : '';
    renderGrid(); openSheet('builder');
  }
  function renderGrid() {
    let h = '';
    for (let oct = 2; oct <= 6; oct++) for (const L of ['C', 'D', 'E', 'F', 'G', 'A', 'B']) {
      const m = WHITES.find((x) => nameOf(x) === L + oct);
      h += m === undefined ? '<span></span>'
        : `<button data-m="${m}" class="${LANDMARKS[m] ? 'lm' : ''} ${picked.has(m) ? 'on' : ''}">${L}${oct}</button>`;
    }
    $('noteGrid').innerHTML = h;
    $('noteGrid').querySelectorAll('button').forEach((b) => (b.onclick = () => {
      const m = +b.dataset.m; picked.has(m) ? picked.delete(m) : picked.add(m); renderGrid();
    }));
    $('pickCount').textContent = `· ${picked.size} picked`;
  }
  $('newSet').onclick = () => openBuilder(null);
  $('addLM').onclick = () => { LM.forEach((m) => picked.add(m)); renderGrid(); };
  $('clearPick').onclick = () => { picked.clear(); renderGrid(); };
  $('cancelSet').onclick = () => { renderSets(); openSheet('sets'); };
  $('saveSet').onclick = () => {
    if (picked.size < 2) return alert('Pick at least 2 notes.');
    const name = $('setName').value.trim() || `My set ${sets.filter((s) => !s.auto).length + 1}`;
    const notes = [...picked].sort((a, b) => a - b);
    if (editing) { editing.name = name; editing.notes = notes; }
    else { editing = { id: 's' + Date.now().toString(36), name, notes }; sets.push(editing); selectOnly('set:' + editing.id); }
    saveSets();
    closeSheets(); settingsChanged();
  };

  // Weakest notes on the full map, each with its nearest landmark(s) as a reference point.
  $('buildWeak').onclick = () => {
    const N = +S.weakN, per = masterMap();
    const measured = WHITES.filter((m) => per[m]);
    const score = (m) => per[m].ema + 3 * per[m].missRate;
    const weak = measured.sort((a, b) => score(b) - score(a)).slice(0, N);
    const unmeasured = WHITES.filter((m) => !per[m]).sort(() => Math.random() - 0.5);
    let filled = 0;
    while (weak.length < N && unmeasured.length) { weak.push(unmeasured.pop()); filled++; }
    const notes = new Set(weak);
    weak.forEach((m) => nearestLandmarks(m).forEach((l) => notes.add(l)));
    const st = { id: 'weak', name: 'Weak spots', auto: true, made: Date.now(), weak: weak.slice().sort((a, b) => a - b), notes: [...notes].sort((a, b) => a - b) };
    sets = sets.filter((s) => s.id !== 'weak'); sets.unshift(st); saveSets();
    selectOnly('set:weak');
    $('weakNote').textContent = `Built from ${measured.length} measured notes` +
      (filled ? `. ${filled} of the weak picks are notes you haven't played yet, because there wasn't enough data. A session on "Everything" fills in the map.` : '.');
    renderSets(); settingsChanged();
  };

  // ---------- export / import ----------
  async function exportProgress() {
    const data = { app: 'landmarks', version: 3, exported: new Date().toISOString(), settings: S, stats, sets, fstats };
    const d = new Date(), pad = (n) => String(n).padStart(2, '0');
    const name = `landmarks-progress-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Landmarks progress' }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function importProgress(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch { return alert("That file isn't valid JSON."); }
    if (!data || data.app !== 'landmarks' || typeof data.stats !== 'object') return alert("That doesn't look like a Landmarks progress file.");
    const have = Object.keys(stats).length, got = Object.keys(data.stats).length;
    const when = data.exported ? new Date(data.exported).toLocaleString() : 'unknown date';
    if (!confirm(`Replace progress on this device (${have} cards) with the file from ${when} (${got} cards)?`)) return;
    stats = data.stats; saveStats();
    if (Array.isArray(data.sets)) { sets = data.sets; saveSets(); }
    fstats = data.fstats && typeof data.fstats === 'object' ? data.fstats : {}; saveF();
    if (data.settings && typeof data.settings === 'object') {
      for (const k of ['notes', 'levels', 'showLM', 'midC', 'sens', 'hands', 'fingers', 'weakN']) if (k in data.settings) S[k] = data.settings[k];
      if (!Array.isArray(S.levels) || !S.levels.length) S.levels = [data.settings.level || 'anchors'];
      if (S.hands === 'off') S.fingers = false;
      saveS();
    }
    renderStats(); settingsChanged();
    $('dataNote').textContent = `Imported ${got} cards${Array.isArray(data.sets) ? ' and ' + data.sets.length + ' sets' : ''}.`;
  }
  $('exportBtn').onclick = exportProgress;
  $('importBtn').onclick = () => $('importFile').click();
  $('importFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importProgress(f); };

  // ---------- start ----------
  async function begin(mode) {
    $('startErr').textContent = '';
    S.input = mode; saveS();
    try {
      if (mode === 'mic') await startMic();
      if (mode === 'midi') await startMidi();
    } catch (e) {
      $('startErr').textContent = (e && e.name === 'NotAllowedError')
        ? 'Microphone access was blocked. Allow it in your browser settings, then try again.'
        : (e.message || String(e));
      return;
    }
    $('start').style.display = 'none';
    $('inputNote').textContent = inputNotes[S.input];
    phase = 'ready';
    settingsChanged();
  }
  $('startMic').onclick = () => begin('mic');
  $('startMidi').onclick = () => begin('midi');
  $('startTap').onclick = () => begin('tap');

  items = buildItems();
  renderLevels(); repaintControls(); drawStaff(null); drawKbd(); updateChrome();
  if (DEBUG) window.__lm = {
    force: (keys, clef, iv, hand, fingers) => {
      cur = { keys, clef, iv, hand: hand || null, fingers: fingers || null, pos: keys.join('+') + '@' + clef[0] };
      cur.id = cur.pos + (hand ? '#' + hand : '');
      clearTimer(); $('overlay').classList.remove('show');
      phase = 'await'; $('card').className = 'card'; drawStaff(cur); setHand(cur); drawKbd(); shownAt = performance.now(); updateChrome();
    },
    sample: (n) => Array.from({ length: n }, () => pick().id),
    items: () => items.map((i) => i.id),
    stats: (s) => { stats = s; saveStats(); },
    killMic: () => { micStream.getTracks().forEach((t) => t.stop()); },
    simulate: (n, secsFor) => {
      session.count = {}; const shown = {}, fing = {};
      for (let i = 0; i < n; i++) {
        const it = Object.assign({}, pick()); it.fingers = fingersFor(it);
        shown[it.id] = (shown[it.id] || 0) + 1;
        if (it.fingers) fing[fKey(it, it.fingers)] = (fing[fKey(it, it.fingers)] || 0) + 1;
        const secs = secsFor ? secsFor(it) : 1 + Math.random(); record(it, secs, secs < 4);
      }
      return { shown, fing };
    },
  };
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
