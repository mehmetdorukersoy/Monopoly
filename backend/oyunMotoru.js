// =============================================================================
// OYUN MOTORU: kuralların "hesap" tarafı
//
// Bu dosyada soket/ağ kodu YOKTUR; sadece saf oyun hesapları vardır:
// kira hesabı, kart desteleri, oyun durumu üretimi, servet hesabı...
// Böylece bu fonksiyonlar tek başına test edilebilir ve arayüz/soket kodundan
// bağımsız kalır.
// =============================================================================
const { boardData } = require('./boardData');

// Yeni (boş) bir oyun durumu üretir. kurallar: kurallar.js'in ürettiği nesne.
function yeniOyunDurumu(kurallar) {
  return {
    players: [],
    turnIndex: 0,
    pendingOffer: null,
    pendingPayment: null,
    auction: null,
    houses: {},        // { kareId: binaSeviyesi } (otelEsigi ve üstü = OTEL)
    mortgaged: {},     // { kareId: true } ipotekli kareler
    lastDice: { dice1: 0, dice2: 0, total: 0 },
    kurallar,          // Bu masada geçerli kurallar (kurallariOlustur çıktısı)
    otoparkKasasi: 0,  // Otopark İkramiyesi modunda ortada biriken para
    basladi: false,    // İlk zar atıldığında true olur
    katilanlar: []     // Oyuna katılmış üye adları (istatistik için)
  };
}

function tamRenkSetiVarMi(oyuncu, renk) {
  if (!oyuncu || !oyuncu.properties || !renk) return false;
  const renkKareleri = boardData.filter(k => k.type === 'property' && k.color === renk);
  if (renkKareleri.length === 0) return false;
  return renkKareleri.every(k => oyuncu.properties.includes(k.id));
}

// Tapusu el değiştirmiş/valid olmayan evleri temizler (eski kayıtlardan
// bozuk veri gelirse oyunu kurtarır).
function gecersizEvleriTemizle(gameState) {
  if (!gameState || !gameState.houses) return;
  Object.keys(gameState.houses).forEach(idStr => {
    const id = parseInt(idStr, 10);
    const kare = boardData.find(k => k.id === id);
    if (!kare || kare.type !== 'property' || !kare.color) {
      delete gameState.houses[idStr];
      return;
    }
    const sahip = gameState.players.find(p => p.properties && p.properties.includes(id));
    if (!sahip || !tamRenkSetiVarMi(sahip, kare.color)) {
      delete gameState.houses[idStr];
    }
  });
}

// =============================================================================
// KİRA HESABI — oyunun kalbi. TEK bir yerden hesaplanır.
// (Eskiden iki ayrı yerde farklı hesaplanıyordu ve kart ile taşınmada
//  rent[houseCount + 1] yazılmıştı; otelde dizi dışına taşıp NaN kira
//  çıkarıyordu. Bu fonksiyon o hatayı kökten çözer.)
// =============================================================================
function kiraHesapla(kare, sahip, gameState, zarToplami) {
  if (!kare || !sahip) return 0;

  if (kare.type === 'station') {
    const istasyonSayisi = sahip.properties.filter(id => {
      const k = boardData.find(b => b.id === id);
      return k && k.type === 'station';
    }).length;
    // 1 istasyon: $25, 2: $50, 3: $100, 4: $200
    return 25 * Math.pow(2, Math.max(0, istasyonSayisi - 1));
  }

  if (kare.type === 'utility') {
    const tesisSayisi = sahip.properties.filter(id => {
      const k = boardData.find(b => b.id === id);
      return k && k.type === 'utility';
    }).length;
    const zar = zarToplami || (gameState.lastDice && gameState.lastDice.total) || 7;
    return zar * (tesisSayisi === 2 ? 10 : 4);
  }

  if (kare.type === 'property') {
    const tamSet = tamRenkSetiVarMi(sahip, kare.color);
    const evSayisi = (tamSet && gameState.houses && gameState.houses[kare.id]) || 0;
    const otelEsigi = (gameState.kurallar && gameState.kurallar.otelEsigi) || 5;

    if (Array.isArray(kare.rent) && kare.rent.length >= 6) {
      if (evSayisi <= 0) return tamSet ? kare.rent[0] * 2 : kare.rent[0];
      if (evSayisi >= otelEsigi) return kare.rent[5];          // OTEL kirası
      return kare.rent[Math.min(evSayisi, 4)];                 // 1-4 ev kirası
    }
    // rent dizisi olmayan kare için kaba tahmin (normalde hepsinde var)
    const taban = Math.round((kare.price || 100) * 0.1);
    return tamSet ? taban * 2 : taban;
  }

  return 0;
}

// Bir oyuncunun toplam serveti: nakit + tapu bedelleri + bina bedelleri.
// (Hızlı oyunda ilk iflasta kazananı belirlemek için kullanılır.)
function servetHesapla(oyuncu, gameState) {
  if (!oyuncu) return 0;
  let toplam = oyuncu.money || 0;
  (oyuncu.properties || []).forEach(id => {
    const kare = boardData.find(k => k.id === id);
    if (!kare) return;
    const ipotekli = gameState.mortgaged && gameState.mortgaged[id];
    toplam += ipotekli ? Math.round(kare.price * 0.5) : (kare.price || 0);
    const ev = (gameState.houses && gameState.houses[id]) || 0;
    toplam += ev * (kare.housePrice || 100);
  });
  return toplam;
}

// Hızlı oyun modu: masaya oturan oyuncuya bankadan rastgele 2 sahipsiz tapu
// dağıtılır (resmî Kısa Oyun kuralı). Oyun başladıktan sonra dağıtılmaz.
function hizliOyunTapulariDagit(gameState, oyuncu) {
  if (!gameState.kurallar || !gameState.kurallar.hizliOyun || gameState.basladi) return [];
  const sahipliIdler = new Set(gameState.players.flatMap(p => p.properties || []));
  const sahipsizler = boardData.filter(k =>
    ['property', 'station', 'utility'].includes(k.type) && !sahipliIdler.has(k.id)
  );
  const verilenler = [];
  for (let i = 0; i < 2 && sahipsizler.length > 0; i++) {
    const secim = sahipsizler.splice(Math.floor(Math.random() * sahipsizler.length), 1)[0];
    oyuncu.properties.push(secim.id);
    verilenler.push(secim);
  }
  return verilenler;
}

// Tam Set Başlangıç Modu: masaya oturan oyuncuya bankadan rastgele N (1, 2 veya 3) tam renk seti verilir.
function tamSetTapulariDagit(gameState, oyuncu) {
  if (!gameState.kurallar || !gameState.kurallar.tamSetModu || gameState.basladi) return [];
  const hedefSetSayisi = Math.min(3, Math.max(1, gameState.kurallar.tamSetSayisi || 1));
  const sahipliIdler = new Set(gameState.players.flatMap(p => p.properties || []));

  // Renk gruplarını bul (sadece property tipi ve color değeri olanlar)
  const tumRenkler = [...new Set(boardData.filter(k => k.type === 'property' && k.color).map(k => k.color))];

  // Tamamen sahipsiz olan renk gruplarını filtrele
  const musaitRenkler = tumRenkler.filter(renk => {
    const renkKareleri = boardData.filter(k => k.type === 'property' && k.color === renk);
    return renkKareleri.every(k => !sahipliIdler.has(k.id));
  });

  const verilenSetler = [];
  for (let i = 0; i < hedefSetSayisi && musaitRenkler.length > 0; i++) {
    const secilenIndex = Math.floor(Math.random() * musaitRenkler.length);
    const secilenRenk = musaitRenkler.splice(secilenIndex, 1)[0];
    const kareler = boardData.filter(k => k.type === 'property' && k.color === secilenRenk);

    kareler.forEach(kare => {
      if (!oyuncu.properties.includes(kare.id)) {
        oyuncu.properties.push(kare.id);
        sahipliIdler.add(kare.id);
      }
    });

    verilenSetler.push({ color: secilenRenk, kareler });
  }

  return verilenSetler;
}

// =============================================================================
// ŞANS ve KAMU FONU desteleri. Kart nesnesi:
//  { title, desc, icon, amountText, para: +/-sayı | null, hedef: kareId | null,
//    kodese: bool, geriAdim: sayı, herkesten: sayı }
// "action" fonksiyonu yerine veri kullanılır; uygulaması oyunSoketleri'nde
// tek bir yerde yapılır (böylece animasyon/ödeme akışı tutarlı kalır).
// =============================================================================
const SANS_DESTESI = [
  { title: '🚀 Başlangıç Noktasına İlerle!', desc: "Doğrudan Başlangıç'a git ve maaşını al.", icon: '🚀', amountText: '+ MAAŞ AL', hedef: 0 },
  { title: "🚂 Haydarpaşa İstasyonu'na İlerle!", desc: "Haydarpaşa Tren İstasyonu'na (5. kare) git.", icon: '🚂', amountText: 'İSTASYONA İLERLE', hedef: 5 },
  { title: '💸 Hız Sınırını Aştın!', desc: 'Trafik cezası olarak $50 öde.', icon: '💸', amountText: '- $50 CEZA ÖDE', para: -50 },
  { title: '💰 Banka Temettü Ödedi!', desc: 'Bankadan $150 ikramiye kazandın.', icon: '💰', amountText: '+ $150 İKRAMİYE AL', para: 150 },
  { title: '📈 Borsa Yatırımın Kar Etti!', desc: 'Bankadan yıllık yatırım geliri olarak $50 aldın.', icon: '📈', amountText: '+ $50 KAR PAYI AL', para: 50 },
  { title: "🏡 Nişantaşı'na İlerle!", desc: "Doğruca Nişantaşı'na (26. kare) git.", icon: '🏡', amountText: "NİŞANTAŞI'NA GİT", hedef: 26 },
  { title: "🏡 Caddebostan'a İlerle!", desc: "Doğruca Caddebostan'a (24. kare) git.", icon: '🏡', amountText: "CADDEBOSTAN'A GİT", hedef: 24 },
  { title: "🏡 Bebek'e İlerle!", desc: "Doğruca Bebek'e (34. kare) git.", icon: '🏡', amountText: "BEBEK'E GİT", hedef: 34 },
  { title: "🏡 Yeniköy'e İlerle!", desc: "Doğruca Yeniköy'e (39. kare) git.", icon: '🏡', amountText: "YENİKÖY'E GİT", hedef: 39 },
  { title: "👮 Doğruca Kodes'e Git!", desc: 'Başlangıç noktasından geçme, maaş alma.', icon: '👮', amountText: 'DOĞRUCA KODESE GİT', kodese: true },
  { title: '🔙 3 Kare Geri Git!', desc: 'Geriye doğru 3 adım at.', icon: '🔙', amountText: '3 KARE GERİ GİT', geriAdim: 3 },
  { title: '👑 Gayrimenkul Yatırımı Kazandı!', desc: 'Bankadan $100 ikramiye al.', icon: '👑', amountText: '+ $100 KAZANÇ AL', para: 100 },
  { title: '💼 Şirket Kar Payı Dağıttı!', desc: 'Yıllık hissedar primi olarak $50 aldın.', icon: '💼', amountText: '+ $50 KAR PAYI AL', para: 50 }
];

const KAMU_FONU_DESTESI = [
  { title: '🏥 Hastane Masrafları!', desc: 'Bankaya $100 sağlık masrafı öde.', icon: '🏥', amountText: '- $100 MASRAF ÖDE', para: -100 },
  { title: '🎉 Doğum Günün Kutlu Olsun!', desc: 'Diğer her bir oyuncudan $20 hediye al!', icon: '🎉', amountText: 'HERKESTEN $20 AL', herkesten: 20 },
  { title: '💎 Vergi İadesi Aldın!', desc: 'Bankadan $200 iade aldın.', icon: '💎', amountText: '+ $200 VERGİ İADESİ AL', para: 200 },
  { title: '👴 Hayat Sigortası Primin Doldu!', desc: 'Bankadan $100 al.', icon: '👴', amountText: '+ $100 SİGORTA PAYI AL', para: 100 },
  { title: '🏫 Okul Harcı Ödemesi!', desc: 'Bankaya $50 eğitim masrafı öde.', icon: '🏫', amountText: '- $50 HARÇ ÖDE', para: -50 },
  { title: '💵 Güzellik Yarışmasında 2. Oldun!', desc: 'Bankadan $20 ödül al.', icon: '💵', amountText: '+ $20 ÖDÜL AL', para: 20 },
  { title: '💼 Hissedarlar Kurulu Toplandı!', desc: 'Bankadan yıllık yatırım geliri olarak $50 aldın.', icon: '💼', amountText: '+ $50 KAR PAYI AL', para: 50 },
  { title: "🏡 Caddebostan'a İlerle!", desc: "Doğruca Caddebostan'a (24. kare) git.", icon: '🏡', amountText: "CADDEBOSTAN'A GİT", hedef: 24 },
  { title: "🏡 Bebek'e İlerle!", desc: "Doğruca Bebek'e (34. kare) git.", icon: '🏡', amountText: "BEBEK'E GİT", hedef: 34 },
  { title: '🚀 Başlangıç Noktasına İlerle!', desc: "Doğrudan Başlangıç'a git ve maaşını al.", icon: '🚀', amountText: '+ MAAŞ AL', hedef: 0 },
  { title: '🔙 3 Kare Geri Git!', desc: 'Geriye doğru 3 adım at.', icon: '🔙', amountText: '3 KARE GERİ GİT', geriAdim: 3 },
  { title: "👮 Doğruca Kodes'e Git!", desc: 'Hemen hapishaneye taşın.', icon: '👮', amountText: 'DOĞRUCA KODESE GİT', kodese: true }
];

function kartCek(tur) {
  const deste = tur === 'chance' ? SANS_DESTESI : KAMU_FONU_DESTESI;
  return deste[Math.floor(Math.random() * deste.length)];
}

module.exports = {
  boardData,
  yeniOyunDurumu,
  tamRenkSetiVarMi,
  gecersizEvleriTemizle,
  kiraHesapla,
  servetHesapla,
  hizliOyunTapulariDagit,
  tamSetTapulariDagit,
  kartCek
};
