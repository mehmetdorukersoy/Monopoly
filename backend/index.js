// =============================================================================
// MONOPOLY SUNUCUSU — giriş noktası
//
// Bu dosya sadece "kablolama" yapar: Express + Socket.IO kurulur, modüller
// bağlanır. Oyun mantığı oyunSoketleri.js / oyunMotoru.js, oda yönetimi
// odaYonetimi.js, üyelik kullanicilar.js, yönetim paneli yonetimApi.js,
// kurallar/modlar kurallar.js dosyasındadır.
//
// Yayın: Passenger (cPanel) bu dosyayı başlatır; arayüzün derlenmiş hâli
// public/ klasöründen aynı adres üzerinden servis edilir (CORS derdi yok).
// =============================================================================
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const kullanicilar = require('./kullanicilar');
const odaYonetimi = require('./odaYonetimi');
const lobiSoketleri = require('./lobiSoketleri');
const oyunSoketleri = require('./oyunSoketleri');
const { yonetimRouterOlustur } = require('./yonetimApi');
const { ayarlariOku, MODLAR, VARSAYILAN_KURALLAR } = require('./kurallar');

const SUNUCU_BASLANGICI = Date.now();

const app = express();
app.use(cors());
app.use(express.json());

// =============================================================================
// ÜYELİK UÇLARI
// =============================================================================
app.post('/api/register', (req, res) => {
  const sonuc = kullanicilar.kayitOl(req.body || {});
  if (sonuc.hata) return res.status(400).json({ success: false, message: sonuc.hata });
  res.json({ success: true, user: kullanicilar.guvenliProfil(sonuc.kullanici), token: sonuc.token });
});

app.post('/api/login', (req, res) => {
  const sonuc = kullanicilar.girisYap(req.body || {});
  if (sonuc.hata) return res.status(401).json({ success: false, message: sonuc.hata });
  res.json({ success: true, user: kullanicilar.guvenliProfil(sonuc.kullanici), token: sonuc.token });
});

// Profil: piyon simgesi güncelleme (üye paneli)
app.put('/api/profil', kullanicilar.oturumGerekli(), (req, res) => {
  const sonuc = kullanicilar.profilGuncelle(req.oturum.username, req.body || {});
  if (sonuc.hata) return res.status(400).json({ success: false, message: sonuc.hata });
  res.json({ success: true, user: kullanicilar.guvenliProfil(sonuc.kullanici) });
});

// Profil: şifre değiştirme (üye paneli)
app.post('/api/profil/sifre', kullanicilar.oturumGerekli(), (req, res) => {
  const { eskiSifre, yeniSifre } = req.body || {};
  const sonuc = kullanicilar.sifreDegistir(req.oturum.username, eskiSifre, yeniSifre);
  if (sonuc.hata) return res.status(400).json({ success: false, message: sonuc.hata });
  res.json({ success: true });
});

// Kendi güncel profilini çek (istatistikler tazelensin diye)
app.get('/api/profil', kullanicilar.oturumGerekli(), (req, res) => {
  const k = kullanicilar.kullanicilariOku().find(u => u.username === req.oturum.username);
  if (!k) return res.status(404).json({ success: false, message: 'Kullanıcı bulunamadı.' });
  res.json({ success: true, user: kullanicilar.guvenliProfil(k) });
});

// =============================================================================
// MASA (ODA) UÇLARI
// =============================================================================
app.get('/api/rooms', (req, res) => {
  res.json({ success: true, rooms: odaYonetimi.odaListesi() });
});

// Masa kurma: modlar ve kurallar burada seçilir (config'in oyuncu tarafı).
app.post('/api/rooms', (req, res) => {
  const { name, host, maxPlayers, mod, ozelKurallar, token } = req.body || {};
  if (!name || !host) {
    return res.status(400).json({ success: false, message: 'Masa adı ve kurucu ismi zorunludur!' });
  }

  // Yetki: ayarlara göre 'uyeler' (kayıtlı herkes) veya sadece 'yonetici'.
  const oturum = kullanicilar.oturumDogrula(token);
  const yetki = ayarlariOku().masaKurmaYetkisi;
  if (yetki === 'yonetici' && (!oturum || oturum.role !== 'admin')) {
    return res.status(403).json({ success: false, message: '👑 Masa kurma yetkisi şu an sadece yöneticilerde.' });
  }
  if (yetki === 'uyeler' && !oturum) {
    return res.status(403).json({ success: false, message: 'Masa kurmak için üye girişi yapmalısınız.' });
  }

  const room = odaYonetimi.odaOlustur({
    name,
    host: oturum ? oturum.username : host,
    maxPlayers,
    mod,
    ozelKurallar
  });
  res.json({
    success: true,
    room: {
      id: room.id,
      name: room.name,
      host: room.host,
      playerCount: 0,
      maxPlayers: room.maxPlayers,
      mod: room.gameState.kurallar.mod,
      modAdi: room.gameState.kurallar.modAdi
    }
  });
});

app.delete('/api/rooms/:id', (req, res) => {
  const roomId = req.params.id;
  if (roomId === 'room_default') {
    return res.status(400).json({ success: false, message: 'Ana salon silinemez!' });
  }
  const room = odaYonetimi.rooms[roomId];
  if (room) {
    // Yetki: kurucu veya yönetici (token'dan doğrulanır).
    const oturum = kullanicilar.oturumDogrula(
      (req.headers.authorization || '').replace('Bearer ', '') || (req.query && req.query.token)
    );
    const kurucuMu = oturum && oturum.username.toLowerCase() === (room.host || '').toLowerCase();
    const adminMi = oturum && oturum.role === 'admin';
    if (!kurucuMu && !adminMi) {
      return res.status(403).json({ success: false, message: 'Bu masayı sadece kurucusu veya yönetici kapatabilir.' });
    }
    odaYonetimi.odaSil(roomId, 'Bu masa kurucusu tarafından kapatıldı.');
  }
  res.json({ success: true });
});

// Masa kurma ekranı için modlar ve varsayılan kurallar (herkese açık, salt okunur)
app.get('/api/modlar', (req, res) => {
  res.json({
    success: true,
    modlar: MODLAR,
    varsayilanKurallar: ayarlariOku().varsayilanKurallar,
    kuralSablonu: VARSAYILAN_KURALLAR,
    masaKurmaYetkisi: ayarlariOku().masaKurmaYetkisi
  });
});

// =============================================================================
// HTTP + SOCKET.IO KURULUMU
// =============================================================================
const server = http.createServer(app);

// Site geçici olarak kullanıcı dizininden (örn. .../~kullanici/) servis edilirse
// gelen adreslerin başında bu önek bulunur. Öneki, socket.io dahil hiçbir
// dinleyici görmeden temizliyoruz; uygulama her iki adreste de aynı çalışır.
const emitOriginal = server.emit.bind(server);
server.emit = (event, ...args) => {
  if (event === 'request' || event === 'upgrade') {
    const req = args[0];
    const match = req && req.url && req.url.match(/^\/~[^/]+(\/.*)?$/);
    if (match) req.url = match[1] || '/';
  }
  return emitOriginal(event, ...args);
};

const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  pingTimeout: 60000,
  pingInterval: 25000,
  connectTimeout: 45000
});

// Modülleri birbirine bağla ve kayıtlı oyunları yükle.
odaYonetimi.baglan(io);
odaYonetimi.diskenYukle();
odaYonetimi.supurucuBaslat();
kullanicilar.ilkYoneticileriAta();

// Yönetim paneli API'si (admin token ister).
app.use('/api/yonetim', yonetimRouterOlustur(io, SUNUCU_BASLANGICI));

io.on('connection', (socket) => {
  lobiSoketleri.bagla(io, socket);
  oyunSoketleri.bagla(io, socket);
});

// =============================================================================
// ARAYÜZÜ (React build) AYNI SUNUCUDAN SERVİS ET
// Yayında arayüz ve API tek adresten çalışır; CORS ve HTTPS "karışık içerik"
// sorunları hiç doğmaz. Geliştirmede public klasörü olmadığından devreye girmez.
// =============================================================================
const PUBLIC_DIR = path.join(__dirname, 'public');
if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Monopoly sunucusu ${PORT} portunda çalışıyor...`);
});
