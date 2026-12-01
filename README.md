# 🎙️ ច្រៀង AI — កម្មវិធីបង្កើតបទចម្រៀងដោយ AI (Android)

សរសេរទំនុកច្រៀង → AI ច្រៀង និងបង្កើតភ្លេងពេញបទ (២ ជម្រើស) · ចង្វាក់ ២០ យ៉ាង (កន្ទ្រឹម, កន្ទ្រឹមរីមិច, រីមិចក្លឹប, រាំវង់, សារ៉ាវ៉ាន់, ឡាំលាវ, ចាប៉ី, ពិណពាទ្យ, ភ្លេងការ, ចម្រៀងបុរាណ ៦០, ស្នេហ៍សោកសៅ, ប៉ុប, រ៉េប …) · ថតសំឡេងខ្លួនឯងឲ្យ AI បង្កើតភ្លេងជុំវិញ · រីមិច/Cover បទដែលមាន · រូបក្របតាមចំណងជើងបទ · ប្រព័ន្ធ Credit បង់តាម KHQR (ABA, ACLEDA, Wing, Bakong…)

```
app/       កម្មវិធីទូរសព្ទ (Capacitor + HTML/JS) → APK
server/    Server (Node.js) — រក្សា API key, Credit, ការបង់ប្រាក់
.github/   GitHub Actions — build APK ដោយស្វ័យប្រវត្តិ
```

> **ហេតុអ្វីត្រូវមាន server?** បើដាក់ Suno API key ក្នុង APK អ្នកណាក៏អាចលួចយកទៅប្រើបាន ហើយ Credit អាចត្រូវគេបន្លំ។ Server ការពារ key និងកាត់ Credit ដោយសុវត្ថិភាព។

---

## ជំហានទី ១ — យក Key ចាំបាច់

| អ្វី | យកនៅណា | ប្រើសម្រាប់ |
|---|---|---|
| `SUNO_API_KEY` | https://sunoapi.org → API Key (បញ្ចូលលុយមុន) | បង្កើតបទ |
| `BAKONG_ACCOUNT_ID` | គណនី Bakong របស់អ្នក ឧ. `yourname@aba` | ទទួលលុយ |
| `BAKONG_TOKEN` | https://api-bakong.nbc.gov.kh/register | បញ្ជាក់ការបង់ប្រាក់ស្វ័យប្រវត្តិ |
| `OPENAI_API_KEY` (ស្រេចចិត្ត) | platform.openai.com | រូបក្របគុណភាពខ្ពស់ (បើគ្មាន ប្រើសេវាឥតគិតថ្លៃ) |

## ជំហានទី ២ — ដាក់ Server ឲ្យដំណើរការ (ត្រូវការ https)

**ជម្រើស A — VPS (ណែនាំ VPS នៅកម្ពុជា ព្រោះ Bakong API ពេលខ្លះទទួលតែ IP ក្នុងស្រុក)**
```bash
cd server
cp .env.example .env        # បំពេញ key ទាំងអស់
npm install
npm start                   # ឬ: docker build -t chrieng . && docker run -d -p 8080:8080 --env-file .env -v $PWD/data:/data chrieng
```
បន្ទាប់មកដាក់ domain + https (ឧ. Caddy / Nginx + Let's Encrypt ឬ Cloudflare Tunnel)។

**ជម្រើស B — Render / Railway**: ភ្ជាប់ repo, Root directory = `server`, Start = `npm start`, ដាក់ env ទាំងអស់ពី `.env.example`, ហើយបន្ថែម Disk ទៅ `/data` + `DATA_DIR=/data` (បើមិនដូច្នេះ Credit អ្នកប្រើនឹងបាត់ពេល restart)។

ពិនិត្យ: បើក `https://your-server/api/health` ត្រូវឃើញ `{"ok":true,...}`

> 💡 សាកល្បងដោយមិនចំណាយលុយ: `npm run dev` (បទក្លែង + ការបង់ប្រាក់ក្លែង) ហើយបើក http://localhost:8080 ក្នុង browser។ **កុំប្រើ mock នៅ production!**

## ជំហានទី ៣ — Build APK ដោយ GitHub (ឥតគិតថ្លៃ)

1. បង្កើត repo ថ្មីនៅ GitHub ហើយ upload folder ទាំងមូលនេះ (`git init && git add . && git commit -m init && git push`)
2. Repo → **Settings → Secrets and variables → Actions → Variables** → បន្ថែម `API_BASE_URL` = `https://your-server.example.com`
3. ទៅ **Actions** → *Build Android APK* → **Run workflow** (ឬវានឹងដំណើរការដោយខ្លួនឯងពេល push)
4. រង់ចាំ ~៥ នាទី → ចុច run នោះ → ទាញ **ChriengAI-apk** → ដំឡើង `ChriengAI-debug.apk` លើទូរសព្ទ

**APK សម្រាប់ចែកចាយ (signed release)** — បង្កើត keystore ម្តង:
```bash
keytool -genkey -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias chrieng
base64 -w0 release.jks     # copy លទ្ធផល
```
ដាក់ Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (=chrieng), `ANDROID_KEY_PASSWORD`។ រក្សា `release.jks` ឲ្យល្អ — បាត់ = update app មិនបាន។
Push tag `v1.0.0` → APK នឹងចេញនៅ **Releases**។

---

## Credit & តម្លៃ (កែបានក្នុង `.env`)

| សកម្មភាព | Credit |
|---|---|
| បទពីទំនុក (២ ជម្រើស) | 10 |
| សំឡេងខ្ញុំ + ភ្លេង AI | 12 |
| រីមិច / Cover | 12 |
| រូបក្រប | 2 |
| អំណោយចុះឈ្មោះថ្មី | 20 |

កញ្ចប់: $1 = 30 · $5 = 180 · $10 = 400 · $25 = 1100 (`CREDIT_PACKAGES`)។
Suno គិតប្រហែល $0.06–0.10 ក្នុងមួយការបង្កើត → កំណត់តម្លៃឲ្យមានចំណេញ។ បើបង្កើតបរាជ័យ Credit ប្រគល់វិញដោយស្វ័យប្រវត្តិ។

**បន្ថែម Credit ដោយដៃ** (ឧ. អតិថិជនផ្ទេរលុយផ្ទាល់):
```bash
curl -X POST https://your-server/api/admin/credits -H "x-admin-key: ADMIN_KEY" -H "content-type: application/json" -d '{"phone":"012345678","amount":100,"note":"ABA transfer"}'
curl https://your-server/api/admin/stats -H "x-admin-key: ADMIN_KEY"
```

## កែប្រែ
- ចង្វាក់ភ្លេង: `server/src/styles.js` (`tags` ជាភាសាអង់គ្លេសដែលផ្ញើទៅ Suno)
- ពណ៌/រចនា: `app/www/styles.css` · មុខងារ: `app/www/app.js`
- ឈ្មោះ/Package: `app/capacitor.config.json` + `app/android/app/build.gradle` (`applicationId`)
- Icon: ប្តូរ `app/assets/icon-only.png` ហើយរត់ `npx capacitor-assets generate --android`

## ចំណាំសំខាន់
- **sunoapi.org ជាសេវាភាគីទីបី** (Suno មិនមាន API សាធារណៈផ្លូវការ)។ សូមអានលក្ខខណ្ឌរបស់ពួកគេអំពីការប្រើប្រាស់ពាណិជ្ជកម្ម មុនពេលលក់។ Model កំណត់ដោយ `SUNO_MODEL`។
- គុណភាពសំឡេងច្រៀង **ភាសាខ្មែរ** ល្អជាងមុនច្រើន ប៉ុន្តែពេលខ្លះ AI បញ្ចេញសំឡេងខុសពាក្យខ្លះ — សរសេរទំនុកឲ្យច្បាស់ ប្រើ `[Verse]` `[Chorus]` ហើយជ្រើសជម្រើសដែលល្អជាងក្នុងពីរ។
- កុំប្រើទំនុក ឬសំឡេងបទរបស់សិល្បករដទៃដោយគ្មានការអនុញ្ញាត (រីមិច/Cover)។
- បើចង់ដាក់លក់លើ **Google Play** ៖ Play តម្រូវឲ្យប្រើ Google Play Billing សម្រាប់ទិញ digital credit — KHQR សមសម្រាប់ចែកចាយ APK ផ្ទាល់ (Facebook, Telegram, website)។
