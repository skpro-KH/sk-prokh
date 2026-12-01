/* ច្រៀង AI — mobile app (Capacitor WebView, no build step) */
(() => {
  'use strict';

  // ---------- setup ----------
  const Cap = window.Capacitor;
  const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  // Native plugins (registered by name; methods are forwarded to the Android side)
  const reg = window.capacitorExports && window.capacitorExports.registerPlugin;
  const P = isNative && reg ? Object.fromEntries(['App', 'Filesystem', 'Share', 'StatusBar', 'SplashScreen'].map((n) => [n, reg(n)])) : {};
  const API = (isNative || !location.protocol.startsWith('http') ? (window.APP_CONFIG || {}).API_BASE || '' : '').replace(/\/$/, '');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kmNum = (n) => String(n).replace(/\d/g, (d) => '០១២៣៤៥៦៧៨៩'[d]);
  const fmtT = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem('ch_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('ch_' + k, JSON.stringify(v)); } catch {} },
  };

  const S = {
    token: store.get('token', ''),
    user: null,
    cfg: { styles: [], packages: [], cost: { song: 10, voice: 12, cover: 12, art: 2 }, currency: 'USD' },
    tab: 'create',
    songs: [],
    form: store.get('form', { title: '', lyrics: '', style: 'kantrum', vocal: 'f', extra: '', instrumental: false }),
    voice: { mode: 'voice', title: '', lyrics: '', style: 'remix', blob: null, name: '', url: '' },
    busy: false,
  };

  // ---------- api ----------
  async function api(path, opts = {}) {
    const headers = opts.headers || {};
    if (S.token) headers.Authorization = 'Bearer ' + S.token;
    if (opts.json) { headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(opts.json); }
    let r;
    try {
      r = await fetch(API + path, { method: opts.method || (opts.body ? 'POST' : 'GET'), headers, body: opts.body });
    } catch {
      throw new Error('មិនអាចភ្ជាប់ទៅ server បានទេ — សូមពិនិត្យអ៊ីនធឺណិត');
    }
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && S.token) { logout(); }
    if (!r.ok) { const e = new Error(j.error || 'មានបញ្ហា (' + r.status + ')'); e.status = r.status; throw e; }
    if (j.user) { S.user = j.user; paintCredits(); }
    return j;
  }

  function toast(msg, err) {
    $$('.toast').forEach((t) => t.remove());
    const t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }
  const fail = (e) => {
    if (e && e.status === 402) { toast('Credit មិនគ្រប់ — សូមបញ្ចូលបន្ថែម 💰', true); go('credits'); return; }
    toast((e && e.message) || 'មានបញ្ហា', true);
  };

  // ---------- auth ----------
  function logout() { S.token = ''; S.user = null; store.set('token', ''); renderAuth(); }

  function renderAuth(mode = 'login') {
    $('#app').innerHTML = `
      <div class="auth view">
        <div class="hero">
          <div class="logo">🎙️</div>
          <h2>ច្រៀង <span style="background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent">AI</span></h2>
          <p class="sub" style="margin-top:6px">សរសេរទំនុកច្រៀង → AI ច្រៀង និងបង្កើតភ្លេងដូចពិតៗ</p>
        </div>
        <div class="stack">
          ${mode === 'register' ? '<input class="input" id="a-name" placeholder="ឈ្មោះរបស់អ្នក" autocomplete="name">' : ''}
          <input class="input" id="a-phone" type="tel" inputmode="tel" placeholder="លេខទូរសព្ទ (ឧ. 012345678)" autocomplete="tel">
          <input class="input" id="a-pass" type="password" placeholder="ពាក្យសម្ងាត់ (យ៉ាងតិច ៦ តួ)" autocomplete="${mode === 'register' ? 'new-password' : 'current-password'}">
          <button class="btn primary" id="a-go">${mode === 'register' ? 'បង្កើតគណនី 🎁' : 'ចូលគណនី'}</button>
        </div>
        <a class="link" id="a-sw">${mode === 'register' ? 'មានគណនីរួចហើយ? ចូលនៅទីនេះ' : 'មិនទាន់មានគណនី? ចុះឈ្មោះ — ទទួល Credit ឥតគិតថ្លៃ'}</a>
      </div>`;
    $('#a-sw').onclick = () => renderAuth(mode === 'register' ? 'login' : 'register');
    $('#a-go').onclick = async () => {
      const btn = $('#a-go');
      btn.disabled = true;
      try {
        const j = await api('/api/auth/' + mode, { json: { phone: $('#a-phone').value, password: $('#a-pass').value, name: $('#a-name')?.value } });
        S.token = j.token; store.set('token', j.token);
        if (mode === 'register' && S.cfg.freeCredits) toast(`🎁 អ្នកទទួលបាន ${kmNum(S.cfg.freeCredits)} Credit ឥតគិតថ្លៃ!`);
        boot();
      } catch (e) { fail(e); btn.disabled = false; }
    };
  }

  // ---------- shell ----------
  function shell() {
    $('#app').innerHTML = `
      <div class="topbar">
        <div class="brand"><div class="logo">🎙️</div><div>ច្រៀង AI<small>បង្កើតបទចម្រៀងដោយ AI</small></div></div>
        <button class="credit-pill" id="cp"><span class="coin">₵</span><span id="cp-n">0</span><span class="plus">+</span></button>
      </div>
      <main id="main"></main>
      <nav class="tabs">
        <button data-t="create"><span class="ic">✍️</span>បង្កើត</button>
        <button data-t="voice"><span class="ic">🎤</span>សំឡេងខ្ញុំ</button>
        <button data-t="library"><span class="ic">🎵</span>បទរបស់ខ្ញុំ</button>
        <button data-t="credits"><span class="ic">💰</span>Credit</button>
      </nav>`;
    $('#cp').onclick = () => go('credits');
    $$('.tabs button').forEach((b) => (b.onclick = () => go(b.dataset.t)));
    paintCredits();
  }
  function paintCredits() { const n = $('#cp-n'); if (n && S.user) n.textContent = S.user.credits; const b = $('#bal-n'); if (b && S.user) b.textContent = S.user.credits; }

  function go(tab) {
    S.tab = tab;
    $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    const m = $('#main');
    m.scrollTop = 0;
    ({ create: viewCreate, voice: viewVoice, library: viewLibrary, credits: viewCredits })[tab](m);
  }

  const styleChips = (sel) =>
    `<div class="styles">${S.cfg.styles.map((s) => `<button class="style-chip ${s.key === sel ? 'on' : ''}" data-k="${s.key}"><span class="e">${s.emoji}</span>${esc(s.km)}</button>`).join('')}</div>`;
  function bindChips(root, cb) {
    $$('.style-chip', root).forEach((c) => (c.onclick = () => { $$('.style-chip', root).forEach((x) => x.classList.remove('on')); c.classList.add('on'); cb(c.dataset.k); }));
  }

  const SAMPLE = `[Intro]

[Verse]
រាត្រីនេះមេឃភ្លឺពន្លឺខែ
បងនឹកអូនរាល់ថ្ងៃមិនដែលភ្លេច
ខ្យល់រំភើយបក់មកទាំងល្ងាចព្រឹក
នាំក្លិនផ្កាម្លិះនឹកដល់ស្រីល្អ

[Chorus]
អូនអើយអូន ចិត្តបងនៅតែស្មោះ
ទោះឆ្ងាយប៉ុណ្ណា បេះដូងនៅជាប់អូន
រាំលេងជាមួយគ្នា ក្រោមពន្លឺខែរះ
សន្យាថាយើងពីរ នឹងមិនបែកគ្នា

[Bridge]
ឱ ឱ ឱ... ស្នេហ៍យើងភ្លឺដូចផ្កាយ

[Chorus]
អូនអើយអូន ចិត្តបងនៅតែស្មោះ
ទោះឆ្ងាយប៉ុណ្ណា បេះដូងនៅជាប់អូន

[Outro]`;

  // ---------- CREATE ----------
  function viewCreate(m) {
    const f = S.form;
    m.innerHTML = `<div class="view">
      <h1>សរសេរទំនុក <span class="g">AI ច្រៀងឲ្យ</span></h1>
      <p class="sub">បទពេញ ២ ជម្រើស មានអ្នកច្រៀង និងភ្លេងដូចពិត ក្នុងរយៈពេលប្រហែល ១-៣ នាទី</p>
      <div class="card">
        <div class="label">ចំណងជើងបទ</div>
        <input class="input" id="c-title" maxlength="80" placeholder="ឧ. ផ្កាយព្រឹកនៃក្តីស្នេហ៍" value="${esc(f.title)}">
      </div>
      <div class="card ${f.instrumental ? 'hidden' : ''}" id="lyr-card">
        <div class="label">ទំនុកច្រៀង (ប៉ារ៉ូល) <span class="hint" id="c-count">${kmNum(f.lyrics.length)}/៥០០០</span></div>
        <textarea class="textarea" id="c-lyrics" maxlength="5000" placeholder="សរសេរទំនុកច្រៀងរបស់អ្នកនៅទីនេះ…&#10;&#10;ប្រើ [Verse] [Chorus] ដើម្បីកំណត់វគ្គ">${esc(f.lyrics)}</textarea>
        <div class="tagbar">
          ${['Intro', 'Verse', 'Pre-Chorus', 'Chorus', 'Bridge', 'Outro'].map((t) => `<button data-tag="${t}">[${t}]</button>`).join('')}
          <button id="c-sample">📝 ឧទាហរណ៍</button>
        </div>
      </div>
      <div class="card">
        <div class="label">ចង្វាក់ភ្លេង <span class="hint">ជ្រើសរើស ១</span></div>
        ${styleChips(f.style)}
        <input class="input" id="c-extra" style="margin-top:10px" maxlength="300" placeholder="បន្ថែម (English): ឧ. fast, female duet, saxophone" value="${esc(f.extra)}">
      </div>
      <div class="card">
        <div class="label">អ្នកច្រៀង</div>
        <div class="seg" id="c-vocal">
          <button data-v="f" class="${!f.instrumental && f.vocal === 'f' ? 'on' : ''}">👩 សំឡេងស្រី</button>
          <button data-v="m" class="${!f.instrumental && f.vocal === 'm' ? 'on' : ''}">👨 សំឡេងប្រុស</button>
          <button data-v="i" class="${f.instrumental ? 'on' : ''}">🎹 ភ្លេងសុទ្ធ</button>
        </div>
      </div>
      <button class="btn primary" id="c-go">✨ បង្កើតបទចម្រៀង <span class="cost">₵ ${S.cfg.cost.song}</span></button>
      <p class="sub" style="text-align:center;margin-top:10px">បើបង្កើតមិនបាន Credit នឹងត្រូវប្រគល់ជូនវិញដោយស្វ័យប្រវត្តិ</p>
    </div>`;
    const save = () => store.set('form', S.form);
    const ta = $('#c-lyrics');
    $('#c-title').oninput = (e) => { f.title = e.target.value; save(); };
    ta.oninput = () => { f.lyrics = ta.value; $('#c-count').textContent = kmNum(ta.value.length) + '/៥០០០'; save(); };
    $('#c-extra').oninput = (e) => { f.extra = e.target.value; save(); };
    $$('[data-tag]', m).forEach((b) => (b.onclick = () => {
      const ins = (ta.selectionStart > 0 && ta.value[ta.selectionStart - 1] !== '\n' ? '\n\n' : '') + `[${b.dataset.tag}]\n`;
      ta.setRangeText(ins, ta.selectionStart, ta.selectionEnd, 'end'); ta.focus(); ta.oninput();
    }));
    $('#c-sample').onclick = () => { if (!ta.value.trim() || confirm('ជំនួសទំនុកបច្ចុប្បន្ន?')) { ta.value = SAMPLE; ta.oninput(); if (!f.title) { f.title = 'ពន្លឺខែនៃស្នេហ៍'; $('#c-title').value = f.title; save(); } } };
    bindChips(m, (k) => { f.style = k; save(); });
    $$('#c-vocal button').forEach((b) => (b.onclick = () => {
      $$('#c-vocal button').forEach((x) => x.classList.remove('on')); b.classList.add('on');
      f.instrumental = b.dataset.v === 'i'; if (!f.instrumental) f.vocal = b.dataset.v;
      $('#lyr-card').classList.toggle('hidden', f.instrumental); save();
    }));
    $('#c-go').onclick = async () => {
      const btn = $('#c-go');
      if (!f.title.trim()) return toast('សូមដាក់ចំណងជើងបទ', true);
      if (!f.instrumental && f.lyrics.trim().length < 10) return toast('សូមសរសេរទំនុកច្រៀង', true);
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> កំពុងផ្ញើទៅ AI…';
      try {
        const j = await api('/api/songs', { json: { title: f.title, lyrics: f.lyrics, style: f.style, extraStyle: f.extra, vocalGender: f.instrumental ? null : f.vocal, instrumental: f.instrumental } });
        S.songs.unshift(j.song);
        toast('🎶 AI កំពុងនិពន្ធបទរបស់អ្នក…');
        go('library'); startPoll();
      } catch (e) { fail(e); btn.disabled = false; btn.innerHTML = `✨ បង្កើតបទចម្រៀង <span class="cost">₵ ${S.cfg.cost.song}</span>`; }
    };
  }

  // ---------- MY VOICE ----------
  const rec = { stream: null, mr: null, chunks: [], ctx: null, an: null, raf: 0, t0: 0, tick: 0 };

  function viewVoice(m) {
    const v = S.voice;
    const cost = v.mode === 'cover' ? S.cfg.cost.cover : S.cfg.cost.voice;
    m.innerHTML = `<div class="view">
      <h1>ដាក់<span class="g">សំឡេងខ្លួនឯង</span></h1>
      <p class="sub">ថតសំឡេងច្រៀងរបស់អ្នក ឬជ្រើសឯកសារ — AI នឹងបង្កើតភ្លេងជុំវិញសំឡេងអ្នក ឬរីមិចជាចង្វាក់ថ្មី</p>
      <div class="seg" id="v-mode" style="margin-bottom:14px">
        <button data-m="voice" class="${v.mode === 'voice' ? 'on' : ''}">🎤 សំឡេងខ្ញុំ + ភ្លេង AI</button>
        <button data-m="cover" class="${v.mode === 'cover' ? 'on' : ''}">🔁 រីមិចបទ / Cover</button>
      </div>
      <div class="card">
        <div class="rec-wrap">
          <button class="rec-btn" id="v-rec">🎙️</button>
          <div class="rec-time" id="v-time">0:00</div>
          <div class="meter" id="v-meter">${'<i></i>'.repeat(24)}</div>
          <div class="sub" id="v-hint" style="margin:6px 0 0;text-align:center">${v.mode === 'voice' ? 'ចុចដើម្បីថត — ច្រៀងឲ្យច្បាស់ ក្នុងកន្លែងស្ងាត់ (ប្រើកាសល្អជាង)' : 'ថត ឬជ្រើសបទដែលចង់រីមិច (អតិបរមា ៨ នាទី)'}</div>
        </div>
        <label class="file-pick">📁 ឬជ្រើសឯកសារសំឡេងពីទូរសព្ទ<input type="file" id="v-file" accept="audio/*,video/mp4" hidden></label>
        <div id="v-prev">${v.url ? `<div class="sub" style="margin:12px 0 0">✅ ${esc(v.name)}</div><audio class="preview" controls src="${v.url}"></audio>` : ''}</div>
      </div>
      <div class="card">
        <div class="label">ចំណងជើងបទ</div>
        <input class="input" id="v-title" maxlength="80" placeholder="ឧ. បទរបស់ខ្ញុំ" value="${esc(v.title)}">
      </div>
      <div class="card">
        <div class="label">ចង្វាក់ភ្លេងដែលចង់បាន</div>
        ${styleChips(v.style)}
      </div>
      <div class="card">
        <div class="label">ទំនុកច្រៀង <span class="hint">ស្រេចចិត្ត — ជួយ AI ឲ្យត្រូវពាក្យ</span></div>
        <textarea class="textarea" id="v-lyrics" style="min-height:110px" maxlength="5000" placeholder="ទំនុកដែលអ្នកច្រៀង…">${esc(v.lyrics)}</textarea>
      </div>
      <button class="btn primary" id="v-go" ${v.blob ? '' : 'disabled'}>🚀 បង្កើតបទ <span class="cost">₵ ${cost}</span></button>
    </div>`;
    $$('#v-mode button').forEach((b) => (b.onclick = () => { v.mode = b.dataset.m; viewVoice(m); }));
    $('#v-title').oninput = (e) => (v.title = e.target.value);
    $('#v-lyrics').oninput = (e) => (v.lyrics = e.target.value);
    bindChips(m, (k) => (v.style = k));
    $('#v-file').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 25 * 1024 * 1024) return toast('ឯកសារធំពេក (អតិបរមា 25MB)', true);
      setVoiceBlob(file, file.name);
    };
    $('#v-rec').onclick = () => (rec.mr && rec.mr.state === 'recording' ? stopRec() : startRec());
    $('#v-go').onclick = submitVoice;
  }

  function setVoiceBlob(blob, name) {
    const v = S.voice;
    if (v.url) URL.revokeObjectURL(v.url);
    v.blob = blob; v.name = name; v.url = URL.createObjectURL(blob);
    if (S.tab === 'voice') {
      $('#v-prev').innerHTML = `<div class="sub" style="margin:12px 0 0">✅ ${esc(name)}</div><audio class="preview" controls src="${v.url}"></audio>`;
      $('#v-go').disabled = false;
    }
  }

  async function startRec() {
    try {
      rec.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch {
      return toast('សូមអនុញ្ញាតឲ្យប្រើមីក្រូហ្វូន (Settings → Apps → ច្រៀង AI → Permissions)', true);
    }
    rec.chunks = [];
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
    rec.mr = new MediaRecorder(rec.stream, type ? { mimeType: type } : undefined);
    rec.mr.ondataavailable = (e) => e.data.size && rec.chunks.push(e.data);
    rec.mr.onstop = finishRec;
    rec.mr.start(500);
    rec.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = rec.ctx.createMediaStreamSource(rec.stream);
    rec.an = rec.ctx.createAnalyser(); rec.an.fftSize = 64; src.connect(rec.an);
    const data = new Uint8Array(rec.an.frequencyBinCount);
    rec.t0 = Date.now();
    $('#v-rec').classList.add('on'); $('#v-rec').textContent = '⏹';
    const bars = $$('#v-meter i');
    const loop = () => {
      rec.an.getByteFrequencyData(data);
      bars.forEach((b, i) => (b.style.height = 4 + (data[i % data.length] / 255) * 36 + 'px'));
      const el = $('#v-time'); if (el) el.textContent = fmtT((Date.now() - rec.t0) / 1000);
      if (Date.now() - rec.t0 > 4 * 60 * 1000) return stopRec();
      rec.raf = requestAnimationFrame(loop);
    };
    loop();
  }
  function stopRec() {
    cancelAnimationFrame(rec.raf);
    if (rec.mr && rec.mr.state !== 'inactive') rec.mr.stop();
    rec.stream && rec.stream.getTracks().forEach((t) => t.stop());
    const b = $('#v-rec'); if (b) { b.classList.remove('on'); b.textContent = '🎙️'; }
    $$('#v-meter i').forEach((x) => (x.style.height = '4px'));
  }
  async function finishRec() {
    const raw = new Blob(rec.chunks, { type: rec.mr.mimeType || 'audio/webm' });
    const secs = (Date.now() - rec.t0) / 1000;
    if (secs < 6) { rec.ctx && rec.ctx.close(); return toast('ថតយ៉ាងតិច ៦ វិនាទី', true); }
    // Convert to WAV so the AI service accepts it everywhere
    try {
      const buf = await rec.ctx.decodeAudioData(await raw.arrayBuffer());
      setVoiceBlob(toWav(buf, 32000), `recording-${fmtT(secs).replace(':', 'm')}s.wav`);
    } catch {
      setVoiceBlob(raw, 'recording.' + (raw.type.includes('mp4') ? 'm4a' : 'webm'));
    }
    rec.ctx && rec.ctx.close();
  }
  function toWav(buf, rate) {
    // mixdown to mono + resample (linear) + 16-bit PCM
    const ch = buf.numberOfChannels, len = buf.length, src = new Float32Array(len);
    for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) src[i] += d[i] / ch; }
    const ratio = buf.sampleRate / rate, outLen = Math.floor(len / ratio), out = new Int16Array(outLen);
    let peak = 0; for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(src[i]));
    const gain = peak > 0 && peak < 0.5 ? 0.9 / peak : 1; // gentle normalise of quiet recordings
    for (let i = 0; i < outLen; i++) {
      const p = i * ratio, i0 = Math.floor(p), f = p - i0, s = (src[i0] * (1 - f) + (src[i0 + 1] || 0) * f) * gain;
      out[i] = Math.max(-1, Math.min(1, s)) * 0x7fff;
    }
    const v = new DataView(new ArrayBuffer(44));
    const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + out.byteLength, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, out.byteLength, true);
    return new Blob([v, out], { type: 'audio/wav' });
  }

  async function submitVoice() {
    const v = S.voice;
    if (!v.blob) return toast('សូមថតសំឡេង ឬជ្រើសឯកសារ', true);
    const btn = $('#v-go');
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> កំពុងបញ្ជូនសំឡេង…';
    try {
      const fd = new FormData();
      fd.append('audio', v.blob, v.name || 'voice.wav');
      fd.append('mode', v.mode); fd.append('title', v.title); fd.append('lyrics', v.lyrics); fd.append('style', v.style);
      const j = await api('/api/songs/voice', { body: fd });
      S.songs.unshift(j.song);
      toast('🎶 AI កំពុងបង្កើតភ្លេងជុំវិញសំឡេងអ្នក…');
      S.voice = { ...v, blob: null, url: '', name: '' };
      go('library'); startPoll();
    } catch (e) { fail(e); btn.disabled = false; btn.textContent = '🚀 ព្យាយាមម្តងទៀត'; }
  }

  // ---------- LIBRARY ----------
  const KIND = { lyrics: '✍️ ទំនុក', voice: '🎤 សំឡេងខ្ញុំ', cover: '🔁 រីមិច' };
  const styleName = (k) => (S.cfg.styles.find((s) => s.key === k) || {}).km || '';
  function statusBadge(s) {
    if (s.status === 'done') return '<span class="badge ok">✓ រួចរាល់</span>';
    if (s.status === 'failed') return '<span class="badge bad">✕ បរាជ័យ</span>';
    if (s.status === 'partial') return '<span class="badge wait">▶ អាចស្តាប់បាន…</span>';
    return '<span class="badge wait">⏳ កំពុងបង្កើត…</span>';
  }
  function viewLibrary(m) {
    if (!S.songs.length) {
      m.innerHTML = `<div class="view empty"><div class="big">🎼</div><p>មិនទាន់មានបទនៅឡើយ</p><button class="btn primary" id="l-new" style="max-width:260px;margin:0 auto">✨ បង្កើតបទដំបូង</button></div>`;
      $('#l-new').onclick = () => go('create');
      return;
    }
    m.innerHTML = `<div class="view"><h1>បទ<span class="g">របស់ខ្ញុំ</span></h1><p class="sub">${kmNum(S.songs.length)} បទ</p>
      ${S.songs.map((s) => {
        const wait = s.status === 'generating';
        return `<div class="song" data-id="${s.id}">
          <div class="cv" style="${s.cover_url ? `background-image:url('${esc(s.cover_url)}')` : ''}">${wait ? '<div class="gen-anim"><b></b><b></b><b></b><b></b></div>' : ''}</div>
          <div class="meta"><div class="t">${esc(s.title)}</div>
            <div class="s">${KIND[s.kind] || ''} · ${esc(styleName(s.style_key))}</div>
            <div style="margin-top:3px">${statusBadge(s)}</div>
            ${s.error ? `<div class="s" style="color:var(--bad)">${esc(s.error)}</div>` : ''}</div>
          ${s.tracks.length ? '<button class="play-mini">▶</button>' : ''}
        </div>`;
      }).join('')}</div>`;
    $$('.song', m).forEach((el) => (el.onclick = () => {
      const s = S.songs.find((x) => x.id === el.dataset.id);
      if (s && s.tracks.length) openPlayer(s);
      else if (s && s.status === 'failed') { if (confirm('លុបបទនេះ?')) api('/api/songs/' + s.id, { method: 'DELETE' }).then(() => { S.songs = S.songs.filter((x) => x !== s); go('library'); }); }
      else toast('⏳ AI នៅកំពុងបង្កើត… សូមរង់ចាំបន្តិច');
    }));
  }

  let pollT = 0;
  function startPoll() {
    clearTimeout(pollT);
    const pending = () => S.songs.some((s) => s.status === 'generating' || s.status === 'partial');
    if (!pending()) return;
    pollT = setTimeout(async () => {
      try {
        const j = await api('/api/songs');
        const before = S.songs.filter((s) => s.status !== 'done').map((s) => s.id);
        S.songs = j.songs;
        S.songs.filter((s) => s.status === 'done' && before.includes(s.id)).forEach((s) => toast(`🎉 បទ «${s.title}» រួចរាល់ហើយ!`));
        if (S.tab === 'library') viewLibrary($('#main'));
        if (S.player && S.player.song) { const ns = S.songs.find((x) => x.id === S.player.song.id); if (ns) refreshPlayer(ns); }
      } catch {}
      startPoll();
    }, 6000);
  }

  // ---------- PLAYER ----------
  S.player = null;
  function openPlayer(song) {
    closePlayer();
    const el = document.createElement('div');
    el.className = 'player';
    el.innerHTML = `
      <div class="blur-bg"></div>
      <div class="inner">
        <div class="p-top"><button class="icon-btn" id="p-x">⌄</button><div class="sub" style="margin:0">${KIND[song.kind] || ''}</div><button class="icon-btn" id="p-del">🗑</button></div>
        <div class="vinyl-wrap"><div class="vinyl-glow"></div><div class="vinyl"><div class="art"></div><div class="hole"></div></div></div>
        <div class="p-title">${esc(song.title)}</div>
        <div class="p-style">${esc(styleName(song.style_key))}</div>
        <div class="viz">${'<i></i>'.repeat(32)}</div>
        <input type="range" class="seek" min="0" max="1000" value="0">
        <div class="times"><span id="p-cur">0:00</span><span id="p-dur">0:00</span></div>
        <div class="ctrls"><button class="icon-btn" id="p-back">⏪</button><button class="big-play" id="p-play">▶</button><button class="icon-btn" id="p-fwd">⏩</button></div>
        <div class="vers"></div>
        <div class="p-wait hidden">⏳ កំពុងបញ្ចប់គុណភាពខ្ពស់…</div>
        <div class="actions">
          <button id="p-dl"><span>⬇️</span>ទាញយក</button>
          <button id="p-share"><span>📤</span>ចែករំលែក</button>
          <button id="p-art"><span>🎨</span>រូបក្រប ₵${S.cfg.cost.art}</button>
          <button id="p-again"><span>🔁</span>បង្កើតម្តងទៀត</button>
        </div>
        ${song.lyrics ? `<div class="lyrics">${esc(song.lyrics).replace(/\[([^\]]+)\]/g, '<span class="sec">— $1 —</span>')}</div>` : ''}
      </div>`;
    document.body.appendChild(el);
    const audio = new Audio();
    audio.preload = 'auto';
    S.player = { el, audio, song, idx: 0, raf: 0, h: new Array(32).fill(6) };

    $('#p-x', el).onclick = closePlayer;
    $('#p-play', el).onclick = () => (audio.paused ? audio.play().catch(() => toast('ចាក់មិនបាន', true)) : audio.pause());
    $('#p-back', el).onclick = () => (audio.currentTime = Math.max(0, audio.currentTime - 10));
    $('#p-fwd', el).onclick = () => (audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10));
    const seek = $('.seek', el);
    seek.oninput = () => audio.duration && (audio.currentTime = (seek.value / 1000) * audio.duration);
    audio.ontimeupdate = () => { if (audio.duration) seek.value = (audio.currentTime / audio.duration) * 1000; $('#p-cur', el).textContent = fmtT(audio.currentTime); };
    audio.onloadedmetadata = () => ($('#p-dur', el).textContent = fmtT(isFinite(audio.duration) ? audio.duration : S.player.song.tracks[S.player.idx]?.duration));
    audio.onplay = () => { el.classList.add('playing'); $('#p-play', el).textContent = '❚❚'; };
    audio.onpause = () => { el.classList.remove('playing'); $('#p-play', el).textContent = '▶'; };
    audio.onended = () => { if (S.player.idx < S.player.song.tracks.length - 1) { pickTrack(S.player.idx + 1, true); } };
    $('#p-dl', el).onclick = () => download();
    $('#p-share', el).onclick = () => share();
    $('#p-art', el).onclick = () => makeArt();
    $('#p-again', el).onclick = () => {
      const s = S.player.song;
      if (s.kind === 'lyrics') { S.form = { ...S.form, title: s.title, lyrics: s.lyrics || '', style: s.style_key || S.form.style }; store.set('form', S.form); closePlayer(); go('create'); }
      else { closePlayer(); go('voice'); }
    };
    $('#p-del', el).onclick = async () => {
      if (!confirm('លុបបទនេះ?')) return;
      await api('/api/songs/' + song.id, { method: 'DELETE' }).catch(fail);
      S.songs = S.songs.filter((x) => x.id !== song.id); closePlayer(); go('library');
    };
    refreshPlayer(song, true);
    vizLoop();
  }
  function refreshPlayer(song, first) {
    const p = S.player; if (!p) return;
    p.song = song;
    const cover = song.cover_url || song.tracks[0]?.image_url || '';
    $('.art', p.el).style.backgroundImage = cover ? `url('${cover}')` : 'var(--grad)';
    $('.blur-bg', p.el).style.backgroundImage = cover ? `url('${cover}')` : 'none';
    $('.vers', p.el).innerHTML = song.tracks.map((_, i) => `<button class="${i === p.idx ? 'on' : ''}" data-i="${i}">ជម្រើស ${kmNum(i + 1)}</button>`).join('');
    $$('.vers button', p.el).forEach((b) => (b.onclick = () => pickTrack(+b.dataset.i, true)));
    $('.p-wait', p.el).classList.toggle('hidden', song.status !== 'partial');
    if (first) pickTrack(0, false);
    else if (song.status === 'done' && p.audio.paused && p.usingStream) pickTrack(p.idx, false); // upgrade stream → final mp3
  }
  function pickTrack(i, play) {
    const p = S.player, t = p.song.tracks[i]; if (!t) return;
    p.idx = i;
    const src = t.audio_url || t.stream_audio_url;
    p.usingStream = !t.audio_url;
    const wasT = p.audio.src === src ? p.audio.currentTime : 0;
    p.audio.src = src; p.audio.currentTime = wasT;
    $$('.vers button', p.el).forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
    if (play) p.audio.play().catch(() => {});
  }
  function vizLoop() {
    const p = S.player; if (!p) return;
    const bars = $$('.viz i', p.el), t = performance.now() / 1000, on = !p.audio.paused;
    bars.forEach((b, i) => {
      const center = 1 - Math.abs(i - bars.length / 2) / (bars.length / 2);
      const beat = Math.pow(Math.max(0, Math.sin(t * 7.2)), 6); // ~ kick pulse
      const target = on ? 8 + center * 30 + Math.abs(Math.sin(t * (2 + i * 0.37) + i)) * 26 + beat * 22 * center + Math.random() * 10 : 6;
      p.h[i] += (target - p.h[i]) * 0.35;
      b.style.height = p.h[i].toFixed(1) + 'px';
      b.style.backgroundPosition = `0 ${(i / bars.length) * 100}%`;
    });
    p.raf = requestAnimationFrame(vizLoop);
  }
  function closePlayer() {
    const p = S.player; if (!p) return;
    cancelAnimationFrame(p.raf); p.audio.pause(); p.audio.src = ''; p.el.remove(); S.player = null;
  }
  async function download() {
    const p = S.player, t = p.song.tracks[p.idx];
    const url = t.audio_url || t.stream_audio_url;
    const name = (p.song.title || 'song').replace(/[\\/:*?"<>|]/g, '').slice(0, 60) + (p.song.tracks.length > 1 ? `-${p.idx + 1}` : '') + '.mp3';
    if (!t.audio_url) return toast('សូមរង់ចាំឲ្យបទរួចរាល់ទាំងស្រុងសិន', true);
    if (isNative && P.Filesystem && P.Filesystem.downloadFile) {
      toast('⬇️ កំពុងទាញយក…');
      try {
        await P.Filesystem.downloadFile({ url, path: 'ChriengAI/' + name, directory: 'DOCUMENTS', recursive: true });
        return toast('✅ រក្សាទុកក្នុង Documents/ChriengAI/' + name);
      } catch (e) { console.warn(e); }
    }
    const a = document.createElement('a'); a.href = url; a.download = name; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove();
  }
  async function share() {
    const p = S.player, t = p.song.tracks[p.idx];
    const url = t.audio_url || t.stream_audio_url;
    const data = { title: p.song.title, text: `🎵 ស្តាប់បទ «${p.song.title}» ដែលខ្ញុំបង្កើតដោយ ច្រៀង AI`, url, dialogTitle: 'ចែករំលែកបទ' };
    try {
      if (isNative && P.Share) return await P.Share.share(data);
      if (navigator.share) return await navigator.share(data);
      await navigator.clipboard.writeText(url); toast('📋 បានចម្លងតំណ');
    } catch {}
  }
  async function makeArt() {
    const p = S.player, b = $('#p-art', p.el);
    b.disabled = true; b.innerHTML = '<span><div class="spinner" style="margin:2px auto"></div></span>កំពុងគូរ…';
    try {
      const j = await api('/api/art', { json: { songId: p.song.id } });
      const img = new Image();
      img.onload = img.onerror = () => {
        p.song.cover_url = j.url; const s = S.songs.find((x) => x.id === p.song.id); if (s) s.cover_url = j.url;
        refreshPlayer(p.song); toast('🎨 រូបក្របថ្មីរួចរាល់!');
        b.disabled = false; b.innerHTML = `<span>🎨</span>រូបក្រប ₵${S.cfg.cost.art}`;
      };
      img.src = j.url;
    } catch (e) { fail(e); b.disabled = false; b.innerHTML = `<span>🎨</span>រូបក្រប ₵${S.cfg.cost.art}`; }
  }

  // ---------- CREDITS ----------
  async function viewCredits(m) {
    const c = S.cfg.cost, isKHR = S.cfg.currency === 'KHR';
    const price = (p) => (isKHR ? kmNum(p.khr.toLocaleString('en')) + ' ៛' : '$' + p.price);
    m.innerHTML = `<div class="view">
      <div class="card balance"><div class="sub" style="margin:0">Credit របស់អ្នក</div><div class="n" id="bal-n">${S.user ? S.user.credits : 0}</div>
        <div class="sub" style="margin:0">≈ ${kmNum(Math.floor((S.user?.credits || 0) / c.song))} បទ</div></div>
      <div class="label" style="margin:4px 2px 10px">💳 ទិញ Credit — បង់តាម KHQR (ABA, ACLEDA, Wing…)</div>
      <div class="pkgs">${S.cfg.packages.map((p) => `<button class="pkg" data-p="${p.id}">${p.badge ? `<span class="bd">${esc(p.badge)}</span>` : ''}<div class="l">${esc(p.label || '')}</div><div class="c">₵ ${p.credits}</div><div class="l">≈ ${kmNum(Math.floor(p.credits / c.song))} បទ</div><div class="p">${price(p)}</div></button>`).join('')}</div>
      <div class="card prices" style="margin-top:14px">
        <div><span>✍️ បទចម្រៀងពីទំនុក (២ ជម្រើស)</span><b>₵ ${c.song}</b></div>
        <div><span>🎤 សំឡេងខ្ញុំ + ភ្លេង AI</span><b>₵ ${c.voice}</b></div>
        <div><span>🔁 រីមិច / Cover</span><b>₵ ${c.cover}</b></div>
        <div style="border:0"><span>🎨 រូបក្របតាមចំណងជើង</span><b>₵ ${c.art}</b></div>
      </div>
      <div class="card"><div class="label">ប្រវត្តិ Credit</div><div class="ledger" id="ledger"><div class="sub">កំពុងផ្ទុក…</div></div></div>
      <button class="btn ghost" id="logout">ចាកចេញ (${esc(S.user?.phone || '')})</button>
    </div>`;
    $$('.pkg', m).forEach((b) => (b.onclick = () => buy(b.dataset.p)));
    $('#logout').onclick = () => confirm('ចាកចេញពីគណនី?') && logout();
    const R = { welcome: '🎁 អំណោយស្វាគមន៍', purchase: '💳 ទិញ Credit', song: '✍️ បង្កើតបទ', voice: '🎤 សំឡេងខ្ញុំ', cover: '🔁 រីមិច', art: '🎨 រូបក្រប', refund: '↩️ ប្រគល់វិញ', admin: '⭐ បន្ថែមដោយ Admin' };
    try {
      const j = await api('/api/me/ledger');
      const el = $('#ledger'); if (!el) return;
      el.innerHTML = j.items.length
        ? j.items.map((x) => `<div><span>${R[x.reason] || x.reason}<br><span class="sub" style="font-size:11px">${new Date(x.created_at).toLocaleString()}</span></span><b class="${x.delta > 0 ? 'plus-c' : 'minus-c'}">${x.delta > 0 ? '+' : ''}${x.delta}</b></div>`).join('')
        : '<div class="sub">មិនទាន់មាន</div>';
    } catch {}
  }

  async function buy(pkgId) {
    const bg = document.createElement('div');
    bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="sheet"><div class="grab"></div><div style="text-align:center;padding:40px"><div class="spinner" style="margin:auto;width:34px;height:34px"></div><p class="sub">កំពុងបង្កើត KHQR…</p></div></div>`;
    document.body.appendChild(bg);
    let poll = 0, tick = 0, closed = false;
    const close = () => { closed = true; clearTimeout(poll); clearInterval(tick); bg.remove(); };
    bg.onclick = (e) => e.target === bg && close();
    try {
      const j = await api('/api/pay/khqr', { json: { packageId: pkgId } });
      const o = j.order;
      const amt = o.currency === 'KHR' ? kmNum(o.amount.toLocaleString('en')) + ' ៛' : '$' + o.amount.toFixed(2);
      $('.sheet', bg).innerHTML = `<div class="grab"></div>
        <div style="text-align:center;font-weight:700;font-size:17px">ស្កេនដើម្បីបង់ប្រាក់</div>
        <div class="sub" style="text-align:center;margin:2px 0 0">ទទួលបាន ₵ ${o.credits} ភ្លាមៗបន្ទាប់ពីបង់</div>
        <div class="khqr-card"><div class="khqr-head">KHQR</div><div class="khqr-amt">Chrieng AI<b>${amt}</b></div><img src="${j.qrImage}" alt="KHQR"></div>
        <div class="timer" id="k-timer"></div>
        <div style="display:grid;gap:10px;margin-top:12px">
          ${j.deeplink ? `<a class="btn gold" href="${esc(j.deeplink)}" style="text-decoration:none">🏦 បើកកម្មវិធីធនាគារដើម្បីបង់</a>` : ''}
          <button class="btn ghost" id="k-save">💾 រក្សាទុក QR (បង់ពីរូបក្នុងកម្មវិធីធនាគារ)</button>
          <button class="btn ghost" id="k-x">បិទ</button>
        </div>
        <p class="sub" style="text-align:center;margin-top:10px">ប្រើ ABA, ACLEDA, Wing, Bakong ឬកម្មវិធីធនាគារណាមួយដែលស្គាល់ KHQR</p>`;
      $('#k-x', bg).onclick = close;
      $('#k-save', bg).onclick = () => saveQR(j.qrImage);
      tick = setInterval(() => {
        const left = Math.max(0, o.expires_at - Date.now()) / 1000;
        const el = $('#k-timer', bg); if (el) el.textContent = left > 0 ? `⏱ QR ផុតកំណត់ក្នុង ${fmtT(left)} · កំពុងរង់ចាំការបង់ប្រាក់…` : 'QR ផុតកំណត់ — សូមបិទ ហើយបង្កើតថ្មី';
      }, 1000);
      const check = async () => {
        if (closed) return;
        try {
          const r = await api('/api/pay/' + o.id);
          if (r.order.status === 'paid') {
            clearInterval(tick);
            $('.sheet', bg).innerHTML = `<div class="grab"></div><div class="paid-ok"><div class="big">🎉</div><h2 style="margin:6px 0">បង់ប្រាក់ជោគជ័យ!</h2><p class="sub">បានបន្ថែម ₵ ${o.credits} ទៅគណនីរបស់អ្នក</p><button class="btn primary" id="k-ok">✨ ចាប់ផ្តើមបង្កើតបទ</button></div>`;
            $('#k-ok', bg).onclick = () => { close(); go('create'); };
            if (S.tab === 'credits') viewCredits($('#main'));
            return;
          }
          if (r.order.status === 'expired') return;
        } catch {}
        poll = setTimeout(check, 3000);
      };
      poll = setTimeout(check, 3000);
    } catch (e) { close(); fail(e); }
  }
  async function saveQR(dataUrl) {
    const b64 = dataUrl.split(',')[1];
    if (isNative && P.Filesystem) {
      try {
        const name = 'khqr-' + Date.now() + '.png';
        const w = await P.Filesystem.writeFile({ path: name, data: b64, directory: 'CACHE' });
        if (P.Share) return await P.Share.share({ title: 'KHQR', files: [w.uri], dialogTitle: 'រក្សាទុក ឬផ្ញើ QR' });
      } catch (e) { console.warn(e); }
    }
    const a = document.createElement('a'); a.href = dataUrl; a.download = 'khqr.png'; a.click();
  }

  // ---------- boot ----------
  async function loadConfig() {
    try { S.cfg = await api('/api/config'); store.set('cfg', S.cfg); }
    catch (e) { const c = store.get('cfg', null); if (c) S.cfg = c; else throw e; }
  }
  async function boot() {
    if (P.StatusBar) { P.StatusBar.setBackgroundColor({ color: '#0b0714' }).catch(() => {}); P.StatusBar.setStyle({ style: 'DARK' }).catch(() => {}); }
    try { await loadConfig(); }
    catch (e) {
      $('#app').innerHTML = `<div class="auth"><div class="empty"><div class="big">📡</div><p>${esc(e.message)}</p><button class="btn primary" id="retry">ព្យាយាមម្តងទៀត</button></div></div>`;
      $('#retry').onclick = boot; return;
    }
    if (!S.token) return renderAuth('register');
    try { await api('/api/me'); } catch (e) { if (!S.token) return; }
    shell();
    go(S.tab);
    api('/api/songs').then((j) => { S.songs = j.songs; if (S.tab === 'library') viewLibrary($('#main')); startPoll(); }).catch(() => {});
    if (P.SplashScreen) P.SplashScreen.hide().catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.token) startPoll(); });
  // Android hardware back button closes player / sheets first
  try { P.App && P.App.addListener('backButton', () => { const sb = $('.sheet-bg'); if (sb) sb.remove(); else if (S.player) closePlayer(); else if (S.tab !== 'create') go('create'); else P.App.exitApp(); }); } catch {}
  boot();
})();
