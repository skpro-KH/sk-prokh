/* Chrieng AI — backend server
 * - Accounts (phone + password, JWT)
 * - Credits ledger (buy with Bakong KHQR, spend on songs / cover art)
 * - Suno music generation (lyrics -> full song with vocals, your own voice + AI music, cover)
 * - Cover art generation from the song title
 * All secrets stay on this server. The phone app never sees API keys.
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const QRCode = require('qrcode');
const Database = require('better-sqlite3');
const { BakongKHQR, khqrData, IndividualInfo } = require('bakong-khqr');
const STYLES = require('./styles');

// ---------- config ----------
const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);
const CFG = {
  port: +env('PORT', 8080),
  publicUrl: env('PUBLIC_URL', 'http://localhost:8080').replace(/\/$/, ''),
  dataDir: env('DATA_DIR', path.join(__dirname, '..', 'data')),
  jwtSecret: env('JWT_SECRET', 'change-me-' + crypto.randomBytes(8).toString('hex')),
  adminKey: env('ADMIN_KEY', ''),
  freeCredits: +env('FREE_CREDITS', 20),
  cost: {
    song: +env('COST_SONG', 10), // one request = 2 song versions
    voice: +env('COST_VOICE', 12), // your voice + AI music
    cover: +env('COST_COVER_SONG', 12), // re-sing / remix an uploaded song
    art: +env('COST_ART', 2), // cover image
  },
  suno: {
    mock: env('SUNO_MOCK', '0') === '1',
    key: env('SUNO_API_KEY', ''),
    base: env('SUNO_BASE', 'https://api.sunoapi.org'),
    uploadBase: env('SUNO_UPLOAD_BASE', 'https://sunoapiorg.redpandaai.co'),
    model: env('SUNO_MODEL', 'V6'),
  },
  bakong: {
    mock: env('KHQR_MOCK', '0') === '1',
    account: env('BAKONG_ACCOUNT_ID', ''), // e.g. yourname@aba  or  yourname@aclb
    name: env('BAKONG_MERCHANT_NAME', 'Chrieng AI'),
    city: env('BAKONG_CITY', 'Phnom Penh'),
    token: env('BAKONG_TOKEN', ''),
    api: env('BAKONG_API', 'https://api-bakong.nbc.gov.kh'),
    currency: env('KHQR_CURRENCY', 'USD'), // USD or KHR
  },
  openaiKey: env('OPENAI_API_KEY', ''),
};

// Credit packages. Prices in USD (KHR = price * KHR_RATE when KHQR_CURRENCY=KHR)
const KHR_RATE = +env('KHR_RATE', 4100);
const PACKAGES = JSON.parse(
  env(
    'CREDIT_PACKAGES',
    JSON.stringify([
      { id: 'p1', credits: 30, price: 1, label: 'សាកល្បង' },
      { id: 'p5', credits: 180, price: 5, label: 'ពេញនិយម', badge: '+20%' },
      { id: 'p10', credits: 400, price: 10, label: 'អ្នកផលិត', badge: '+33%' },
      { id: 'p25', credits: 1100, price: 25, label: 'ស្ទូឌីយោ', badge: '+47%' },
    ])
  )
);

fs.mkdirSync(path.join(CFG.dataDir, 'files'), { recursive: true });

// ---------- database ----------
const db = new Database(path.join(CFG.dataDir, 'app.db'));
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT UNIQUE NOT NULL,
  name TEXT,
  pass_hash TEXT NOT NULL,
  credits INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  package_id TEXT NOT NULL,
  credits INTEGER NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  qr TEXT NOT NULL,
  md5 TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  bakong_hash TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE TABLE IF NOT EXISTS songs (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  title TEXT,
  lyrics TEXT,
  style_key TEXT,
  style_text TEXT,
  task_id TEXT,
  status TEXT NOT NULL,
  cost INTEGER NOT NULL,
  refunded INTEGER NOT NULL DEFAULT 0,
  tracks TEXT,
  cover_url TEXT,
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS songs_user ON songs(user_id, created_at);
CREATE INDEX IF NOT EXISTS songs_task ON songs(task_id);
`);

const now = () => Date.now();
const uid = (p) => p + crypto.randomBytes(9).toString('base64url');

const q = {
  userById: db.prepare('SELECT id, phone, name, credits, created_at FROM users WHERE id=?'),
  userByPhone: db.prepare('SELECT * FROM users WHERE phone=?'),
  insertUser: db.prepare('INSERT INTO users (phone,name,pass_hash,credits,created_at) VALUES (?,?,?,?,?)'),
  spend: db.prepare('UPDATE users SET credits=credits-? WHERE id=? AND credits>=?'),
  add: db.prepare('UPDATE users SET credits=credits+? WHERE id=?'),
  ledger: db.prepare('INSERT INTO ledger (user_id,delta,reason,ref,created_at) VALUES (?,?,?,?,?)'),
};

const spendCredits = db.transaction((userId, amount, reason, ref) => {
  const r = q.spend.run(amount, userId, amount);
  if (r.changes !== 1) return false;
  q.ledger.run(userId, -amount, reason, ref, now());
  return true;
});
const addCredits = db.transaction((userId, amount, reason, ref) => {
  q.add.run(amount, userId);
  q.ledger.run(userId, amount, reason, ref, now());
});

// ---------- helpers ----------
class HttpErr extends Error {
  constructor(status, msg, extra) {
    super(msg);
    this.status = status;
    this.extra = extra;
  }
}
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const clean = (s, max) => String(s || '').replace(/\u0000/g, '').trim().slice(0, max);

function auth(req, _res, next) {
  const h = req.headers.authorization || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  try {
    const p = jwt.verify(t, CFG.jwtSecret);
    req.userId = p.uid;
    next();
  } catch {
    next(new HttpErr(401, 'សូមចូលគណនីម្តងទៀត'));
  }
}

function needCredits(userId, amount, reason, ref) {
  if (!spendCredits(userId, amount, reason, ref)) {
    throw new HttpErr(402, 'Credit មិនគ្រប់គ្រាន់ — សូមបញ្ចូល Credit', { need: amount });
  }
}

// ---------- Suno ----------
const SUNO_FAIL = new Set(['CREATE_TASK_FAILED', 'GENERATE_AUDIO_FAILED', 'CALLBACK_EXCEPTION', 'SENSITIVE_WORD_ERROR', 'FAILED']);
const mockTasks = new Map();

async function sunoPost(p, body) {
  if (CFG.suno.mock) {
    const taskId = 'mock_' + crypto.randomBytes(6).toString('hex');
    mockTasks.set(taskId, { at: now(), body });
    return taskId;
  }
  if (!CFG.suno.key) throw new HttpErr(500, 'Server មិនទាន់ដាក់ SUNO_API_KEY');
  const r = await fetch(CFG.suno.base + p, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + CFG.suno.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: CFG.suno.model, callBackUrl: CFG.publicUrl + '/api/suno/callback', ...body }),
  });
  const j = await r.json().catch(() => ({}));
  if (j.code !== 200 || !j.data?.taskId) {
    console.error('Suno error', p, r.status, j);
    throw new HttpErr(502, 'ម៉ាស៊ីន AI រវល់ ឬមានបញ្ហា: ' + (j.msg || r.status));
  }
  return j.data.taskId;
}

async function sunoInfo(taskId) {
  if (CFG.suno.mock) {
    const t = mockTasks.get(taskId);
    const age = t ? now() - t.at : 99999;
    const mk = (i) => ({
      id: taskId + '_' + i,
      audio_url: `https://www.soundhelix.com/examples/mp3/SoundHelix-Song-${i + 1}.mp3`,
      stream_audio_url: `https://www.soundhelix.com/examples/mp3/SoundHelix-Song-${i + 1}.mp3`,
      image_url: `https://picsum.photos/seed/${taskId}${i}/600/600`,
      title: t?.body?.title || 'Mock song',
      tags: t?.body?.style || t?.body?.tags || '',
      duration: 180 + i * 7,
    });
    if (age < 4000) return { status: 'PENDING', tracks: [] };
    if (age < 8000) return { status: 'FIRST_SUCCESS', tracks: [mk(0)] };
    return { status: 'SUCCESS', tracks: [mk(0), mk(1)] };
  }
  const r = await fetch(CFG.suno.base + '/api/v1/generate/record-info?taskId=' + encodeURIComponent(taskId), {
    headers: { Authorization: 'Bearer ' + CFG.suno.key },
  });
  const j = await r.json().catch(() => ({}));
  const d = j.data || {};
  const tracks = (d.response?.sunoData || []).map((s) => ({
    id: s.id,
    audio_url: s.audio_url || s.audioUrl || '',
    stream_audio_url: s.stream_audio_url || s.streamAudioUrl || '',
    image_url: s.image_url || s.imageUrl || '',
    title: s.title,
    tags: s.tags,
    duration: s.duration,
  }));
  return { status: d.status || 'PENDING', tracks, error: d.errorMessage };
}

async function sunoUpload(filePath, fileName, mime) {
  if (CFG.suno.mock) return CFG.publicUrl + '/files/' + path.basename(filePath);
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(filePath)], { type: mime || 'audio/mpeg' }), fileName);
  fd.append('uploadPath', 'chrieng-voices');
  fd.append('fileName', fileName);
  const r = await fetch(CFG.suno.uploadBase + '/api/file-stream-upload', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + CFG.suno.key },
    body: fd,
  });
  const j = await r.json().catch(() => ({}));
  const url = j.data?.downloadUrl || j.data?.fileUrl;
  if (!url) {
    console.error('Upload error', r.status, j);
    throw new HttpErr(502, 'បញ្ជូនសំឡេងមិនបាន សូមព្យាយាមម្តងទៀត');
  }
  return url;
}

function songOut(s) {
  return {
    id: s.id,
    kind: s.kind,
    title: s.title,
    lyrics: s.lyrics,
    style_key: s.style_key,
    style_text: s.style_text,
    status: s.status,
    tracks: s.tracks ? JSON.parse(s.tracks) : [],
    cover_url: s.cover_url,
    error: s.error,
    cost: s.cost,
    refunded: !!s.refunded,
    created_at: s.created_at,
  };
}

const refundSong = db.transaction((s, reason) => {
  const r = db.prepare('UPDATE songs SET refunded=1 WHERE id=? AND refunded=0').run(s.id);
  if (r.changes === 1) addCredits(s.user_id, s.cost, 'refund', s.id);
});

async function refreshSong(s) {
  if (!s.task_id || s.status === 'done' || s.status === 'failed') return s;
  const info = await sunoInfo(s.task_id).catch((e) => ({ status: 'PENDING', tracks: [], err: e }));
  let status = s.status;
  let error = null;
  if (info.status === 'SUCCESS') status = 'done';
  else if (info.status === 'FIRST_SUCCESS') status = 'partial';
  else if (SUNO_FAIL.has(info.status)) {
    status = 'failed';
    error =
      info.status === 'SENSITIVE_WORD_ERROR'
        ? 'ទំនុកច្រៀងមានពាក្យហាមឃាត់ សូមកែ ហើយព្យាយាមម្តងទៀត (Credit ត្រូវបានប្រគល់វិញ)'
        : 'បង្កើតមិនបានសម្រេច (Credit ត្រូវបានប្រគល់វិញ)';
  } else if (now() - s.created_at > 20 * 60 * 1000) {
    status = 'failed';
    error = 'អស់ពេលរង់ចាំ (Credit ត្រូវបានប្រគល់វិញ)';
  }
  const tracks = info.tracks?.length ? JSON.stringify(info.tracks) : s.tracks;
  const cover = s.cover_url || info.tracks?.[0]?.image_url || null;
  db.prepare('UPDATE songs SET status=?, tracks=?, cover_url=?, error=?, updated_at=? WHERE id=?').run(status, tracks, cover, error, now(), s.id);
  const updated = db.prepare('SELECT * FROM songs WHERE id=?').get(s.id);
  if (status === 'failed') refundSong(updated);
  return db.prepare('SELECT * FROM songs WHERE id=?').get(s.id);
}

function styleText(styleKey, extra) {
  const preset = STYLES.find((x) => x.key === styleKey);
  return [preset?.tags, clean(extra, 300)].filter(Boolean).join(', ').slice(0, 1000);
}

// ---------- Bakong KHQR ----------
async function bakongApi(p, body) {
  const r = await fetch(CFG.bakong.api + p, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + CFG.bakong.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return r.json().catch(() => ({}));
}

async function checkOrderPaid(o) {
  if (o.status !== 'pending') return o;
  if (CFG.bakong.mock) {
    if (now() - o.created_at > 8000) return markPaid(o, 'mock');
    return o;
  }
  if (!CFG.bakong.token) return o;
  const j = await bakongApi('/v1/check_transaction_by_md5', { md5: o.md5 }).catch(() => ({}));
  // responseCode 0 = transaction found (paid)
  if (j.responseCode === 0 && j.data) {
    const paidAmt = Number(j.data.amount);
    const cur = String(j.data.currency || '').toUpperCase();
    const toAcc = String(j.data.toAccountId || '');
    const okAmount = Math.abs(paidAmt - o.amount) < 0.001 && (!cur || cur === o.currency);
    const okAcc = !toAcc || toAcc === CFG.bakong.account;
    if (okAmount && okAcc) return markPaid(o, j.data.hash || '');
    console.warn('KHQR mismatch', o.id, j.data);
  }
  if (now() > o.expires_at + 5 * 60 * 1000) {
    db.prepare("UPDATE orders SET status='expired' WHERE id=? AND status='pending'").run(o.id);
  }
  return db.prepare('SELECT * FROM orders WHERE id=?').get(o.id);
}

const markPaid = db.transaction((o, hash) => {
  const r = db.prepare("UPDATE orders SET status='paid', paid_at=?, bakong_hash=? WHERE id=? AND status='pending'").run(now(), hash, o.id);
  if (r.changes === 1) addCredits(o.user_id, o.credits, 'purchase', o.id);
  return db.prepare('SELECT * FROM orders WHERE id=?').get(o.id);
});

// ---------- cover art ----------
async function makeArt(title, style, songId) {
  const prompt =
    `Beautiful album cover art for a Cambodian song titled "${title}". Mood and genre: ${style || 'Khmer pop'}. ` +
    'Cinematic lighting, rich colors, artistic, emotional, high detail, square composition, no text, no letters, no watermark.';
  if (CFG.openaiKey) {
    const r = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + CFG.openaiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: env('OPENAI_IMAGE_MODEL', 'gpt-image-1'), prompt, size: '1024x1024', n: 1 }),
    });
    const j = await r.json().catch(() => ({}));
    const b64 = j.data?.[0]?.b64_json;
    if (b64) {
      const name = `art_${songId || 'x'}_${crypto.randomBytes(4).toString('hex')}.png`;
      fs.writeFileSync(path.join(CFG.dataDir, 'files', name), Buffer.from(b64, 'base64'));
      return CFG.publicUrl + '/files/' + name;
    }
    if (j.data?.[0]?.url) return j.data[0].url;
    console.error('OpenAI image error', j);
    throw new HttpErr(502, 'បង្កើតរូបភាពមិនបាន');
  }
  // Free fallback (no key needed)
  const seed = Math.floor(Math.random() * 1e9);
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&seed=${seed}`;
}

// ---------- app ----------
const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use('/files', express.static(path.join(CFG.dataDir, 'files'), { maxAge: '7d' }));

const upload = multer({
  dest: path.join(CFG.dataDir, 'files'),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, f, cb) => cb(null, /^audio\/|^video\/(mp4|webm)|octet-stream/.test(f.mimetype)),
});

app.get('/api/health', (_req, res) => res.json({ ok: true, mockSuno: CFG.suno.mock, mockPay: CFG.bakong.mock }));

app.get('/api/config', (_req, res) =>
  res.json({
    styles: STYLES.map(({ key, km, emoji }) => ({ key, km, emoji })),
    packages: PACKAGES.map((p) => ({ ...p, khr: Math.round(p.price * KHR_RATE) })),
    currency: CFG.bakong.currency,
    cost: CFG.cost,
    freeCredits: CFG.freeCredits,
  })
);

// --- auth ---
app.post(
  '/api/auth/register',
  wrap(async (req, res) => {
    const phone = clean(req.body.phone, 20).replace(/[^\d+]/g, '');
    const name = clean(req.body.name, 40);
    const pass = String(req.body.password || '');
    if (phone.length < 8) throw new HttpErr(400, 'លេខទូរសព្ទមិនត្រឹមត្រូវ');
    if (pass.length < 6) throw new HttpErr(400, 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៦ តួ');
    if (q.userByPhone.get(phone)) throw new HttpErr(409, 'លេខនេះមានគណនីរួចហើយ សូមចូល');
    const hash = await bcrypt.hash(pass, 10);
    const r = q.insertUser.run(phone, name || null, hash, 0, now());
    if (CFG.freeCredits > 0) addCredits(r.lastInsertRowid, CFG.freeCredits, 'welcome', null);
    const token = jwt.sign({ uid: r.lastInsertRowid }, CFG.jwtSecret, { expiresIn: '180d' });
    res.json({ token, user: q.userById.get(r.lastInsertRowid) });
  })
);

app.post(
  '/api/auth/login',
  wrap(async (req, res) => {
    const phone = clean(req.body.phone, 20).replace(/[^\d+]/g, '');
    const u = q.userByPhone.get(phone);
    if (!u || !(await bcrypt.compare(String(req.body.password || ''), u.pass_hash))) {
      throw new HttpErr(401, 'លេខទូរសព្ទ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ');
    }
    const token = jwt.sign({ uid: u.id }, CFG.jwtSecret, { expiresIn: '180d' });
    res.json({ token, user: q.userById.get(u.id) });
  })
);

app.get('/api/me', auth, (req, res) => {
  const u = q.userById.get(req.userId);
  if (!u) throw new HttpErr(401, 'រកមិនឃើញគណនី');
  res.json({ user: u });
});

app.get('/api/me/ledger', auth, (req, res) => {
  res.json({ items: db.prepare('SELECT delta, reason, ref, created_at FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 50').all(req.userId) });
});

// --- songs ---
app.post(
  '/api/songs',
  auth,
  wrap(async (req, res) => {
    const title = clean(req.body.title, 80);
    const lyrics = clean(req.body.lyrics, 5000);
    const instrumental = !!req.body.instrumental;
    const vocal = ['m', 'f'].includes(req.body.vocalGender) ? req.body.vocalGender : undefined;
    const style = styleText(req.body.style, req.body.extraStyle);
    if (!title) throw new HttpErr(400, 'សូមដាក់ចំណងជើងបទ');
    if (!instrumental && lyrics.length < 10) throw new HttpErr(400, 'សូមសរសេរទំនុកច្រៀង (យ៉ាងតិច ១០ តួ)');
    if (!style) throw new HttpErr(400, 'សូមជ្រើសរើសចង្វាក់ភ្លេង');

    const id = uid('s_');
    needCredits(req.userId, CFG.cost.song, 'song', id);
    let taskId;
    try {
      taskId = await sunoPost('/api/v1/generate', {
        customMode: true,
        instrumental,
        title,
        style,
        ...(instrumental ? {} : { lyrics, prompt: lyrics }),
        ...(vocal ? { vocalGender: vocal } : {}),
        negativeTags: clean(req.body.negativeTags, 200) || 'low quality, off-key, distorted vocals',
        styleWeight: 0.65,
        duration: req.body.duration ? Math.min(360, Math.max(30, +req.body.duration)) : undefined,
      });
    } catch (e) {
      addCredits(req.userId, CFG.cost.song, 'refund', id);
      throw e;
    }
    db.prepare(
      'INSERT INTO songs (id,user_id,kind,title,lyrics,style_key,style_text,task_id,status,cost,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
    ).run(id, req.userId, 'lyrics', title, lyrics, req.body.style || null, style, taskId, 'generating', CFG.cost.song, now(), now());
    res.json({ song: songOut(db.prepare('SELECT * FROM songs WHERE id=?').get(id)), user: q.userById.get(req.userId) });
  })
);

// Your own voice: mode=voice -> keep your singing, AI builds the music around it (add-instrumental)
//                 mode=cover -> AI re-arranges / remixes an uploaded song in a new style (upload-cover)
app.post(
  '/api/songs/voice',
  auth,
  upload.single('audio'),
  wrap(async (req, res) => {
    if (!req.file) throw new HttpErr(400, 'សូមថតសំឡេង ឬជ្រើសឯកសារសំឡេង');
    const mode = req.body.mode === 'cover' ? 'cover' : 'voice';
    const title = clean(req.body.title, 80) || 'បទរបស់ខ្ញុំ';
    const lyrics = clean(req.body.lyrics, 5000);
    const style = styleText(req.body.style, req.body.extraStyle);
    if (!style) throw new HttpErr(400, 'សូមជ្រើសរើសចង្វាក់ភ្លេង');
    const cost = mode === 'cover' ? CFG.cost.cover : CFG.cost.voice;
    const id = uid('s_');
    // give the file an extension so the uploader & Suno detect the format
    const ext = (req.file.originalname.match(/\.(mp3|wav|m4a|aac|ogg|webm|mp4|3gp|flac)$/i) || [, 'webm'])[1].toLowerCase();
    const fpath = req.file.path + '.' + ext;
    fs.renameSync(req.file.path, fpath);

    needCredits(req.userId, cost, mode, id);
    let taskId;
    try {
      const url = await sunoUpload(fpath, `${id}.${ext}`, req.file.mimetype);
      if (mode === 'voice') {
        taskId = await sunoPost('/api/v1/generate/add-instrumental', {
          uploadUrl: url,
          title,
          tags: style,
          negativeTags: 'low quality, noise',
          ...(lyrics ? { lyrics } : {}),
          audioWeight: 0.8,
          styleWeight: 0.6,
        });
      } else {
        taskId = await sunoPost('/api/v1/generate/upload-cover', {
          uploadUrl: url,
          customMode: true,
          instrumental: false,
          title,
          style,
          ...(lyrics ? { lyrics, prompt: lyrics } : {}),
          audioWeight: 0.6,
        });
      }
    } catch (e) {
      addCredits(req.userId, cost, 'refund', id);
      throw e;
    } finally {
      if (!CFG.suno.mock) fs.rm(fpath, () => {});
    }
    db.prepare(
      'INSERT INTO songs (id,user_id,kind,title,lyrics,style_key,style_text,task_id,status,cost,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
    ).run(id, req.userId, mode, title, lyrics, req.body.style || null, style, taskId, 'generating', cost, now(), now());
    res.json({ song: songOut(db.prepare('SELECT * FROM songs WHERE id=?').get(id)), user: q.userById.get(req.userId) });
  })
);

app.get(
  '/api/songs',
  auth,
  wrap(async (req, res) => {
    let rows = db.prepare('SELECT * FROM songs WHERE user_id=? ORDER BY created_at DESC LIMIT 100').all(req.userId);
    const pending = rows.filter((s) => s.status === 'generating' || s.status === 'partial').slice(0, 5);
    if (pending.length) {
      await Promise.all(pending.map(refreshSong));
      rows = db.prepare('SELECT * FROM songs WHERE user_id=? ORDER BY created_at DESC LIMIT 100').all(req.userId);
    }
    res.json({ songs: rows.map(songOut), user: q.userById.get(req.userId) });
  })
);

app.get(
  '/api/songs/:id',
  auth,
  wrap(async (req, res) => {
    let s = db.prepare('SELECT * FROM songs WHERE id=? AND user_id=?').get(req.params.id, req.userId);
    if (!s) throw new HttpErr(404, 'រកមិនឃើញបទ');
    s = await refreshSong(s);
    res.json({ song: songOut(s), user: q.userById.get(req.userId) });
  })
);

app.delete('/api/songs/:id', auth, (req, res) => {
  db.prepare('DELETE FROM songs WHERE id=? AND user_id=?').run(req.params.id, req.userId);
  res.json({ ok: true });
});

// Cover art from the song title (for a song, or standalone with ?title=)
app.post(
  '/api/art',
  auth,
  wrap(async (req, res) => {
    const songId = clean(req.body.songId, 40);
    let title = clean(req.body.title, 80);
    let style = clean(req.body.mood, 200);
    let s;
    if (songId) {
      s = db.prepare('SELECT * FROM songs WHERE id=? AND user_id=?').get(songId, req.userId);
      if (!s) throw new HttpErr(404, 'រកមិនឃើញបទ');
      title = title || s.title;
      const preset = STYLES.find((x) => x.key === s.style_key);
      style = style || (preset ? preset.tags.split(',').slice(0, 3).join(',') : '');
    }
    if (!title) throw new HttpErr(400, 'សូមដាក់ចំណងជើង');
    const ref = songId || uid('a_');
    needCredits(req.userId, CFG.cost.art, 'art', ref);
    let url;
    try {
      url = await makeArt(title, style, songId);
    } catch (e) {
      addCredits(req.userId, CFG.cost.art, 'refund', ref);
      throw e;
    }
    if (s) db.prepare('UPDATE songs SET cover_url=?, updated_at=? WHERE id=?').run(url, now(), s.id);
    res.json({ url, user: q.userById.get(req.userId) });
  })
);

// Suno calls this when a task progresses; we just refresh from the source of truth.
app.post(
  '/api/suno/callback',
  wrap(async (req, res) => {
    const taskId = req.body?.data?.task_id || req.body?.data?.taskId;
    if (taskId) {
      const s = db.prepare('SELECT * FROM songs WHERE task_id=?').get(String(taskId));
      if (s) await refreshSong(s).catch(() => {});
    }
    res.json({ status: 'received' });
  })
);

// --- payments (Bakong KHQR — ABA, ACLEDA, Wing & every KHQR bank app) ---
app.post(
  '/api/pay/khqr',
  auth,
  wrap(async (req, res) => {
    const pkg = PACKAGES.find((p) => p.id === req.body.packageId);
    if (!pkg) throw new HttpErr(400, 'កញ្ចប់មិនត្រឹមត្រូវ');
    if (!CFG.bakong.account && !CFG.bakong.mock) throw new HttpErr(500, 'Server មិនទាន់ដាក់ BAKONG_ACCOUNT_ID');
    const isKHR = CFG.bakong.currency === 'KHR';
    const amount = isKHR ? Math.round(pkg.price * KHR_RATE) : pkg.price;
    const id = uid('o_');
    const expires = now() + 10 * 60 * 1000;
    const info = new IndividualInfo(CFG.bakong.account || 'demo@aclb', CFG.bakong.name, CFG.bakong.city, {
      currency: isKHR ? khqrData.currency.khr : khqrData.currency.usd,
      amount,
      billNumber: id.slice(2, 14),
      storeLabel: 'Chrieng AI',
      terminalLabel: pkg.credits + ' credits',
      expirationTimestamp: expires,
    });
    const g = new BakongKHQR().generateIndividual(info);
    if (!g?.data?.qr) throw new HttpErr(500, 'បង្កើត KHQR មិនបាន: ' + (g?.status?.message || ''));
    db.prepare('INSERT INTO orders (id,user_id,package_id,credits,amount,currency,qr,md5,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(
      id, req.userId, pkg.id, pkg.credits, amount, isKHR ? 'KHR' : 'USD', g.data.qr, g.data.md5, now(), expires
    );
    const qrImage = await QRCode.toDataURL(g.data.qr, { width: 520, margin: 1, errorCorrectionLevel: 'M' });
    let deeplink = null;
    if (CFG.bakong.token && !CFG.bakong.mock) {
      const d = await bakongApi('/v1/generate_deeplink_by_qr', {
        qr: g.data.qr,
        sourceInfo: { appIconUrl: CFG.publicUrl + '/files/icon.png', appName: 'Chrieng AI', appDeepLinkCallback: CFG.publicUrl },
      }).catch(() => null);
      deeplink = d?.data?.shortLink || null;
    }
    res.json({ order: { id, amount, currency: isKHR ? 'KHR' : 'USD', credits: pkg.credits, expires_at: expires, status: 'pending' }, qrImage, qr: g.data.qr, deeplink });
  })
);

app.get(
  '/api/pay/:id',
  auth,
  wrap(async (req, res) => {
    let o = db.prepare('SELECT * FROM orders WHERE id=? AND user_id=?').get(req.params.id, req.userId);
    if (!o) throw new HttpErr(404, 'រកមិនឃើញការបញ្ជាទិញ');
    o = await checkOrderPaid(o);
    res.json({ order: { id: o.id, status: o.status, credits: o.credits, amount: o.amount, currency: o.currency }, user: q.userById.get(req.userId) });
  })
);

// background check of recent pending orders (in case the app was closed after paying)
setInterval(() => {
  const rows = db.prepare("SELECT * FROM orders WHERE status='pending' AND created_at>?").all(now() - 30 * 60 * 1000);
  rows.forEach((o) => checkOrderPaid(o).catch(() => {}));
}, 20000).unref();

// --- admin (manual top-up / stats) — send header  x-admin-key: <ADMIN_KEY> ---
function admin(req, _res, next) {
  if (!CFG.adminKey || req.headers['x-admin-key'] !== CFG.adminKey) return next(new HttpErr(403, 'forbidden'));
  next();
}
app.post('/api/admin/credits', admin, (req, res) => {
  const u = q.userByPhone.get(String(req.body.phone || ''));
  if (!u) throw new HttpErr(404, 'user not found');
  addCredits(u.id, parseInt(req.body.amount, 10) || 0, 'admin', clean(req.body.note, 100));
  res.json({ user: q.userById.get(u.id) });
});
app.get('/api/admin/stats', admin, (_req, res) => {
  res.json({
    users: db.prepare('SELECT COUNT(*) n FROM users').get().n,
    songs: db.prepare('SELECT COUNT(*) n FROM songs').get().n,
    paidOrders: db.prepare("SELECT COUNT(*) n, COALESCE(SUM(amount),0) total, currency FROM orders WHERE status='paid' GROUP BY currency").all(),
  });
});

// errors
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ error: 'ឯកសារធំពេក (អតិបរមា 25MB)' });
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message || 'Server error', ...(err.extra || {}) });
});

// Optional: serve the web build of the app (handy for testing in a browser)
const web = path.join(__dirname, '..', '..', 'app', 'www');
if (fs.existsSync(web)) app.use(express.static(web));

app.listen(CFG.port, () => {
  console.log(`Chrieng AI server on :${CFG.port}  (suno mock=${CFG.suno.mock}, khqr mock=${CFG.bakong.mock})`);
  if (!process.env.JWT_SECRET) console.warn('⚠️  Set JWT_SECRET in production, otherwise users are logged out on every restart.');
});
