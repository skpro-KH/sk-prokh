# 🎙️ ច្រៀង AI v2 — បង្កើតបទចម្រៀងលើទូរសព្ទ (គ្មាន API)

- 🔐 Login ដោយ **License Key របស់ SK ProKH** (Key `SK-…` ដដែល, ពិនិត្យ offline + Admin អាចបិទ Key ពី Worker `/api/hello`)
- 🥁 ភ្លេងបង្កើតលើទូរសព្ទផ្ទាល់ (Web Audio) — ១៩ ចង្វាក់: កន្ទ្រឹម, កន្ទ្រឹមរីមិច, រីមិចក្លឹប, រាំវង់, សារ៉ាវ៉ាន់, ឡាំលាវ, ចាប៉ី, ពិណពាទ្យ, ភ្លេងការ, បុរាណ ៦០, ស្នេហ៍សោកសៅ, ប៉ុប, រ៉េប, R&B, រ៉ុក, អាខូស្ទិក, Lo-fi, TikTok, កុមារ
- 👩👨 សំឡេងច្រៀង AI ខ្មែរ (Sreymom / Piseth) តាម Worker SK ProKH `/tts` របស់អ្នក (ឥតគិតថ្លៃ)
- 🎤 ច្រៀងខ្លួនឯង (karaoke): ទូរសព្ទលេងភ្លេង + បង្ហាញទំនុក → ថត → លាយ (reverb, compressor, EQ)
- 🎨 រូបក្របគូរលើទូរសព្ទតាមចំណងជើងបទ · 💿 រក្សាជា MP3 · ចែករំលែក

```
app/www/js/license.js   License (ដូច SK ProKH)
app/www/js/music.js     ម៉ាស៊ីនភ្លេង + ចង្វាក់ទាំងអស់ (កែ/បន្ថែមចង្វាក់នៅទីនេះ)
app/www/js/compose.js   ទំនុក → បទ, សំឡេង AI, MP3, រូបក្រប, ទុកក្នុងទូរសព្ទ
app/www/app.js          ផ្ទាំងកម្មវិធី
```

**Build APK:** push ទៅ branch `chrieng-ai-apk` → GitHub Actions build ហើយដាក់ APK ក្នុង **Releases**។
Device-bound Key: យក Device ID ពីផ្ទាំង License/ការកំណត់ ក្នុង App នេះ (ខុសពី Device ID ក្នុង SK ProKH)។
