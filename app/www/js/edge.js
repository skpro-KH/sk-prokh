/* Microsoft Edge read-aloud voices (Khmer Piseth / Sreymom) — straight from the phone, like SK ProKH.
 * Sec-MS-GEC token code copied from the SK ProKH worker. */
window.EdgeTTS = (() => {
const H_INIT=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
const H_STATE=[0xfd9fbea2,0x91243ce7,0xbe499094,0xcd2e1e0a,0x6c006f49,0x4bd35ab,0xfeb0a7e4,0x3effbd2];
const H_SCHED=[0xeb24bf9e,0x1558691f,0xa0c09ee2,0xcfa32ba,0xa622ee8c,0xd1dd9491,0xc0dd25a0,0xf9e70ab6,0xf0c31573,0x7058ce4e,0x7188e606,0xe5ab33,0xd258b060,0x72766564];
const K_ROUND=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0xfc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x6ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const K_BLOCK=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0xc9dc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0xfc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x6ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const CS64=[[0xe82e91b1,0xb32700d0],[0x44de24c6,0x88dff51d],[0x3beb65bc,0x29514038],[0xc89c5933,0xb328cbdf],[0x8d1ec211,0xd405b4d5],[0x314ef5d5,0x26e55f3c],[0xe92491b1,0x607801c6],[0xf0a5b9d5,0x82b2c1fb],[0x6064cf3,0xfa51a3da],[0xda79fa60,0x207cc464],[0xbed20560,0x3c3c74f3],[0x89f9c9f8,0xd2d14b61],[0x35fa38c6,0xbb04a2c1],[0xcb49e3c6,0xc5626167]];
const H_ADJ=0xc9dc06a7,S0_ADJ=0x59c0b80,S1_ADJ=0xb92c0,CS_F=0x82893933,CS_A0=0xf2f90b1a,CS_A1=0xb1a0000;
/* ---- Sec-MS-GEC v2 token (port of edge-tts 7.3.1 drm.py) ---- */
const TRUSTED_CLIENT_TOKEN='6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_FULL_VERSION='143.0.3650.75',CHROMIUM_MAJOR=CHROMIUM_FULL_VERSION.split('.')[0],SEC_MS_GEC_VERSION='2-'+CHROMIUM_FULL_VERSION;
const u32=x=>x>>>0,rotr=(x,n)=>((x>>>n)|(x<<(32-n)))>>>0,rol16=x=>(((x<<16)|(x>>>16))>>>0);
const sig0=v=>(rotr(v,7)^rotr(v,18)^(v>>>3))>>>0,sig1=v=>(rotr(v,17)^rotr(v,19)^(v>>>10))>>>0;
function rounds(state,w,first){let[a,b,c,d,e,f,g,h]=state;const K=first===14?K_BLOCK:K_ROUND;
 for(let i=first;i<64;i++){const t1=(h+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((g^(e&(f^g)))>>>0)+K[i]+w[i])>>>0;const t2=((rotr(a,2)^rotr(a,13)^rotr(a,22))+(((a&b)|(c&(a|b)))>>>0))>>>0;
  h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0}return[a,b,c,d,e,f,g,h]}
function expand(w,first=16){for(let i=first;i<64;i++)w.push((sig1(w[i-2])+w[i-7]+sig0(w[i-15])+w[i-16])>>>0)}
const beU=(b,o,n)=>{let v=0;for(let i=0;i<n;i++)v=v*256+(b[o+i]||0);return v};
function shaInit(d){const w=new Array(14).fill(0);w.push(beU(d,0,3));w.push(beU(d,3,4));
 for(let i=16;i<30;i++){let v=H_SCHED[i-16];if(i-2>=14)v+=i===16?((sig1(w[i-2])^S1_ADJ)>>>0):sig1(w[i-2]);if(i-7>=14)v+=w[i-7];if(i-15>=14)v+=i===29?((sig0(w[i-15])^S0_ADJ)>>>0):sig0(w[i-15]);w.push(v>>>0)}
 w.push((sig1(w[28])+w[23]+sig0(w[15])+w[14]+H_ADJ-K_ROUND[14])>>>0);expand(w,31);const wk=rounds(H_STATE,w,14);return H_INIT.map((x,i)=>(x+wk[i])>>>0)}
function shaDigest(data){const len=57+data.length;const padLen=((55-len)%64+64)%64;const p=new Uint8Array(data.length-7+1+padLen+8);p.set(data.subarray(7),0);p[data.length-7]=0x80;
 const bits=len*8;const dv=new DataView(p.buffer);dv.setUint32(p.length-8,Math.floor(bits/2**32));dv.setUint32(p.length-4,bits>>>0);
 let st=shaInit(data.subarray(0,7));for(let o=0;o<p.length;o+=64){const w=[];for(let i=0;i<16;i++)w.push(dv.getUint32(o+i*4));expand(w);const wk=rounds(st,w,0);st=st.map((x,i)=>(x+wk[i])>>>0)}
 const out=new Uint8Array(32);const ov=new DataView(out.buffer);st.forEach((x,i)=>ov.setUint32(i*4,x));return out}
function wordsLE(d){const n=Math.ceil(d.length/4)*4;const p=new Uint8Array(n);p.set(d);const dv=new DataView(p.buffer);const w=[];for(let i=0;i<n;i+=4)w.push(dv.getUint32(i,true));if(w.length%2)w.push(0);return w}
function cs64(data,dig){const dv=new DataView(dig.buffer,dig.byteOffset);let ka=(dv.getUint32(0,true)|1)>>>0,kb=(dv.getUint32(4,true)|1)>>>0;const im=Math.imul;
 const fac=[u32(im(ka,CS_F)),u32(im(kb,CS_F))];const terms=CS64.map(([c],i)=>u32(im(c,fac[i%2])));const offs=CS64.map(([,o])=>o);
 const pre=new Uint8Array(data.length+1);pre.set(data,1);wordsLE(pre).forEach((wd,i)=>{let t=u32(im(wd,i%2===0?ka:kb)),o=u32(im(rol16(wd),i%2===0?0xEF0569FB:0xC31713DB));if(i===0){t=u32(t+u32(im(CS_A0,fac[0])));o=u32(o+CS_A1)}terms.push(t);offs.push(o)});
 let sa=0,sl=0,st=0,acc=0;for(let i=0;i<terms.length;i+=2){const x=terms[i],y=terms[i+1];let t=rol16(u32(offs[i]+x));let q=u32(im(t,0x76F50F34));sa=u32(sa+u32(im(rol16(q),0xC3EFEA97)+q));
  t=rol16(u32(offs[i+1]+y));q=u32(im(t,0x1881CE3C));sl=u32(im(rol16(q),0x35BD1EC9)+q);sa=u32(sa+sl);
  st=u32(im(st,ka)+x);st=u32(im(rol16(st),0xCF98B111));st=u32(im(rol16(st),0x87085B9F));st=u32(im(rol16(st),0x12CEB96D));st=u32(im(rol16(st),0x257E1D83));acc=u32(acc+st);
  t=u32(im(st,kb)+y);t=u32(im(rol16(t),0xA27416F5));t=u32(im(rol16(t),0xD38396FF));st=u32(im(rol16(u32(im(rol16(t),0x7C932B89))),0xBFA49F69));acc=u32(acc+st)}
 return[(sl^st)>>>0,(sa^acc)>>>0]}
const hex=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
function secMsGec(unix){let t=unix+11644473600;t-=t%300;t*=1e9/100;const s=BigInt(Math.round(t)).toString()+TRUSTED_CLIENT_TOKEN;const data=new TextEncoder().encode(s);
 const dig=shaDigest(data);const[c1,c2]=cs64(data,dig);const cb=new Uint8Array(8);const cv=new DataView(cb.buffer);cv.setUint32(0,c1,true);cv.setUint32(4,c2,true);return hex(cb)+'-'+hex(dig)}


  const VOICE_FULL = (v) => { const m = /^([a-z]{2,})-([A-Z]{2,})-(.+Neural)$/.exec(v); return m ? `Microsoft Server Speech Text to Speech Voice (${m[1]}-${m[2]}, ${m[3]})` : v; };
  const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const muid = () => rid().toUpperCase();
  const dateStr = () => new Date().toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) ([\d:]+) GMT$/, (m, d, dd, mo, y, t) => `${d} ${mo} ${dd} ${y} ${t} GMT+0000 (Coordinated Universal Time)`);
  const xmlEsc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sg = (v, u) => { v = Math.round(+v || 0); return (v >= 0 ? '+' : '') + v + u; };
  let skew = 0, last = 0;
  const reg = window.capacitorExports && window.capacitorExports.registerPlugin;
  const native = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && reg);
  const Plug = native ? reg('EdgeTts') : null;
  async function once(text, voice, rate, pitch) {
    const url = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}&ConnectionId=${rid()}&Sec-MS-GEC=${secMsGec(Date.now() / 1000 + skew)}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;
    const headers = { Pragma: 'no-cache', 'Cache-Control': 'no-cache', Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
      'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM_MAJOR}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR}.0.0.0`,
      'Accept-Language': 'en-US,en;q=0.9', Cookie: `muid=${muid()};` };
    const msgs = [
      `X-Timestamp:${dateStr()}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"true","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n`,
      `X-RequestId:${rid()}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${dateStr()}Z\r\nPath:ssml\r\n\r\n<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='${VOICE_FULL(voice)}'><prosody pitch='${sg(pitch, 'Hz')}' rate='${sg(rate, '%')}' volume='+0%'>${xmlEsc(text).slice(0, 3000)}</prosody></voice></speak>`,
    ];
    return Plug.speak({ url, headers, msgs });
  }
  // returns ArrayBuffer (mp3)
  async function speak(text, voice, rate = 0, pitch = 0) {
    if (!Plug) throw new Error('native-only');
    let err;
    for (let a = 0; a < 4; a++) {
      const wait = last + 200 - Date.now(); last = Math.max(Date.now(), last + 200); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      try {
        const r = await once(text, voice, rate, pitch);
        if (r && r.b64) { const bin = atob(r.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
        if (r && r.status === 403 && r.date) { const d = Date.parse(r.date); if (d) skew += d / 1000 - Date.now() / 1000; }
        err = new Error('សំឡេង Microsoft: ' + ((r && r.err) || 'error') + (r && r.status ? ' (' + r.status + ')' : ''));
      } catch (e) { err = e; }
      await new Promise((r) => setTimeout(r, 500 * (a + 1)));
    }
    throw err;
  }
  return { speak, native: !!Plug };
})();
