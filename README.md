# CEZAM Web (React) — Vize İhlal ve Para Cezası Hesaplayıcı

Bu proje, CEZAM hesaplayıcısının **React + TypeScript + Vite** ve **Firebase (Authentication + Cloud Firestore)** altyapısı ile hazırlanmış web sürümüdür. **GitHub Pages** üzerinden yayınlanır; kimlik doğrulama, günlük sorgu kotaları ve kullanıcı yetkileri tüm tarayıcı/cihazlarda ortak Firestore veritabanından yönetilir.

## Özellikler
- **TCMB Efektif Satış (`BanknoteSelling`) Kurları:** Uygulama `USD`, `EUR` ve `GBP` kurlarını T.C. Merkez Bankası (`today.xml` — **Efektif Satış / Banknote Selling**) verisinden otomatik çeker; ayrıca hafta içi her gün GitHub Actions tarafından güncellenir.
- **Firebase Auth + Cloud Firestore (Spark Ücretsiz Plan):**
  - Kullanıcılar **Google (Gmail)** veya **E-posta + Şifre** ile giriş yapabilir.
  - Tüm kullanıcıların günlük kotaları tarayıcı bağımsız olarak Firestore `users/{uid}` belgesinde UTC gününe göre atomik sunucu zamanıyla tutulur.
  - Yetkili yönetici hesabı Google ile girişte otomatik Sınırsız Admin yetkisi alır.
  - Paketler: `Standart (1/gün)`, `Gümüş (3/gün)`, `Altın (5/gün)`, `Admin (Sınırsız)`.
  - Admin **Kullanıcı Yönetimi** ekranından sisteme girmiş tüm kullanıcıları canlı görebilir, paket/yetki atayabilir ve henüz girmemiş e-posta adresleri için ön yetki tanımlayabilir (`invites/{email}`).
- **Canlı Sistem Parametreleri (`settings/public`):** Harçlar, `V-137` / `TGVH` / `F9` / `G` parametreleri, ülke tanımları ve yetkili kişi ayarları Admin tarafından güncellendiğinde tüm kullanıcılara Firestore üzerinden canlı yansır.
- **5 Dil Desteği ve Vektörel SVG Bayraklar:** Türkçe, English, Русский, فارسی (RTL), العربية (RTL) ve tüm tarayıcılarda görünen aranabilir ülke seçimi.
- **Resmi A4 Tutanak / PDF Çıktısı:** Sadece Admin kullanıcıları hesaplama sonucunda A4 formatında Türkçe/İngilizce işlem ve tebliğ formlarını yazdırabilir veya PDF olarak kaydedebilir.

## Yerel Çalıştırma ve Test
```bash
npm install
npm test
npm run dev
npm run build
```

## Firebase ve GitHub Pages Yayınlama
1. Firebase projesinde (`cezam-web`) **Authentication** (Google + Email/Password) ve **Cloud Firestore** aktifleştirilir.
2. `firestore.rules` güvenlik kuralları Firestore Console üzerinden yayınlanır.
3. GitHub repo **Settings → Pages → Source** bölümünden **GitHub Actions** seçilir; `.github/workflows/deploy_web.yml` her push'ta ve hafta içi günlük takvimde TCMB Efektif Satış kurlarını alıp testleri çalıştırarak yayınlar.
