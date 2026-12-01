/* MP3 encoder running off the main thread */
self.window = self;
importScripts('lame.min.js');
self.onmessage = (e) => {
  const { L, R, sr, kbps } = e.data;
  const enc = new lamejs.Mp3Encoder(2, sr, kbps || 128);
  const conv = (src, a, b) => { const o = new Int16Array(b - a); for (let i = a; i < b; i++) { const s = Math.max(-1, Math.min(1, src[i])); o[i - a] = s < 0 ? s * 0x8000 : s * 0x7fff; } return o; };
  const parts = [], block = 1152 * 20;
  let last = 0;
  for (let i = 0; i < L.length; i += block) {
    const b = Math.min(L.length, i + block);
    const d = enc.encodeBuffer(conv(L, i, b), conv(R, i, b)); if (d.length) parts.push(d);
    const p = b / L.length; if (p - last > 0.05) { last = p; self.postMessage({ p }); }
  }
  const d = enc.flush(); if (d.length) parts.push(d);
  self.postMessage({ blob: new Blob(parts, { type: 'audio/mpeg' }) });
};
