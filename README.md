# Namangan Taxi

Android taksi ilovasi (sariq-qora dizayn, Yandex Maps xaritasi bilan).

## Ilova nima qiladi
- Yandex xaritasi, joylashuvni aniqlash
- Manzilni yozib yoki xaritadan bosib tanlash
- Marshrut chizish, masofa va vaqt hisoblash
- 3 ta tarif (Ekonom, Komfort, Biznes) va narx hisoblash
- Taksi chaqirish → haydovchi qidirish → haydovchi yo'lda → safar → baholash
- Buyurtmalar tarixi, profil (ism, telefon), naqd/karta tanlash

> **Muhim:** haydovchilar va to'lov hozircha **simulyatsiya** (demo). Yandex Go haydovchilar bazasiga ochiq API yo'q. Haqiqiy haydovchilar uchun o'z serveringiz (Firebase/Supabase) kerak.

---

## 1-QADAM. Yandex API kalitini oling (bepul)
1. https://developer.tech.yandex.ru ga kiring (Yandex akkaunt bilan).
2. **Подключить API** → **JavaScript API и HTTP Геокодер** ni tanlang → kalit oling.
3. (Ixtiyoriy, manzil tavsiyalari uchun) **Геосаджест** kalitini ham oling.
4. `app/src/main/assets/config.js` faylini oching va kalitlarni yozing:
   ```js
   YANDEX_API_KEY: "sizning-kalitingiz",
   SUGGEST_API_KEY: "sizning-suggest-kalitingiz",
   ```

## 2-QADAM. APK olish — ikki yo'l

### A yo'li: GitHub orqali (kompyuterga hech narsa o'rnatmasdan, ~5 daqiqa)
1. https://github.com da bepul akkaunt oching → **New repository** (nomi: `namangan-taxi`).
2. **uploading an existing file** ni bosing va shu papkadagi **barcha fayllarni** (`.github` papkasi bilan) tashlang → **Commit changes**.
   Papkalar ko'rinmasa, kompyuterda GitHub Desktop yoki `git push` ishlating.
3. Repozitoriyda **Actions** bo'limiga o'ting → **Build APK** → **Run workflow** (yoki push o'zi ishga tushiradi).
4. 3–6 daqiqadan keyin yashil belgi chiqadi. Oxirgi ishga tushirishni oching → pastda **Artifacts → NamanganTaxi-apk** ni yuklab oling.
5. Zip ichidagi `app-debug.apk` ni telefonga o'tkazing, ochib o'rnating (Sozlamalar → "Noma'lum manbalardan o'rnatishga ruxsat").

### B yo'li: Android Studio (kompyuterda)
1. https://developer.android.com/studio dan Android Studio'ni o'rnating.
2. **Open** → shu papkani tanlang. Gradle sinxronlashini kuting (birinchi marta 5–10 daqiqa).
3. Menyu: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. Tayyor bo'lgach pastda **locate** ni bosing: `app/build/outputs/apk/debug/app-debug.apk`.

## Keyingi qadamlar (haqiqiy xizmat uchun)
- Haydovchi ilovasi va buyurtmalarni real vaqtda uzatish: Firebase Firestore yoki Supabase
- Telefon raqam orqali SMS-kirish (Firebase Auth)
- To'lov: Payme / Click
- Play Market uchun release kalit bilan imzolash

Eslatma: bu loyiha yozilgan muhitda Android SDK bo'lmagani uchun APK u yerda yig'ib tekshirilmagan. Birinchi yig'ishda xato chiqsa, xato matnini yuboring, tuzataman.
