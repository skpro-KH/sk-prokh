/* ច្រៀង AI v2 — works on the phone: SK ProKH licence login, on-device music, AI Khmer voice, karaoke recording */
(() => {
  'use strict';
  const Cap = window.Capacitor;
  const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const reg = window.capacitorExports && window.capacitorExports.registerPlugin;
  const P = isNative && reg ? Object.fromEntries(['App', 'Filesystem', 'Share', 'StatusBar', 'SplashScreen', 'Clipboard'].map((n) => [n, reg(n)])) : {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kmNum = (n) => String(n).replace(/\d/g, (d) => '០១២៣៤៥៦៧៨៩'[d]);
  const fmtT = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem('ch_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('ch_' + k, JSON.stringify(v)); } catch {} },
  };
  const STY = () => Object.entries(Music.STYLES).map(([key, s]) => ({ key, km: s.km, emoji: s.emoji }));
  const S = {
    lic: null, tab: 'create', songs: [],
    form: store.get('form', { title: '', lyrics: '', style: 'kantrum', voice: 'f', bpm: 0 }),
    kara: { title: '', lyrics: '', style: 'pop', inst: null, vocal: null, lat: store.get('lat', 0.12) },
  };

  function toast(msg, err) {
    $$('.toast').forEach((t) => t.remove());
    const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
    document.body.appendChild(t); t.onclick = () => t.remove(); setTimeout(() => t.remove(), err ? 9000 : 3400);
  }
  const busy = {
    el: null,
    show(msg) { if (!this.el) { this.el = document.createElement('div'); this.el.className = 'busy'; this.el.innerHTML = `<div class="ring" style="--p:0"><b>0%</b></div><div class="msg"></div><div class="eq">${'<b></b>'.repeat(9)}</div><p class="sub" style="margin-top:14px">សូមកុំបិទកម្មវិធី…</p>`; document.body.appendChild(this.el); } this.set(0, msg); },
    set(p, msg) { if (!this.el) return; const pc = Math.round(Math.max(0, Math.min(1, p)) * 100); $('.ring', this.el).style.setProperty('--p', pc); $('.ring b', this.el).textContent = pc + '%'; if (msg) $('.msg', this.el).textContent = msg; },
    hide() { this.el && this.el.remove(); this.el = null; },
  };
  const tick = () => new Promise((r) => setTimeout(r, 30));
  async function renderProg(comp, vocals, a, b) {
    const total = comp.sections.reduce((x, s) => x + s.bars, 0) * Music.barSec(comp.P.bpm);
    const t0 = performance.now(), guess = Math.max(4, total / 9) * 1000; // rough: ~9× faster than real time
    const iv = setInterval(() => busy.set(a + (b - a) * Math.min(0.96, (performance.now() - t0) / guess)), 200);
    try { return await Music.render(comp.P, comp.sections, vocals); } finally { clearInterval(iv); }
  }

  // ---------- licence ----------
  async function renderLicense(err) {
    const dev = await License.deviceShort();
    $('#app').innerHTML = `
      <div class="auth view">
        <div class="hero"><div class="logo">🎙️</div>
          <h2>ច្រៀង <span style="background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent">AI</span></h2>
          <p class="sub" style="margin-top:6px">សរសេរទំនុក → បានបទចម្រៀងពេញ មានភ្លេង និងសំឡេងច្រៀង</p></div>
        <div class="card">
          <div class="label">🔐 បញ្ចូល License Key</div>
          <textarea class="input keybox" id="k" placeholder="SK-XXXXXX-XXXXXX-..." autocapitalize="characters" spellcheck="false"></textarea>
          <div class="row" style="margin-top:10px"><button class="btn ghost" id="kp">📋 បិទភ្ជាប់</button><button class="btn primary" id="kgo">✓ ធ្វើឲ្យសកម្ម</button></div>
          ${err ? `<p style="color:var(--bad);text-align:center;margin:10px 0 0">${esc(err)}</p>` : ''}
          <div class="sub" style="margin:14px 0 6px">Device ID របស់អ្នក (ផ្ញើទៅ Admin ពេលទិញ Key):</div>
          <div class="devbox"><span style="flex:1">${dev}</span><button class="btn ghost" id="kd" style="width:auto;padding:6px 12px">📋</button></div>
        </div>
        <a class="btn gold" href="${License.TG_URL}" target="_blank" style="text-decoration:none">✈ ទិញ / សុំ Key — @wang_linkh</a>
      </div>`;
    $('#kp').onclick = async () => { try { $('#k').value = await navigator.clipboard.readText(); } catch { toast('សូមចុចសង្កត់ក្នុងប្រអប់ ហើយជ្រើស Paste', true); } };
    $('#kd').onclick = () => copy(dev);
    $('#kgo').onclick = async () => {
      const b = $('#kgo'); b.disabled = true; b.innerHTML = '<span class="spinner"></span>';
      const r = await License.activate($('#k').value);
      if (!r.ok) return renderLicense(r.err);
      toast('✅ License សកម្មហើយ!'); boot();
    };
  }
  async function copy(t) { try { await navigator.clipboard.writeText(t); toast('📋 បានចម្លង'); } catch { toast(t); } }

  // ---------- shell ----------
  function shell() {
    $('#app').innerHTML = `
      <div class="topbar">
        <div class="brand"><div class="logo">🎙️</div><div>ច្រៀង AI<small>បង្កើតបទចម្រៀងលើទូរសព្ទ</small></div></div>
        <button class="credit-pill" id="lp" style="color:var(--ok);border-color:rgba(52,211,153,.4);background:rgba(52,211,153,.1)">🔐 <span>${S.lic.exp ? new Date(S.lic.exp - 1).toLocaleDateString('km-KH') : 'គ្មានកំណត់'}</span></button>
      </div>
      <main id="main"></main>
      <nav class="tabs">
        <button data-t="create"><span class="ic">✍️</span>បង្កើត</button>
        <button data-t="kara"><span class="ic">🎤</span>ច្រៀងខ្លួនឯង</button>
        <button data-t="library"><span class="ic">🎵</span>បទរបស់ខ្ញុំ</button>
        <button data-t="settings"><span class="ic">⚙️</span>ការកំណត់</button>
      </nav>`;
    $('#lp').onclick = () => go('settings');
    $$('.tabs button').forEach((b) => (b.onclick = () => go(b.dataset.t)));
  }
  function go(tab) {
    S.tab = tab;
    $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    const m = $('#main'); m.scrollTop = 0;
    ({ create: viewCreate, kara: viewKara, library: viewLibrary, settings: viewSettings })[tab](m);
  }
  const chips = (sel) => `<div class="styles">${STY().map((s) => `<button class="style-chip ${s.key === sel ? 'on' : ''}" data-k="${s.key}"><span class="e">${s.emoji}</span>${esc(s.km)}</button>`).join('')}</div>`;
  const bindChips = (root, cb) => $$('.style-chip', root).forEach((c) => (c.onclick = () => { $$('.style-chip', root).forEach((x) => x.classList.remove('on')); c.classList.add('on'); cb(c.dataset.k); }));

  const SAMPLE = `[Verse]
រាត្រីនេះ មេឃភ្លឺ ពន្លឺខែ
បងនឹកអូន រាល់ថ្ងៃ មិនដែលភ្លេច
ខ្យល់រំភើយ បក់មក ទាំងល្ងាចព្រឹក
នាំក្លិនផ្កា ម្លិះ នឹកដល់ស្រីល្អ

[Chorus]
អូនអើយអូន ចិត្តបង នៅតែស្មោះ
ទោះឆ្ងាយ ប៉ុណ្ណា បេះដូង នៅជាប់អូន
រាំលេង ជាមួយគ្នា ក្រោមពន្លឺខែ
សន្យាថា យើងពីរ មិនបែកគ្នា

[Bridge]
ឱ ស្នេហ៍យើង ភ្លឺដូចផ្កាយ

[Chorus]
អូនអើយអូន ចិត្តបង នៅតែស្មោះ
ទោះឆ្ងាយ ប៉ុណ្ណា បេះដូង នៅជាប់អូន`;

  const lyricBox = (id, val, h) => `
    <textarea class="textarea" id="${id}" maxlength="4000" style="${h ? 'min-height:' + h + 'px' : ''}" placeholder="សរសេរទំនុកច្រៀង…&#10;ដកឃ្លា (space) រវាងឃ្លានីមួយៗ ដើម្បីឲ្យច្រៀងត្រូវចង្វាក់">${esc(val)}</textarea>
    <div class="tagbar">${['Verse', 'Chorus', 'Bridge'].map((t) => `<button data-tag="${t}">[${t}]</button>`).join('')}<button data-sample="1">📝 ឧទាហរណ៍</button></div>`;
  function bindLyrics(root, ta, onChange, onSample) {
    $$('[data-tag]', root).forEach((b) => (b.onclick = () => { const ins = (ta.selectionStart > 0 && ta.value[ta.selectionStart - 1] !== '\n' ? '\n\n' : '') + `[${b.dataset.tag}]\n`; ta.setRangeText(ins, ta.selectionStart, ta.selectionEnd, 'end'); ta.focus(); onChange(ta.value); }));
    $('[data-sample]', root).onclick = () => { if (!ta.value.trim() || confirm('ជំនួសទំនុកបច្ចុប្បន្ន?')) { ta.value = SAMPLE; onChange(ta.value); onSample && onSample(); } };
    ta.oninput = () => onChange(ta.value);
  }

  // ---------- CREATE ----------
  function viewCreate(m) {
    const f = S.form, st = Music.STYLES[f.style] || Music.STYLES.pop;
    m.innerHTML = `<div class="view">
      <h1>សរសេរទំនុក <span class="g">AI ច្រៀងឲ្យ</span></h1>
      <p class="sub">ភ្លេងបង្កើតលើទូរសព្ទផ្ទាល់ · សំឡេងច្រៀង AI ខ្មែរ (ប្រុស/ស្រី)</p>
      <div class="card"><div class="label">ចំណងជើងបទ</div><input class="input" id="c-title" maxlength="60" placeholder="ឧ. ពន្លឺខែនៃស្នេហ៍" value="${esc(f.title)}"></div>
      <div class="card" id="lyr-card" ${f.voice === 'none' ? 'hidden' : ''}><div class="label">ទំនុកច្រៀង</div>${lyricBox('c-lyrics', f.lyrics)}</div>
      <div class="card"><div class="label">ចង្វាក់ភ្លេង</div>${chips(f.style)}
        <div class="label" style="margin-top:14px">ល្បឿន <span class="hint" id="bpm-v">${f.bpm || st.bpm} BPM</span></div>
        <input type="range" class="slider" id="c-bpm" min="60" max="160" value="${f.bpm || st.bpm}"></div>
      <div class="card"><div class="label">អ្នកច្រៀង</div>
        <div class="seg" id="c-voice">
          <button data-v="f" class="${f.voice === 'f' ? 'on' : ''}">👩 AI ស្រី</button>
          <button data-v="m" class="${f.voice === 'm' ? 'on' : ''}">👨 AI ប្រុស</button>
          <button data-v="none" class="${f.voice === 'none' ? 'on' : ''}">🎹 ភ្លេងសុទ្ធ</button>
        </div>
        <p class="sub" style="margin:10px 0 0;font-size:12px">💡 ចង់បានសំឡេងច្រៀងពិតៗ? ប្រើផ្ទាំង «🎤 ច្រៀងខ្លួនឯង»</p></div>
      <button class="btn primary" id="c-go">✨ បង្កើតបទចម្រៀង</button>
    </div>`;
    const save = () => store.set('form', S.form);
    $('#c-title').oninput = (e) => { f.title = e.target.value; save(); };
    bindLyrics(m, $('#c-lyrics'), (v) => { f.lyrics = v; save(); }, () => { if (!f.title) { f.title = 'ពន្លឺខែនៃស្នេហ៍'; $('#c-title').value = f.title; save(); } });
    bindChips(m, (k) => { f.style = k; f.bpm = 0; save(); const b = Music.STYLES[k].bpm; $('#c-bpm').value = b; $('#bpm-v').textContent = b + ' BPM'; });
    $('#c-bpm').oninput = (e) => { f.bpm = +e.target.value; $('#bpm-v').textContent = f.bpm + ' BPM'; save(); };
    $$('#c-voice button').forEach((b) => (b.onclick = () => { $$('#c-voice button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); f.voice = b.dataset.v; $('#lyr-card').hidden = f.voice === 'none'; save(); }));
    $('#c-go').onclick = () => createSong({ ...f });
  }

  async function createSong(f) {
    if (!f.title.trim()) return toast('សូមដាក់ចំណងជើងបទ', true);
    if (f.voice !== 'none' && f.lyrics.trim().length < 6) return toast('សូមសរសេរទំនុកច្រៀង', true);
    busy.show('កំពុងរៀបចំ…');
    try {
      await tick();
      const comp = await Compose.compose({ title: f.title, lyrics: f.lyrics, style: f.style, voice: f.voice, bpm: f.bpm || 0 }, (p) => busy.set(p, '🎤 AI កំពុងច្រៀង…'));
      busy.set(0.45, '🥁 កំពុងលេងភ្លេង…'); await tick();
      const buf = await renderProg(comp, comp.vocals, 0.45, 0.95);
      await finishSong({ title: f.title, lyrics: f.voice === 'none' ? '' : f.lyrics, style: f.style, kind: f.voice === 'none' ? 'inst' : 'ai-' + f.voice, bpm: comp.P.bpm, lineTimes: comp.lineTimes }, buf, 0.95, comp.truncated);
    } catch (e) { busy.hide(); console.error(e); toast(e.message || 'មានបញ្ហា', true); }
  }

  async function finishSong(meta, buf, from, truncated) {
    busy.set(0.97, '🎨 កំពុងគូររូបក្រប…'); await tick();
    const cover = Compose.art(meta.title, meta.style, 0);
    // play right away from WAV; MP3 is encoded in the background, then replaces the WAV
    const song = { id: 's' + Date.now(), created: Date.now(), duration: buf.duration, cover, artSeed: 0, mp3: Compose.toWav(buf), fmt: 'wav', ...meta };
    try { await Compose.store.put(song); } catch {}
    S.songs.unshift(song);
    busy.hide();
    toast(truncated ? '✂️ ទំនុកវែងពេក — បទត្រូវបានកាត់ត្រឹម ៣ នាទី' : '🎉 បទ «' + meta.title + '» រួចរាល់!');
    go('library'); openPlayer(song);
    Compose.toMp3(buf).then(async (mp3) => { song.mp3 = mp3; song.fmt = 'mp3'; await Compose.store.put(song); }).catch((e) => console.warn('mp3', e));
  }

  // ---------- KARAOKE (your own voice) ----------
  const rec = { stream: null, mr: null, chunks: [], ctx: null, src: null, t0: 0, raf: 0, recStart: 0, beatStart: 0 };
  function viewKara(m) {
    const k = S.kara;
    m.innerHTML = `<div class="view">
      <h1>ច្រៀង<span class="g">ខ្លួនឯង</span></h1>
      <p class="sub">ទូរសព្ទលេងភ្លេង + បង្ហាញទំនុក → អ្នកច្រៀង → បានបទពេញមានសំឡេងរបស់អ្នក</p>
      <div class="card"><div class="step-h"><i>១</i>ទំនុក & ចង្វាក់</div>
        <input class="input" id="k-title" maxlength="60" placeholder="ចំណងជើងបទ" value="${esc(k.title)}" style="margin-bottom:10px">
        ${lyricBox('k-lyrics', k.lyrics, 130)}
        <div style="margin-top:12px">${chips(k.style)}</div>
        <button class="btn ghost" id="k-prep" style="margin-top:12px">🎼 រៀបចំភ្លេង</button></div>
      <div class="card ${k.inst ? '' : 'hidden'}" id="k-rec-card"><div class="step-h"><i>២</i>ថតសំឡេង</div>
        <div class="note-box">🎧 សូមពាក់កាស ដើម្បីកុំឲ្យភ្លេងចូលមីក្រូហ្វូន។ ចុច 🎙️ → ភ្លេងចាប់ផ្តើម → ច្រៀងតាមឃ្លាដែលភ្លឺ</div>
        <div class="rec-wrap"><button class="rec-btn" id="k-rec" style="margin-top:18px">🎙️</button><div class="rec-time" id="k-time">0:00</div></div>
        <div class="lyr-live" id="k-live"></div>
        <label class="file-pick">📁 ឬជ្រើសឯកសារសំឡេងច្រៀងដែលមានស្រាប់<input type="file" id="k-file" accept="audio/*" hidden></label></div>
      <div class="card ${k.vocal ? '' : 'hidden'}" id="k-mix-card"><div class="step-h"><i>៣</i>លាយ & រក្សាទុក</div>
        <div class="label">កែសំឡេងឲ្យត្រូវចង្វាក់ <span class="hint" id="k-lat-v">${Math.round(k.lat * 1000)} ms</span></div>
        <input type="range" class="slider" id="k-lat" min="-200" max="500" step="10" value="${Math.round(k.lat * 1000)}">
        <p class="sub" style="font-size:12px;margin:6px 0 12px">បើសំឡេងយឺតជាងភ្លេង → បង្កើនលេខ · បើលឿនជាង → បន្ថយ</p>
        <button class="btn primary" id="k-mix">💿 លាយបទ & រក្សាទុក</button></div>
    </div>`;
    $('#k-title').oninput = (e) => (k.title = e.target.value);
    bindLyrics(m, $('#k-lyrics'), (v) => { k.lyrics = v; k.inst = null; }, () => { if (!k.title) { k.title = 'ពន្លឺខែនៃស្នេហ៍'; $('#k-title').value = k.title; } });
    bindChips(m, (x) => { k.style = x; k.inst = null; });
    $('#k-prep').onclick = prepKara;
    $('#k-rec').onclick = () => (rec.mr && rec.mr.state === 'recording' ? stopKara() : startKara());
    $('#k-file').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try { const ac = new AudioContext(); k.vocal = await ac.decodeAudioData(await file.arrayBuffer()); k.vocalOffset = 0; ac.close(); $('#k-mix-card').classList.remove('hidden'); toast('✅ បានបញ្ចូលសំឡេង'); }
      catch { toast('អានឯកសារនេះមិនបាន', true); }
    };
    $('#k-lat').oninput = (e) => { k.lat = +e.target.value / 1000; store.set('lat', k.lat); $('#k-lat-v').textContent = e.target.value + ' ms'; };
    $('#k-mix').onclick = mixKara;
    if (k.inst) paintLive(-1);
  }
  async function prepKara() {
    const k = S.kara;
    if (!k.title.trim()) return toast('សូមដាក់ចំណងជើង', true);
    if (k.lyrics.trim().length < 6) return toast('សូមសរសេរទំនុក', true);
    busy.show('🥁 កំពុងរៀបចំភ្លេង…');
    try {
      await tick();
      k.comp = await Compose.compose({ title: k.title, lyrics: k.lyrics, style: k.style, voice: 'me' });
      k.inst = await renderProg(k.comp, [], 0, 1);
      if (k.comp.truncated) toast('✂️ ទំនុកវែងពេក — កាត់ត្រឹម ៣ នាទី');
      busy.hide();
      $('#k-rec-card').classList.remove('hidden'); paintLive(-1);
      $('#k-rec-card').scrollIntoView({ behavior: 'smooth' });
      toast('✅ ភ្លេងរួចរាល់ — ចុច 🎙️ ដើម្បីថត');
    } catch (e) { busy.hide(); toast(e.message, true); }
  }
  function paintLive(cur) {
    const el = $('#k-live'); if (!el || !S.kara.comp) return;
    let last = '';
    el.innerHTML = S.kara.comp.lineTimes.map((l, i) => { const h = l.type !== last ? `<div class="sec">— ${l.type.toUpperCase()} —</div>` : ''; last = l.type; return h + `<div data-i="${i}" class="${i === cur ? 'on' : ''}">${esc(l.text)}</div>`; }).join('');
    const on = $('.on', el); if (on) el.scrollTop += on.getBoundingClientRect().top - el.getBoundingClientRect().top - el.clientHeight / 2 + on.clientHeight / 2;
  }
  async function startKara() {
    const k = S.kara;
    try { rec.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch { return toast('សូមអនុញ្ញាតឲ្យប្រើមីក្រូហ្វូន (Settings → Apps → ច្រៀង AI → Permissions)', true); }
    rec.ctx = new AudioContext();
    rec.chunks = [];
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
    rec.mr = new MediaRecorder(rec.stream, type ? { mimeType: type } : undefined);
    rec.mr.ondataavailable = (e) => e.data.size && rec.chunks.push(e.data);
    rec.mr.onstop = endKara;
    await new Promise((res) => { rec.mr.onstart = res; rec.mr.start(250); });
    rec.recStart = performance.now();
    rec.src = rec.ctx.createBufferSource(); rec.src.buffer = k.inst; rec.src.connect(rec.ctx.destination);
    const when = rec.ctx.currentTime + 0.25;
    rec.src.start(when);
    rec.beatStart = rec.recStart + 250;
    rec.src.onended = () => stopKara();
    $('#k-rec').classList.add('on'); $('#k-rec').textContent = '⏹';
    const lines = k.comp.lineTimes; let cur = -2;
    const loop = () => {
      const t = rec.ctx.currentTime - when;
      $('#k-time').textContent = fmtT(t) + ' / ' + fmtT(k.inst.duration);
      let i = -1; for (let j = 0; j < lines.length; j++) if (t >= lines[j].t - 0.3) i = j;
      if (i !== cur) { cur = i; paintLive(i); }
      rec.raf = requestAnimationFrame(loop);
    };
    loop();
  }
  function stopKara() {
    cancelAnimationFrame(rec.raf);
    try { rec.src && rec.src.stop(); } catch {}
    if (rec.mr && rec.mr.state !== 'inactive') rec.mr.stop();
    rec.stream && rec.stream.getTracks().forEach((t) => t.stop());
    const b = $('#k-rec'); if (b) { b.classList.remove('on'); b.textContent = '🎙️'; }
  }
  async function endKara() {
    const k = S.kara;
    const blob = new Blob(rec.chunks, { type: rec.mr.mimeType || 'audio/webm' });
    try {
      k.vocal = await rec.ctx.decodeAudioData(await blob.arrayBuffer());
      k.vocalOffset = (rec.beatStart - rec.recStart) / 1000; // beat started this long after the recording began
      $('#k-mix-card').classList.remove('hidden');
      $('#k-mix-card').scrollIntoView({ behavior: 'smooth' });
      toast('✅ ថតរួច — ចុច «លាយបទ & រក្សាទុក»');
    } catch { toast('អានសំឡេងដែលថតមិនបាន', true); }
    rec.ctx.close();
  }
  async function mixKara() {
    const k = S.kara;
    if (!k.vocal) return toast('សូមថតសំឡេងសិន', true);
    busy.show('🎚️ កំពុងលាយសំឡេង…');
    try {
      await tick();
      const vocals = [{ buffer: k.vocal, time: -((k.vocalOffset || 0) + k.lat), gain: 1.1 }];
      const buf = await renderProg(k.comp, vocals, 0, 0.95);
      await finishSong({ title: k.title, lyrics: k.lyrics, style: k.style, kind: 'me', bpm: k.comp.P.bpm, lineTimes: k.comp.lineTimes }, buf, 0.95, k.comp.truncated);
    } catch (e) { busy.hide(); toast(e.message, true); }
  }

  // ---------- LIBRARY ----------
  const KIND = { 'ai-f': '👩 AI ស្រី', 'ai-m': '👨 AI ប្រុស', inst: '🎹 ភ្លេងសុទ្ធ', me: '🎤 សំឡេងខ្ញុំ' };
  function viewLibrary(m) {
    if (!S.songs.length) {
      m.innerHTML = `<div class="view empty"><div class="big">🎼</div><p>មិនទាន់មានបទនៅឡើយ</p><button class="btn primary" id="l-new" style="max-width:260px;margin:0 auto">✨ បង្កើតបទដំបូង</button></div>`;
      $('#l-new').onclick = () => go('create'); return;
    }
    m.innerHTML = `<div class="view"><h1>បទ<span class="g">របស់ខ្ញុំ</span></h1><p class="sub">${kmNum(S.songs.length)} បទ · រក្សាទុកក្នុងទូរសព្ទ</p>
      ${S.songs.map((s) => `<div class="song" data-id="${s.id}"><div class="cv" style="background-image:url('${s.cover}')"></div>
        <div class="meta"><div class="t">${esc(s.title)}</div><div class="s">${KIND[s.kind] || ''} · ${esc((Music.STYLES[s.style] || {}).km || '')}</div><div class="s">${fmtT(s.duration)}</div></div>
        <button class="play-mini">▶</button></div>`).join('')}</div>`;
    $$('.song', m).forEach((el) => (el.onclick = () => openPlayer(S.songs.find((x) => x.id === el.dataset.id))));
  }

  // ---------- PLAYER ----------
  let PL = null;
  function openPlayer(song) {
    closePlayer();
    const el = document.createElement('div'); el.className = 'player';
    el.innerHTML = `<div class="blur-bg"></div><div class="inner">
      <div class="p-top"><button class="icon-btn" id="p-x">⌄</button><div class="sub" style="margin:0">${KIND[song.kind] || ''}</div><button class="icon-btn" id="p-del">🗑</button></div>
      <div class="vinyl-wrap"><div class="vinyl-glow"></div><div class="vinyl"><div class="art"></div><div class="hole"></div></div></div>
      <div class="p-title">${esc(song.title)}</div><div class="p-style">${esc((Music.STYLES[song.style] || {}).emoji || '')} ${esc((Music.STYLES[song.style] || {}).km || '')} · ${song.bpm || ''} BPM</div>
      <div class="viz">${'<i></i>'.repeat(32)}</div>
      <input type="range" class="seek" min="0" max="1000" value="0">
      <div class="times"><span id="p-cur">0:00</span><span>${fmtT(song.duration)}</span></div>
      <div class="ctrls"><button class="icon-btn" id="p-back">⏪</button><button class="big-play" id="p-play">▶</button><button class="icon-btn" id="p-fwd">⏩</button></div>
      <div class="actions"><button id="p-dl"><span>⬇️</span>ទាញយក</button><button id="p-share"><span>📤</span>ចែករំលែក</button><button id="p-art"><span>🎨</span>រូបក្របថ្មី</button><button id="p-again"><span>🔁</span>ធ្វើម្តងទៀត</button></div>
      ${song.lineTimes && song.lineTimes.length ? `<div class="lyr-live" id="p-lyr" style="max-height:260px">${song.lineTimes.map((l, i) => `<div data-i="${i}">${esc(l.text)}</div>`).join('')}</div>` : ''}
    </div>`;
    document.body.appendChild(el);
    const audio = new Audio(); const url = URL.createObjectURL(song.mp3); audio.src = url;
    PL = { el, audio, song, url, raf: 0, ac: null, an: null, h: new Array(32).fill(6), cur: -1 };
    const setArt = () => { $('.art', el).style.backgroundImage = `url('${song.cover}')`; $('.blur-bg', el).style.backgroundImage = `url('${song.cover}')`; };
    setArt();
    const seek = $('.seek', el);
    $('#p-x', el).onclick = closePlayer;
    $('#p-play', el).onclick = () => { if (!PL.ac) initAnalyser(); audio.paused ? audio.play() : audio.pause(); };
    $('#p-back', el).onclick = () => (audio.currentTime = Math.max(0, audio.currentTime - 10));
    $('#p-fwd', el).onclick = () => (audio.currentTime = Math.min(song.duration, audio.currentTime + 10));
    seek.oninput = () => (audio.currentTime = (seek.value / 1000) * song.duration);
    audio.ontimeupdate = () => { if (!PL) return; seek.value = (audio.currentTime / song.duration) * 1000; $('#p-cur', el).textContent = fmtT(audio.currentTime); lyricSync(); };
    audio.onplay = () => { el.classList.add('playing'); $('#p-play', el).textContent = '❚❚'; };
    audio.onpause = () => { el.classList.remove('playing'); $('#p-play', el).textContent = '▶'; };
    $('#p-dl', el).onclick = () => saveSong(song);
    $('#p-share', el).onclick = () => shareSong(song);
    $('#p-art', el).onclick = async () => { song.artSeed = (song.artSeed || 0) + 1; song.cover = Compose.art(song.title, song.style, song.artSeed); setArt(); await Compose.store.put(song); if (S.tab === 'library') viewLibrary($('#main')); toast('🎨 រូបក្របថ្មី'); };
    $('#p-again', el).onclick = () => { if (song.kind === 'me') { S.kara = { ...S.kara, title: song.title, lyrics: song.lyrics, style: song.style, inst: null, vocal: null }; closePlayer(); go('kara'); } else { S.form = { ...S.form, title: song.title, lyrics: song.lyrics || S.form.lyrics, style: song.style, voice: song.kind === 'inst' ? 'none' : song.kind.slice(3) }; store.set('form', S.form); closePlayer(); go('create'); } };
    $('#p-del', el).onclick = async () => { if (!confirm('លុបបទនេះ?')) return; await Compose.store.del(song.id); S.songs = S.songs.filter((x) => x.id !== song.id); closePlayer(); go('library'); };
    vizLoop();
    initAnalyser(); audio.play().catch(() => {});
  }
  function initAnalyser() {
    try { PL.ac = new AudioContext(); const src = PL.ac.createMediaElementSource(PL.audio); PL.an = PL.ac.createAnalyser(); PL.an.fftSize = 128; PL.an.smoothingTimeConstant = 0.7; src.connect(PL.an); PL.an.connect(PL.ac.destination); PL.data = new Uint8Array(PL.an.frequencyBinCount); } catch {}
  }
  function lyricSync() {
    if (!PL) return;
    const box = $('#p-lyr', PL.el); if (!box) return;
    const t = PL.audio.currentTime, L = PL.song.lineTimes; let i = -1;
    for (let j = 0; j < L.length; j++) if (t >= L[j].t - 0.2) i = j;
    if (i === PL.cur) return; PL.cur = i;
    $$('div', box).forEach((d) => d.classList.toggle('on', +d.dataset.i === i));
    const on = $('.on', box); if (on) box.scrollTop += on.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2 + on.clientHeight / 2;
  }
  function vizLoop() {
    if (!PL) return;
    const bars = $$('.viz i', PL.el), on = !PL.audio.paused;
    if (PL.an && on) PL.an.getByteFrequencyData(PL.data);
    bars.forEach((b, i) => {
      const k = Math.abs(i - 16); const v = PL.an && on ? PL.data[Math.min(PL.data.length - 1, 1 + k * 1.6 | 0)] / 255 : 0;
      const target = on ? 6 + v * 64 : 6;
      PL.h[i] += (target - PL.h[i]) * 0.45; b.style.height = PL.h[i].toFixed(1) + 'px'; b.style.backgroundPosition = `0 ${(i / 32) * 100}%`;
    });
    PL.raf = requestAnimationFrame(vizLoop);
  }
  function closePlayer() { if (!PL) return; cancelAnimationFrame(PL.raf); PL.audio.ontimeupdate = PL.audio.onplay = PL.audio.onpause = null; PL.audio.pause(); URL.revokeObjectURL(PL.url); PL.ac && PL.ac.close(); PL.el.remove(); PL = null; }

  const fileName = (s) => (s.title || 'song').replace(/[\\/:*?"<>|]/g, '').slice(0, 60) + (s.fmt === 'wav' ? '.wav' : '.mp3');
  const b64 = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  async function saveSong(s) {
    if (isNative && P.Filesystem) {
      try {
        await P.Filesystem.writeFile({ path: 'ChriengAI/' + fileName(s), data: await b64(s.mp3), directory: 'DOCUMENTS', recursive: true });
        return toast('✅ រក្សាទុកក្នុង Documents/ChriengAI/' + fileName(s));
      } catch (e) { console.warn(e); return shareSong(s); }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(s.mp3); a.download = fileName(s); a.click();
  }
  async function shareSong(s) {
    try {
      if (isNative && P.Filesystem && P.Share) {
        const w = await P.Filesystem.writeFile({ path: fileName(s), data: await b64(s.mp3), directory: 'CACHE' });
        return await P.Share.share({ title: s.title, text: '🎵 ' + s.title + ' — បង្កើតដោយ ច្រៀង AI', files: [w.uri], dialogTitle: 'ចែករំលែកបទ' });
      }
      const file = new File([s.mp3], fileName(s), { type: s.mp3.type || 'audio/mpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], title: s.title });
      saveSong(s);
    } catch {}
  }

  // ---------- SETTINGS ----------
  async function viewSettings(m) {
    const dev = await License.deviceShort();
    const host = Compose.getHost();
    m.innerHTML = `<div class="view">
      <h1>ការ<span class="g">កំណត់</span></h1>
      <div class="card"><div class="label">🔐 License</div>
        <div class="set-row"><span>ស្ថានភាព</span><b style="color:var(--ok)">✓ សកម្ម</b></div>
        <div class="set-row"><span>ផុតកំណត់</span><b>${S.lic.exp ? new Date(S.lic.exp - 1).toLocaleDateString('km-KH') : 'គ្មានកំណត់'}</b></div>
        <div class="set-row"><span>Key ID</span><b style="font-family:monospace">${S.lic.kid}</b></div>
        <div class="set-row"><span>Device ID</span><b style="font-family:monospace" id="s-dev">${dev} 📋</b></div>
      </div>
      <div class="card"><div class="label">🎤 ម៉ាស៊ីនសំឡេង AI ខ្មែរ</div>
        <div class="seg" id="s-eng" style="flex-wrap:wrap">
          ${[['auto', '⚡ ស្វ័យប្រវត្តិ'], ['ms', '☁️ Microsoft'], ['android', '📱 ទូរសព្ទ (offline)'], ['server', '🌐 Server']].map(([k, n]) => `<button data-e="${k}" class="${(localStorage.getItem('ch_eng') || 'auto') === k ? 'on' : ''}" style="flex:1 1 45%">${n}</button>`).join('')}
        </div>
        <p class="sub" style="font-size:12px;margin:8px 0 0">ស្វ័យប្រវត្តិ = សាក Microsoft សិន បើមិនបាន ប្រើសំឡេងខ្មែររបស់ទូរសព្ទ (Google TTS) ដែលដំណើរការដោយគ្មានអ៊ីនធឺណិត។</p>
        <button class="btn ghost" id="s-test" style="margin-top:10px">🔊 សាកល្បងសំឡេង</button>
        ${Compose.ATts ? '<button class="btn ghost" id="s-inst" style="margin-top:8px">⬇️ ដំឡើងសំឡេងខ្មែរក្នុងទូរសព្ទ</button>' : ''}
        <div id="s-res" class="sub" style="font-size:12px;margin:8px 0 0;white-space:pre-wrap"></div>
        <details style="margin-top:8px"><summary class="sub" style="font-size:12px">Server (ជម្រើសបន្ថែម)</summary><input class="input" id="s-host" value="${esc(host)}" placeholder="https://….workers.dev" style="margin-top:6px"></details>
      </div>
      <a class="btn gold" href="${License.TG_URL}" target="_blank" style="text-decoration:none;margin-bottom:12px">✈ ទាក់ទង Admin — @wang_linkh</a>
      <button class="btn ghost" id="s-out">ចេញពី License</button>
      <p class="sub" style="text-align:center;margin-top:14px">ច្រៀង AI v2.2</p></div>`;
    $('#s-dev').onclick = () => copy(dev);
    $('#s-host').onchange = (e) => { localStorage.setItem('ch_tts', e.target.value.trim()); toast('✅ បានរក្សាទុក'); };
    $$('#s-eng button').forEach((x) => (x.onclick = () => { $$('#s-eng button').forEach((y) => y.classList.remove('on')); x.classList.add('on'); localStorage.setItem('ch_eng', x.dataset.e); }));
    if ($('#s-inst')) $('#s-inst').onclick = () => { toast('ជ្រើស Google → ⚙️ → Install voice data → ខ្មែរ (Khmer)'); Compose.ATts.openSettings().catch(() => {}); };
    $('#s-test').onclick = async () => {
      const b = $('#s-test'), res = $('#s-res'); b.disabled = true; b.innerHTML = '<span class="spinner"></span>'; res.textContent = '';
      try {
        const buf = await Compose.tts('សួស្តី នេះគឺជាសំឡេងច្រៀង AI ' + Date.now() % 1000, Compose.VOICES.f, 0, 0);
        const ac = new AudioContext(); const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.start();
        res.style.color = 'var(--ok)'; res.textContent = '✅ ដំណើរការ — ' + ({ ms: 'Microsoft', android: 'សំឡេងទូរសព្ទ', server: 'Server' }[Compose.lastEngine()] || '');
      } catch (e) { res.style.color = 'var(--bad)'; res.textContent = '❌ ' + e.message; }
      b.disabled = false; b.textContent = '🔊 សាកល្បងសំឡេង';
    };
    $('#s-out').onclick = () => { if (confirm('ចេញពី License? (បទដែលបានបង្កើតនៅតែមាន)')) { License.logout(); location.reload(); } };
  }

  // ---------- boot ----------
  async function boot() {
    if (P.StatusBar) { P.StatusBar.setBackgroundColor({ color: '#0b0714' }).catch(() => {}); P.StatusBar.setStyle({ style: 'DARK' }).catch(() => {}); }
    if (P.SplashScreen) P.SplashScreen.hide().catch(() => {});
    const lic = await License.current();
    if (!lic.ok) return renderLicense(lic.err);
    S.lic = lic;
    try { S.songs = await Compose.store.all(); } catch { S.songs = []; }
    shell(); go(S.songs.length ? 'create' : 'create');
  }
  if (P.App) P.App.addListener('backButton', () => { if (busy.el) return; if (PL) closePlayer(); else if (S.tab !== 'create' && $('.tabs')) go('create'); else P.App.exitApp(); }).catch(() => {});
  document.fonts && document.fonts.load('700 40px KP');
  boot();
})();
