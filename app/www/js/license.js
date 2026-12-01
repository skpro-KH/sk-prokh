/* SK ProKH licence keys — same keys as the SK ProKH app (ECDSA P-256, verified offline) */
window.License = (() => {
  const LIC_PUB = { kty: 'EC', crv: 'P-256', x: 'W1oRyNxwZN1JAbG0uyboytZW8K4Zw2n-enFhT-ijuAA', y: 'xXmMLpgVFalpSynxcRB4HY2sY8K-BEja6piw3Z9WLqE' };
  const LIC_EPOCH = Date.UTC(2026, 0, 1);
  const STAT_HOST = 'https://skprokh.onden168.workers.dev';
  const TG_URL = 'https://t.me/wang_linkh';
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const LS = {
    get: (k, d) => { try { const v = localStorage.getItem('lic_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('lic_' + k, JSON.stringify(v)); } catch {} },
  };
  const b32d = (s) => { let bits = 0, v = 0; const o = []; for (const ch of s) { const i = B32.indexOf(ch); if (i < 0) continue; v = (v << 5) | i; bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } v &= (1 << bits) - 1; } return new Uint8Array(o); };
  const sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const normDev = (d) => String(d || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  const licBody = (str) => String(str || '').toUpperCase().trim().replace(/^(SK|DUB)[-\s]*/, '').replace(/[^A-Z2-7]/g, '');
  const muid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();

  let DEV = '';
  async function deviceShort() {
    if (DEV) return DEV;
    let raw = '';
    try {
      const reg = window.capacitorExports && window.capacitorExports.registerPlugin;
      if (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && reg) {
        const r = await reg('Device').getId();
        raw = r && r.identifier ? 'and:' + r.identifier : '';
      }
    } catch {}
    if (!raw) { raw = LS.get('devRaw', ''); if (!raw) { raw = muid(); LS.set('devRaw', raw); } }
    const h = await sha('dubkhmer:' + raw);
    DEV = [...h.subarray(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{4}/g).join('-');
    return DEV;
  }

  async function verify(str) {
    try {
      if (!crypto.subtle) return { ok: false, err: 'ទូរសព្ទនេះមិនគាំទ្រការពិនិត្យ Key' };
      const u = b32d(licBody(str));
      if (u.length < 75) return { ok: false, err: 'Key មិនត្រឹមត្រូវ (ខ្វះតួអក្សរ)' };
      const p = u.subarray(0, 11), sig = u.subarray(11, 75);
      if (p[0] !== 1) return { ok: false, err: 'Key មិនត្រឹមត្រូវ' };
      const key = await crypto.subtle.importKey('jwk', LIC_PUB, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, p))) return { ok: false, err: 'Key មិនត្រឹមត្រូវ ឬត្រូវបានកែប្រែ' };
      const day = (p[1] << 8) | p[2], exp = day === 0xffff ? 0 : LIC_EPOCH + (day + 1) * 864e5, now = Date.now(), last = LS.get('last', 0);
      if (now < last - 864e5) return { ok: false, err: 'ម៉ោងទូរសព្ទមិនត្រឹមត្រូវ — សូមកែម៉ោង/ថ្ងៃ' };
      if (exp && now > exp) return { ok: false, err: 'Key ផុតកំណត់ហើយ (' + new Date(exp - 1).toLocaleDateString('km-KH') + ')', exp };
      const dh = p.subarray(7, 11), bound = dh.some((x) => x);
      if (bound) {
        const mine = await sha('dev:' + normDev(await deviceShort()));
        if (!dh.every((x, i) => x === mine[i])) return { ok: false, err: 'Key នេះសម្រាប់ទូរសព្ទផ្សេង — ផ្ញើ Device ID ខាងក្រោមទៅ Admin' };
      }
      LS.set('last', Math.max(now, last));
      return { ok: true, exp, bound, kid: [...p.subarray(3, 7)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase() };
    } catch (e) {
      return { ok: false, err: 'មិនអាចពិនិត្យ Key (' + e.message + ')' };
    }
  }

  // Online check (blocked keys / device limit set in the SK ProKH admin). Works offline too: no internet = allowed.
  async function online(str) {
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(STAT_HOST + '/api/hello', {
        method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'DUB-' + licBody(str), dev: await deviceShort(), ver: 'ch2.1', app: 'apk' }),
      });
      if (!r.ok) return { ok: true };
      const j = await r.json().catch(() => ({}));
      return j && j.ok === false ? { ok: false, err: j.err || 'Key ត្រូវបានបិទ' } : { ok: true };
    } catch { return { ok: true }; }
  }

  async function activate(str) {
    const v = await verify(str);
    if (!v.ok) return v;
    const o = await online(str);
    if (!o.ok) return o;
    LS.set('key', String(str).trim());
    return v;
  }
  async function current() {
    const k = LS.get('key', '');
    if (!k) return { ok: false };
    const v = await verify(k);
    if (!v.ok) return v;
    online(k).then((o) => { if (!o.ok) { LS.set('key', ''); location.reload(); } });
    return { ...v, key: k };
  }
  const logout = () => LS.set('key', '');
  return { activate, current, logout, deviceShort, TG_URL, STAT_HOST };
})();
