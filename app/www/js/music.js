/* On-device music engine — every instrument is synthesised with Web Audio (no samples, no internet).
 * Music.render(plan) → AudioBuffer (stereo, 44.1 kHz) via OfflineAudioContext.                       */
window.Music = (() => {
  const SR = 32000; // lighter than 44.1 kHz → renders ~30% faster, still full-band for the phone speaker & earphones
  // ---------- styles ----------
  // drums: 16-step strings per bar. k=kick s=snare c=clap h=hat o=open hat x=chhing (Khmer finger cymbals) l/H=skor low/high
  const D = (o) => o;
  const STYLES = {
    kantrum: { km: 'កន្ទ្រឹម', emoji: '🥁', bpm: 128, mode: 'min', lead: 'tro', bass: 'pluck', pad: false, swing: 0.04, hue: [330, 20],
      prog: [[0, 0, 3, 4], [0, 5, 3, 4]],
      v: D({ l: 'l...l.l.l...l.l.', H: '..H...H...H.H.H.', x: '..x...x...x...x.', h: 'h.h.h.h.h.h.h.h.' }),
      c: D({ k: 'k...k...k...k...', l: 'l...l.l.l...l.l.', H: '..H.H.H...H.H.HH', x: '..x...x...x...x.', h: 'hhhhhhhhhhhhhhhh' }) },
    kantrum_remix: { km: 'កន្ទ្រឹមរីមិច', emoji: '🔥', bpm: 136, mode: 'min', lead: 'tro', bass: 'saw', pad: true, swing: 0, edm: true, hue: [300, 10],
      prog: [[0, 5, 3, 4]],
      v: D({ k: 'k...k...k...k...', H: '..H...H...H...H.', x: '..x...x...x...x.', h: '..h...h...h...h.' }),
      c: D({ k: 'k...k...k...k...', c: '....c.......c...', H: '..H.H.H...H.H.H.', x: '..x...x...x...x.', o: '..o...o...o...o.', h: 'hhhhhhhhhhhhhhhh' }) },
    remix: { km: 'រីមិចក្លឹប', emoji: '🎧', bpm: 128, mode: 'min', lead: 'saw', bass: 'saw', pad: true, swing: 0, edm: true, hue: [260, 190],
      prog: [[5, 3, 0, 4]],
      v: D({ k: 'k...k...k...k...', h: '..h...h...h...h.', c: '....c.......c...' }),
      c: D({ k: 'k...k...k...k...', c: '....c.......c...', o: '..o...o...o...o.', h: 'hhhhhhhhhhhhhhhh' }) },
    romvong: { km: 'រាំវង់', emoji: '💃', bpm: 100, mode: 'maj', lead: 'tro', bass: 'pluck', pad: false, swing: 0.08, hue: [40, 340],
      prog: [[0, 0, 4, 0], [3, 0, 4, 0]],
      v: D({ l: 'l.......l.l.....', H: '....H.......H...', x: 'x...x...x...x...' }),
      c: D({ l: 'l.......l.l.....', H: '....H..H....H.H.', x: 'x...x...x...x...', h: '..h...h...h...h.' }) },
    saravan: { km: 'សារ៉ាវ៉ាន់', emoji: '🎉', bpm: 118, mode: 'maj', lead: 'organ', bass: 'pluck', pad: false, swing: 0.05, hue: [45, 160],
      prog: [[0, 3, 4, 0], [0, 5, 3, 4]],
      v: D({ k: 'k.......k.......', s: '..s...s...s...s.', h: '..h...h...h...h.', x: 'x...x...x...x...' }),
      c: D({ k: 'k...k...k...k...', s: '..s...s...s...s.', h: 'h.h.h.h.h.h.h.h.', x: 'x...x...x...x...' }) },
    lamleav: { km: 'ឡាំលាវ', emoji: '🪘', bpm: 124, mode: 'maj', lead: 'khaen', bass: 'pluck', pad: false, swing: 0.06, hue: [90, 30],
      prog: [[0, 0, 4, 0], [0, 3, 4, 0]],
      v: D({ k: 'k.....k...k.....', s: '....s.......s...', x: '..x...x...x...x.' }),
      c: D({ k: 'k.....k...k.....', s: '....s.......s..s', x: '..x...x...x...x.', h: 'hhhhhhhhhhhhhhhh' }) },
    chapei: { km: 'ចាប៉ីដងវែង', emoji: '🪕', bpm: 92, mode: 'min', lead: 'chapei', bass: 'none', pad: false, swing: 0.1, hue: [25, 45],
      prog: [[0, 0, 4, 0]],
      v: D({ l: 'l.......l.......', x: '....x.......x...' }),
      c: D({ l: 'l.....l.l.......', H: '....H.......H...', x: '....x.......x...' }) },
    pinpeat: { km: 'ពិណពាទ្យ', emoji: '🛕', bpm: 96, mode: 'maj', lead: 'roneat', bass: 'gong', pad: false, swing: 0.03, hue: [45, 10],
      prog: [[0, 0, 4, 0], [0, 3, 0, 4]],
      v: D({ l: 'l.......l.......', H: '....H.......H...', x: 'x...x...x...x...' }),
      c: D({ l: 'l...l...l...l.l.', H: '..H...H...H...H.', x: 'x.x.x.x.x.x.x.x.' }) },
    wedding: { km: 'ភ្លេងការ', emoji: '💍', bpm: 88, mode: 'maj', lead: 'tro', bass: 'pluck', pad: true, swing: 0.06, hue: [350, 45],
      prog: [[0, 3, 4, 0], [0, 5, 3, 4]],
      v: D({ l: 'l.......l.......', x: 'x.......x.......' }),
      c: D({ l: 'l.......l..l....', H: '....H.......H...', x: 'x...x...x...x...' }) },
    oldies: { km: 'ចម្រៀងបុរាណ ៦០', emoji: '📻', bpm: 132, mode: 'min', lead: 'organ', bass: 'pluck', pad: false, swing: 0.05, hue: [30, 180],
      prog: [[0, 3, 4, 4], [0, 5, 3, 4]],
      v: D({ k: 'k.......k.k.....', s: '....s.......s...', h: 'h.h.h.h.h.h.h.h.' }),
      c: D({ k: 'k.....k.k.k.....', s: '....s.......s.ss', h: 'hhhhhhhhhhhhhhhh' }) },
    ballad: { km: 'ស្នេហ៍សោកសៅ', emoji: '💔', bpm: 72, mode: 'min', lead: 'piano', bass: 'sine', pad: true, swing: 0, hue: [220, 280],
      prog: [[0, 5, 3, 4], [5, 3, 0, 4]],
      v: D({ k: 'k.........k.....', s: '........s.......', h: 'h...h...h...h...' }),
      c: D({ k: 'k.....k...k.....', s: '....s.......s...', h: 'h.h.h.h.h.h.h.h.' }) },
    pop: { km: 'ប៉ុប', emoji: '✨', bpm: 112, mode: 'maj', lead: 'pluck', bass: 'saw', pad: true, swing: 0, hue: [190, 320],
      prog: [[0, 4, 5, 3]],
      v: D({ k: 'k.......k.k.....', c: '....c.......c...', h: 'h.h.h.h.h.h.h.h.' }),
      c: D({ k: 'k...k...k...k...', c: '....c.......c...', h: 'hhhhhhhhhhhhhhhh', o: '..o...o...o...o.' }) },
    rap: { km: 'រ៉េប / ហ៊ីបហប', emoji: '🎤', bpm: 140, mode: 'min', lead: 'bell', bass: '808', pad: true, swing: 0, half: true, hue: [0, 270],
      prog: [[0, 0, 5, 4]],
      v: D({ k: 'k......k..k.....', c: '........c.......', h: 'h.h.h.h.hhh.h.h.' }),
      c: D({ k: 'k......k..k...k.', c: '........c.......', h: 'hhh.hhh.hhhhh.hh' }) },
    rnb: { km: 'R&B', emoji: '🌙', bpm: 84, mode: 'min', lead: 'piano', bass: 'sine', pad: true, swing: 0.12, hue: [270, 320],
      prog: [[0, 3, 5, 4]],
      v: D({ k: 'k.....k...k.....', s: '....s.......s...', h: 'h.h.h.h.h.h.h.h.' }),
      c: D({ k: 'k.....k...k..k..', s: '....s.......s...', h: 'hhhhhhhhhhhhhhhh' }) },
    rock: { km: 'រ៉ុក', emoji: '🎸', bpm: 126, mode: 'min', lead: 'guitar', bass: 'saw', pad: false, swing: 0, hue: [0, 30],
      prog: [[0, 5, 3, 4]],
      v: D({ k: 'k.......k.k.....', s: '....s.......s...', h: 'h.h.h.h.h.h.h.h.' }),
      c: D({ k: 'k...k...k.k.k...', s: '....s.......s...', o: 'o.o.o.o.o.o.o.o.' }) },
    acoustic: { km: 'អាខូស្ទិក', emoji: '🎼', bpm: 90, mode: 'maj', lead: 'guitar', bass: 'sine', pad: false, swing: 0.04, hue: [30, 100],
      prog: [[0, 4, 5, 3]],
      v: D({ k: 'k.......k.......', h: '..h...h...h...h.' }),
      c: D({ k: 'k.......k.k.....', s: '....s.......s...', h: 'h.h.h.h.h.h.h.h.' }) },
    lofi: { km: 'Lo-fi ស្ងប់', emoji: '☕', bpm: 78, mode: 'min', lead: 'piano', bass: 'sine', pad: true, swing: 0.15, lofi: true, hue: [200, 30],
      prog: [[0, 3, 5, 4]],
      v: D({ k: 'k.....k...k.....', s: '....s.......s...', h: 'h.h.h.h.h.h.h.h.' }),
      c: D({ k: 'k.....k...k.....', s: '....s.......s...', h: 'h.hhh.h.h.hhh.h.' }) },
    tiktok: { km: 'TikTok រាំ', emoji: '📱', bpm: 122, mode: 'min', lead: 'pluck', bass: 'saw', pad: true, swing: 0, edm: true, hue: [180, 330],
      prog: [[0, 5, 3, 4]],
      v: D({ k: 'k...k...k...k...', c: '....c.......c...', h: '..h...h...h...h.' }),
      c: D({ k: 'k...k...k...k...', c: '....c..c....c...', h: 'hhhhhhhhhhhhhhhh', x: '..x...x...x...x.' }) },
    kids: { km: 'ចម្រៀងកុមារ', emoji: '🧸', bpm: 116, mode: 'maj', lead: 'roneat', bass: 'pluck', pad: false, swing: 0, hue: [50, 190],
      prog: [[0, 3, 4, 0]],
      v: D({ k: 'k.......k.......', c: '....c.......c...' }),
      c: D({ k: 'k...k...k...k...', c: '....c.......c...', h: 'h.h.h.h.h.h.h.h.' }) },
  };

  ['kantrum', 'romvong', 'pinpeat', 'wedding', 'chapei', 'lamleav'].forEach((k) => (STYLES[k].trad = true));
  // ---------- helpers ----------
  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  const hash = (str) => { let h = 2166136261; for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SCALE = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10] };
  const PENTA = { maj: [0, 2, 4, 7, 9], min: [0, 3, 5, 7, 10] };
  function chordNotes(root, mode, deg) { // triad (scale degrees deg, deg+2, deg+4) as midi
    const sc = SCALE[mode];
    return [0, 2, 4].map((k) => { const i = deg + k; return root + sc[i % 7] + 12 * Math.floor(i / 7); });
  }

  // ---------- song structure ----------
  // sections: [{type, bars, lines:[{text, chunks:[{t (sec from line start), dur}] }]}]
  function barSec(bpm) { return (60 / bpm) * 4; }

  function plan(opts) {
    const st = STYLES[opts.style] || STYLES.pop;
    const bpm = opts.bpm || st.bpm;
    const r = rng(hash(opts.title + '|' + opts.style + '|' + (opts.seed || 0)));
    const root = (opts.mode || st.mode) === 'min' ? 57 + Math.floor(r() * 5) : 55 + Math.floor(r() * 6); // A–C# minor / G–C major
    return { style: opts.style, st, bpm, root, mode: opts.mode || st.mode, seed: hash(opts.title + (opts.seed || 0)) };
  }

  // ---------- render ----------
  async function render(P, sections, vocals, onProgress) {
    const bs = barSec(P.bpm), step = bs / 16;
    const totalBars = sections.reduce((a, s) => a + s.bars, 0);
    const tail = 2.5;
    const dur = totalBars * bs + tail;
    const ctx = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
    const st = P.st, r = rng(P.seed);
    // Lazy scheduling: create sources only shortly before they play (pre-created, idle sources still cost CPU on every block)
    const jobs = [];
    const later = (t, fn) => jobs.push({ t, fn });

    // master chain
    const master = ctx.createGain(); master.gain.value = 0.75;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -2; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    master.connect(comp); comp.connect(lim);
    const clip = ctx.createWaveShaper(); clip.curve = (() => { const n = 2048, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 4 - 2; c[i] = 0.95 * Math.tanh(x * 1.1); } return c; })(); clip.oversample = '2x';
    const pre = ctx.createGain(); pre.gain.value = 0.5; lim.connect(pre); pre.connect(clip);
    let out = clip;
    if (st.lofi) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; out.connect(lp); out = lp; }
    out.connect(ctx.destination);

    // buses
    const reverb = ctx.createConvolver(); reverb.buffer = impulse(ctx, st.bpm < 95 ? 2.0 : 1.4, 2.6);
    const revGain = ctx.createGain(); revGain.gain.value = 0.5; reverb.connect(revGain); revGain.connect(master);
    const delay = ctx.createDelay(2); delay.delayTime.value = step * 3; const fb = ctx.createGain(); fb.gain.value = 0.32;
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 3000;
    delay.connect(dlp); dlp.connect(fb); fb.connect(delay); const dOut = ctx.createGain(); dOut.gain.value = 0.35; dlp.connect(dOut); dOut.connect(master);
    const drumBus = ctx.createGain(); drumBus.gain.value = 0.9; drumBus.connect(master);
    const instBus = ctx.createGain(); instBus.gain.value = 0.55; instBus.connect(master);
    const instRev = ctx.createGain(); instRev.gain.value = 0.25; instBus.connect(instRev); instRev.connect(reverb);
    // sidechain-ish ducking for EDM pads
    const duckBus = ctx.createGain(); duckBus.connect(instBus);

    const noise = noiseBuf(ctx);
    const I = instruments(ctx, noise, { drumBus, instBus, duckBus, reverb, delay });
    // Drums: synthesise each sound once into a one-shot sample, then just trigger samples (≈ 5× faster)
    const kit = await buildKit(noise);
    const REV = { s: 0.3, c: 0.4, x: 0.5, l: 0.2, H: 0.2 };
    // Melodic notes: record events now, synthesise each *unique* note once, then trigger copies (≈ 3–5× faster)
    const events = [];
    const TIDX = { bass: 1, chords: 1, lead: 1, riser: 0 };
    const LEN = { bass: (a) => a[2] + 0.6, chords: (a) => a[2] + 0.9, lead: (a) => a[2] + 1.6, riser: (a) => a[1] + 0.1 };
    ['bass', 'chords', 'lead', 'riser'].forEach((fn) => { I[fn] = (...args) => {
      const t = args[TIDX[fn]]; const a = args.map((x, i) => (i === TIDX[fn] ? 0.003 : x === st ? '§' : typeof x === 'number' ? +x.toFixed(4) : Array.isArray(x) ? x.map((y) => +y.toFixed(3)) : x));
      events.push({ key: fn + JSON.stringify(a), fn, a, t, len: LEN[fn](a) });
    }; });
    // shared nodes only (one gain per drum × velocity level) — per-hit nodes keep the graph busy and slow rendering
    const dBus = {};
    const dNode = (ch, lvl) => {
      const k = ch + lvl; if (dBus[k]) return dBus[k];
      const g = ctx.createGain(); g.gain.value = lvl / 4; g.connect(drumBus);
      if (REV[ch]) { const r2 = ctx.createGain(); r2.gain.value = REV[ch]; g.connect(r2); r2.connect(reverb); }
      return (dBus[k] = g);
    };
    I.drum = (ch, t, vel, st2) => {
      const b = kit[ch]; if (!b) return;
      const node = dNode(ch, Math.max(1, Math.min(5, Math.round(vel * 4))));
      later(t, () => { const src = ctx.createBufferSource(); src.buffer = b; src.connect(node); src.start(t); });
      if (ch === 'k' && st2.edm) { duckBus.gain.setValueAtTime(0.25, t); duckBus.gain.linearRampToValueAtTime(1, t + 0.22); }
    };

    // melody motifs (seeded) — 2-bar motifs of scale-degree offsets with rhythm
    const motif = (len, hi) => { const m = []; let deg = hi ? 4 : 2; for (let i = 0; i < len; i++) { const rest = r() < (hi ? 0.18 : 0.3); deg = Math.max(0, Math.min(9, deg + [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)])); m.push(rest ? null : deg); } return m; };
    const motifs = { verse: motif(16, false), chorus: motif(16, true), bridge: motif(16, false), intro: motif(16, true) };
    const penta = PENTA[P.mode];
    const degMidi = (d) => P.root + 12 + penta[d % 5] + 12 * Math.floor(d / 5);

    let bar = 0, t0 = 0;
    for (let si = 0; si < sections.length; si++) {
      const sec = sections[si];
      const type = sec.type;
      const full = type === 'chorus' || type === 'drop';
      const pat = full ? st.c : st.v;
      const prog = st.prog[(si + (type === 'chorus' ? 1 : 0)) % st.prog.length];
      for (let b = 0; b < sec.bars; b++, bar++) {
        const T = t0 + b * bs;
        const deg = prog[b % prog.length];
        const chord = chordNotes(P.root - 12, P.mode, deg);
        const lastBar = b === sec.bars - 1;
        const sparse = type === 'intro' && b < 2 || type === 'outro' && b >= sec.bars - 2 || type === 'bridge' && b < sec.bars / 2;
        // drums
        if (!sparse || type === 'bridge') {
          for (let i = 0; i < 16; i++) {
            const sw = i % 2 ? st.swing * step * 4 : 0;
            const t = T + i * step + sw;
            for (const k in pat) {
              const ch = pat[k][i];
              if (ch === '.' || !ch) continue;
              if (type === 'bridge' && (k === 'k' || k === 'l') && b < sec.bars / 2) continue;
              const vel = (i % 4 === 0 ? 1 : 0.75) * (0.9 + r() * 0.1);
              I.drum(k === 'H' ? 'H' : ch, t, vel, st);
            }
          }
          if (lastBar && sec.bars >= 4 && type !== 'outro') I.fill(T + bs * 0.75, step, st); // fill into next section
        }
        // EDM riser / build
        if (st.edm && lastBar && sections[si + 1] && (sections[si + 1].type === 'chorus')) I.riser(T, bs);
        // bass
        if (st.bass !== 'none' && !(type === 'intro' && b < 2)) I.bass(st.bass, T, bs, step, midiHz(chord[0] - 12), full, st);
        // pad / chords
        if (st.pad || st.lead === 'piano' || st.lead === 'guitar' || st.lead === 'organ') I.chords(st, T, bs, step, chord.map(midiHz), full);
        // lead: motif in intro / chorus / bridge, call-and-response fills in verses (leave space for the singer)
        const m = motifs[type === 'drop' ? 'chorus' : type] || motifs.verse;
        const half = (b % 2) * 8;
        const vocal = sec.lines && sec.lines.length;
        for (let i = 0; i < 8; i++) {
          const d = m[half + i];
          if (d == null) continue;
          const stepPos = i * 2;
          if (vocal && type !== 'intro' && type !== 'outro') { if (b % 2 === 0 || i < 4) continue; } // only answer at the end of each 2-bar line
          const t = T + stepPos * step + (i % 2 ? st.swing * step * 4 : 0);
          const n = degMidi(d + (type === 'chorus' ? 2 : 0) + (chord[0] % 12 === P.root % 12 ? 0 : 0));
          I.lead(st.lead, t, step * (r() < 0.3 ? 4 : 2), midiHz(n), full ? 0.9 : 0.7);
        }
        // Khmer flavour: roneat/khim arpeggio sparkle on traditional styles
        if (['kantrum', 'romvong', 'pinpeat', 'wedding', 'lamleav'].includes(P.style) && full) {
          for (let i = 0; i < 4; i++) I.lead('khim', T + (i * 4 + 2) * step, step * 2, midiHz(chord[i % 3] + 24), 0.35);
        }
      }
      t0 += sec.bars * bs;
      if (onProgress) onProgress(0.05 + 0.15 * (si + 1) / sections.length);
    }

    // render unique notes (small separate contexts, a few at a time) and place them
    const uniq = new Map(); events.forEach((e) => { if (!uniq.has(e.key)) uniq.set(e.key, e); });
    const list = [...uniq.values()]; let done = 0;
    const one = async (e) => {
      const c2 = new OfflineAudioContext(4, Math.ceil(SR * e.len), SR);
      const mg = c2.createChannelMerger(4); mg.connect(c2.destination);
      const bus = [0, 1, 2, 3].map((i) => { const g = c2.createGain(); g.channelCount = 1; g.channelCountMode = 'explicit'; g.connect(mg, 0, i); return g; });
      const nb = c2.createBuffer(1, SR, SR); nb.copyToChannel(noise.getChannelData(0).subarray(0, SR), 0);
      const K = instruments(c2, nb, { drumBus: bus[0], instBus: bus[0], duckBus: bus[1], reverb: bus[2], delay: bus[3] });
      K[e.fn](...e.a.map((x) => (x === '§' ? st : x)));
      e.buf = await c2.startRendering();
      if (onProgress) onProgress(0.05 + 0.2 * (++done / list.length));
    };
    for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map(one));
    const sp = ctx.createChannelSplitter(4); // one shared splitter for every note
    sp.connect(instBus, 0); sp.connect(duckBus, 1); sp.connect(reverb, 2); sp.connect(delay, 3);
    for (const e of events) { const b = uniq.get(e.key).buf; later(e.t, () => { const src = ctx.createBufferSource(); src.buffer = b; src.connect(sp); src.start(e.t); }); }

    // vocals: [{buffer, time, gain, pan, double, fx:'ai'|'me'}]
    if (vocals && vocals.length) addVocals(ctx, vocals, master, reverb, delay, later);

    const W = 2;
    jobs.sort((a, b) => a.t - b.t);
    let ji = 0;
    const runUntil = (end) => { while (ji < jobs.length && jobs[ji].t < end) jobs[ji++].fn(); };
    runUntil(W + 0.2);
    for (let w = W; w < dur; w += W) ctx.suspend(w - 0.2 > 0 ? Math.floor((w - 0.2) * SR / 128) * 128 / SR : 0).then(() => { runUntil(w + W + 0.2); ctx.resume(); });

    if (onProgress) onProgress(0.25);
    const buf = await ctx.startRendering();
    if (onProgress) onProgress(0.6);
    return buf;
  }

  function addVocals(ctx, vocals, master, reverb, delay, later) {
    const bus = ctx.createGain(); bus.gain.value = 1;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 110;
    const pres = ctx.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 3200; pres.gain.value = 3.5; pres.Q.value = 0.8;
    const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 9000; air.gain.value = 2;
    const vc = ctx.createDynamicsCompressor(); vc.threshold.value = -22; vc.ratio.value = 5; vc.attack.value = 0.003; vc.release.value = 0.12;
    const vg = ctx.createGain(); vg.gain.value = 1.5;
    bus.connect(hp); hp.connect(pres); pres.connect(air); air.connect(vc); vc.connect(vg); vg.connect(master);
    const rs = ctx.createGain(); rs.gain.value = 0.32; vg.connect(rs); rs.connect(reverb);
    const ds = ctx.createGain(); ds.gain.value = 0.12; vg.connect(ds); ds.connect(delay);
    const pan = (x, gv) => { const g = ctx.createGain(); g.gain.value = gv; const p = ctx.createStereoPanner(); p.pan.value = x; g.connect(p); p.connect(bus); return g; };
    const mid = pan(0, 1), left = pan(-0.4, 0.34), right = pan(0.4, 0.34);
    for (const v of vocals) {
      const play = (delaySec, dest, gain) => {
        const t = v.time + delaySec;
        later(Math.max(0, t), () => {
          const s = ctx.createBufferSource(); s.buffer = v.buffer;
          let node = s; if (gain && gain !== 1) { const g = ctx.createGain(); g.gain.value = gain; s.connect(g); node = g; }
          node.connect(dest);
          s.start(Math.max(0, t), Math.max(0, -t));
        });
      };
      play(0, mid, v.gain || 1);
      if (v.double) { play(0.024, left); play(0.037, right); }
    }
  }

  // ---------- instruments ----------
  function instruments(ctx, noise, B) {
    const env = (g, t, a, peak, d, sus = 0.0001) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + a + d); };
    const osc = (type, f, t, stop) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(stop); return o; };
    const nz = (t, stop) => { const s = ctx.createBufferSource(); s.buffer = noise; s.start(t, Math.random() * 1.5); s.stop(stop); return s; };
    const to = (node, dest, gain) => { const g = ctx.createGain(); g.gain.value = gain; node.connect(g); g.connect(dest); return g; };

    function drum(ch, t, vel, st) {
      switch (ch) {
        case 'k': { const o = osc('sine', 160, t, t + 0.5); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); const g = ctx.createGain(); env(g, t, 0.002, 1.1 * vel, 0.38); o.connect(g); g.connect(B.drumBus);
          const c = osc('triangle', 900, t, t + 0.02); const cg = ctx.createGain(); env(cg, t, 0.001, 0.25 * vel, 0.015); c.connect(cg); cg.connect(B.drumBus);
          if (st.edm) { B.duckBus.gain.setValueAtTime(0.25, t); B.duckBus.gain.linearRampToValueAtTime(1, t + 0.22); } break; }
        case 's': { const n = nz(t, t + 0.25); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1400; const g = ctx.createGain(); env(g, t, 0.001, 0.55 * vel, 0.18); n.connect(f); f.connect(g); g.connect(B.drumBus); to(g, B.reverb, 0.3);
          const o = osc('triangle', 190, t, t + 0.12); const og = ctx.createGain(); env(og, t, 0.001, 0.4 * vel, 0.09); o.connect(og); og.connect(B.drumBus); break; }
        case 'c': { for (let i = 0; i < 3; i++) { const tt = t + i * 0.011; const n = nz(tt, tt + 0.2); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.2; const g = ctx.createGain(); env(g, tt, 0.001, (i === 2 ? 0.7 : 0.4) * vel, i === 2 ? 0.16 : 0.01); n.connect(f); f.connect(g); g.connect(B.drumBus); to(g, B.reverb, 0.4); } break; }
        case 'h': case 'o': { const open = ch === 'o'; const n = nz(t, t + (open ? 0.35 : 0.08)); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500; const g = ctx.createGain(); env(g, t, 0.001, (open ? 0.22 : 0.16) * vel, open ? 0.28 : 0.04); n.connect(f); f.connect(g); g.connect(B.drumBus); break; }
        case 'x': { // chhing — small Khmer cymbals: inharmonic metallic partials, bright ring
          for (const [fq, a] of [[3170, 0.12], [4420, 0.09], [6710, 0.07], [8350, 0.05]]) { const o = osc('sine', fq, t, t + 0.6); const g = ctx.createGain(); env(g, t, 0.001, a * vel, 0.45); o.connect(g); g.connect(B.drumBus); to(g, B.reverb, 0.5); }
          const n = nz(t, t + 0.05); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 9000; const g = ctx.createGain(); env(g, t, 0.001, 0.12 * vel, 0.03); n.connect(f); f.connect(g); g.connect(B.drumBus); break; }
        case 'l': case 'H': { // skor (Khmer hand drum): low open tone / high slap
          const lo = ch === 'l'; const o = osc('sine', lo ? 115 : 240, t, t + 0.5); o.frequency.exponentialRampToValueAtTime(lo ? 82 : 190, t + 0.15);
          const g = ctx.createGain(); env(g, t, 0.002, (lo ? 0.9 : 0.55) * vel, lo ? 0.35 : 0.12); o.connect(g); g.connect(B.drumBus); to(g, B.reverb, 0.2);
          const n = nz(t, t + 0.04); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = lo ? 900 : 2500; const ng = ctx.createGain(); env(ng, t, 0.001, 0.25 * vel, 0.025); n.connect(f); f.connect(ng); ng.connect(B.drumBus); break; }
      }
    }
    function fill(t, step, st) { const trad = !!st.trad; for (let i = 0; i < 4; i++) drum(trad ? (i % 2 ? 'H' : 'l') : i < 2 ? 's' : 'c', t + i * step, 0.6 + i * 0.12, st); }
    function riser(t, bs) { const n = nz(t, t + bs); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(9000, t + bs); const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + bs * 0.98); g.gain.setValueAtTime(0.0001, t + bs); n.connect(f); f.connect(g); g.connect(B.drumBus); to(g, B.reverb, 0.5); }

    function bass(kind, T, bs, step, f, full, st) {
      const hits = kind === '808' ? [0, 7, 10] : st.edm ? [2, 6, 10, 14] : kind === 'gong' ? [0, 8] : full ? [0, 6, 8, 14] : [0, 8];
      hits.forEach((h, i) => {
        const t = T + h * step, len = kind === '808' ? step * (i === 0 ? 7 : 3) : kind === 'gong' ? step * 8 : step * (st.edm ? 1.8 : 3.5);
        if (kind === '808') { const o = osc('sine', f * 1.5, t, t + len + 0.1); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); const sat = ctx.createWaveShaper(); sat.curve = drive(2.5); const g = ctx.createGain(); env(g, t, 0.003, 0.85, len, 0.3); g.gain.setTargetAtTime(0.0001, t + len, 0.05); o.connect(sat); sat.connect(g); g.connect(B.instBus); return; }
        if (kind === 'gong') { [1, 2.76, 5.4].forEach((m, k) => { const o = osc('sine', f * 2 * m, t, t + 2.5); const g = ctx.createGain(); env(g, t, 0.004, [0.5, 0.15, 0.06][k], 2.2); o.connect(g); g.connect(B.instBus); to(g, B.reverb, 0.4); }); return; }
        const o = osc(kind === 'saw' ? 'sawtooth' : kind === 'sine' ? 'sine' : 'triangle', f, t, t + len + 0.2);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(kind === 'saw' ? 900 : 1600, t); lp.frequency.exponentialRampToValueAtTime(220, t + len);
        const g = ctx.createGain(); env(g, t, 0.006, kind === 'sine' ? 0.8 : 0.55, len, 0.2); g.gain.setTargetAtTime(0.0001, t + len, 0.04);
        o.connect(lp); lp.connect(g); g.connect(st.edm ? B.duckBus : B.instBus);
        const sub = osc('sine', f / 2, t, t + len + 0.2); const sg = ctx.createGain(); env(sg, t, 0.006, 0.35, len, 0.15); sg.gain.setTargetAtTime(0.0001, t + len, 0.04); sub.connect(sg); sg.connect(B.instBus);
      });
    }

    function chords(st, T, bs, step, fs, full) {
      const kind = st.lead === 'piano' ? 'piano' : st.lead === 'guitar' ? 'guitar' : st.lead === 'organ' ? 'organ' : 'pad';
      if (kind === 'pad') {
        fs.forEach((f) => [-7, 7].forEach((dt) => { const o = osc('sawtooth', f * 2, T, T + bs + 0.3); o.detune.value = dt; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = full ? 2200 : 1200; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, T); g.gain.linearRampToValueAtTime(0.05, T + 0.25); g.gain.setValueAtTime(0.05, T + bs - 0.05); g.gain.linearRampToValueAtTime(0.0001, T + bs + 0.25); o.connect(lp); lp.connect(g); g.connect(B.duckBus); }));
        if (st.edm && full) for (let i = 0; i < 8; i++) { const t = T + (i * 2 + 1) * step; fs.forEach((f) => { const o = osc('sawtooth', f * 4, t, t + step * 1.2); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3500; const g = ctx.createGain(); env(g, t, 0.003, 0.05, step); o.connect(lp); lp.connect(g); g.connect(B.duckBus); }); }
        return;
      }
      const hits = kind === 'guitar' ? [0, 3, 6, 8, 11, 14] : kind === 'organ' ? [2, 6, 10, 14] : full ? [0, 6, 8, 12] : [0, 8];
      hits.forEach((h) => {
        const t = T + h * step;
        fs.forEach((f, i) => {
          const tt = t + (kind === 'guitar' ? i * 0.012 : 0);
          if (kind === 'organ') { [1, 2, 4].forEach((m, k) => { const o = osc('sine', f * 2 * m, tt, tt + step * 1.6); const g = ctx.createGain(); env(g, tt, 0.004, [0.06, 0.04, 0.02][k], step * 1.4, 0.02); o.connect(g); g.connect(B.instBus); }); return; }
          if (kind === 'piano') { pianoNote(tt, f * 2, full ? 0.11 : 0.08, step * 6); return; }
          const o = osc('sawtooth', f * 2, tt, tt + 0.6); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(st.km === 'រ៉ុក' ? 2500 : 3200, tt); lp.frequency.exponentialRampToValueAtTime(600, tt + 0.4);
          const sat = ctx.createWaveShaper(); sat.curve = drive(st.km === 'រ៉ុក' ? 6 : 1.2); const g = ctx.createGain(); env(g, tt, 0.002, 0.07, 0.45); o.connect(lp); lp.connect(sat); sat.connect(g); g.connect(B.instBus);
        });
      });
    }
    function pianoNote(t, f, a, len) { [1, 2, 3, 4.02].forEach((m, k) => { const o = osc('sine', f * m, t, t + len + 0.1); const g = ctx.createGain(); env(g, t, 0.003, a / (k * 1.8 + 1), len / (k + 1)); o.connect(g); g.connect(B.instBus); }); }

    function lead(kind, t, len, f, vel) {
      const send = (g, rv, dl) => { to(g, B.reverb, rv); if (dl) to(g, B.delay, dl); };
      switch (kind) {
        case 'tro': case 'khaen': { // bowed two-string fiddle (tro) / free-reed mouth organ (khaen)
          const o = osc('sawtooth', f * 0.97, t, t + len + 0.15); o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
          const lfo = osc('sine', kind === 'tro' ? 5.6 : 4, t, t + len + 0.15); const lg = ctx.createGain(); lg.gain.value = f * (kind === 'tro' ? 0.012 : 0.004); lfo.connect(lg); lg.connect(o.frequency);
          const bp = ctx.createBiquadFilter(); bp.type = kind === 'tro' ? 'bandpass' : 'lowpass'; bp.frequency.value = kind === 'tro' ? 1500 : 2200; bp.Q.value = kind === 'tro' ? 1.6 : 0.7;
          const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * vel, t + 0.05); g.gain.setValueAtTime(0.14 * vel, t + len); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.12);
          o.connect(bp); bp.connect(g); g.connect(B.instBus); send(g, 0.35, 0.1);
          if (kind === 'khaen') { const o2 = osc('square', f / 2, t, t + len + 0.15); const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.linearRampToValueAtTime(0.025 * vel, t + 0.05); g2.gain.linearRampToValueAtTime(0.0001, t + len + 0.12); o2.connect(bp); bp.connect(g2); g2.connect(B.instBus); }
          break; }
        case 'khim': case 'roneat': case 'bell': { // hammered dulcimer / xylophone / bell (FM)
          const ratio = kind === 'roneat' ? 4 : kind === 'bell' ? 3.5 : 2.01;
          const car = osc('sine', f, t, t + 1.4), mod = osc('sine', f * ratio, t, t + 1.4); const mg = ctx.createGain(); mg.gain.setValueAtTime(f * (kind === 'bell' ? 3 : 2), t); mg.gain.exponentialRampToValueAtTime(1, t + (kind === 'roneat' ? 0.15 : 0.5)); mod.connect(mg); mg.connect(car.frequency);
          const g = ctx.createGain(); env(g, t, 0.002, 0.2 * vel, kind === 'roneat' ? 0.35 : 1.1); car.connect(g); g.connect(B.instBus); send(g, 0.4, 0.18);
          if (kind === 'roneat') { const t2 = t + len / 2; const c2 = osc('sine', f, t2, t2 + 0.4); const g2 = ctx.createGain(); env(g2, t2, 0.002, 0.1 * vel, 0.25); c2.connect(g2); g2.connect(B.instBus); } // tremolo double-strike
          break; }
        case 'chapei': { // plucked long-neck lute: bright pluck with fast decay + slight bend
          const o = osc('sawtooth', f * 1.01, t, t + 0.9); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(4000, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.5);
          const g = ctx.createGain(); env(g, t, 0.002, 0.2 * vel, 0.7); o.connect(lp); lp.connect(g); g.connect(B.instBus); send(g, 0.3, 0); break; }
        case 'piano': pianoNote(t, f, 0.16 * vel, Math.max(len * 2, 0.6)); break;
        case 'guitar': case 'pluck': { const o = osc(kind === 'guitar' ? 'sawtooth' : 'square', f, t, t + 0.8); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(kind === 'guitar' ? 2800 : 5000, t); lp.frequency.exponentialRampToValueAtTime(400, t + 0.35); const g = ctx.createGain(); env(g, t, 0.002, 0.14 * vel, 0.5); o.connect(lp); lp.connect(g); g.connect(B.instBus); send(g, 0.3, 0.2); break; }
        case 'organ': { [1, 2, 3].forEach((m, k) => { const o = osc('sine', f * m, t, t + len + 0.05); const g = ctx.createGain(); env(g, t, 0.005, [0.12, 0.06, 0.03][k] * vel, len, 0.05); g.gain.setTargetAtTime(0.0001, t + len, 0.03); o.connect(g); g.connect(B.instBus); send(g, 0.25, 0); }); break; }
        default: { // saw lead (EDM)
          [-10, 10].forEach((dt) => { const o = osc('sawtooth', f, t, t + len + 0.1); o.detune.value = dt; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(1200, t + len); const g = ctx.createGain(); env(g, t, 0.005, 0.07 * vel, len, 0.02); g.gain.setTargetAtTime(0.0001, t + len, 0.03); o.connect(lp); lp.connect(g); g.connect(B.duckBus); send(g, 0.3, 0.25); });
        }
      }
    }
    return { drum, fill, riser, bass, chords, lead };
  }

  async function buildKit(noiseSrc) {
    const names = ['k', 's', 'c', 'h', 'o', 'x', 'l', 'H'], slot = 0.8;
    const kctx = new OfflineAudioContext(1, Math.ceil(SR * slot * names.length), SR);
    const sink = kctx.createGain(); sink.gain.value = 0; sink.connect(kctx.destination); // reverb/delay sends are re-added per hit
    const out = kctx.createGain(); out.connect(kctx.destination);
    const nb = kctx.createBuffer(1, noiseSrc.length, SR); nb.copyToChannel(noiseSrc.getChannelData(0), 0);
    const KI = instruments(kctx, nb, { drumBus: out, instBus: sink, duckBus: sink, reverb: sink, delay: sink });
    names.forEach((n, i) => KI.drum(n, i * slot + 0.001, 1, {}));
    const all = (await kctx.startRendering()).getChannelData(0), kit = {};
    names.forEach((n, i) => { const len = Math.floor(SR * slot), b = new AudioBuffer({ length: len, numberOfChannels: 1, sampleRate: SR }); b.copyToChannel(all.subarray(i * len, (i + 1) * len), 0); kit[n] = b; });
    return kit;
  }
  function noiseBuf(ctx) { const b = ctx.createBuffer(1, SR * 2, SR); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  function impulse(ctx, sec, decay) { const len = Math.floor(SR * sec), b = ctx.createBuffer(2, len, SR); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); } return b; }
  function drive(k) { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } return c; }

  return { STYLES, plan, render, barSec, hash, rng };
})();
