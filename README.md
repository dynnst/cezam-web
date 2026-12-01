# CEZAM Web (React) — Sunucusuz Vize İhlal Hesaplayıcı

Bu proje, mobil CEZAM hesaplayıcısının (`mobile/cezam_calculator`) **React + TypeScript + Vite** ile hazırlanmış, **veritabanı ve harici sunucu adresi gerektirmeyen** statik web sürümüdür. Doğrudan **GitHub Pages** üzerinden yayınlanmak üzere tasarlanmıştır.

## Özellikler
- **%100 Sunucusuz & Veritabanısız:** Tüm ülke/vize kuralları, döviz kurları, defter/TGVH tutarları ve tahdit kodları `public/data/cezam_data.json` dosyasından okunur.
- **2026 Güncel Parametreler:** `V-137` idari para cezası (`20.605 TL`), `F Grubu` 9. gün katsayısı (`467,60 TL`), `G Grubu` Kabahatler m.32 tabanı (`1.854 TL`) ve güncel `A–G` ülke grupları.
- **Gerçek Hesaplar & Gmail (Google) ile Giriş:**
  - Tüm test hesapları kaldırılmıştır.
  - **Admin hesabı:** `dynnst@gmail.com` (Google ile girişte otomatik Sınırsız Admin yetkisi alır).
  - Paketler: `Standart (1/gün)`, `Gümüş (3/gün)`, `Altın (5/gün)`, `Admin (Sınırsız)`.
  - Admin **Kullanıcı Yönetimi** ekranından kullanıcı tanımlayabilir ve imzalı **Aktivasyon Kodu (`CEZAM1...`)** üretebilir.
- **Google (Gmail) Giriş Kurulumu:**
  1. Google Cloud Console'dan **OAuth 2.0 Web Client ID** oluşturun (`Authorized JavaScript origins`: `https://dynnst.github.io` ve `http://localhost:5173`).
  2. GitHub repo → **Settings → Secrets and variables → Actions → Variables** altına `VITE_GOOGLE_CLIENT_ID` olarak ekleyin (veya `src/config/authConfig.ts` içine yazın).
- **5 Dil Desteği:** Türkçe, English, Русский, فارسی (RTL), العربية (RTL).
- **Resmi A4 Tutanak / PDF Çıktısı:** Sadece Admin kullanıcıları hesaplama sonucunda A4 formatında Türkçe/İngilizce işlem ve tebliğ formlarını yazdırabilir veya PDF olarak kaydedebilir.

## Yerel Çalıştırma ve Test
```bash
npm install
npm test
npm run dev
npm run build
```

## GitHub Pages ile Yayınlama
1. GitHub'da yeni ve temiz bir repo oluşturun (ör. `cezam-web`).
2. Bu klasörü o repoya push edin:
   ```bash
   git remote add origin https://github.com/<KULLANICI_ADINIZ>/cezam-web.git
   git push -u origin main
   ```
3. GitHub'da **Settings → Pages → Source** bölümünden **GitHub Actions** seçeneğini aktif edin.
4. `.github/workflows/deploy_web.yml` otomatik olarak testleri çalıştırır, projeyi derler ve yayınlar.
