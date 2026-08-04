# MONOPOLY PROJESİ — YAPAY ZEKÂ ASİSTANI REHBERİ

> Bu dosya, projede çalışan yapay zekâ asistanları (Claude, ChatGPT vb.) ve
> geliştiriciler içindir. **Kod yazmadan önce bu dosyayı oku ve buradaki
> kurallara uy.** Amaç: mevcut düzeni ve çalışan sistemleri bozmamak.

## Proje nedir?

Ailecek oynanan, çevrimiçi, çok oyunculu Monopoly oyunu. Mehmet Doruk Ersoy
geliştiriyor. Canlı adres: https://dev1a.ixirhost.com/~mehmetdo/
(ileride https://mehmetdorukersoy.tr olacak).

- **Dil kuralı:** Kod yorumları, commit mesajları ve kullanıcıya görünen tüm
  metinler **Türkçe**dir. Değişken/fonksiyon adları yeni kodda Türkçe tercih
  edilir (eski koddan kalan İngilizce adlar zorunlu olmadıkça değiştirilmez).

## OTOMATİK İŞ AKIŞI VE YAYIN KURALI (ZORUNLU)

> ⚠️ **HER İŞ BİTTİĞİNDE OTOMATİK PUSH VE NOT DÜZENİ:**
> 1. Yapılan tüm değişikliklerin ve yapılan işlerin özeti **`GUNCELLEME_NOTLARI.md`** dosyasına yeni bir madde olarak eklenir.
> 2. `frontend` derlemesi (`npm run build`) tamamlanır ve `dist` klasörü `backend/public` içine kopyalanır.
> 3. Kullanıcının tekrar "push et" veya "push yaz" demesine HİÇBİR ZAMAN GEREK KALMADAN, **her iş tamamlandığında otomatik olarak `push.bat` betiği çalıştırılır** ve değişiklikler GitHub'a gönderilir.

## Teknolojiler

| Katman   | Teknoloji |
|----------|-----------|
| Arayüz   | React 19 + Vite 8 (JSX, build → `frontend/dist`) |
| Sunucu   | Node.js 22, Express 5, Socket.IO 4 (CommonJS — `require`) |
| Veri     | JSON dosyaları (`users.json`, `saved_games.json`, `ayarlar.json`) |
| Yayın    | cPanel + Phusion Passenger (CloudLinux Node Selector) |

## Dosya haritası

```
backend/
  index.js          Kablolama: Express + Socket.IO + statik servis. Mantık yok.
  kurallar.js       Oyun kuralları/modları + sunucu ayarları (ayarlar.json)
  kullanicilar.js   Üyelik: scrypt şifre, token oturumu, roller, istatistik
  oyunMotoru.js     SAF oyun hesabı: kira, kartlar, servet, oyun durumu
  odaYonetimi.js    Masaların yaşam döngüsü: katıl/ayrıl/süpür/sıfırla
  oyunSoketleri.js  Oyun olayları: zar, satın alma, müzayede, ödeme, iflas
  lobiSoketleri.js  Çevrimiçi listesi, sohbet, davet, masa kapatma
  yonetimApi.js     /api/yonetim/* (sadece admin token ile)
  boardData.js      40 karelik tahta verisi (İstanbul temalı)
frontend/src/
  App.jsx           Çekirdek: state + soket dinleyicileri + ekran seçimi
  baglanti.js       socket ve API adresi TEK yerden (değiştirme!)
  bilesenler/       Ekranlar ve modallar (GirisEkrani, Lobi, OyunEkrani,
                    OyunModallari, MuzayedeModali, YonetimPaneli, ...)
  components/Board.jsx  Oyun tahtası + tapu popup + zar animasyonu
  SurumRozeti.jsx   Sağ alt köşedeki sürüm etiketi
deploy.sh           Sunucuda yayına alma reçetesi (cPanel çalıştırır)
autodeploy.sh       GitHub'ı 5 dk'da bir yoklayan izleyici (cron, ~/bin'den)
push.bat            Windows'tan tek tıkla commit+push
```

## ASLA BOZULMAMASI GEREKENLER (invariant'lar)

1. **`backend/users.json`, `saved_games.json`, `ayarlar.json` depoya GİRMEZ**
   (.gitignore'da) ve `deploy.sh` bunları sunucuya KOPYALAMAZ — canlı veridir.
   `deploy.sh` yalnızca `backend/*.js` + `package.json` kopyalar.
2. **Şifreler asla düz metin saklanmaz.** `kullanicilar.js` scrypt kullanır;
   eski düz metin kayıtlar ilk doğru girişte otomatik hash'e dönüşür. Bu
   geçiş mantığını silme.
3. **Kira hesabı TEK yerdedir:** `oyunMotoru.js -> kiraHesapla()`. İkinci bir
   kira hesabı yazma (eskiden iki kopya vardı ve NaN kira hatası üretti).
4. **Masaya katılma/ayrılma yalnızca `odaYonetimi.js` üzerinden yürür:**
   - Katılırken önce eski odadan `socket.leave` yapılır (yoksa iki masanın
     yayını karışır ve ekran "sıfırlanmış" görünür).
   - Kapasite kontrolü odaya abone OLMADAN önce yapılır.
   - Ayrılan/atılan oyuncunun bekleyen teklif/ödeme/müzayedesi temizlenir
     (`oyuncuyuKaldir`), yoksa masa herkese kilitli kalır.
   - 10 dk çevrimdışı kalan "hayalet" süpürücüyle kaldırılır.
5. **Zamanlama sabitleri arayüzle sunucuda AYNIDIR:** zar bildirimi 1350 ms
   ekranda kalır, piyon her karede 180 ms yürür. Birini değiştirirsen
   `oyunSoketleri.js` (ZAR_EKRAN_SURESI, ADIM_SURESI) ve `App.jsx`
   (onDiceRolled) + `Board.jsx` (180ms interval) birlikte değişmeli.
6. **Arayüz ve API aynı adresten servis edilir** (CORS/karışık içerik olmasın
   diye). `baglanti.js`'te BACKEND_URL yayında BOŞtur; bozma. Socket.IO
   `path` değeri `APP_BASE`'e bağlıdır (site `/~kullanici/` altında da çalışır).
7. **Kabuk betikleri LF satır sonuyla kalmalı** (.gitattributes bunu zorlar).
   `deploy.sh`/`autodeploy.sh`'ı Windows'ta düzenlemek güvenlidir; ama
   .gitattributes'ı silme.
8. **`server.emit` üzerindeki `/~kullanici` önek temizleme bloğu** (index.js)
   site kökten servis edilene kadar kalmalı.
9. **Görsel kimlik korunur:** pastel renkler, emoji ikonlar, camsı paneller,
   Türkçe metinler. Yeni ekranlar bu dile uymalı.

## Oyun kuralları (uygulanmış hâli)

- 40 kare, İstanbul temalı tahta (`boardData.js`). Kare tipleri:
  `go, property, chest, tax, station, chance, jail, utility, parking, gotojail`.
- **Zar:** çift atan tekrar oynar; üst üste 3 çift = Kodes. Kodesten çıkış:
  çift zar (kodesMaxTur deneme) / kefalet; süre dolunca zorunlu ceza + ilerleme.
- **Kira:** tekel (tam renk seti) çıplak arsada kirayı 2 katlar; ev kiraları
  `rent[1..4]`, otel `rent[5]`. İstasyon: 25/50/100/200 (sahip olunan adede
  göre). Tesis: zar toplamı × 4 (tek) / × 10 (çift). İpotekli mülke kira işlemez.
- **İnşaat:** yalnız tam sette; eşit inşaat kuralı (gruptaki en az evli
  kareden fazlası kurulamaz, satış tersi). Otel eşiği `kurallar.otelEsigi`
  (klasik 5 = 4 ev + otel; hızlı oyunda 4).
- **İpotek:** %50 bedel; geri alma %10 faizle. Binalı grupta ipotek yasak.
- **Açık artırma (resmî kural):** satın alınmayan mülk müzayedeye çıkar;
  15 sn, minimum artış UI'da +10/+25/+50, son 10 sn'de teklif süreyi 10'a çeker.
- **İflas:** borçluysa tapular alacaklıya, değilse bankaya döner. Klasikte
  son kalan kazanır; **hızlı oyunda İLK iflasta en yüksek servetli kazanır**.
- **Oyun sonu:** `game_over` yayını + üye istatistikleri (`gamesPlayed`,
  `wins`) güncellenir; masa 12 sn sonra sıfırlanır.

### Modlar (kurallar.js -> MODLAR)
- `klasik` — resmî kurallar.
- `hizli` — resmî Kısa Oyun: girişte 2'şer tapu dağıtılır, otel için 3 ev
  yeter, ilk iflasta oyun biter.
- `otopark` — ev kuralı: vergiler/cezalar `otoparkKasasi`'nda birikir,
  Otopark'a gelen alır; Başlangıç'ın tam üstünde durana çift maaş.
- Yeni mod eklemek = `MODLAR`'a kayıt eklemek; arayüz (MasaKurModali)
  otomatik gösterir.

## API özeti

Açık: `POST /api/register|login`, `GET /api/rooms`, `POST /api/rooms` (üye
token ister), `DELETE /api/rooms/:id` (kurucu/admin), `GET /api/modlar`.
Token'lı: `GET|PUT /api/profil`, `POST /api/profil/sifre`.
Admin: `GET /api/yonetim/ozet|uyeler|masalar|ayarlar`,
`POST /api/yonetim/uyeler/:id/rol|sifre-sifirla`, `DELETE /api/yonetim/uyeler/:id`,
`POST /api/yonetim/masalar/:id/kilit-coz|sifirla`, `DELETE /api/yonetim/masalar/:id`,
`POST /api/yonetim/duyuru`, `PUT /api/yonetim/ayarlar`.

Soket olayları: `join_game, leave_table, roll_dice, buy_property,
skip_property, place_bid, withdraw_auction, pay_pending_payment,
pay_jail_fine, upgrade_property, upgrade_color_group, downgrade_property,
mortgage_property, unmortgage_property, sell_property_to_bank,
update_player_icon, declare_bankruptcy, force_unlock_room, register_online,
send_chat, invite_to_table, kill_room` → sunucu; `game_state_update,
property_offer, pending_payment, auction_update, card_drawn, dice_rolled,
action_log, bank_transaction, online_users_update, chat_message,
table_invite, room_killed, game_full, join_rejected, bankrupt_success,
game_over, duyuru, rooms_updated` → istemci.

## Geliştirme ve test

```bash
# Sunucu (3001 portunda)
cd backend && node index.js
# Arayüz (5173, sunucuya 3001'den bağlanır)
cd frontend && npm run dev
# Derleme kontrolü (her değişiklikten sonra ZORUNLU)
cd frontend && npm run build
# Sunucu dosyaları sözdizimi kontrolü
node --check backend/index.js  (her backend dosyası için)
```

Test etmeden "bitti" deme: en azından `npm run build` geçmeli ve iki soketle
masaya katıl/ayrıl/zar akışı denenmiş olmalı.

## Yayın süreci (DOKUNMADAN ÖNCE OKU)

1. `push.bat` → GitHub'a push.
2. Sunucudaki cron (5 dk'da bir `~/bin/monopoly-autodeploy.sh`) yeni commit'i
   görür, `deploy.sh`'ı çalıştırır: arayüzü derler, `~/monopoly/`'ye kopyalar,
   Passenger'ı yeniden başlatır.
3. Yayındaki sürüm `~/monopoly/.yayindaki-surum` damgasıyla izlenir; sayfanın
   köşesindeki sürüm etiketi hangi commit'in canlıda olduğunu gösterir.
4. cPanel'deki "Update from Remote" düğmesine BASMA (pull yapar ama yayınlamaz;
   sistem bunu tolere eder ama gereksizdir).

## Sık düşülen tuzaklar

- `fetch` seçeneklerinde `...secenekler`'i `headers`'tan SONRA yayarsan
  Content-Type kaybolur; `baglanti.js -> apiIstek` doğru sırayı kullanır, onu örnek al.
- Windows'ta bayrak emojisi (🇹🇷) renkli görünmez; Türk bayrağı için
  `SiteRozeti.jsx`'teki SVG bileşeni kullanılır.
- `backdrop-filter` için `-webkit-backdrop-filter` da yazılmalı (iPhone).
- StrictMode geliştirmede etkileri iki kez çalıştırır; soket dinleyicileri
  App.jsx'te tek `useEffect` içinde kurulur ve **tamamı** temizlenir. Yeni
  dinleyici eklersen cleanup'a da ekle.
