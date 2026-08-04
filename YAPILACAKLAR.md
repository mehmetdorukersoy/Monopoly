# YAPILACAKLAR — Mehmet'e Yol Haritası 🗺️

Selam Memo! 👋 Oyunun büyük bir bakımdan geçti. Bu dosyada neler değiştiğini
ve sırada hangi fikirlerin olduğunu bulacaksın. Bir yapay zekâ asistanıyla
çalışacaksan ona önce kökteki **CLAUDE.md** dosyasını okut — orada oyunun
kuralları ve "bozma!" listesi var.

## Bu bakımda neler yapıldı? ✅

- 🔧 **Odaya girip çıkınca oyunun karışması/sıfırlanması düzeltildi**
  (asıl sebep: eski odadan çıkmadan yenisine abone olunması + ayrılan
  oyuncunun bekleyen işlemlerinin masayı kilitlemesiydi).
- 💬 **Sohbet, davet ve çevrimiçi listesi artık çalışıyor** (arayüzü vardı
  ama sunucu tarafı hiç yazılmamıştı).
- 🔨 **Açık artırma ekranı eklendi** (sunucuda kod vardı, ekranı yoktu) —
  pas geçilen mülk artık gerçekten müzayedeye çıkıyor (resmî kural).
- 🎮 **Oyun modları**: Klasik / ⚡ Hızlı Oyun (kısa mod) / 🎰 Otopark
  İkramiyeli. Masa kurarken seçiliyor; özel kurallar da ayarlanabiliyor.
- 🛠️ **Yönetim paneli**: üyeler (rol/şifre/silme), masalar (kilit çöz /
  sıfırla / kapat), sunucu geneli kurallar (config), herkese duyuru.
- 👤 **Üye paneli**: istatistikler (oyun/galibiyet/%), piyon değiştirme,
  şifre değiştirme.
- 🏆 **Oyun sonu ekranı + istatistikler**: kazanan ve sıralama gösteriliyor,
  üyelerin `gamesPlayed`/`wins` sayıları işleniyor.
- 🔒 **Şifreler artık güvenli** (scrypt ile özetleniyor; düz metin değil).
- 🎲 **Zar animasyonu**: senin yazdığın noktalı zar yüzleri (DieFace) artık
  gerçekten kullanılıyor.
- 📱 **Mobil/Safari düzeltmeleri**, kayma (layout shift) düzeltmeleri,
  `alert()` yerine şık bildirimler.
- 🇹🇷 Ana ekranda Türk bayrağı + mehmetdorukersoy.tr + sürüm etiketi.
- 💰 Kart ile taşınmada kira hesabındaki NaN (para bozulması) hatası giderildi.

## Senin için fikirler (kolaydan zora) 🚀

1. **Takas sistemi** 🤝 — oyuncular arası tapu + para takası. Sunucuda
   `trade_offer` olayı, arayüzde iki taraflı onay modalı. (Gerçek Monopoly'nin
   en eğlenceli kısmı!)
2. **Kodesten Çıkış Kartı** 🎫 — "Doğruca Kodese Git" kartının kardeşi.
   Şans destesine `{ cikisKarti: true }` ekle; oyuncuda sakla, kodesteyken
   kullan.
3. **Zar sesi/tema seçimi** 🎵 — soundManager'a yeni sesler; profile tema
   tercihi ekle.
4. **Tur zamanlayıcısı** ⏱️ — sırası gelen 60 sn içinde oynamazsa otomatik
   zar. `kurallar.js`'e `turSuresi` ekle (config panelinde zaten yeri hazır).
5. **Emoji tepkileri** 😂 — sohbetin yanına hızlı tepki butonları
   (`send_chat`'e `tur: 'tepki'` alanı).
6. **Speed Die modu** 🎲🎲🎲 — araştırdığımız resmî varyant: 3. özel zar.
   `MODLAR`'a `speedDie` ekle; zar atışında 3. zarı işle.
7. **Turnuva/sezon istatistikleri** 📊 — aylık liderlik tablosu
   (users.json'a ay bazlı sayaç veya ayrı istatistik dosyası).
8. **Yapay zekâ rakip** 🤖 — tek başına oynamak için bot oyuncu. Sunucuda
   `roll_dice`'ı kendine tetikleyen basit bir karar döngüsü yeter (teklif
   gelirse parasının %40'ından ucuzsa al, değilse pas gibi).

## Bilinen eksikler / dikkat 📌

- Takas yok (yukarıdaki 1. madde).
- "Kodesten Çıkış" kartı yok (2. madde).
- Ev/otel stok limiti yok (gerçek oyunda banka 32 ev/12 otel ile sınırlıdır).
- `mehmetdorukersoy.tr` alan adı hosting hesabına henüz bağlanmadı
  (ixirhost destek bileti gerekiyor) — bağlanınca site oradan da açılacak.
- Şifreni değiştir! Eski şifreler GitHub geçmişinde göründü; yenileri
  güvenli saklanıyor ama eskileri hiçbir yerde kullanma.

## Araştırma kaynakları 📚

- Resmî kurallar: https://en.wikibooks.org/wiki/Monopoly/Official_Rules
- Ev kuralları ve varyantlar: https://en.wikibooks.org/wiki/Monopoly/House_Rules
- Daha fazla varyant: https://www.ultraboardgames.com/monopoly/variants.php

İyi eğlenceler! 🎩🎲
