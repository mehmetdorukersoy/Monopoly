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
