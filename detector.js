// Piano note / dyad detector.
// Harmonic-sum salience over a zero-padded FFT, iterative pick-and-subtract,
// plus a sub-octave check so a low note with a weak fundamental isn't read an octave high.
// Pure functions: works in the browser and in Node.
(function (root) {
  const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function fftInPlace(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wr = Math.cos(ang), wi = Math.sin(ang);
      const half = len >> 1;
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < half; k++) {
          const a = i + k, b = a + half;
          const tr = re[b] * cr - im[b] * ci;
          const ti = re[b] * ci + im[b] * cr;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
          const ncr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr; cr = ncr;
        }
      }
    }
  }

  const DEFAULTS = {
    fftSize: 32768,     // zero-padded size
    minMidi: 33,        // A1
    maxMidi: 96,        // C7
    maxHarm: 10,
    fmax: 4500,
    harmWeightExp: 0.2,
    fmin: 120,          // ignore partials below this (phone mics barely hear them)
    relThresh: 0.15,    // a 2nd note must reach this fraction of the 1st note's gain
    tMedian: 6,         // threshold = max(tMedian * median, tPeak * max) of the spectrum
    tPeak: 0.12,
    minPeakToMedian: 6,
    inharm: 3e-4,       // rough piano inharmonicity coefficient
  };

  function spectrum(frame, sr, N) {
    const re = new Float64Array(N), im = new Float64Array(N);
    const L = Math.min(frame.length, N);
    for (let i = 0; i < L; i++) re[i] = frame[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (L - 1)));
    fftInPlace(re, im);
    const mag = new Float64Array(N / 2);
    for (let k = 0; k < N / 2; k++) mag[k] = Math.sqrt(Math.sqrt(re[k] * re[k] + im[k] * im[k])); // sqrt-compressed
    return { mag, binHz: sr / N };
  }

  function partialHz(f0, h, B) { return h * f0 * Math.sqrt(1 + B * h * h); }

  function windowBins(f, h, binHz, nb) {
    const cents = 30 + 4 * h;
    const r = Math.pow(2, cents / 1200);
    let lo = Math.floor(f / r / binHz), hi = Math.ceil(f * r / binHz);
    if (hi - lo < 2) { lo--; hi++; }
    return [Math.max(1, lo), Math.min(nb - 1, hi)];
  }

  function peakAt(mag, f, h, binHz) {
    const [lo, hi] = windowBins(f, h, binHz, mag.length);
    let m = 0;
    for (let k = lo; k <= hi; k++) if (mag[k] > m) m = mag[k];
    return m;
  }

  // Greedy comb fitting. Each candidate note claims windows around its partials.
  // A partial window adds (peak - T) if not already claimed by an earlier note, so
  // empty windows cost something: a sub-octave "ghost" pays for its empty odd partials,
  // and an octave-above ghost gains nothing once the real note has claimed its partials.
  function detect(frame, sr, maxNotes, opts) {
    const o = Object.assign({}, DEFAULTS, opts || {});
    const { mag, binHz } = spectrum(frame, sr, o.fftSize);
    const kMin = Math.floor(o.fmin / binHz), kMax = Math.min(mag.length - 1, Math.ceil(o.fmax / binHz));
    let mx = 0; const band = [];
    for (let k = kMin; k <= kMax; k++) { band.push(mag[k]); if (mag[k] > mx) mx = mag[k]; }
    band.sort((a, b) => a - b);
    const med = band[band.length >> 1];
    if (mx < med * o.minPeakToMedian) return [];
    const T = Math.max(o.tMedian * med, o.tPeak * mx);
    const claimed = new Uint8Array(mag.length);

    const combs = [];
    for (let m = o.minMidi; m <= o.maxMidi; m++) {
      const f0 = midiToHz(m), parts = [];
      const H = Math.min(o.maxHarm, Math.floor(o.fmax / f0));
      for (let h = 1; h <= H; h++) {
        const f = partialHz(f0, h, o.inharm);
        if (f < o.fmin) continue; // below what a phone mic hears: neither reward nor penalty
        const [lo, hi] = windowBins(f, h, binHz, mag.length);
        // Only a real local peak counts; a neighbour's spectral skirt leaking into the window doesn't.
        let p = 0;
        for (let k = lo; k <= hi; k++) if (mag[k] > p && mag[k] >= mag[k - 1] && mag[k] >= mag[k + 1]) p = mag[k];
        parts.push({ lo, hi, v: (p - T) / Math.pow(h, o.harmWeightExp) });
      }
      combs.push({ m, parts });
    }
    const total = (c) => c.parts.reduce((t, p) => t + p.v, 0);
    for (const c of combs) c.total = total(c);

    if (maxNotes <= 1) {
      let best = null;
      for (const c of combs) if (!best || c.total > best.total) best = c;
      return best && best.total > 0 ? [best.m] : [];
    }
    // Exhaustive pairs. A partial window shared by both notes counts once (the larger value).
    let best = null, bestS = -Infinity;
    for (let i = 0; i < combs.length; i++) for (let j = i + 1; j < combs.length; j++) {
      const A = combs[i], B = combs[j];
      let shared = 0;
      for (const pb of B.parts) for (const pa of A.parts) {
        if (pa.hi >= pb.lo && pb.hi >= pa.lo) { shared += Math.min(pa.v, pb.v); break; }
      }
      const sc = A.total + B.total - shared;
      if (sc > bestS) { bestS = sc; best = [A, B, shared]; }
    }
    if (!best) return [];
    // If the weaker note adds little beyond the stronger one, report a single note.
    const [A, B] = best;
    const solo = Math.max(A.total, B.total);
    if (bestS - solo < o.relThresh * solo) return [(A.total >= B.total ? A : B).m];
    return [A.m, B.m].sort((x, y) => x - y);
  }

  const api = { detect, midiToHz, DEFAULTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PianoDetector = api;
})(typeof self !== 'undefined' ? self : this);
