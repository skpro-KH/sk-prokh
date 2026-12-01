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

  // split a line into sung phrases (by spaces / punctuation), merging tiny bits
  function chunks(line) {
    let parts = line.split(/[\s,.!?។៕\-–]+/).filter(Boolean);
    const out = [];
    for (const p of parts) { if (out.length && (out[out.length - 1].length < 4 || p.length < 3)) out[out.length - 1] += ' ' + p; else out.push(p); }
    // very long phrase with no spaces: leave as is (TTS reads it naturally)
    return out.slice(0, 10);
  }

  // melody contour (TTS pitch in Hz relative to normal voice) — gives the AI voice a sung shape
  const CONTOUR = {
    verse: [0, 8, 14, 6, -2, 10, 4, -6],
    chorus: [16, 24, 30, 20, 12, 26, 18, 10],
    bridge: [6, 14, 2, 20, 10, 24, 8, 0],
    intro: [8, 12, 4, 0], outro: [6, 2, -4, -8],
  };

  // ---------- TTS ----------
  const ttsCache = new Map();
  let decodeCtx = null;
  async function tts(text, voice, pitch, rate) {
    const key = [text, voice, pitch, rate].join('|');
    if (ttsCache.has(key)) return ttsCache.get(key);
    let ab;
    if (window.EdgeTTS && EdgeTTS.native) {
      ab = await EdgeTTS.speak(text, voice, rate, pitch); // straight to Microsoft from the phone
    } else {
      const host = getHost();
      if (!host) throw new Error('មិនទាន់កំណត់ Server សំឡេង');
      let r;
      try { r = await fetch(host + '/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice, pitch: Math.round(pitch), rate: Math.round(rate) }) }); }
      catch { throw new Error('ត្រូវការអ៊ីនធឺណិតសម្រាប់សំឡេង AI'); }
      if (!r.ok) { let m = r.status; try { m = (await r.json()).error || m; } catch {} throw new Error('Server សំឡេង: ' + m); }
      ab = await r.arrayBuffer();
    }
    decodeCtx = decodeCtx || new OfflineAudioContext(1, 1, 44100);
    const buf = await decodeCtx.decodeAudioData(ab);
    const trimmed = trim(buf);
    ttsCache.set(key, trimmed);
    return trimmed;
  }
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
    let i = 0, done = 0; const res = new Array(items.length);
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k], k); done++; onEach && onEach(done / items.length); } }));
    return res;
  }

  // ---------- compose ----------
  // opts: {title, lyrics, style, voice:'f'|'m'|'none'|'me', bpm, seed}
  async function compose(opts, onProgress = () => {}) {
    const P = Music.plan(opts);
    const bs = Music.barSec(P.bpm), eighth = bs / 8;
    let secs = parseLyrics(opts.lyrics);
    const instrumental = opts.voice === 'none' || !secs.some((s) => s.lines.length);
    const sections = [];
    const vocals = [];
    const lineTimes = [];

    if (instrumental) {
      ['intro:4', 'verse:8', 'chorus:8', 'verse:8', 'chorus:8', 'bridge:4', 'chorus:8', 'outro:4'].forEach((x) => { const [type, bars] = x.split(':'); sections.push({ type, bars: +bars, lines: [] }); });
      return { P, sections, vocals, lineTimes };
    }

    // AI voice: synthesise every phrase first so we know how long each line is
    const rateBase = P.bpm >= 120 ? 12 : P.bpm <= 80 ? -8 : 0;
    const jobs = [];
    if (opts.voice === 'f' || opts.voice === 'm') {
      secs.forEach((s, si) => s.lines.forEach((ln, li) => chunks(ln).forEach((c, ci, arr) => {
        const cont = CONTOUR[s.type] || CONTOUR.verse;
        let pitch = cont[(li * 2 + ci) % cont.length] + (ci === arr.length - 1 && li % 2 ? -8 : 0);
        if (opts.voice === 'm') pitch = pitch * 0.8;
        jobs.push({ si, li, ci, text: c, pitch: Math.max(-40, Math.min(45, pitch)), rate: rateBase });
      })));
      await pool(jobs, window.EdgeTTS && EdgeTTS.native ? 3 : 4, async (j) => { j.buf = await tts(j.text, VOICES[opts.voice], j.pitch, j.rate); }, (p) => onProgress(0.05 + p * 0.45, 'voice'));
    }

    sections.push({ type: 'intro', bars: 4, lines: [] });
    let t = 4 * bs;
    const fixedBars = bs * 2 >= 3.4 ? 2 : 4; // karaoke / own voice: fixed slot per line
    secs.forEach((s, si) => {
      if (s.type === 'intro' || s.type === 'outro') { if (s.lines.length === 0) return; }
      const sec = { type: s.type === 'intro' || s.type === 'outro' ? 'verse' : s.type, bars: 0, lines: [] };
      s.lines.forEach((ln, li) => {
        const my = jobs.filter((j) => j.si === si && j.li === li);
        let len = 0; const placed = [];
        if (my.length) {
          let cursor = eighth; // tiny pickup
          for (const j of my) {
            const at = Math.ceil((cursor - 1e-6) / eighth) * eighth;
            placed.push({ buf: j.buf, at });
            cursor = at + j.buf.duration + 0.03;
          }
          len = cursor;
        }
        let bars = my.length ? Math.max(2, Math.ceil(len / bs)) : fixedBars;
        if (bars % 2) bars++;
        lineTimes.push({ t, text: ln, type: sec.type });
        placed.forEach((p) => vocals.push({ buffer: p.buf, time: t + p.at, gain: 1, double: sec.type === 'chorus' }));
        sec.lines.push(ln);
        sec.bars += bars; t += bars * bs;
      });
      if (sec.bars) sections.push(sec);
    });
    sections.push({ type: 'outro', bars: 4, lines: [] });
    return { P, sections, vocals, lineTimes };
  }

  // ---------- export ----------
  function toMp3(buf, onProgress) {
    return new Promise((resolve) => {
      const enc = new lamejs.Mp3Encoder(2, buf.sampleRate, 160);
      const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
      const conv = (src, a, b) => { const o = new Int16Array(b - a); for (let i = a; i < b; i++) { const s = Math.max(-1, Math.min(1, src[i])); o[i - a] = s < 0 ? s * 0x8000 : s * 0x7fff; } return o; };
      const parts = []; const block = 1152 * 40; let i = 0;
      const step = () => {
        const end = Math.min(L.length, i + block * 8);
        for (; i < end; i += block) { const b = Math.min(L.length, i + block); const d = enc.encodeBuffer(conv(L, i, b), conv(R, i, b)); if (d.length) parts.push(d); }
        onProgress && onProgress(i / L.length);
        if (i < L.length) setTimeout(step, 0);
        else { const d = enc.flush(); if (d.length) parts.push(d); resolve(new Blob(parts, { type: 'audio/mpeg' })); }
      };
      step();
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

  return { compose, parseLyrics, toMp3, art, store, VOICES, getHost, tts };
})();
