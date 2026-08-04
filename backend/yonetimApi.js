// =============================================================================
// YÖNETİM PANELİ API'Sİ (/api/yonetim/...)
//
// Tüm uçlar oturum token'ı ister ve yalnızca role='admin' olan kullanıcılara
// açıktır. Token, girişte (/api/login) verilir; arayüz bunu
// "Authorization: Bearer <token>" başlığıyla yollar.
// =============================================================================
const express = require('express');
const {
  kullanicilariOku, guvenliProfil, oturumGerekli,
  rolDegistir, sifreSifirla, kullaniciSil
} = require('./kullanicilar');
const odaYonetimi = require('./odaYonetimi');
const { ayarlariOku, ayarlariKaydet, MODLAR, VARSAYILAN_KURALLAR } = require('./kurallar');

function yonetimRouterOlustur(io, sunucuBaslangici) {
  const router = express.Router();
  router.use(oturumGerekli('admin'));

  // --- ÖZET: panonun üst kartları ---
  router.get('/ozet', (req, res) => {
    const uyeler = kullanicilariOku();
    const odalar = Object.values(odaYonetimi.rooms);
    res.json({
      success: true,
      ozet: {
        uyeSayisi: uyeler.length,
        yoneticiSayisi: uyeler.filter(u => u.role === 'admin').length,
        masaSayisi: odalar.length,
        aktifOyuncu: odalar.reduce((t, r) => t + r.gameState.players.filter(p => p.online !== false).length, 0),
        toplamOturan: odalar.reduce((t, r) => t + r.gameState.players.length, 0),
        calismaSuresiSn: Math.floor((Date.now() - sunucuBaslangici) / 1000),
        bellekMB: Math.round(process.memoryUsage().rss / 1024 / 1024)
      }
    });
  });

  // --- ÜYELER ---
  router.get('/uyeler', (req, res) => {
    res.json({ success: true, uyeler: kullanicilariOku().map(guvenliProfil) });
  });

  router.post('/uyeler/:id/rol', (req, res) => {
    const sonuc = rolDegistir(req.params.id, req.body && req.body.rol);
    if (sonuc.hata) return res.status(400).json({ success: false, message: sonuc.hata });
    res.json({ success: true, uye: guvenliProfil(sonuc.kullanici) });
  });

  router.post('/uyeler/:id/sifre-sifirla', (req, res) => {
    const sonuc = sifreSifirla(req.params.id);
    if (sonuc.hata) return res.status(400).json({ success: false, message: sonuc.hata });
    // Geçici şifre yanıtta döner; yönetici üyeye kendisi iletir.
    res.json({ success: true, yeniSifre: sonuc.yeniSifre, uye: guvenliProfil(sonuc.kullanici) });
  });

  router.delete('/uyeler/:id', (req, res) => {
    const uyeler = kullanicilariOku();
    const hedef = uyeler.find(u => u.id === req.params.id);
    if (hedef && hedef.username === req.oturum.username) {
      return res.status(400).json({ success: false, message: 'Kendi hesabınızı silemezsiniz!' });
    }
    const sonuc = kullaniciSil(req.params.id);
    if (sonuc.hata) return res.status(400).json({ success: false, message: sonuc.hata });
    res.json({ success: true });
  });

  // --- MASALAR ---
  router.get('/masalar', (req, res) => {
    const masalar = Object.values(odaYonetimi.rooms).map(r => ({
      id: r.id,
      name: r.name,
      host: r.host,
      maxPlayers: r.maxPlayers,
      mod: r.gameState?.kurallar?.modAdi || 'Klasik',
      basladi: !!r.gameState.basladi,
      kilitli: !!(r.gameState.pendingOffer || r.gameState.pendingPayment || r.gameState.auction || r.gameState.rollingLock),
      otoparkKasasi: r.gameState.otoparkKasasi || 0,
      oyuncular: r.gameState.players.map(p => ({
        name: p.name,
        icon: p.icon,
        money: p.money,
        tapuSayisi: (p.properties || []).length,
        online: p.online !== false,
        inJail: !!p.inJail
      })),
      createdAt: r.createdAt
    }));
    res.json({ success: true, masalar });
  });

  // Takılmış masayı kurtar: kilitleri çözer, oyunu SİLMEZ.
  router.post('/masalar/:id/kilit-coz', (req, res) => {
    const room = odaYonetimi.rooms[req.params.id];
    if (!room) return res.status(404).json({ success: false, message: 'Masa bulunamadı.' });
    const gs = room.gameState;
    gs.rollingLock = false;
    gs.pendingOffer = null;
    gs.pendingPayment = null;
    if (room.auctionTimerInterval) clearInterval(room.auctionTimerInterval);
    gs.auction = null;
    io.to(room.id).emit('action_log', '🔧 Yönetici masadaki kilidi çözdü.');
    odaYonetimi.durumuYayinla(room);
    odaYonetimi.diskeKaydet();
    res.json({ success: true });
  });

  // Masayı sıfırla: oyun baştan başlar (oyuncular masada kalır ama durum silinir).
  router.post('/masalar/:id/sifirla', (req, res) => {
    const room = odaYonetimi.rooms[req.params.id];
    if (!room) return res.status(404).json({ success: false, message: 'Masa bulunamadı.' });
    io.to(room.id).emit('action_log', '🔄 Yönetici bu masadaki oyunu sıfırladı. Oyun baştan başlıyor!');
    io.to(room.id).emit('room_killed', 'Yönetici masayı sıfırladı; lobiden yeniden katılabilirsiniz.');
    odaYonetimi.odaSifirla(room);
    res.json({ success: true });
  });

  router.delete('/masalar/:id', (req, res) => {
    if (req.params.id === 'room_default') {
      return res.status(400).json({ success: false, message: 'Ana salon silinemez; onun yerine sıfırlayın.' });
    }
    const silindi = odaYonetimi.odaSil(req.params.id, 'Yönetici bu masayı kapattı.');
    if (!silindi) return res.status(404).json({ success: false, message: 'Masa bulunamadı.' });
    res.json({ success: true });
  });

  // --- DUYURU: tüm bağlı oyunculara anlık mesaj ---
  router.post('/duyuru', (req, res) => {
    const mesaj = String((req.body && req.body.mesaj) || '').trim().slice(0, 200);
    if (!mesaj) return res.status(400).json({ success: false, message: 'Duyuru metni boş olamaz.' });
    io.emit('duyuru', {
      mesaj,
      gonderen: req.oturum.username,
      zaman: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    });
    res.json({ success: true });
  });

  // --- AYARLAR (config paneli): sunucu geneli varsayılan kurallar ---
  router.get('/ayarlar', (req, res) => {
    res.json({
      success: true,
      ayarlar: ayarlariOku(),
      modlar: MODLAR,
      kuralSablonu: VARSAYILAN_KURALLAR
    });
  });

  router.put('/ayarlar', (req, res) => {
    const gelen = req.body || {};
    const yeni = ayarlariKaydet({
      masaKurmaYetkisi: gelen.masaKurmaYetkisi === 'yonetici' ? 'yonetici' : 'uyeler',
      varsayilanKurallar: gelen.varsayilanKurallar || {}
    });
    res.json({ success: true, ayarlar: yeni });
  });

  return router;
}

module.exports = { yonetimRouterOlustur };
