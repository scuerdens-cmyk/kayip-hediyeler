# Kayıp Hediyeler – Yılbaşı Labirenti

Mobil uyumlu, Netlify + Supabase tabanlı ortak labirent oyunu.

## Özellikler
- E-posta ve şifre ile kayıt/giriş; oyuncu adı diğer oyunculara görünür.
- Ortak 100 karelik labirent ve oyuncuların konumları.
- Her oyuncu için Türkiye saatine göre günde bir zar (0–9).
- 0 gelince veritabanında rastgele özel olay.
- Puan ve konum değişiklikleri güvenli Supabase RPC fonksiyonunda.
- Canlı oyuncu sıralaması ve son olaylar.
- Oyuncu konumu/puanı istemciden doğrudan değiştirilemez.

## 1. Supabase kurulumu
1. https://supabase.com adresinde yeni proje oluştur.
2. Proje parolasını güvenli bir yere kaydet.
3. Proje açılınca sol menüden **SQL Editor** > **New query** seç.
4. Bu klasördeki `supabase_setup.sql` dosyasının tamamını yapıştırıp **Run** de.
5. **Project Settings > API** bölümünden Project URL ve `anon` / publishable key değerini kopyala.
6. **Authentication > URL Configuration** bölümünde Site URL alanına Netlify adresini yaz. Redirect URLs alanına da `https://SENIN-SITEN.netlify.app/**` ekle.
7. **Authentication > Providers > Email** bölümünde e-posta doğrulaması tercihini yap. İlk testte doğrulamayı kapatmak kurulum kolaylığı sağlar; gerçek katılımcılar için e-posta doğrulaması önerilir.

## 2. Netlify'ya yükleme
1. ZIP'i bilgisayarında aç.
2. Netlify hesabında **Add new site > Import an existing project** ile GitHub üzerinden bağlan veya Netlify Drop ile `dist` klasörü yerine proje kaynak klasörünü değil, GitHub yöntemini kullan.
3. GitHub'a bu klasörün içeriğini yeni bir repository olarak yükle.
4. Netlify build ayarları:
   - Build command: `npm run build`
   - Publish directory: `dist`
5. Netlify > Site configuration > Environment variables bölümüne ekle:
   - `VITE_SUPABASE_URL` = Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = Supabase anon / publishable key
6. Deploys bölümünden **Trigger deploy** yap.

## 3. Yerel test (isteğe bağlı)
Node.js kuruluysa proje klasöründe:
```bash
npm install
```
`.env` dosyası oluştur:
```env
VITE_SUPABASE_URL=https://PROJE-KODUN.supabase.co
VITE_SUPABASE_ANON_KEY=SUPABASE_ANON_KEY
```
Ardından:
```bash
npm run dev
```

## Önemli notlar
- Supabase `service_role` anahtarını ASLA Netlify ortam değişkenlerine `VITE_` ile başlayan bir adla koyma veya tarayıcıya gönderme. Yalnızca anon/publishable key kullanılmalı.
- Oyuncular e-posta adresleriyle giriş yapar; oyuncu adı herkese açık görünen addır.
- Bu ilk sürümde yönetici paneli yoktur. Yönetici paneli, oyun başlamadan önce ayrıca eklenebilir.
- Realtime çalışmazsa oyuncular sayfayı yenileyerek güncel durumu görebilir. Supabase Dashboard > Database > Replication bölümünde `players` ve `roll_history` tablolarını Realtime'a aç.
- Bir kullanıcı hesabı oluşturulduğunda oyuncu profili otomatik oluşturulur.
- Oyun süresizdir. Her oyuncu 100. kareye ulaştığında kendi oyununu tamamlar; diğer oyuncular oynamaya devam eder.
