// =============================================================================
// OYUN SOKETLERİ: masaya oturma/kalkma, zar, satın alma, müzayede, ödemeler,
// inşaat, ipotek, iflas ve oyun sonu.
//
// Zamanlama sabitleri arayüzle UYUMLU olmalıdır (frontend piyonu 180ms/kare
// yürütür, zar 1350ms ekranda kalır). Değiştirirsen ikisini birlikte değiştir.
// =============================================================================
const oyunMotoru = require('./oyunMotoru');
const odaYonetimi = require('./odaYonetimi');
const lobiSoketleri = require('./lobiSoketleri');
const { istatistikIsle } = require('./kullanicilar');

const { boardData } = oyunMotoru;

const ZAR_EKRAN_SURESI = 1350; // Zar bildiriminin ekranda kalma süresi (ms)
const ADIM_SURESI = 180;       // Piyonun bir kare yürüme süresi (ms)

const OYUNCU_RENKLERI = ['#ff4757', '#1e90ff', '#2ed573', '#ffa502', '#9b59b6', '#00d2d3'];

function bagla(io, socket) {
  const log = (room, mesaj) => io.to(room.id).emit('action_log', mesaj);

  // ---------------------------------------------------------------------------
  // MASAYA OTURMA — yeniden bağlanma, isim çakışması ve kapasite tek yerde.
  // ---------------------------------------------------------------------------
  socket.on('join_game', (data) => {
    const veri = typeof data === 'object' && data !== null ? data : { name: data };
    const ad = String(veri.name || '').trim().slice(0, 20);
    const ikon = veri.icon || '🦖';
    const hedefOdaId = veri.roomId && odaYonetimi.rooms[veri.roomId] ? veri.roomId : 'room_default';
    const hedefOda = odaYonetimi.rooms[hedefOdaId];
    if (!ad) {
      socket.emit('join_rejected', 'Geçerli bir oyuncu adı gerekli.');
      return;
    }

    // Önce eski masadan DÜZGÜNCE ayrıl (iki masanın yayını karışmasın).
    if (socket.roomId && socket.roomId !== hedefOdaId) {
      masadanAyril(socket, true);
    }

    const gs = hedefOda.gameState;
    const mevcut = gs.players.find(p => p.name.toLowerCase() === ad.toLowerCase());

    if (mevcut) {
      // Aynı isimde oyuncu masada. Çevrimiçiyse ve başka birinin soketiyse
      // devralmaya izin verme (kimlik karışmasın).
      if (mevcut.online !== false && mevcut.id !== socket.id) {
        socket.emit('join_rejected', `"${ad}" adlı oyuncu bu masada zaten oturuyor. Farklı bir ad deneyin.`);
        return;
      }
      // Yeniden bağlanma: eski kimliği yeni sokete taşı.
      const eskiId = mevcut.id;
      mevcut.id = socket.id;
      mevcut.icon = ikon;
      mevcut.online = true;
      delete mevcut.disconnectTime;
      // Bekleyen işlemlerdeki eski socket id'lerini tazele.
      if (gs.pendingOffer && gs.pendingOffer.playerId === eskiId) gs.pendingOffer.playerId = socket.id;
      if (gs.pendingPayment && gs.pendingPayment.playerId === eskiId) gs.pendingPayment.playerId = socket.id;
      if (gs.pendingPayment && gs.pendingPayment.recipientId === eskiId) gs.pendingPayment.recipientId = socket.id;
      if (gs.auction) {
        gs.auction.participants = (gs.auction.participants || []).map(id => id === eskiId ? socket.id : id);
        if (gs.auction.highestBidder === eskiId) gs.auction.highestBidder = socket.id;
      }
      socket.roomId = hedefOda.id;
      socket.join(hedefOda.id);
      log(hedefOda, `🔄 ${mevcut.icon} ${mevcut.name}, kaldığı yerden masaya tekrar bağlandı!`);
    } else {
      // Yeni oyuncu: kapasiteyi ODAYA ABONE OLMADAN önce kontrol et.
      if (gs.players.length >= hedefOda.maxPlayers) {
        socket.emit('game_full', 'Seçilen masa şu an dolu!');
        return;
      }
      const yeni = {
        id: socket.id,
        name: ad,
        color: OYUNCU_RENKLERI[gs.players.length % OYUNCU_RENKLERI.length],
        icon: ikon,
        money: gs.kurallar.baslangicParasi,
        position: 0,
        properties: [],
        inJail: false,
        online: true
      };
      gs.players.push(yeni);
      if (!gs.katilanlar.includes(ad)) gs.katilanlar.push(ad);
      socket.roomId = hedefOda.id;
      socket.join(hedefOda.id);
      log(hedefOda, `${yeni.icon} ${yeni.name}, "${hedefOda.name}" masasına katıldı!`);

      // Hızlı oyun modu: oyun başlamadıysa 2 tapu dağıt.
      const dagitilanlar = oyunMotoru.hizliOyunTapulariDagit(gs, yeni);
      if (dagitilanlar.length > 0) {
        log(hedefOda, `⚡ Hızlı oyun: ${yeni.name} oyuncusuna banka ${dagitilanlar.map(k => k.name).join(' ve ')} tapularını dağıttı!`);
      }

      // Tam Set modu: oyun başlamadıysa tam renk setleri dağıt.
      const setler = oyunMotoru.tamSetTapulariDagit(gs, yeni);
      if (setler.length > 0) {
        const setAciklama = setler.map(s => s.kareler.map(k => k.name).join(', ')).join(' | ');
        log(hedefOda, `🏰 Tam Set: ${yeni.name} oyuncusuna ${setler.length} tam renk seti dağıtıldı! (${setAciklama})`);
      }
    }

    lobiSoketleri.odaBilgisiGuncelle(io, socket.id, hedefOda.id);
    odaYonetimi.diskeKaydet();
    odaYonetimi.durumuYayinla(hedefOda);
    odaYonetimi.lobiyiGuncelle();
  });

  // ---------------------------------------------------------------------------
  // MASADAN AYRILMA — oyuncu masadan tamamen çekilir (arayüz onay soruyor).
  // ---------------------------------------------------------------------------
  function masadanAyril(sock, sessiz) {
    const room = odaYonetimi.odaBul(sock);
    if (!room) return;
    const oyuncu = room.gameState.players.find(p => p.id === sock.id);
    sock.leave(room.id);
    delete sock.roomId;
    if (oyuncu) {
      odaYonetimi.oyuncuyuKaldir(room, sock.id,
        sessiz ? null : `🚪 ${oyuncu.icon || ''} ${oyuncu.name} masadan ayrıldı.`);
    }
    lobiSoketleri.odaBilgisiGuncelle(io, sock.id, null);
  }

  socket.on('leave_table', () => masadanAyril(socket, false));

  // Takılan masayı kurtarma düğmesi (kilit çözme).
  socket.on('force_unlock_room', () => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    gs.rollingLock = false;
    gs.pendingOffer = null;
    gs.pendingPayment = null;
    if (room.auctionTimerInterval) clearInterval(room.auctionTimerInterval);
    gs.auction = null;
    log(room, '🔓 Masadaki olası kilit çözüldü. Zar atmaya devam!');
    odaYonetimi.durumuYayinla(room);
    odaYonetimi.diskeKaydet();
  });

  // ---------------------------------------------------------------------------
  // SIRA İLERLETME ve OYUN SONU
  // ---------------------------------------------------------------------------
  function sirayiIlerlet(room) {
    const gs = room.gameState;
    gs.pendingOffer = null;
    if (gs.players.length > 0) {
      gs.turnIndex = (gs.turnIndex + 1) % gs.players.length;
    } else {
      gs.turnIndex = 0;
    }
    gs.players.forEach(p => { p.isCardMove = false; });
    odaYonetimi.durumuYayinla(room);
    odaYonetimi.diskeKaydet();
  }

  function oyunuBitir(room, kazanan, sebep) {
    const gs = room.gameState;
    const siralama = gs.players
      .map(p => ({ name: p.name, icon: p.icon, servet: oyunMotoru.servetHesapla(p, gs) }))
      .sort((a, b) => b.servet - a.servet);
    istatistikIsle(gs.katilanlar, kazanan ? kazanan.name : null);
    io.to(room.id).emit('game_over', {
      kazanan: kazanan ? { name: kazanan.name, icon: kazanan.icon, servet: oyunMotoru.servetHesapla(kazanan, gs) } : null,
      siralama,
      sebep
    });
    log(room, `🏆 OYUN BİTTİ! ${kazanan ? kazanan.name + ' MONOPOLY\'Yİ KAZANDI!' : ''} (${sebep})`);
    // Masayı 12 saniye sonra sıfırla; oyuncular zafer ekranını görebilsin.
    setTimeout(() => {
      const r = odaYonetimi.rooms[room.id];
      if (r) odaYonetimi.odaSifirla(r);
    }, 12000);
  }

  // ---------------------------------------------------------------------------
  // ÖDEME KURMA (kira / vergi / ceza) — tek yerden.
  // ---------------------------------------------------------------------------
  function odemeOlustur(room, oyuncu, tutar, aliciId, aliciAd, sebep, kareAd, ekstra) {
    const gs = room.gameState;
    gs.pendingPayment = {
      playerId: oyuncu.id,
      playerName: oyuncu.name,
      amount: tutar,
      recipientId: aliciId,
      recipientName: aliciAd,
      reason: sebep,
      squareName: kareAd,
      isRent: aliciId !== 'bank',
      ...ekstra
    };
    io.to(room.id).emit('pending_payment', gs.pendingPayment);
    odaYonetimi.durumuYayinla(room);
  }

  // ---------------------------------------------------------------------------
  // ZAR ATMA — oyunun ana akışı.
  // ---------------------------------------------------------------------------
  socket.on('roll_dice', () => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    const kurallar = gs.kurallar;

    // Emniyet: 6 sn'den eski kilit otomatik açılır (yarıda kesilen animasyon).
    if (gs.rollingLock && (Date.now() - (gs.lastRollTime || 0)) > 6000) {
      gs.rollingLock = false;
    }

    // Sıra çevrimdışı bir oyuncudaysa ve 45 sn geçtiyse, herhangi biri zar
    // butonuna bastığında sıra otomatik olarak sonraki oyuncuya geçer.
    let oyuncu = gs.players[gs.turnIndex];
    if (oyuncu && oyuncu.online === false &&
      (Date.now() - (oyuncu.disconnectTime || 0) > 45000) &&
      gs.players.some(p => p.online !== false)) {
      log(room, `⏭️ ${oyuncu.name} çevrimdışı olduğu için sırası atlandı.`);
      sirayiIlerlet(room);
      oyuncu = gs.players[gs.turnIndex];
    }

    if (!oyuncu || oyuncu.id !== socket.id) return;
    if (gs.pendingOffer || gs.pendingPayment || gs.auction || gs.rollingLock) return;

    gs.rollingLock = true;
    gs.lastRollTime = Date.now();
    gs.basladi = true;
    oyuncu.isCardMove = false;

    const zar1 = Math.floor(Math.random() * 6) + 1;
    const zar2 = Math.floor(Math.random() * 6) + 1;
    const toplam = zar1 + zar2;
    const cift = zar1 === zar2;

    // Kilit, animasyon süresi kadar tutulur; sonra kendiliğinden açılır.
    const kilitSuresi = ZAR_EKRAN_SURESI + toplam * ADIM_SURESI + 1200;
    setTimeout(() => {
      const r = odaYonetimi.rooms[room.id];
      if (r && r.gameState) r.gameState.rollingLock = false;
    }, kilitSuresi);

    gs.lastDice = { dice1: zar1, dice2: zar2, total: toplam };
    io.to(room.id).emit('dice_rolled', { playerName: oyuncu.name, dice1: zar1, dice2: zar2, total: toplam });

    let etkinCift = cift;

    // --- Kodes durumu ---
    if (oyuncu.inJail) {
      etkinCift = false;
      if (cift) {
        oyuncu.inJail = false;
        oyuncu.jailTurns = 0;
        oyuncu.doublesCount = 0;
        log(room, `🎲 ÇİFT ZAR (${zar1}-${zar2})! ${oyuncu.name} ücretsiz KODES'TEN KURTULDU ve ${toplam} adım ilerliyor.`);
      } else {
        oyuncu.jailTurns = (oyuncu.jailTurns || 0) + 1;
        if (oyuncu.jailTurns >= kurallar.kodesMaxTur) {
          oyuncu.inJail = false;
          oyuncu.jailTurns = 0;
          oyuncu.doublesCount = 0;
          oyuncu.money = Math.max(0, oyuncu.money - kurallar.kefaletBedeli);
          if (kurallar.otoparkIkramiyesi) gs.otoparkKasasi += kurallar.kefaletBedeli;
          log(room, `🔒 ${oyuncu.name}, Kodes'te ${kurallar.kodesMaxTur} tur çift atamadı! Zorunlu $${kurallar.kefaletBedeli} ceza ödeyip ${toplam} adım ilerliyor.`);
        } else {
          log(room, `🔒 ${oyuncu.name}, kodeste zar attı (${zar1}-${zar2}) ama çift gelmedi. (${oyuncu.jailTurns}/${kurallar.kodesMaxTur}. tur)`);
          sirayiIlerlet(room);
          return;
        }
      }
    } else if (cift) {
      oyuncu.doublesCount = (oyuncu.doublesCount || 0) + 1;
      if (oyuncu.doublesCount >= 3) {
        oyuncu.inJail = true;
        oyuncu.position = 10;
        oyuncu.doublesCount = 0;
        oyuncu.jailTurns = 0;
        oyuncu.isCardMove = true; // piyon direkt ışınlansın
        log(room, `🚨 3 KEZ ÜST ÜSTE ÇİFT ZAR! ${oyuncu.name} Kodes'e gönderildi!`);
        odaYonetimi.durumuYayinla(room);
        sirayiIlerlet(room);
        return;
      }
    } else {
      oyuncu.doublesCount = 0;
    }

    // --- Piyon ilerler ---
    const eskiKonum = oyuncu.position;
    oyuncu.position = (oyuncu.position + toplam) % 40;
    const kare = boardData[oyuncu.position];
    log(room, `🎲 ${oyuncu.name} zar attı: ${zar1} ve ${zar2} (${toplam}). Yeni konum: ${kare ? kare.name : oyuncu.position}`);

    // Başlangıç'tan geçiş maaşı (animasyona denk gelsin diye gecikmeli verilir)
    if (oyuncu.position < eskiKonum) {
      const adimSayisi = (40 - eskiKonum) % 40;
      const maasGecikmesi = ZAR_EKRAN_SURESI + 150 + adimSayisi * ADIM_SURESI;
      const tamUstunde = oyuncu.position === 0 && kurallar.tamTurBonusu;
      const maas = tamUstunde ? kurallar.gecisMaasi * 2 : kurallar.gecisMaasi;
      setTimeout(() => {
        const r = odaYonetimi.rooms[room.id];
        if (!r || !r.gameState.players.find(p => p.id === oyuncu.id)) return;
        oyuncu.money += maas;
        log(room, tamUstunde
          ? `🎯 ${oyuncu.name} TAM Başlangıç üstünde durdu ve ÇİFT MAAŞ ($${maas}) aldı!`
          : `💰 ${oyuncu.name} Başlangıç noktasından geçti ve Bankadan $${maas} maaş aldı!`);
        io.to(room.id).emit('bank_transaction', { playerName: oyuncu.name, amount: maas, reason: 'Başlangıç Maaşı', type: 'salary' });
        odaYonetimi.durumuYayinla(room);
      }, maasGecikmesi);
    }

    if (!kare) {
      sirayiIlerlet(room);
      return;
    }

    const yurumeSuresi = ZAR_EKRAN_SURESI + toplam * ADIM_SURESI;

    // --- 1) Satın alınabilir kareler ---
    if (['property', 'station', 'utility'].includes(kare.type)) {
      const sahip = gs.players.find(p => p.properties.includes(kare.id));

      if (!sahip) {
        gs.pendingOffer = {
          playerId: oyuncu.id,
          playerName: oyuncu.name,
          squareId: kare.id,
          name: kare.name,
          price: kare.price,
          color: kare.color,
          type: kare.type,
          rent: kare.rent,
          isDoubles: etkinCift
        };
        io.to(room.id).emit('property_offer', gs.pendingOffer);
        log(room, oyuncu.money >= kare.price
          ? `🏛️ ${kare.name} sahipsiz! ${oyuncu.name} satın alıp almamaya karar veriyor...`
          : `⚠️ ${kare.name} sahipsiz ama ${oyuncu.name} oyuncusunun bakiyesi ($${oyuncu.money}) yetersiz.`);
        odaYonetimi.durumuYayinla(room);
        return;
      }

      if (sahip.id !== oyuncu.id) {
        if (gs.mortgaged && gs.mortgaged[kare.id]) {
          log(room, `🛡️ ${oyuncu.name}, ${sahip.name} oyuncusunun İPOTEKLİ mülküne (${kare.name}) geldi; kira ödenmez.`);
          sirayiIlerlet(room);
          return;
        }
        const kira = oyunMotoru.kiraHesapla(kare, sahip, gs, toplam);
        const tesisSayisi = kare.type === 'utility'
          ? sahip.properties.filter(id => (boardData.find(b => b.id === id) || {}).type === 'utility').length
          : 0;
        log(room, `💸 ${oyuncu.name}, ${sahip.name} oyuncusuna ait ${kare.name} üzerinde durdu. $${kira} KİRA bekleniyor!`);
        odemeOlustur(room, oyuncu, kira, sahip.id, sahip.name, `${kare.name} Kirası`, kare.name, {
          wasDoubles: etkinCift,
          isUtility: kare.type === 'utility',
          dice1: zar1,
          dice2: zar2,
          diceTotal: toplam,
          utilsCount: tesisSayisi,
          multiplier: kare.type === 'utility' ? (tesisSayisi === 2 ? 10 : 4) : null
        });
        return;
      }

      log(room, `🏡 ${oyuncu.name} kendi mülkü (${kare.name}) üzerinde durdu.`);
      sirayiIlerlet(room);
      return;
    }

    // --- 2) Vergi ---
    if (kare.type === 'tax') {
      log(room, `🏛️ ${oyuncu.name}, ${kare.name} alanına geldi. $${kare.price} VERGİ bekleniyor!`);
      odemeOlustur(room, oyuncu, kare.price, 'bank', 'Banka', `${kare.name} Bedeli`, kare.name, { wasDoubles: etkinCift });
      return;
    }

    // --- 3) Kodese Gir (30. kare) ---
    if (kare.type === 'gotojail') {
      odaYonetimi.durumuYayinla(room);
      setTimeout(() => {
        const r = odaYonetimi.rooms[room.id];
        if (!r || !r.gameState.players.find(p => p.id === oyuncu.id)) return;
        oyuncu.position = 10;
        oyuncu.inJail = true;
        oyuncu.isCardMove = true;
        io.to(room.id).emit('card_drawn', {
          playerName: oyuncu.name,
          type: 'jail',
          title: "Kodes'e Gönderildin!",
          description: `${oyuncu.name} doğrudan Kodes'e (Ziyaretçi) ışınlandı!`,
          icon: '👮',
          amountText: 'DOĞRUCA KODESE GİT'
        });
        log(room, `👮 ${oyuncu.name} KODES'E ATILDI!`);
        odaYonetimi.durumuYayinla(room);
        sirayiIlerlet(room); // çift atsa bile sırası biter
      }, yurumeSuresi + 600);
      return;
    }

    // --- 4) Otopark / Başlangıç / Ziyaretçi ---
    if (['parking', 'go', 'jail'].includes(kare.type)) {
      odaYonetimi.durumuYayinla(room);
      setTimeout(() => {
        const r = odaYonetimi.rooms[room.id];
        if (!r || !r.gameState.players.find(p => p.id === oyuncu.id)) return;
        if (kare.type === 'parking') {
          if (kurallar.otoparkIkramiyesi && gs.otoparkKasasi > 0) {
            const ikramiye = gs.otoparkKasasi;
            gs.otoparkKasasi = 0;
            oyuncu.money += ikramiye;
            io.to(room.id).emit('card_drawn', {
              playerName: oyuncu.name,
              type: 'parking',
              title: 'OTOPARK İKRAMİYESİ! 🎰',
              description: `${oyuncu.name}, ortada biriken tüm parayı kaptı!`,
              icon: '💰',
              amountText: `+ $${ikramiye} İKRAMİYE AL`
            });
            io.to(room.id).emit('bank_transaction', { playerName: oyuncu.name, amount: ikramiye, reason: 'Otopark İkramiyesi', type: 'salary' });
            log(room, `🎰 OTOPARK İKRAMİYESİ! ${oyuncu.name} ortada biriken $${ikramiye} parayı kaptı!`);
          } else {
            io.to(room.id).emit('card_drawn', {
              playerName: oyuncu.name,
              type: 'parking',
              title: 'Ücretsiz Otopark',
              description: `${oyuncu.name} Ücretsiz Otoparkta mola veriyor. Ücret yok, ceza yok!`,
              icon: '🚗',
              amountText: 'ÜCRETSİZ MOLA'
            });
            log(room, `🚗 ${oyuncu.name} Ücretsiz Otoparkta dinleniyor.`);
          }
          odaYonetimi.durumuYayinla(room);
          setTimeout(() => sirayiIlerlet(room), 2200);
        } else {
          log(room, kare.type === 'go'
            ? `🚀 ${oyuncu.name} Başlangıç noktasında durdu.`
            : `👮 ${oyuncu.name} Kodes'i ziyaretçi olarak geziyor.`);
          sirayiIlerlet(room);
        }
      }, yurumeSuresi + 250);
      return;
    }

    // --- 5) Şans / Kamu Fonu ---
    if (kare.type === 'chance' || kare.type === 'chest') {
      const kart = oyunMotoru.kartCek(kare.type);

      io.to(room.id).emit('card_drawn', {
        playerName: oyuncu.name,
        type: kare.type,
        title: kart.title,
        description: kart.desc,
        icon: kart.icon,
        amountText: kart.amountText
      });
      log(room, `${kare.type === 'chance' ? '❓ [ŞANS]' : '🎁 [KAMU FONU]'} ${oyuncu.name} kart çekti: ${kart.title}`);

      // Para ödülü / herkesten toplama hemen işlenir; ceza ise ödeme ekranı açılır.
      if (kart.para && kart.para > 0) {
        oyuncu.money += kart.para;
        io.to(room.id).emit('bank_transaction', { playerName: oyuncu.name, amount: kart.para, reason: kart.title, type: 'salary' });
      }
      if (kart.herkesten) {
        gs.players.forEach(digeri => {
          if (digeri.id !== oyuncu.id) {
            const alinan = Math.min(digeri.money, kart.herkesten);
            digeri.money -= alinan;
            oyuncu.money += alinan;
          }
        });
      }
      if (kart.para && kart.para < 0) {
        odemeOlustur(room, oyuncu, -kart.para, 'bank', 'Banka', kart.title, kare.name, { wasDoubles: etkinCift });
        return;
      }

      // Taşıma kartları: kart okunduktan sonra piyon hedefe ışınlanır.
      const hedefVar = kart.hedef !== undefined || kart.kodese || kart.geriAdim;
      if (hedefVar) {
        const kartOkumaSuresi = Math.max(1500, yurumeSuresi) + 2600;
        setTimeout(() => {
          const r = odaYonetimi.rooms[room.id];
          if (!r || !r.gameState.players.find(p => p.id === oyuncu.id)) return;

          oyuncu.isCardMove = true;
          if (kart.kodese) {
            oyuncu.position = 10;
            oyuncu.inJail = true;
            log(room, `👮 ${oyuncu.name}, kart ile Kodes'e yerleştirildi!`);
            odaYonetimi.durumuYayinla(room);
            sirayiIlerlet(room);
            return;
          }
          if (kart.geriAdim) {
            oyuncu.position = (oyuncu.position - kart.geriAdim + 40) % 40;
          } else if (kart.hedef !== undefined) {
            // Başlangıç'tan geçerek mi gidiyor? (0 hedefi dahil) Maaş ver.
            if (kart.hedef <= oyuncu.position) {
              oyuncu.money += kurallar.gecisMaasi;
              io.to(room.id).emit('bank_transaction', { playerName: oyuncu.name, amount: kurallar.gecisMaasi, reason: 'Başlangıç Maaşı', type: 'salary' });
            }
            oyuncu.position = kart.hedef;
          }
          odaYonetimi.durumuYayinla(room);

          // Yeni karede kira/vergi/satın alma olabilir; ışınlanma sonrası işle.
          setTimeout(() => {
            const r2 = odaYonetimi.rooms[room.id];
            if (!r2 || !r2.gameState.players.find(p => p.id === oyuncu.id)) return;
            const yeniKare = boardData[oyuncu.position];
            if (yeniKare && ['property', 'station', 'utility'].includes(yeniKare.type)) {
              const sahip = gs.players.find(p => p.properties.includes(yeniKare.id));
              if (!sahip) {
                gs.pendingOffer = {
                  playerId: oyuncu.id, playerName: oyuncu.name, squareId: yeniKare.id,
                  name: yeniKare.name, price: yeniKare.price, color: yeniKare.color,
                  type: yeniKare.type, rent: yeniKare.rent, isDoubles: etkinCift
                };
                io.to(room.id).emit('property_offer', gs.pendingOffer);
                log(room, `🏛️ ${yeniKare.name} sahipsiz! ${oyuncu.name} karar veriyor...`);
                odaYonetimi.durumuYayinla(room);
                return;
              }
              if (sahip.id !== oyuncu.id && !(gs.mortgaged && gs.mortgaged[yeniKare.id])) {
                const kira = oyunMotoru.kiraHesapla(yeniKare, sahip, gs, toplam);
                log(room, `⚠️ ${oyuncu.name}, kart ile ${sahip.name} oyuncusunun ${yeniKare.name} mülküne geldi. $${kira} KİRA bekleniyor!`);
                odemeOlustur(room, oyuncu, kira, sahip.id, sahip.name, `${yeniKare.name} Kirası`, yeniKare.name, { wasDoubles: etkinCift });
                return;
              }
            } else if (yeniKare && yeniKare.type === 'tax') {
              log(room, `⚠️ ${oyuncu.name}, kart ile ${yeniKare.name} karesine geldi. $${yeniKare.price} VERGİ bekleniyor!`);
              odemeOlustur(room, oyuncu, yeniKare.price, 'bank', 'Banka', `${yeniKare.name} Bedeli`, yeniKare.name, { wasDoubles: etkinCift });
              return;
            }
            sirayiIlerlet(room);
          }, 900);
        }, kartOkumaSuresi);
        return;
      }

      odaYonetimi.durumuYayinla(room);
      // Paralı kartın okunması için kısa bekleme, sonra sıra ilerler.
      setTimeout(() => sirayiIlerlet(room), Math.max(1500, yurumeSuresi) + 2200);
      return;
    }

    // Bilinmeyen kare tipi: sıra ilerlesin (oyun asla kilitlenmesin).
    sirayiIlerlet(room);
  });

  // ---------------------------------------------------------------------------
  // SATIN ALMA / PAS GEÇME / MÜZAYEDE
  // ---------------------------------------------------------------------------
  socket.on('buy_property', () => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    if (!gs.pendingOffer || gs.pendingOffer.playerId !== socket.id) return;

    const oyuncu = gs.players.find(p => p.id === socket.id);
    const kare = boardData.find(k => k.id === gs.pendingOffer.squareId);
    if (!oyuncu || !kare || oyuncu.money < kare.price) return;

    oyuncu.money -= kare.price;
    oyuncu.properties.push(kare.id);
    log(room, `🎉 ${oyuncu.name}, BANKAYA $${kare.price} ÖDEYEREK ${kare.name} tapusunu ALDI! (Kalan: $${oyuncu.money})`);
    io.to(room.id).emit('bank_transaction', { playerName: oyuncu.name, amount: kare.price, reason: `${kare.name} Tapu Bedeli` });
    const ciftti = gs.pendingOffer.isDoubles;
    gs.pendingOffer = null;
    if (ciftti) {
      log(room, `🎲 Çift zar! Sıra yine ${oyuncu.name} oyuncusunda.`);
      odaYonetimi.durumuYayinla(room);
      odaYonetimi.diskeKaydet();
    } else {
      sirayiIlerlet(room);
    }
  });

  socket.on('skip_property', () => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    if (!gs.pendingOffer || gs.pendingOffer.playerId !== socket.id) return;

    const kare = boardData.find(k => k.id === gs.pendingOffer.squareId);
    const ciftti = gs.pendingOffer.isDoubles;
    gs.pendingOffer = null;

    // Resmî kural: pas geçilen mülk açık artırmaya çıkar (kural açıksa).
    if (kare && gs.kurallar.acikArtirma && gs.players.length >= 2) {
      log(room, `⏭️ ${socket.id === gs.players[gs.turnIndex]?.id ? gs.players[gs.turnIndex].name : 'Oyuncu'} satın almadı; ${kare.name} AÇIK ARTIRMAYA çıkıyor!`);
      muzayedeBaslat(room, kare, ciftti);
      return;
    }
    if (kare) log(room, `⏭️ ${kare.name} satın alınmadı.`);
    if (ciftti) {
      odaYonetimi.durumuYayinla(room);
    } else {
      sirayiIlerlet(room);
    }
  });

  function muzayedeBaslat(room, kare, ciftti) {
    const gs = room.gameState;
    if (room.auctionTimerInterval) clearInterval(room.auctionTimerInterval);
    gs.pendingOffer = null;
    gs.auction = {
      squareId: kare.id,
      name: kare.name,
      price: kare.price,
      color: kare.color,
      type: kare.type,
      currentBid: 10,
      highestBidder: null,
      highestBidderName: 'Henüz Yok',
      participants: gs.players.filter(p => p.online !== false).map(p => p.id),
      timer: 15,
      wasDoubles: ciftti
    };
    log(room, `🔨 ${kare.name} için AÇIK ARTIRMA BAŞLADI! Başlangıç: $10, süre 15 sn.`);
    io.to(room.id).emit('auction_update', gs.auction);
    odaYonetimi.durumuYayinla(room);

    room.auctionTimerInterval = setInterval(() => {
      if (!gs.auction) {
        clearInterval(room.auctionTimerInterval);
        return;
      }
      gs.auction.timer -= 1;
      io.to(room.id).emit('auction_update', gs.auction);
      if (gs.auction.timer <= 0) muzayedeBitir(room);
    }, 1000);
  }

  function muzayedeBitir(room) {
    const gs = room.gameState;
    if (room.auctionTimerInterval) clearInterval(room.auctionTimerInterval);
    if (!gs.auction) return;

    const { squareId, currentBid, highestBidder, wasDoubles, name } = gs.auction;
    const kare = boardData.find(k => k.id === squareId);
    const kazanan = gs.players.find(p => p.id === highestBidder);

    if (kazanan && kare) {
      kazanan.money = Math.max(0, kazanan.money - currentBid);
      kazanan.properties.push(kare.id);
      log(room, `🎉 MÜZAYEDE BİTTİ! ${kazanan.name}, $${currentBid} ödeyerek ${kare.name} tapusunu KAZANDI!`);
      io.to(room.id).emit('bank_transaction', { playerName: kazanan.name, amount: currentBid, reason: `${kare.name} Müzayede Bedeli` });
    } else {
      log(room, `🔨 Müzayedeye kimse teklif vermedi; ${name} sahipsiz kaldı.`);
    }

    gs.auction = null;
    io.to(room.id).emit('auction_update', null);
    if (wasDoubles) {
      odaYonetimi.durumuYayinla(room);
      odaYonetimi.diskeKaydet();
    } else {
      sirayiIlerlet(room);
    }
  }

  socket.on('place_bid', (data) => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    if (!gs.auction) return;
    const oyuncu = gs.players.find(p => p.id === socket.id);
    if (!oyuncu) return;
    const teklif = parseInt(data && data.amount, 10);
    if (!Number.isFinite(teklif)) return;

    if (teklif > gs.auction.currentBid && oyuncu.money >= teklif && gs.auction.participants.includes(socket.id)) {
      gs.auction.currentBid = teklif;
      gs.auction.highestBidder = oyuncu.id;
      gs.auction.highestBidderName = oyuncu.name;
      if (gs.auction.timer < 10) gs.auction.timer = 10; // son saniye teklifinde süre uzar
      log(room, `🔨 ${oyuncu.name}, teklifi $${teklif} seviyesine yükseltti!`);
      io.to(room.id).emit('auction_update', gs.auction);
    }
  });

  socket.on('withdraw_auction', () => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    if (!gs.auction) return;
    const oyuncu = gs.players.find(p => p.id === socket.id);
    if (!oyuncu) return;

    gs.auction.participants = gs.auction.participants.filter(id => id !== socket.id);
    log(room, `❌ ${oyuncu.name} açık artırmadan çekildi.`);
    io.to(room.id).emit('auction_update', gs.auction);

    // Teklif veren tek kişi kaldıysa veya kimse kalmadıysa bitir.
    if (gs.auction.participants.length === 0 ||
      (gs.auction.participants.length === 1 && gs.auction.highestBidder &&
        gs.auction.participants[0] === gs.auction.highestBidder)) {
      muzayedeBitir(room);
    }
  });

  // ---------------------------------------------------------------------------
  // ÖDEME (kira/vergi/ceza) — "Öde" butonuna basınca.
  // ---------------------------------------------------------------------------
  socket.on('pay_pending_payment', () => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    const odeme = gs.pendingPayment;
    if (!odeme || odeme.playerId !== socket.id) return;

    const oyuncu = gs.players.find(p => p.id === odeme.playerId);
    if (!oyuncu || oyuncu.money < odeme.amount) return; // yetersizse ödeyemez (mal sat veya iflas)

    oyuncu.money -= odeme.amount;
    if (odeme.isRent && odeme.recipientId && odeme.recipientId !== 'bank') {
      const alici = gs.players.find(p => p.id === odeme.recipientId);
      if (alici) alici.money += odeme.amount;
    } else if (gs.kurallar.otoparkIkramiyesi) {
      // Ev kuralı: bankaya giden vergi/ceza ortada birikir.
      gs.otoparkKasasi += odeme.amount;
      log(room, `🎰 Otopark kasası büyüdü: ortada şu an $${gs.otoparkKasasi} birikti!`);
    }

    log(room, `💸 ${oyuncu.name}, ${odeme.recipientName} alıcısına ${odeme.reason} için $${odeme.amount} ödedi. (Kalan: $${oyuncu.money})`);
    if (!odeme.isRent) {
      io.to(room.id).emit('bank_transaction', { playerName: oyuncu.name, amount: odeme.amount, reason: odeme.reason });
    }

    const ciftti = odeme.wasDoubles;
    gs.pendingPayment = null;
    if (ciftti) {
      log(room, `🎲 Çift zar! Sıra yine ${oyuncu.name} oyuncusunda.`);
      odaYonetimi.durumuYayinla(room);
      odaYonetimi.diskeKaydet();
    } else {
      sirayiIlerlet(room);
    }
  });

  // ---------------------------------------------------------------------------
  // İNŞAAT / SATIŞ / İPOTEK
  // ---------------------------------------------------------------------------
  socket.on('upgrade_property', (data) => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    const oyuncu = gs.players.find(p => p.id === socket.id);
    const kare = boardData.find(k => k.id === (data && data.squareId));
    if (!oyuncu || !kare || kare.type !== 'property') return;
    if (!oyuncu.properties.includes(kare.id)) return socket.emit('action_log', '⚠️ Bu tapu size ait değil!');
    if (!oyunMotoru.tamRenkSetiVarMi(oyuncu, kare.color)) {
      return socket.emit('action_log', `⚠️ ${kare.name} için o rengin TÜM tapularına sahip olmalısınız!`);
    }

    gs.mortgaged = gs.mortgaged || {};
    const renkGrubu = boardData.filter(k => k.type === 'property' && k.color === kare.color);
    if (renkGrubu.some(k => gs.mortgaged[k.id])) {
      return socket.emit('action_log', '⚠️ Bu renk grubunda ipotekli arsa varken bina kurulamaz!');
    }

    gs.houses = gs.houses || {};
    const mevcutEv = gs.houses[kare.id] || 0;
    const otelEsigi = gs.kurallar.otelEsigi;
    if (mevcutEv >= otelEsigi) {
      return socket.emit('action_log', `⚠️ ${kare.name} maksimum seviyede (Otel 🏨)!`);
    }

    // Eşit inşaat kuralı: gruptaki en az evli arsadan fazlası kurulamaz.
    const grupMinEv = Math.min(...renkGrubu.map(k => gs.houses[k.id] || 0));
    if (mevcutEv > grupMinEv) {
      return socket.emit('action_log', '⚠️ Eşit inşaat kuralı: önce gruptaki diğer arsalara ev kurmalısınız!');
    }

    const bedel = kare.housePrice || 100;
    if (oyuncu.money < bedel) {
      return socket.emit('action_log', `⚠️ Yeterli para yok! ($${bedel} gerekli)`);
    }

    oyuncu.money -= bedel;
    gs.houses[kare.id] = mevcutEv + 1;
    const yeni = gs.houses[kare.id];
    log(room, yeni >= otelEsigi
      ? `🏨 OTEL İNŞAATI! ${oyuncu.name}, ${kare.name} arsasına OTEL dikti! (-$${bedel})`
      : `🏡 EV İNŞAATI! ${oyuncu.name}, ${kare.name} arsasına ${yeni}. evini dikti! (-$${bedel})`);
    odaYonetimi.diskeKaydet();
    odaYonetimi.durumuYayinla(room);
  });

  socket.on('upgrade_color_group', (data) => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    const oyuncu = gs.players.find(p => p.id === socket.id);
    const renk = data && data.color;
    if (!oyuncu || !renk) return;
    if (!oyunMotoru.tamRenkSetiVarMi(oyuncu, renk)) {
      return socket.emit('action_log', '⚠️ Bu gruptaki tüm tapulara sahip değilsiniz!');
    }
    gs.mortgaged = gs.mortgaged || {};
    gs.houses = gs.houses || {};
    const grup = boardData.filter(k => k.type === 'property' && k.color === renk);
    if (grup.some(k => gs.mortgaged[k.id])) {
      return socket.emit('action_log', '⚠️ Bu renk grubunda ipotekli arsa varken bina kurulamaz!');
    }
    if (grup.some(k => (gs.houses[k.id] || 0) >= gs.kurallar.otelEsigi)) {
      return socket.emit('action_log', '⚠️ Bu grupta otel seviyesine ulaşan arsa var!');
    }
    const toplamBedel = grup.reduce((t, k) => t + (k.housePrice || 100), 0);
    if (oyuncu.money < toplamBedel) {
      return socket.emit('action_log', `⚠️ Tüm gruba ev için $${toplamBedel} gerekli, para yetersiz!`);
    }
    oyuncu.money -= toplamBedel;
    grup.forEach(k => { gs.houses[k.id] = (gs.houses[k.id] || 0) + 1; });
    log(room, `✨ TOPLU İNŞAAT! ${oyuncu.name}, tüm renk grubuna 1'er ev kurdu! (-$${toplamBedel})`);
    odaYonetimi.diskeKaydet();
    odaYonetimi.durumuYayinla(room);
  });

  socket.on('downgrade_property', (data) => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    const oyuncu = gs.players.find(p => p.id === socket.id);
    const kare = boardData.find(k => k.id === (data && data.squareId));
    if (!oyuncu || !kare || kare.type !== 'property' || !oyuncu.properties.includes(kare.id)) return;

    gs.houses = gs.houses || {};
    const mevcutEv = gs.houses[kare.id] || 0;
    if (mevcutEv === 0) return socket.emit('action_log', '⚠️ Bu arsada satılacak bina yok!');

    const grup = boardData.filter(k => k.type === 'property' && k.color === kare.color);
    const grupMaxEv = Math.max(...grup.map(k => (gs.houses[k.id] || 0)));
    if (mevcutEv < grupMaxEv) {
      return socket.emit('action_log', '⚠️ Eşit satış kuralı: önce daha çok evi olan arsadan satmalısınız!');
    }

    const iade = Math.round((kare.housePrice || 100) * 0.5);
    oyuncu.money += iade;
    gs.houses[kare.id] = mevcutEv - 1;
    log(room, `💰 ${oyuncu.name}, ${kare.name} arsasından 1 bina satarak $${iade} aldı.`);
    odaYonetimi.diskeKaydet();
    odaYonetimi.durumuYayinla(room);
  });

  socket.on('mortgage_property', (data) => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    if (!gs.kurallar.ipotekAcik) return socket.emit('action_log', '⚠️ Bu masada ipotek kuralı kapalı.');
    const oyuncu = gs.players.find(p => p.id === socket.id);
    const kare = boardData.find(k => k.id === (data && data.squareId));
    if (!oyuncu || !kare || !oyuncu.properties.includes(kare.id)) return;

    gs.mortgaged = gs.mortgaged || {};
    if (gs.mortgaged[kare.id]) return socket.emit('action_log', '⚠️ Bu mülk zaten ipotekli!');

    gs.houses = gs.houses || {};
    if (kare.type === 'property' && kare.color) {
      const grup = boardData.filter(k => k.type === 'property' && k.color === kare.color);
      if (grup.some(k => (gs.houses[k.id] || 0) > 0)) {
        return socket.emit('action_log', '⚠️ Önce bu renk grubundaki tüm binaları satmalısınız!');
      }
    }

    const bedel = Math.round(kare.price * 0.5);
    oyuncu.money += bedel;
    gs.mortgaged[kare.id] = true;
    log(room, `🏦 ${oyuncu.name}, ${kare.name} mülkünü Bankaya İPOTEK ETTİ (+$${bedel})!`);
    odaYonetimi.diskeKaydet();
    odaYonetimi.durumuYayinla(room);
  });

  socket.on('unmortgage_property', (data) => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    const oyuncu = gs.players.find(p => p.id === socket.id);
    const kare = boardData.find(k => k.id === (data && data.squareId));
    if (!oyuncu || !kare || !oyuncu.properties.includes(kare.id)) return;

    gs.mortgaged = gs.mortgaged || {};
    if (!gs.mortgaged[kare.id]) return socket.emit('action_log', '⚠️ Bu mülk ipotekli değil!');

    const bedel = Math.round(kare.price * 0.5 * 1.1); // %10 faizle geri alınır
    if (oyuncu.money < bedel) {
      return socket.emit('action_log', `⚠️ İpoteği kaldırmak için $${bedel} gerekli!`);
    }
    oyuncu.money -= bedel;
    delete gs.mortgaged[kare.id];
    log(room, `🔓 ${oyuncu.name}, $${bedel} ödeyerek ${kare.name} İPOTEĞİNİ KALDIRDI!`);
    odaYonetimi.diskeKaydet();
    odaYonetimi.durumuYayinla(room);
  });

  socket.on('sell_property_to_bank', (data) => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    const oyuncu = gs.players.find(p => p.id === socket.id);
    const kare = boardData.find(k => k.id === (data && data.squareId));
    if (!oyuncu || !kare || !oyuncu.properties.includes(kare.id)) return;

    if (kare.type === 'property' && kare.color) {
      const grup = boardData.filter(k => k.type === 'property' && k.color === kare.color);
      if (grup.some(k => (gs.houses && gs.houses[k.id]) > 0)) {
        return socket.emit('action_log', '⚠️ Bu grupta bina varken tapu satılamaz; önce binaları satın!');
      }
    }

    const bedel = Math.round(kare.price * 0.5);
    oyuncu.money += bedel;
    oyuncu.properties = oyuncu.properties.filter(id => id !== kare.id);
    if (gs.mortgaged) delete gs.mortgaged[kare.id];
    if (gs.houses) delete gs.houses[kare.id];
    log(room, `💰 ${oyuncu.name}, ${kare.name} tapusunu $${bedel} bedelle Bankaya SATTI!`);
    odaYonetimi.diskeKaydet();
    odaYonetimi.durumuYayinla(room);
  });

  // ---------------------------------------------------------------------------
  // KODES KEFALETİ
  // ---------------------------------------------------------------------------
  socket.on('pay_jail_fine', () => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    const oyuncu = gs.players[gs.turnIndex];
    if (!oyuncu || oyuncu.id !== socket.id || !oyuncu.inJail) return;

    const bedel = gs.kurallar.kefaletBedeli;
    if (oyuncu.money < bedel) {
      return log(room, `⚠️ ${oyuncu.name}, kefalet ($${bedel}) için yeterli paraya sahip değil.`);
    }
    oyuncu.money -= bedel;
    oyuncu.inJail = false;
    oyuncu.jailTurns = 0;
    if (gs.kurallar.otoparkIkramiyesi) gs.otoparkKasasi += bedel;
    log(room, `🔓 ${oyuncu.name}, $${bedel} kefalet ödedi ve KODES'TEN ÇIKTI! Şimdi zar atabilir.`);
    io.to(room.id).emit('bank_transaction', { playerName: oyuncu.name, amount: bedel, reason: 'Kodes Kefaleti' });
    odaYonetimi.durumuYayinla(room);
  });

  // ---------------------------------------------------------------------------
  // PİYON SİMGESİ
  // ---------------------------------------------------------------------------
  socket.on('update_player_icon', (data) => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const oyuncu = room.gameState.players.find(p => p.id === socket.id);
    const yeniIkon = data && data.newIcon;
    if (!oyuncu || !yeniIkon) return;
    const eski = oyuncu.icon || '🦖';
    oyuncu.icon = String(yeniIkon).slice(0, 4);
    log(room, `🎭 ${oyuncu.name} piyon simgesini değiştirdi: ${eski} ➔ ${oyuncu.icon}`);
    odaYonetimi.diskeKaydet();
    odaYonetimi.durumuYayinla(room);
  });

  // ---------------------------------------------------------------------------
  // OYUNCU AT — Masa kurucusu veya yönetici (MEMO), bir oyuncuyu masadan atar.
  // ---------------------------------------------------------------------------
  socket.on('kick_player', (data) => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const hedefId = data && data.playerId;
    if (!hedefId) return;

    // Yetki kontrolü: sadece masa kurucusu veya admin yapabilir.
    const yetkili = socket.rol === 'admin' ||
      (socket.kullaniciAdi && socket.kullaniciAdi.toLowerCase() === (room.host || '').toLowerCase());
    if (!yetkili) {
      socket.emit('action_log', '⚠️ Oyuncu atma yetkisi sadece masa kurucusu veya yöneticiye aittir.');
      return;
    }

    // Kendini atamaz.
    if (hedefId === socket.id) {
      socket.emit('action_log', '⚠️ Kendinizi atamazsınız.');
      return;
    }

    const hedef = room.gameState.players.find(p => p.id === hedefId);
    if (!hedef) return;

    // Hedef oyuncuya bildir.
    io.to(hedefId).emit('room_killed', `👮 ${socket.kullaniciAdi || 'Yönetici'} sizi masadan attı.`);

    // Socket'i odadan çıkar.
    const hedefSocket = io.sockets.sockets.get(hedefId);
    if (hedefSocket) {
      hedefSocket.leave(room.id);
      delete hedefSocket.roomId;
      lobiSoketleri.odaBilgisiGuncelle(io, hedefId, null);
    }

    // oyuncuyuKaldir tüm temizliği yapar (tapular, teklifler, sıra düzeltme vb.)
    odaYonetimi.oyuncuyuKaldir(room, hedefId,
      `👮 ${hedef.icon || ''} ${hedef.name}, ${socket.kullaniciAdi || 'yönetici'} tarafından masadan atıldı.`);
  });

  // ---------------------------------------------------------------------------
  // İFLAS — oyun sonunu da burada yakalarız.
  // ---------------------------------------------------------------------------
  socket.on('declare_bankruptcy', () => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    const oyuncu = gs.players.find(p => p.id === socket.id);
    if (!oyuncu) return;

    // Borçluysa tapular alacaklıya geçer; değilse bankaya döner.
    const odeme = gs.pendingPayment;
    if (odeme && odeme.playerId === socket.id && odeme.recipientId && odeme.recipientId !== 'bank') {
      const alacakli = gs.players.find(p => p.id === odeme.recipientId);
      if (alacakli) {
        alacakli.properties.push(...oyuncu.properties);
        oyuncu.properties = [];
        log(room, `💥 İFLAS! ${oyuncu.name} borcunu ödeyemedi; tüm tapuları ${alacakli.name} oyuncusuna devredildi.`);
      }
    } else {
      log(room, `💥 İFLAS! ${oyuncu.name} oyundan çekildi; tapuları bankaya döndü.`);
    }

    socket.emit('bankrupt_success', 'İflas ettiniz ve oyundan çekildiniz.');
    socket.leave(room.id);
    delete socket.roomId;
    lobiSoketleri.odaBilgisiGuncelle(io, socket.id, null);

    const kurallar = gs.kurallar;
    odaYonetimi.oyuncuyuKaldir(room, socket.id, null);

    // Oyun sonu kontrolü (oyuncuyuKaldir odayı silmiş olabilir; tazele).
    const guncelOda = odaYonetimi.rooms[room.id];
    if (!guncelOda) return;
    const kalanlar = guncelOda.gameState.players;

    if (kurallar.hizliOyun && guncelOda.gameState.basladi) {
      // Kısa oyun: İLK iflasta oyun biter; en yüksek servetli kazanır.
      const kazanan = kalanlar.slice().sort((a, b) =>
        oyunMotoru.servetHesapla(b, guncelOda.gameState) - oyunMotoru.servetHesapla(a, guncelOda.gameState))[0];
      if (kazanan) oyunuBitir(guncelOda, kazanan, 'Hızlı oyun: ilk iflasta en zengin oyuncu kazanır');
      return;
    }

    if (kalanlar.length === 1 && guncelOda.gameState.basladi) {
      oyunuBitir(guncelOda, kalanlar[0], 'İflas etmeden ayakta kalan son oyuncu');
    }
  });

  // ---------------------------------------------------------------------------
  // BAĞLANTI KOPMASI — oyuncu masada "çevrimdışı" olarak bekletilir; süpürücü
  // 10 dk sonra kaldırır. Bekleyen teklif ondaysa masa kilitli kalmasın diye
  // 60 sn sonra teklif otomatik pas geçilir.
  // ---------------------------------------------------------------------------
  socket.on('disconnect', () => {
    const room = odaYonetimi.odaBul(socket);
    if (!room) return;
    const gs = room.gameState;
    const oyuncu = gs.players.find(p => p.id === socket.id);
    if (!oyuncu) return;

    oyuncu.online = false;
    oyuncu.disconnectTime = Date.now();
    log(room, `🌐 ${oyuncu.name} bağlantısı koptu (yeri 10 dakika saklanacak).`);

    if (gs.pendingOffer && gs.pendingOffer.playerId === socket.id) {
      const kareId = gs.pendingOffer.squareId;
      setTimeout(() => {
        const r = odaYonetimi.rooms[room.id];
        if (!r) return;
        const g = r.gameState;
        const p = g.players.find(x => x.name === oyuncu.name);
        // Hâlâ çevrimdışıysa ve teklif hâlâ onunsa: pas geç, sıra ilerlesin.
        if (p && p.online === false && g.pendingOffer && g.pendingOffer.squareId === kareId) {
          g.pendingOffer = null;
          log(r, `⏭️ ${oyuncu.name} bağlanamadığı için satın alma teklifi otomatik pas geçildi.`);
          sirayiIlerlet(r);
        }
      }, 60000);
    }

    odaYonetimi.diskeKaydet();
    odaYonetimi.durumuYayinla(room);
    odaYonetimi.lobiyiGuncelle();
  });
}

module.exports = { bagla };
