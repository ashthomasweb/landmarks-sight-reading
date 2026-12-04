/* Landmarks: grand-staff note → keyboard placement trainer */
(() => {
  'use strict';
  const VF = Vex.Flow;
  const $ = (id) => document.getElementById(id);

  // ---------- music helpers ----------
  const LETTERS = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
  const isWhite = (m) => [0, 2, 4, 5, 7, 9, 11].includes(((m % 12) + 12) % 12);
  const nameOf = (m) => LETTERS[m % 12].toUpperCase() + (Math.floor(m / 12) - 1);
  const vfKey = (m) => LETTERS[m % 12] + '/' + (Math.floor(m / 12) - 1);
  const LOW = 36, HIGH = 84; // C2..C6
  const WHITES = []; for (let m = LOW; m <= HIGH; m++) if (isWhite(m)) WHITES.push(m);
  const wIndex = (m) => WHITES.indexOf(m);
  const wStep = (m, k) => WHITES[wIndex(m) + k];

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

  const around = (set, d) => {
    const out = new Set(set);
    for (const m of set) for (let k = -d; k <= d; k++) { const n = wStep(m, k); if (n !== undefined) out.add(n); }
    return [...out].sort((a, b) => a - b);
  };
  const LEVELS = [
    { id: 'anchors', label: 'Anchors', notes: [53, 60, 67] },
    { id: 'cs', label: '+ the Cs', notes: [48, 53, 60, 67, 72] },
    { id: 'guides', label: 'Outer guides', notes: LM },
    { id: 'steps', label: 'Landmark ±1', notes: around(LM, 1) },
    { id: 'skips', label: 'Landmark ±2', notes: around(LM, 2) },
    { id: 'all', label: 'Everything', notes: WHITES.slice() },
  ];

  function describe(m) {
    if (LANDMARKS[m]) return LANDMARKS[m];
    let best = null;
    for (const l of LM) { const d = wIndex(m) - wIndex(l); if (!best || Math.abs(d) < Math.abs(best.d)) best = { l, d }; }
    const n = Math.abs(best.d);
    const ln = LANDMARKS[best.l].split(',')[0];
    return `${n === 1 ? 'a step' : n === 2 ? 'a skip (3rd)' : n + ' steps'} ${best.d > 0 ? 'above' : 'below'} ${ln}`;
  }
  const IV = ['', '2nd', '3rd', '4th', '5th', '6th', '7th', 'octave'];

  // ---------- storage ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('landmarks.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('landmarks.' + k, JSON.stringify(v)); } catch {} },
  };
  const S = Object.assign({ input: 'mic', notes: 'single', level: 'anchors', showLM: true, midC: true, sens: 'mid' }, store.get('settings', {}));
  let stats = store.get('stats', {}); // id -> {n, miss, ema, last}
  const saveS = () => store.set('settings', S);
  const saveStats = () => store.set('stats', stats);

  // ---------- items ----------
  function buildItems() {
    const lvl = LEVELS.find((l) => l.id === S.level) || LEVELS[0];
    const items = [];
    const addSingle = (m) => {
      if (m === 60) {
        items.push({ keys: [60], clef: 'treble' });
        if (S.midC) items.push({ keys: [60], clef: 'bass' });
      } else items.push({ keys: [m], clef: m > 60 ? 'treble' : 'bass' });
    };
    const addDyads = () => {
      const maxIv = S.input === 'mic' ? 6 : 7;
      for (const a of lvl.notes) for (let iv = 1; iv <= maxIv; iv++) {
        const b = wStep(a, iv);
        if (b === undefined) continue;
        if (a >= 60) items.push({ keys: [a, b], clef: 'treble', iv });
        else if (b <= 60) items.push({ keys: [a, b], clef: 'bass', iv });
      }
    };
    if (S.notes !== 'dyad') lvl.notes.forEach(addSingle);
    if (S.notes !== 'single') addDyads();
    items.forEach((it) => (it.id = it.keys.join('+') + '@' + it.clef[0]));
    return items;
  }
  let items = buildItems();
  const recent = [];

  function weight(it) {
    const s = stats[it.id];
    if (!s) return 2.5;
    const slow = Math.min(3, Math.max(0, (s.ema - 1.2) / 1.0));
    const missRate = s.miss / Math.max(1, s.n);
    return 0.4 + slow + 3 * missRate;
  }
  function pick() {
    const pool = items.filter((it) => !recent.includes(it.id));
    const list = pool.length ? pool : items;
    let tot = 0; const w = list.map((it) => (tot += weight(it)));
    const r = Math.random() * tot;
    const it = list[w.findIndex((x) => x >= r)] || list[0];
    recent.push(it.id); while (recent.length > Math.min(3, items.length - 1)) recent.shift();
    return it;
  }
  const mastered = (it) => { const s = stats[it.id]; return s && s.n >= 3 && s.ema < 1.5 && s.miss / s.n < 0.2; };

  function record(it, secs, ok) {
    const s = stats[it.id] || { n: 0, miss: 0, ema: null, last: 0 };
    const t = ok ? secs : Math.max(secs, 4);
    s.ema = s.ema == null ? t : 0.65 * s.ema + 0.35 * t;
    s.n++; if (!ok) s.miss++; s.last = Date.now();
    stats[it.id] = s; saveStats();
    session.n++; if (ok) { session.ok++; session.times.push(secs); }
  }
  const session = { n: 0, ok: 0, times: [] };

  // ---------- staff ----------
  function drawStaff(it, color) {
    const el = $('staff'); el.innerHTML = '';
    const W = 224, H = 226;
    const r = new VF.Renderer(el, VF.Renderer.Backends.SVG);
    r.resize(W, H);
    const ctx = r.getContext();
    const x = 28, w = W - x - 10;
    const treble = new VF.Stave(x, 0, w).addClef('treble');
    const bass = new VF.Stave(x, 100, w).addClef('bass');
    treble.setContext(ctx).draw(); bass.setContext(ctx).draw();
    new VF.StaveConnector(treble, bass).setType('brace').setContext(ctx).draw();
    new VF.StaveConnector(treble, bass).setType('singleLeft').setContext(ctx).draw();
    new VF.StaveConnector(treble, bass).setType('singleRight').setContext(ctx).draw();
    if (it) {
      const note = new VF.StaveNote({ clef: it.clef, keys: it.keys.map(vfKey), duration: 'w', align_center: true });
      if (color) note.setStyle({ fillStyle: color, strokeStyle: color });
      VF.Formatter.FormatAndDraw(ctx, it.clef === 'treble' ? treble : bass, [note]);
    }
    const svg = el.querySelector('svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.removeAttribute('width'); svg.removeAttribute('height');
    svg.style.width = '100%'; svg.style.height = 'auto';
  }

  // ---------- keyboard ----------
  function keyboardSVG(opts) {
    const { target = [], wrong = [], heat = null, landmarks = false } = opts;
    const n = WHITES.length, kw = 10, kh = 46, bw = 6.4, bh = 29;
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

  // ---------- UI state ----------
  let cur = null, shownAt = 0, phase = 'idle'; // await | fix | done | reveal
  let missed = false;

  function setStatus(big, small, cls) {
    const b = $('big'); b.textContent = big || ' '; b.className = 'big ' + (cls || '');
    $('small').textContent = small || ' ';
  }
  function updateChrome() {
    const lvl = LEVELS.find((l) => l.id === S.level);
    const m = items.filter(mastered).length;
    $('mastery').textContent = `${m}/${items.length} fluent`;
    $('modeTag').textContent = `${lvl.label}${S.notes === 'single' ? '' : S.notes === 'dyad' ? ' · dyads' : ' · mix'}`;
    const t = session.times.slice().sort((a, b) => a - b);
    const med = t.length ? t[t.length >> 1].toFixed(1) + ' s median' : '';
    $('session').textContent = session.n ? `${session.ok}/${session.n} this session${med ? ' · ' + med : ''}` : '';
    const tap = S.input === 'tap';
    $('listenRow').style.display = tap ? 'none' : 'flex';
    $('tapReveal').style.display = tap && phase === 'await' ? 'flex' : 'none';
    $('tapGrade').style.display = tap && phase === 'reveal' ? 'flex' : 'none';
  }
  function next() {
    cur = pick(); missed = false; phase = 'await';
    $('card').className = 'card';
    drawStaff(cur); drawKbd();
    setStatus('', S.input === 'mic' ? 'Listening…' : S.input === 'midi' ? 'Play it on your keyboard' : 'Find it and play it, then check');
    shownAt = performance.now();
    updateChrome();
  }
  function answerText(it) {
    if (it.keys.length === 1) return `${nameOf(it.keys[0])} · ${describe(it.keys[0])}`;
    return `${it.keys.map(nameOf).join(' + ')} · a ${IV[it.iv]} up from ${describe(it.keys[0])}`;
  }
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  // played: sorted midi array; tOnset: performance.now() of attack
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
      setTimeout(next, missed ? 1400 : 900);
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
  let ac = null, analyser = null, buf = null, noise = 0.002, refractoryUntil = 0, wakeLock = null;
  async function startMic() {
    // Create the AudioContext inside the tap (before any await) so iOS lets it run.
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const resumed = ac.resume();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
    await resumed;
    const src = ac.createMediaStreamSource(stream);
    analyser = ac.createAnalyser();
    analyser.fftSize = 8192; analyser.smoothingTimeConstant = 0;
    src.connect(analyser);
    buf = new Float32Array(analyser.fftSize);
    requestAnimationFrame(loop);
    keepAwake();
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
    const thr = Math.max(0.004, noise * SENS[S.sens]);
    if (t > refractoryUntil && now > thr && now > before * 2.2) {
      refractoryUntil = t + 380;
      onset(t);
    } else if (t > refractoryUntil && now < noise * 3 + 0.002) {
      noise = noise * 0.97 + now * 0.03;
    }
  }
  const DEBUG = /[?&]debug/.test(location.search);
  function analyzeNow(n) {
    const frame = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(frame);
    const r = PianoDetector.detect(frame, ac.sampleRate, n);
    if (DEBUG) console.log('detect', n, r.map(nameOf).join('+'), 'sr', ac.sampleRate);
    return r;
  }
  function onset(t) {
    if (!cur || (phase !== 'await' && phase !== 'fix')) return;
    const want = cur.keys.length, target = cur.keys;
    setTimeout(() => {
      const a = analyzeNow(want);
      if (same(a, target)) return judge(a, t);
      setTimeout(() => { const b = analyzeNow(want); judge(same(b, target) ? b : (b.length ? b : a), t); }, 120);
    }, 220);
  }
  async function keepAwake() {
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch {}
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { if (ac && ac.state === 'suspended') ac.resume(); if (ac) keepAwake(); }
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
  $('skip').onclick = () => next();

  // ---------- chrome: levels, sheets, settings ----------
  function renderLevels() {
    $('levels').innerHTML = LEVELS.map((l) => `<button class="chip ${l.id === S.level ? 'on' : ''}" data-id="${l.id}">${l.label}</button>`).join('');
    $('levels').querySelectorAll('.chip').forEach((b) => (b.onclick = () => { S.level = b.dataset.id; saveS(); rebuild(); }));
  }
  function rebuild() {
    items = buildItems(); recent.length = 0; renderLevels(); repaintControls();
    if (phase !== 'idle') next(); else updateChrome();
  }
  function repaintControls() {
    document.querySelectorAll('.seg').forEach((el) => {
      const key = { segInput: 'input', segNotes: 'notes', segSens: 'sens' }[el.id];
      el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === S[key]));
    });
    $('tLandmarks').classList.toggle('on', !!S.showLM); $('tMidC').classList.toggle('on', !!S.midC);
  }

  function seg(id, key, after) {
    const el = $(id);
    const paint = () => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === S[key]));
    el.querySelectorAll('button').forEach((b) => (b.onclick = async () => {
      const prev = S[key]; S[key] = b.dataset.v; saveS(); paint();
      if (after) { try { await after(prev); } catch (e) { S[key] = prev; saveS(); paint(); alert(e.message || e); } }
    }));
    paint();
  }
  function toggle(id, key, after) {
    const el = $(id);
    const paint = () => el.classList.toggle('on', !!S[key]);
    el.onclick = () => { S[key] = !S[key]; saveS(); paint(); after && after(); };
    paint();
  }
  const inputNotes = {
    mic: 'Uses the phone microphone. Put the phone on the music stand. Single notes are reliable across the whole C2–C6 range. Dyads are reliable too, though less so in the lowest octave.',
    midi: 'Exact detection over USB or Bluetooth MIDI. Works in Chrome on Android and on desktop. Safari on iPhone and iPad has no MIDI support.',
    tap: 'No audio. Play the note, tap to see the answer, and grade yourself.',
  };
  async function switchInput() {
    $('inputNote').textContent = inputNotes[S.input];
    if (phase === 'idle') return;
    if (S.input === 'mic' && !analyser) await startMic();
    if (S.input === 'midi') await startMidi();
    rebuild();
  }
  seg('segInput', 'input', switchInput);
  $('inputNote').textContent = inputNotes[S.input];
  seg('segNotes', 'notes', rebuild);
  seg('segSens', 'sens');
  toggle('tLandmarks', 'showLM', () => phase === 'await' && drawKbd());
  toggle('tMidC', 'midC', rebuild);

  function openSheet(id) { $('scrim').style.display = 'block'; $(id).classList.add('open'); }
  function closeSheets() { $('scrim').style.display = 'none'; document.querySelectorAll('.sheet').forEach((s) => s.classList.remove('open')); }
  $('scrim').onclick = closeSheets;
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = closeSheets));
  $('openSettings').onclick = () => openSheet('settings');
  $('openStats').onclick = () => { renderStats(); openSheet('stats'); };

  function renderStats() {
    const per = {}; // single-note stats merged across clefs
    for (const [id, s] of Object.entries(stats)) {
      const m = id.split('@')[0]; if (m.includes('+')) continue;
      const p = per[m] || (per[m] = { n: 0, miss: 0, emaSum: 0 });
      p.n += s.n; p.miss += s.miss; p.emaSum += s.ema * s.n;
    }
    const heat = {};
    for (const [m, p] of Object.entries(per)) {
      const ema = p.emaSum / p.n, mr = p.miss / p.n;
      heat[m] = mr > 0.25 ? '#d9705f' : ema < 1.5 ? '#6cc092' : ema < 3 ? '#e3b45a' : '#d98a4f';
    }
    $('heat').innerHTML = keyboardSVG({ heat, landmarks: true });
    const rows = Object.entries(stats).filter(([, s]) => s.n > 0)
      .map(([id, s]) => ({ id, s, score: s.ema + 3 * (s.miss / s.n) }))
      .sort((a, b) => b.score - a.score).slice(0, 8);
    $('slowlist').innerHTML = rows.length
      ? '<span class="h">Card</span><span class="h">avg</span><span class="h">misses</span>' +
        rows.map(({ id, s }) => {
          const [k, c] = id.split('@');
          return `<span>${k.split('+').map(Number).map(nameOf).join(' + ')} <span style="color:var(--dim)">${c === 't' ? 'treble' : 'bass'}</span></span><span>${s.ema.toFixed(1)} s</span><span>${s.miss}/${s.n}</span>`;
        }).join('')
      : '<span style="color:var(--dim)">Nothing yet. Play a few cards.</span>';
  }
  // ---------- export / import ----------
  async function exportProgress() {
    const data = { app: 'landmarks', version: 1, exported: new Date().toISOString(), settings: S, stats };
    const d = new Date(), pad = (n) => String(n).padStart(2, '0');
    const name = `landmarks-progress-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const file = new File([blob], name, { type: 'application/json' });
    // iPhone: the share sheet is the reliable way to save a file (Files, iCloud Drive, AirDrop, …)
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
    if (data.settings && typeof data.settings === 'object') {
      for (const k of ['notes', 'level', 'showLM', 'midC', 'sens']) if (k in data.settings) S[k] = data.settings[k];
      saveS();
    }
    renderStats(); rebuild();
    $('dataNote').textContent = `Imported ${got} cards.`;
  }
  $('exportBtn').onclick = exportProgress;
  $('importBtn').onclick = () => $('importFile').click();
  $('importFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importProgress(f); };

  $('resetStats').onclick = () => { if (confirm('Reset all progress?')) { stats = {}; saveStats(); renderStats(); updateChrome(); } };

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
    seg('segInput', 'input', switchInput); $('inputNote').textContent = inputNotes[S.input];
    phase = 'await';
    rebuild();
  }
  $('startMic').onclick = () => begin('mic');
  $('startMidi').onclick = () => begin('midi');
  $('startTap').onclick = () => begin('tap');

  renderLevels(); drawStaff(null); drawKbd();
  if (DEBUG) window.__lm = { force: (keys, clef, iv) => { cur = { keys, clef, iv, id: keys.join('+') + '@' + clef[0] }; phase = 'await'; drawStaff(cur); drawKbd(); shownAt = performance.now(); } };
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
