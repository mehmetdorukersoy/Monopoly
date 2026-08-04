# 🎲 Monopoly — Güncelleme Notları (v1.1)

Tarih: 05 Ağustos 2026

## 🛠️ Yapılan Yenilikler ve Düzeltmeler

1. **🔨 Açık Artırma Kuralı Kaldırıldı**
   - Klasik Monopoly, Hızlı Oyun ve Otopark İkramiyeli modlarında varsayılan olarak açık artırma kuralı devre dışı bırakıldı (`acikArtirma: false`).
   - Mülk pas geçildiğinde müzayede penceresi açılmaz; sıra doğrudan bir sonraki oyuncuya geçer.

2. **👑 Yeni Oyun Modu: Milyonerler Kulübü (Zengin Modu)**
   - 4. hazır oyun modu eklendi.
   - `$2500` başlangıç parası ve `$300` geçiş maaşı.
   - Ücretsiz Otopark ikramiyesi ve Başlangıç karesinde durunca çift maaş bonusu aktif.

3. **🚀 "MASAYI AÇ VE OTUR" Buton Düzeltmesi**
   - Masa adı yazılmadığında butonun sessizce işlemi iptal etme hatası çözüldü.
   - Artık masa adı boş bırakılsa bile otomatik olarak `"MEMO'nun Masası"` adıyla masa kurulup hemen oturuluyor.

4. **🔒 Sadece MEMO'ya Özel Masa Kurma Yetkisi**
   - Hem arayüzde hem de sunucu API (`POST /api/rooms`) tarafında güvenlik kontrolü eklendi.
   - Sadece kullanıcı adı `MEMO` / `memo` olan hesap yeni masa açabilir; diğer kullanıcılar yalnızca mevcut masalara katılabilir.

5. **📱 Mobil Zar Atma ve Görünüm İyileştirmeleri (Uçtan Uca Mobil Düzeltme)**
   - Mobil cihazlarda ve dar ekranlarda yan panel gizlendiğinde zar butonuna ulaşamama sorunu çözüldü.
   - Sıra oyuncuya geçtiğinde ekranın alt ortasında doğrudan erişilebilir, parlayan **"🎲 ZAR AT"** yüzen butonu eklendi.
   - 3D Zar animasyonu (`DiceOverlay`) iOS/Android Safari ve Chrome mobil tarayıcılarında taşma veya görünmeme yapmayacak şekilde yüksek `z-index`, `WebkitTransform` ve duyarlı genişliklerle optimize edildi.

6. **🎯 Dinamik Açık Artırma Metin Değişimi**
   - Masa kurma modalinde "Özel Kurallar" altındaki "Açık Artırma" kutusu işaretlendiğinde (`[x]`) yukarıdaki **Klasik Monopoly** alt metni anında *"Bildiğin Monopoly: resmî kurallar, açık artırma açık."* olarak güncellenir.
   - İşaret kaldırıldığında (`[ ]`) metin otomatik olarak *"açık artırma kapalı."* haline döner.

7. **⚙️ Otomatik Push ve Güncelleme Notu Kuralı Sabitlendi**
   - Her geliştirme tamamlandığında özetin `GUNCELLEME_NOTLARI.md` dosyasına eklenmesi ve kullanıcının `push` demesine gerek kalmadan otomatik olarak `push.bat` betiğinin çalıştırılması zorunlu kural (`CLAUDE.md`) olarak kaydedildi.
