// =============================================================================
// ODA (MASA) YÖNETİMİ — masaların yaşam döngüsü tek bir yerden yürür.
//
// Bu dosya şu eski sorunları kökten çözer:
//  1) Bir masaya girerken önceki masadan socket.leave yapılmıyordu; iki masanın
//     güncellemeleri aynı ekrana karışıyor, oyun "arada sıfırlanıyor" gibi
//     görünüyordu. Artık odayaGir() önce eski odadan düzgünce çıkarır.
//  2) Masa doluysa bile socket odaya abone ediliyordu. Artık kapasite kontrolü
//     abonelikten ÖNCE yapılır.
//  3) Masadan ayrılan oyuncunun bekleyen teklifi/ödemesi/müzayedesi
//     temizlenmiyordu; masa herkese kilitli kalıyordu. Artık temizlenir.
//  4) Bağlantısı kopan oyuncular masada sonsuza dek "hayalet" olarak kalıyordu.
//     Artık süpürücü (sweeper) 10 dakikadan eski hayaletleri masadan kaldırır,
//     boşalan özel masalar silinir, ana salon sıfırlanır.
//  5) turnIndex, oyuncu dizisi kısalınca yanlış kişiye kayabiliyordu. Artık
//     sıra, oyuncu SİLİNMEDEN önce kimdeyse onda kalacak şekilde düzeltilir.
// =============================================================================
const oyunMotoru = require('./oyunMotoru');
const { kurallariOlustur } = require('./kurallar');
const fs = require('fs');
const path = require('path');

const SAVED_GAMES_FILE = path.join(__dirname, 'saved_games.json');
const HAYALET_SURESI_MS = 10 * 60 * 1000; // Bağlantısı kopalı 10 dk geçen oyuncu masadan kaldırılır

const rooms = {};
let io = null; // index.js başlangıçta verir

function baglan(socketIo) {
  io = socketIo;
}

function anaSalonuOlustur() {
  if (rooms['room_default']) return;
  rooms['room_default'] = {
    id: 'room_default',
    name: 'Genel Oyun Masası (Ana Salon)',
    host: 'Sistem',
    maxPlayers: 4,
    gameState: oyunMotoru.yeniOyunDurumu(kurallariOlustur('klasik')),
    auctionTimerInterval: null,
    createdAt: Date.now()
  };
}

// ---- Disk kaydı (kayıtlı oyunlar) ----
function diskeKaydet() {
  try {
    const veri = {};
    Object.values(rooms).forEach(r => {
      if (r.gameState) oyunMotoru.gecersizEvleriTemizle(r.gameState);
      veri[r.id] = {
        id: r.id,
        name: r.name,
        host: r.host,
        maxPlayers: r.maxPlayers,
        createdAt: r.createdAt,
        gameState: r.gameState ? { ...r.gameState, rollingLock: false } : null
      };
    });
    fs.writeFileSync(SAVED_GAMES_FILE, JSON.stringify(veri, null, 2), 'utf8');
  } catch (e) {
    console.error('Oda kayıt hatası:', e);
  }
}

function diskenYukle() {
  anaSalonuOlustur();
  if (!fs.existsSync(SAVED_GAMES_FILE)) return;
  try {
    const veri = JSON.parse(fs.readFileSync(SAVED_GAMES_FILE, 'utf8'));
    Object.keys(veri).forEach(id => {
      rooms[id] = { ...veri[id], auctionTimerInterval: null };
      const gs = rooms[id].gameState;
      if (gs) {
        // Eski kayıtlarda kurallar alanı olmayabilir; varsayılanla tamamla.
        if (!gs.kurallar) gs.kurallar = kurallariOlustur('klasik');
        if (gs.otoparkKasasi === undefined) gs.otoparkKasasi = 0;
        if (!gs.katilanlar) gs.katilanlar = [];
        if (!gs.mortgaged) gs.mortgaged = {};
        oyunMotoru.gecersizEvleriTemizle(gs);
        // Sunucu yeniden başladı: kilitler ve bekleyen işlemler geçersiz.
        gs.rollingLock = false;
        gs.pendingOffer = null;
        gs.pendingPayment = null;
        gs.auction = null;
        // Tüm oyuncular şu an çevrimdışı; süpürücü zamanı yeniden başlasın.
        (gs.players || []).forEach(p => {
          p.online = false;
          p.disconnectTime = Date.now();
        });
      }
    });
  } catch (e) {
    console.error('Oda yükleme hatası:', e);
  }
}

// ---- Yardımcılar ----
function odaBul(socket) {
  return (socket.roomId && rooms[socket.roomId]) || null;
}

function odaBilgisi(room) {
  return {
    id: room.id,
    name: room.name,
    host: room.host,
    maxPlayers: room.maxPlayers,
    mod: room.gameState?.kurallar?.mod || 'klasik',
    modAdi: room.gameState?.kurallar?.modAdi || 'Klasik Monopoly'
  };
}

// Masanın güncel durumunu masadaki HERKESE gönderir. Tek noktadan yapılır ki
// roomInfo her yerde aynı biçimde gitsin.
function durumuYayinla(room) {
  if (!io || !room) return;
  io.to(room.id).emit('game_state_update', {
    ...room.gameState,
    roomInfo: odaBilgisi(room)
  });
}

function lobiyiGuncelle() {
  if (io) io.emit('rooms_updated');
}

function odaListesi() {
  return Object.values(rooms).map(r => ({
    id: r.id,
    name: r.name,
    host: r.host,
    playerCount: r.gameState.players.length,
    cevrimici: r.gameState.players.filter(p => p.online !== false).length,
    maxPlayers: r.maxPlayers,
    mod: r.gameState?.kurallar?.mod || 'klasik',
    modAdi: r.gameState?.kurallar?.modAdi || 'Klasik Monopoly',
    basladi: !!r.gameState.basladi,
    createdAt: r.createdAt
  }));
}

function odaOlustur({ name, host, maxPlayers, mod, ozelKurallar }) {
  const kurallar = kurallariOlustur(mod, ozelKurallar);
  if (maxPlayers) kurallar.maxOyuncu = Math.min(6, Math.max(2, parseInt(maxPlayers, 10) || 4));
  const id = 'room_' + Date.now();
  rooms[id] = {
    id,
    name: String(name).trim().slice(0, 40),
    host: String(host).trim().slice(0, 20),
    maxPlayers: kurallar.maxOyuncu,
    gameState: oyunMotoru.yeniOyunDurumu(kurallar),
    auctionTimerInterval: null,
    createdAt: Date.now()
  };
  diskeKaydet();
  lobiyiGuncelle();
  return rooms[id];
}

function odaSifirla(room) {
  if (room.auctionTimerInterval) {
    clearInterval(room.auctionTimerInterval);
    room.auctionTimerInterval = null;
  }
  const kurallar = room.gameState?.kurallar || kurallariOlustur('klasik');
  room.gameState = oyunMotoru.yeniOyunDurumu(kurallar);
  diskeKaydet();
  durumuYayinla(room);
  lobiyiGuncelle();
}

function odaSil(roomId, sebep) {
  const room = rooms[roomId];
  if (!room || roomId === 'room_default') return false;
  if (room.auctionTimerInterval) clearInterval(room.auctionTimerInterval);
  if (io) io.to(roomId).emit('room_killed', sebep || 'Bu masa kapatıldı.');
  delete rooms[roomId];
  diskeKaydet();
  lobiyiGuncelle();
  return true;
}

// =============================================================================
// SIRA DÜZELTME: Oyuncu dizisi değişmeden önce sıradaki oyuncuyu not al,
// değişiklikten sonra sırayı yine ona (yoksa bir sonrakine) ver.
// =============================================================================
function sirayiKoru(gameState, islem) {
  const oncekiSiradaki = gameState.players[gameState.turnIndex];
  const oncekiSira = gameState.turnIndex;
  islem();
  if (gameState.players.length === 0) {
    gameState.turnIndex = 0;
    return;
  }
  if (oncekiSiradaki) {
    const yeniIndex = gameState.players.findIndex(p => p.id === oncekiSiradaki.id);
    if (yeniIndex !== -1) {
      gameState.turnIndex = yeniIndex;
      return;
    }
  }
  // Sıradaki oyuncu masadan kalktıysa: aynı konumdan devam et (mod ile sar)
  gameState.turnIndex = oncekiSira % gameState.players.length;
}

// =============================================================================
// OYUNCUYU MASADAN KALDIRMA (ayrılma, süpürme ve iflasın ortak temeli)
// - Bekleyen teklif/ödeme onunsa temizlenir (masa kilitli kalmaz).
// - Müzayededeyse katılımcılardan çıkarılır.
// - Tapuları: alacaklıya (kira bekleyen oyuncu) ya da bankaya döner.
// - Sıra düzeltilir; masa boşaldıysa özel masa silinir, ana salon sıfırlanır.
// =============================================================================
function oyuncuyuKaldir(room, playerId, sebepMetni) {
  const gs = room.gameState;
  const oyuncu = gs.players.find(p => p.id === playerId);
  if (!oyuncu) return null;

  // 1) Bekleyen ödeme onunsa: tapular alacaklıya geçer (iflas kuralı).
  const odeme = gs.pendingPayment;
  if (odeme && odeme.playerId === playerId) {
    if (odeme.isRent && odeme.recipientId && odeme.recipientId !== 'bank') {
      const alacakli = gs.players.find(p => p.id === odeme.recipientId);
      if (alacakli && oyuncu.properties.length > 0) {
        alacakli.properties.push(...oyuncu.properties);
        if (io) io.to(room.id).emit('action_log',
          `⚖️ ${oyuncu.name} borcunu ödeyemeden masadan ayrıldı; tapuları ${alacakli.name} oyuncusuna devredildi.`);
        oyuncu.properties = [];
      }
    }
    gs.pendingPayment = null;
  }

  // 2) Bekleyen satın alma teklifi onunsa iptal et.
  if (gs.pendingOffer && gs.pendingOffer.playerId === playerId) {
    gs.pendingOffer = null;
  }

  // 3) Müzayede: katılımcılardan çıkar; en yüksek teklif ondaysa teklifi düşür.
  if (gs.auction) {
    gs.auction.participants = (gs.auction.participants || []).filter(id => id !== playerId);
    if (gs.auction.highestBidder === playerId) {
      gs.auction.highestBidder = null;
      gs.auction.highestBidderName = 'Henüz Yok';
      gs.auction.currentBid = 10;
    }
    if (io) io.to(room.id).emit('auction_update', gs.auction);
  }

  // 4) Kalan tapular ve evler bankaya döner (kare yeniden satılabilir olur).
  (oyuncu.properties || []).forEach(id => {
    if (gs.houses && gs.houses[id]) delete gs.houses[id];
    if (gs.mortgaged && gs.mortgaged[id]) delete gs.mortgaged[id];
  });

  // 5) Oyuncuyu sırayı koruyarak diziden çıkar.
  sirayiKoru(gs, () => {
    gs.players = gs.players.filter(p => p.id !== playerId);
  });

  // 6) Zar kilidi ondaysa aç.
  gs.rollingLock = false;

  if (io && sebepMetni) io.to(room.id).emit('action_log', sebepMetni);

  // 7) Masa boşaldıysa toparla.
  if (gs.players.length === 0) {
    if (room.id === 'room_default') {
      odaSifirla(room); // Ana salon her zaman temiz başlar
    } else {
      odaSil(room.id, 'Masa boşaldığı için kapatıldı.');
      return oyuncu;
    }
  }

  diskeKaydet();
  durumuYayinla(room);
  lobiyiGuncelle();
  return oyuncu;
}

// =============================================================================
// SÜPÜRÜCÜ: her dakika çalışır; 10 dakikadan uzun süredir çevrimdışı olan
// "hayalet" oyuncuları masalardan kaldırır. Böylece masalar sahte "Dolu"
// görünmez ve sıra kopmuş oyuncuda kilitlenmez.
// =============================================================================
function supurucuBaslat() {
  setInterval(() => {
    const simdi = Date.now();
    Object.values(rooms).forEach(room => {
      const hayaletler = room.gameState.players.filter(p =>
        p.online === false && (simdi - (p.disconnectTime || 0)) > HAYALET_SURESI_MS
      );
      hayaletler.forEach(p => {
        oyuncuyuKaldir(room, p.id,
          `🧹 ${p.icon || ''} ${p.name} uzun süre bağlanmadığı için masadan kaldırıldı.`);
      });
    });
  }, 60 * 1000);
}

module.exports = {
  rooms,
  baglan,
  diskeKaydet,
  diskenYukle,
  odaBul,
  odaBilgisi,
  durumuYayinla,
  lobiyiGuncelle,
  odaListesi,
  odaOlustur,
  odaSifirla,
  odaSil,
  oyuncuyuKaldir,
  sirayiKoru,
  supurucuBaslat,
  HAYALET_SURESI_MS
};
