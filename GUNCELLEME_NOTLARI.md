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

---

# 🎲 Güncelleme Notları (v1.2 — Mobil UX, Tapu Rehberi & Tam Set İyileştirmeleri)

1. **💥 Mobilde İflas Et Tuşu ve Onay Penceresi**
   - Mobilde üst üste binen yüzen düğmeler kaldırıldı; her zaman erişilebilen **alt kontrol çubuğu** (`Tapular`, `Yükselt/Malım`, `Sohbet`, `İflas`, `Geçmiş`) eklendi.
   - `İflas` tuşu (hem mobil hem masaüstü hem de ödeme modalında) artık yanlışlıkla basmaya karşı **onay penceresi** açar (`OnayModali` en üst `z-index` katmanına alındı).
   - İflas sonrası açık kalan tüm modallar ve geçici durumlar eksiksiz temizlenir.

2. **🗺️ "Kimde Hangi Tapu Var?" Rehberi (`TapularModali`)**
   - Hem masaüstünde hem mobilde tek tıkla açılabilen **Tapular** düğmesi eklendi.
   - Türkçe karakter duyarlı arama kutusuyla **Yeniköy**, **Taksim**, diğer tapular veya oyuncu adı yazılarak kimin elinde olduğu, ev/otel sayısı ve ipotek durumu anında görülür.
   - **Tapular** / **Oyuncular** sekmeleri ile **Tümü / Sahipsiz / Tam Set** filtreleri eklendi.

3. **🏗️ Mobilde Tam Set Yükseltme Ekranı (`MalvarligiModali`)**
   - Oyuncu bir renk setini tamamladığında (veya Tam Set modunda oyuna başladığında) mobil alt çubuktaki **Yükselt** düğmesinde sarı rozet ve nabız animasyonu görünür.
   - Mal varlığı modalinin en üstüne, renge göre gruplanmış **👑 Tam Setlerim — Hızlı Yükselt** bölümü eklendi: mevcut/sonraki kira, görsel ev/otel durumu, eşit inşaat kuralı uyarıları, büyük **`+1 Ev`**, **`Gruba +1 Ev`** ve **`-1 Ev`** düğmeleri.

4. **🏰 Tam Set Başlangıç Modu İyileştirmeleri**
   - Mevcut **Tam Set Başlangıç Modu** (`tamset`: herkese rastgele 1 tam set) açıklaması netleştirildi; `tamset2` adı **Çift Tam Set Başlangıç Modu** olarak Türkçeleştirildi.
   - `Lobi` ve `OyunEkrani` rozetlerinde tüm modlar (`Tam Set`, `2x Tam Set`, `Hızlı`, `Otopark`, `Zengin`) artık kendi doğru etiketiyle görünür.
   - `KurallarModali` içine Tam Set modu bilgisi eklendi; `MasaKurModali` boş masa adı ile de oluşturulabilir hâle getirildi.

5. **📱 Mobil Sohbet & Tahta Çakışma Düzeltmeleri**
   - Sohbet çekmecesi mobilde alt kontrol çubuğundaki `Sohbet` tuşuna bağlandı; `Sohbet` düğmesinin `Mal Varlığı` FAB düğmesini örtme sorunu giderildi.
   - Tahta alanı ve açılır çekmece/toast konumları mobil alt çubukla çakışmayacak şekilde yeniden hizalandı.
