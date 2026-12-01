/* Lyrics → song arrangement, AI voice (Khmer TTS from your SK ProKH server), export MP3, cover art, local storage */
window.Compose = (() => {
  const VOICES = { f: 'km-KH-SreymomNeural', m: 'km-KH-PisethNeural' };
  const getHost = () => (localStorage.getItem('ch_tts') || (window.License && License.STAT_HOST) || '').replace(/\/$/, '');

  // ---------- lyrics ----------
  const TAGS = { intro: 'intro', verse: 'verse', 'pre-chorus': 'verse', prechorus: 'verse', chorus: 'chorus', hook: 'chorus', refrain: 'chorus', bridge: 'bridge', drop: 'chorus', outro: 'outro', 'វគ្គ': 'verse', 'បន្ទរ': 'chorus' };
  function parseLyrics(text) {
    const secs = [];
    let cur = null;
    for (let raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const m = line.match(/^\[([^\]]+)\]$/);
      if (m) { const k = m[1].trim().toLowerCase().replace(/\s*\d+$/, ''); cur = { type: TAGS[k] || 'verse', lines: [] }; secs.push(cur); continue; }
      if (!cur) { cur = { type: 'verse', lines: [] }; secs.push(cur); }
      cur.lines.push(line.replace(/[\[\]]/g, '').slice(0, 160));
    }
    // no tags at all → verse 4 lines / chorus 4 lines alternating
    if (secs.length === 1 && secs[0].lines.length > 4) {
      const all = secs[0].lines; secs.length = 0;
      for (let i = 0; i < all.length; i += 4) secs.push({ type: (i / 4) % 2 ? 'chorus' : 'verse', lines: all.slice(i, i + 4) });
    }
    return secs.filter((s) => s.lines.length || s.type === 'intro' || s.type === 'outro');
  }

  // split a line into at most 2 sung phrases (fewer voice requests = much faster)
  function chunks(line) {
    const words = line.split(/[\s,!?។៕]+/).filter(Boolean);
    if (words.length < 2 || line.length < 14) return [words.join(' ') || line];
    let best = 1, diff = 1e9, acc = 0; const total = words.join('').length;
    words.forEach((w, i) => { acc += w.length; if (i < words.length - 1 && Math.abs(total / 2 - acc) < diff) { diff = Math.abs(total / 2 - acc); best = i + 1; } });
    return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }

  // melody contour (pitch in Hz relative to normal voice) — gives the AI voice a sung shape
  const CONTOUR = {
    verse: [0, 10, 6, -4, 12, 4, 8, -6],
    chorus: [18, 28, 22, 12, 26, 16, 24, 10],
    bridge: [8, 18, 4, 22, 12, 24, 6, 0],
    intro: [8, 12, 4, 0], outro: [6, 2, -4, -8],
  };

  // ---------- TTS (3 engines: Microsoft direct from phone · Android phone voice (offline) · server) ----------
  const ttsCache = new Map();
  let decodeCtx = null, workingEng = null;
  const reg = window.capacitorExports && window.capacitorExports.registerPlugin;
  const native = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && reg);
  const ATts = native ? reg('AndroidTts') : null;
  const ENG_NAME = { ms: 'Microsoft', android: 'សំឡេងទូរសព្ទ', server: 'Server' };
  const getEng = () => localStorage.getItem('ch_eng') || 'auto';
  const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
  const b64ToAb = (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  let aLock = Promise.resolve();
  async function rawTts(eng, text, voice, pitch, rate) {
    if (eng === 'ms') {
      if (!window.EdgeTTS || !EdgeTTS.native) throw new Error('មិនមាន');
      return await withTimeout(EdgeTTS.speak(text, voice, rate, pitch), 25000, 'អស់ពេល (គ្មានចម្លើយ)');
    }
    if (eng === 'android') {
      if (!ATts) throw new Error('មិនមាន');
      const male = voice === VOICES.m;
      const run = async () => {
        const r = await withTimeout(ATts.synth({ text, lang: 'km-KH', male, pitch: Math.max(0.5, Math.min(2, (male ? 0.82 : 1.08) * (1 + pitch / 110))), rate: Math.max(0.5, Math.min(2, 1 + rate / 100)) }), 20000, 'អស់ពេល');
        if (r && r.b64) return b64ToAb(r.b64);
        if (r && r.err === 'no_khmer') throw new Error('ទូរសព្ទមិនទាន់មានសំឡេងខ្មែរ (ដំឡើងក្នុង ការកំណត់)');
        if (r && r.err === 'no_engine') throw new Error('ទូរសព្ទគ្មានម៉ាស៊ីនសំឡេង (Google TTS)');
        throw new Error((r && r.err) || 'error');
      };
      const p = aLock.then(run, run); aLock = p.catch(() => {}); return p; // one at a time (pitch is global on Android)
    }
    const host = getHost();
    if (!host) throw new Error('មិនទាន់កំណត់ Server');
    let r;
    try { r = await withTimeout(fetch(host + '/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice, pitch: Math.round(pitch), rate: Math.round(rate) }) }), 25000, 'អស់ពេល'); }
    catch (e) { throw new Error(e.message === 'អស់ពេល' ? e.message : 'គ្មានអ៊ីនធឺណិត'); }
    if (!r.ok) { let m = r.status; try { m = (await r.json()).error || m; } catch {} throw new Error(String(m).slice(0, 80)); }
    return await r.arrayBuffer();
  }
  function engineOrder() {
    const e = getEng();
    if (e !== 'auto') return [e];
    const all = native ? ['ms', 'android', 'server'] : ['server'];
    return workingEng ? [workingEng, ...all.filter((x) => x !== workingEng)] : all;
  }
  async function tts(text, voice, pitch, rate) {
    const key = [text, voice, pitch, rate].join('|');
    if (ttsCache.has(key)) return ttsCache.get(key);
    let ab = null; const errs = [];
    for (const eng of engineOrder()) {
      try { ab = await rawTts(eng, text, voice, pitch, rate); workingEng = eng; break; }
      catch (e) { errs.push(ENG_NAME[eng] + ': ' + e.message); if (workingEng === eng) workingEng = null; }
    }
    if (!ab) throw new Error('សំឡេង AI មិនដំណើរការ — ' + errs.join(' | '));
    decodeCtx = decodeCtx || new OfflineAudioContext(1, 1, 32000);
    const trimmed = trim(await decodeCtx.decodeAudioData(ab));
    ttsCache.set(key, trimmed);
    return trimmed;
  }
  const lastEngine = () => workingEng;
  // cut silence at start/end of each phrase so it lands on the beat
  function trim(buf) {
    const d = buf.getChannelData(0), th = 0.015;
    let a = 0, b = d.length - 1;
    while (a < d.length && Math.abs(d[a]) < th) a++;
    while (b > a && Math.abs(d[b]) < th) b--;
    a = Math.max(0, a - 300); b = Math.min(d.length, b + 1200);
    if (b - a < 200) return buf;
    const out = new AudioBuffer({ length: b - a, numberOfChannels: 1, sampleRate: buf.sampleRate });
    out.getChannelData(0).set(d.subarray(a, b));
    return out;
  }
  async function pool(items, n, fn, onEach) {
    let i = 0, done = 0, failed = null; const res = new Array(items.length);
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length && !failed) { const k = i++; try { res[k] = await fn(items[k], k); } catch (e) { failed = e; } done++; onEach && onEach(done / items.length); } }));
    if (failed) throw failed;
    return res;
  }

  // ---------- compose ----------
  const MAX_SEC = 180; // songs are 3 minutes or shorter
  // opts: {title, lyrics, style, voice:'f'|'m'|'none'|'me', bpm, seed}
  async function compose(opts, onProgress = () => {}) {
    const P = Music.plan(opts);
    const bs = Music.barSec(P.bpm), eighth = bs / 8;
    const OUTRO = 2, TAIL = 2.5;
    const limit = MAX_SEC - TAIL - OUTRO * bs;
    let secs = parseLyrics(opts.lyrics);
    const instrumental = opts.voice === 'none' || !secs.some((s) => s.lines.length);
    const sections = [], vocals = [], lineTimes = [];
    let truncated = false;

    if (instrumental) {
      let t = 0;
      for (const x of ['intro:4', 'verse:8', 'chorus:8', 'verse:8', 'chorus:8', 'bridge:4', 'chorus:8', 'verse:8', 'chorus:8']) {
        const [type, bars] = x.split(':');
        if (t + +bars * bs > limit) break;
        sections.push({ type, bars: +bars, lines: [] }); t += +bars * bs;
      }
      sections.push({ type: 'outro', bars: OUTRO, lines: [] });
      return { P, sections, vocals, lineTimes, truncated };
    }

    const ai = opts.voice === 'f' || opts.voice === 'm';
    const fixedBars = bs * 2 >= 3.4 ? 2 : 4; // own voice: fixed slot per line
    const rateBase = P.bpm >= 120 ? 12 : P.bpm <= 80 ? -8 : 0;
    // 1) decide which lines fit in 3 minutes (estimate), so we never synthesise lines that get cut
    let est = 4 * bs; const keep = new Set();
    secs.forEach((s, si) => s.lines.forEach((ln, li) => {
      let bars = ai ? Math.max(2, Math.ceil((ln.length * 0.085 * (1 - rateBase / 100) + 0.5) / bs)) : fixedBars; if (bars % 2) bars++;
      if (est + bars * bs <= limit) { keep.add(si + ':' + li); est += bars * bs; } else truncated = true;
    }));
    // 2) AI voice for the kept lines
    const jobs = [];
    if (ai) {
      secs.forEach((s, si) => s.lines.forEach((ln, li) => { if (!keep.has(si + ':' + li)) return; chunks(ln).forEach((c, ci, arr) => {
        const cont = CONTOUR[s.type] || CONTOUR.verse;
        let pitch = cont[(li * 2 + ci) % cont.length] + (ci === arr.length - 1 && li % 2 ? -8 : 0);
        if (opts.voice === 'm') pitch *= 0.8;
        jobs.push({ si, li, ci, text: c, pitch: Math.round(Math.max(-40, Math.min(45, pitch))), rate: rateBase });
      }); }));
      await pool(jobs, native ? 4 : 6, async (j) => { j.buf = await tts(j.text, VOICES[opts.voice], j.pitch, j.rate); }, (p) => onProgress(0.03 + p * 0.42, 'voice'));
    }
    // 3) place every line on the beat
    sections.push({ type: 'intro', bars: 4, lines: [] });
    let t = 4 * bs;
    secs.forEach((s, si) => {
      const sec = { type: s.type === 'intro' || s.type === 'outro' ? 'verse' : s.type, bars: 0, lines: [] };
      s.lines.forEach((ln, li) => {
        if (!keep.has(si + ':' + li)) return;
        const my = jobs.filter((j) => j.si === si && j.li === li);
        let len = 0; const placed = [];
        if (my.length) {
          let cursor = eighth;
          for (const j of my) { const at = Math.ceil((cursor - 1e-6) / eighth) * eighth; placed.push({ buf: j.buf, at }); cursor = at + j.buf.duration + 0.06; }
          len = cursor;
        }
        let bars = my.length ? Math.max(2, Math.ceil(len / bs)) : fixedBars;
        if (bars % 2) bars++;
        if (t + bars * bs > limit) { truncated = true; return; }
        lineTimes.push({ t, text: ln, type: sec.type });
        placed.forEach((p) => vocals.push({ buffer: p.buf, time: t + p.at, gain: 1, double: sec.type === 'chorus' }));
        sec.lines.push(ln); sec.bars += bars; t += bars * bs;
      });
      if (sec.bars) sections.push(sec);
    });
    sections.push({ type: 'outro', bars: OUTRO, lines: [] });
    return { P, sections, vocals, lineTimes, truncated };
  }

  // ---------- export ----------
  function toWav(buf) {
    const ch = buf.numberOfChannels, len = buf.length, sr = buf.sampleRate;
    const out = new Int16Array(len * ch); const d = [...Array(ch)].map((_, c) => buf.getChannelData(c));
    for (let i = 0, k = 0; i < len; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, d[c][i])); out[k++] = s < 0 ? s * 0x8000 : s * 0x7fff; }
    const h = new DataView(new ArrayBuffer(44)); const w = (o, s) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); h.setUint32(4, 36 + out.byteLength, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, ch, true);
    h.setUint32(24, sr, true); h.setUint32(28, sr * ch * 2, true); h.setUint16(32, ch * 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, out.byteLength, true);
    return new Blob([h, out], { type: 'audio/wav' });
  }
  // MP3 in a background worker (the song can already be played while it encodes)
  function toMp3(buf, onProgress) {
    return new Promise((resolve, reject) => {
      const L = buf.getChannelData(0).slice(), R = (buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0)).slice();
      let wk;
      try { wk = new Worker('js/mp3worker.js'); } catch (e) { return reject(e); }
      wk.onmessage = (e) => { if (e.data.p != null) onProgress && onProgress(e.data.p); else { wk.terminate(); resolve(e.data.blob); } };
      wk.onerror = (e) => { wk.terminate(); reject(new Error(e.message || 'mp3')); };
      wk.postMessage({ L, R, sr: buf.sampleRate, kbps: 128 }, [L.buffer, R.buffer]);
    });
  }

  // ---------- cover art (drawn on the phone) ----------
  function art(title, style, seed = 0) {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    const st = Music.STYLES[style] || Music.STYLES.pop;
    const r = Music.rng(Music.hash(title + style + seed));
    const [h1, h2] = st.hue; const hj = Math.floor(r() * 40 - 20);
    const bg = g.createLinearGradient(0, 0, S * r(), S);
    bg.addColorStop(0, `hsl(${h1 + hj},75%,${18 + r() * 10}%)`); bg.addColorStop(0.55, `hsl(${(h1 + h2) / 2 + hj},70%,${12 + r() * 8}%)`); bg.addColorStop(1, `hsl(${h2 + hj},80%,${8 + r() * 6}%)`);
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    // glow orb / sun
    const ox = S * (0.3 + r() * 0.4), oy = S * (0.28 + r() * 0.15), or = S * (0.16 + r() * 0.12);
    const orb = g.createRadialGradient(ox, oy, 0, ox, oy, or * 2.6);
    orb.addColorStop(0, `hsla(${h2 + 40},100%,80%,0.95)`); orb.addColorStop(0.25, `hsla(${h2 + 20},100%,62%,0.7)`); orb.addColorStop(1, 'hsla(0,0%,0%,0)');
    g.fillStyle = orb; g.fillRect(0, 0, S, S);
    // sun rays or rings
    g.save(); g.translate(ox, oy); g.globalAlpha = 0.12; g.strokeStyle = '#fff';
    if (st.edm || r() < 0.4) { for (let i = 1; i < 9; i++) { g.lineWidth = 2 + r() * 4; g.beginPath(); g.arc(0, 0, or * (0.8 + i * 0.35), 0, Math.PI * 2); g.stroke(); } }
    else { for (let i = 0; i < 36; i++) { g.rotate(Math.PI / 18); g.fillStyle = '#fff'; g.fillRect(or * 1.1, -3, S, 6); } }
    g.restore();
    // stars / sparkles
    for (let i = 0; i < 120; i++) { g.globalAlpha = r() * 0.8; g.fillStyle = '#fff'; const s = r() * 2.6; g.fillRect(r() * S, r() * S * 0.7, s, s); }
    g.globalAlpha = 1;
    // landscape: temple silhouette for Khmer traditional styles, waves / city for modern
    const trad = ['kantrum', 'romvong', 'pinpeat', 'wedding', 'chapei', 'lamleav', 'saravan', 'oldies'].includes(style);
    const base = S * 0.78;
    for (let layer = 0; layer < 3; layer++) {
      g.fillStyle = `hsla(${h2 + hj},60%,${6 + layer * 4}%,${0.55 + layer * 0.2})`;
      g.beginPath(); g.moveTo(0, S);
      const yb = base + layer * 40 - 60;
      for (let x = 0; x <= S; x += 16) g.lineTo(x, yb + Math.sin(x / (120 + layer * 60) + r() * 0.2 + layer) * (24 + layer * 10) + r() * 6);
      g.lineTo(S, S); g.fill();
    }
    g.fillStyle = `hsla(${h2},70%,4%,0.95)`;
    if (trad) { // five lotus towers
      const cx = S * (0.35 + r() * 0.3), w = S * 0.5, by = base + 40;
      [[-0.42, 0.42], [-0.22, 0.6], [0, 0.85], [0.22, 0.6], [0.42, 0.42]].forEach(([dx, hh]) => { const x = cx + dx * w, h = S * 0.32 * hh, tw = S * 0.055 * (0.6 + hh); g.beginPath(); g.moveTo(x - tw, by); for (let k = 0; k <= 6; k++) { const yy = by - (h * k) / 6; const ww = tw * (1 - k / 7.5); g.lineTo(x - ww, yy); g.lineTo(x - ww * 0.82, yy - h / 14); } g.lineTo(x, by - h - S * 0.03); for (let k = 6; k >= 0; k--) { const yy = by - (h * k) / 6; const ww = tw * (1 - k / 7.5); g.lineTo(x + ww * 0.82, yy - h / 14); g.lineTo(x + ww, yy); } g.closePath(); g.fill(); });
      g.fillRect(cx - w * 0.55, by - 6, w * 1.1, S - by + 6);
    } else { // equaliser skyline
      const n = 40, bw = S / n;
      for (let i = 0; i < n; i++) { const h = (0.08 + Math.pow(r(), 1.6) * 0.3) * S * (1 - Math.abs(i - n / 2) / n); g.fillRect(i * bw + 2, base + 70 - h, bw - 4, h + S); }
    }
    // grain
    const id = g.getImageData(0, 0, S, S), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(id, 0, 0);
    // title
    const t = String(title || '').trim() || 'ច្រៀង AI';
    let fs = 118; g.font = `700 ${fs}px KP, sans-serif`;
    while (g.measureText(t).width > S * 0.86 && fs > 48) { fs -= 6; g.font = `700 ${fs}px KP, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const ty = S * 0.6;
    g.shadowColor = `hsla(${h2 + 30},100%,60%,0.9)`; g.shadowBlur = 40; g.fillStyle = '#fff'; g.fillText(t, S / 2, ty);
    g.shadowBlur = 0;
    g.font = `600 38px KP, sans-serif`; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText((st.emoji || '') + '  ' + st.km, S / 2, ty + 64);
    g.font = `600 26px KP, sans-serif`; g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillText('ច្រៀង AI', S / 2, S - 36);
    return c.toDataURL('image/jpeg', 0.88);
  }

  // ---------- storage (IndexedDB) ----------
  let dbp = null;
  const db = () => (dbp = dbp || new Promise((res, rej) => { const r = indexedDB.open('chrieng', 1); r.onupgradeneeded = () => { r.result.createObjectStore('songs', { keyPath: 'id' }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('songs', mode); const st = t.objectStore('songs'); const out = fn(st); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }); };
  const store = {
    put: (s) => tx('readwrite', (st) => st.put(s)),
    del: (id) => tx('readwrite', (st) => st.delete(id)),
    all: async () => { const d = await db(); return new Promise((res) => { const out = []; const c = d.transaction('songs').objectStore('songs').openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out.push(cur.value); cur.continue(); } else res(out.sort((a, b) => b.created - a.created)); }; }); },
  };

  return { compose, parseLyrics, toMp3, toWav, art, store, VOICES, getHost, tts, lastEngine, ATts, native, MAX_SEC };
})();
