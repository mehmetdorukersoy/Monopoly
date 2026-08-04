// =============================================================================
// LOBİ SOKETLERİ: çevrimiçi listesi, sohbet, masa daveti, masa kapatma
//
// NOT: Bu olayların arayüzü (frontend) baştan beri vardı ama sunucu tarafı
// hiç yazılmamıştı; sohbet ve davetler bu yüzden çalışmıyordu. Bu dosya o
// eksikliği kapatır.
// =============================================================================
const odaYonetimi = require('./odaYonetimi');
const { oturumDogrula } = require('./kullanicilar');

// socket.id -> { id, username, icon, roomId }
const cevrimicilar = new Map();

function cevrimiciYayinla(io) {
  io.emit('online_users_update', Array.from(cevrimicilar.values()));
}

// Sohbet mesajlarını temizler: kırpar, uzunluğu sınırlar, kontrol
// karakterlerini söker. (Güvenlik: React zaten HTML'e çevirmez ama yine de
// sunucu tarafında da sınırlamak doğru alışkanlıktır.)
function mesajTemizle(metin) {
  return String(metin || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 200);
}

function saatDamgasi() {
  return new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

function bagla(io, socket) {
  // Kullanıcı lobiye geldiğinde kendini tanıtır. Token varsa doğrulanmış
  // kullanıcı adı kullanılır (başkasının adıyla görünmeyi engeller).
  socket.on('register_online', (data) => {
    const veri = data || {};
    const oturum = oturumDogrula(veri.token);
    const username = (oturum ? oturum.username : String(veri.username || '').trim()).slice(0, 20);
    if (!username) return;
    socket.kullaniciAdi = username;
    socket.dogrulanmis = !!oturum;
    socket.rol = oturum ? oturum.role : 'misafir';
    cevrimicilar.set(socket.id, {
      id: socket.id,
      username,
      icon: veri.icon || '🦖',
      roomId: socket.roomId || null
    });
    cevrimiciYayinla(io);
  });

  // Lobi veya masa sohbeti. Gönderen bilgisi istemciden değil, sunucunun
  // tanıdığı kayıttan alınır (kimlik taklidini engeller).
  socket.on('send_chat', (data) => {
    const veri = data || {};
    const mesaj = mesajTemizle(veri.message);
    if (!mesaj) return;

    const kayit = cevrimicilar.get(socket.id);
    const paket = {
      scope: veri.scope === 'room' ? 'room' : 'lobby',
      message: mesaj,
      sender: (kayit && kayit.username) || socket.kullaniciAdi || 'Misafir',
      icon: (kayit && kayit.icon) || '🦖',
      time: saatDamgasi()
    };

    if (paket.scope === 'room') {
      const room = odaYonetimi.odaBul(socket);
      if (!room) return;
      paket.roomId = room.id;
      io.to(room.id).emit('chat_message', paket);
    } else {
      io.emit('chat_message', paket);
    }
  });

  // Masaya davet: hedef oyuncunun soketine iletilir.
  socket.on('invite_to_table', (data) => {
    const veri = data || {};
    if (!veri.targetSocketId) return;
    const gonderen = cevrimicilar.get(socket.id);
    const room = odaYonetimi.odaBul(socket) || odaYonetimi.rooms['room_default'];
    io.to(veri.targetSocketId).emit('table_invite', {
      senderName: (gonderen && gonderen.username) || veri.senderName || 'Bir oyuncu',
      senderIcon: (gonderen && gonderen.icon) || '🎲',
      roomId: room.id,
      roomName: room.name
    });
  });

  // Masayı kapatma: sadece masanın kurucusu veya yönetici yapabilir.
  socket.on('kill_room', (data) => {
    const roomId = data && data.roomId;
    const room = roomId && odaYonetimi.rooms[roomId];
    if (!room || roomId === 'room_default') return;
    const yetkili = socket.rol === 'admin' ||
      (socket.kullaniciAdi && socket.kullaniciAdi.toLowerCase() === (room.host || '').toLowerCase());
    if (!yetkili) {
      socket.emit('action_log', '⚠️ Bu masayı sadece kurucusu veya yönetici kapatabilir.');
      return;
    }
    odaYonetimi.odaSil(roomId, 'Bu masa kurucusu tarafından kapatıldı.');
  });

  socket.on('disconnect', () => {
    cevrimicilar.delete(socket.id);
    cevrimiciYayinla(io);
  });
}

// join/leave sonrası çevrimiçi listesindeki oda bilgisini tazelemek için.
function odaBilgisiGuncelle(io, socketId, roomId) {
  const kayit = cevrimicilar.get(socketId);
  if (kayit) {
    kayit.roomId = roomId;
    cevrimiciYayinla(io);
  }
}

module.exports = { bagla, odaBilgisiGuncelle, cevrimicilar };
