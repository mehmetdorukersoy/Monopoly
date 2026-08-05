// =============================================================================
// OYUN KURALLARI VE MODLAR (Config Sistemi)
//
// Buradaki değerler oyunun "ayarlanabilir" kurallarıdır. Masa kurulurken bir
// mod seçilir; mod, varsayılan kuralların üstüne kendi değişikliklerini yazar.
// Yönetim panelinden de sunucu geneli varsayılanlar değiştirilebilir
// (ayarlar.json dosyasına kaydedilir).
//
// Modların kaynağı (internet araştırması):
//  - Resmî kurallar: https://en.wikibooks.org/wiki/Monopoly/Official_Rules
//  - Kısa oyun (resmî varyant) ve ev kuralları:
//    https://en.wikibooks.org/wiki/Monopoly/House_Rules
//  - Varyant listesi: https://www.ultraboardgames.com/monopoly/variants.php
// =============================================================================
const fs = require('fs');
const path = require('path');

const AYARLAR_DOSYASI = path.join(__dirname, 'ayarlar.json');

// Her masada geçerli olan temel kurallar ve varsayılan değerleri.
const VARSAYILAN_KURALLAR = {
  baslangicParasi: 1500,   // Oyuna başlarken verilen para
  gecisMaasi: 200,         // Başlangıç'tan (GO) geçince alınan maaş
  tamTurBonusu: false,     // Ev kuralı: Başlangıç'ın TAM ÜSTÜNDE durursan maaş 2 katı ($400)
  kefaletBedeli: 50,       // Kodesten çıkma bedeli
  kodesMaxTur: 3,          // Kodeste en fazla kaç tur beklenir
  otoparkIkramiyesi: false,// Ev kuralı: vergiler/cezalar ortada birikir, Otopark'a gelen alır
  acikArtirma: false,      // Varsayılan: açık artırma kapalı
  ipotekAcik: true,        // İpotek sistemi açık mı
  hizliOyun: false,        // Resmî "Kısa Oyun": 2'şer tapu dağıtılır, otel için 3 ev
                           // yeter, İLK iflasta oyun biter (en zengin kazanır)
  tamSetModu: false,       // Oyun başında herkese tam renk seti (tekel) dağıtma modu
  tamSetSayisi: 1,         // Dağıtılacak tam set sayısı (1, 2 veya 3)
  otelEsigi: 5,            // Kaçıncı bina seviyesi OTEL sayılır (kısa oyunda 4)
  maxOyuncu: 4
};

// Masa kurarken seçilebilen hazır modlar.
const MODLAR = {
  klasik: {
    ad: 'Klasik Monopoly',
    aciklama: 'Bildiğin Monopoly: resmî kurallar, açık artırma kapalı.',
    ikon: '🎩',
    kurallar: { acikArtirma: false }
  },
  tamset: {
    ad: 'Tam Set Başlangıç Modu',
    aciklama: 'Her oyuncu oyun başında rastgele 1, 2 veya 3 tam renk seti (tekel) alarak başlar ve kıyasıya rekabet hızla başlar!',
    ikon: '🏰',
    kurallar: { tamSetModu: true, tamSetSayisi: 1, acikArtirma: false }
  },
  tamset2: {
    ad: 'Double Full‑Set Başlangıç Modu',
    aciklama: 'Her oyuncuya rastgele 2 tam renk seti (tekel) dağıtılır, ardından klasik kurallar ile devam eder.',
    ikon: '🂠',
    kurallar: { tamSetModu: true, tamSetSayisi: 2, acikArtirma: false }
  },
  hizli: {
    ad: 'Hızlı Oyun (Kısa Mod)',
    aciklama: 'Resmî kısa oyun: herkese 2 tapu dağıtılır, otel için 3 ev yeter, ilk iflasta en zengin kazanır. ~30-45 dk.',
    ikon: '⚡',
    kurallar: { hizliOyun: true, otelEsigi: 4, acikArtirma: false }
  },
  otopark: {
    ad: 'Otopark İkramiyeli',
    aciklama: 'Sevilen ev kuralı: vergiler ve cezalar ortada birikir; Ücretsiz Otopark\'a gelen hepsini kapar! Başlangıçta durana da çift maaş.',
    ikon: '💰',
    kurallar: { otoparkIkramiyesi: true, tamTurBonusu: true, acikArtirma: false }
  },
  zengin: {
    ad: 'Milyonerler Kulübü (Zengin Modu)',
    aciklama: 'Yüksek bakiye ve çifte ödüller! $2500 başlangıç parası, $300 geçiş maaşı, Otopark İkramiyesi ve Başlangıçta tam tur çift maaş bonusu açık!',
    ikon: '👑',
    kurallar: { baslangicParasi: 2500, gecisMaasi: 300, otoparkIkramiyesi: true, tamTurBonusu: true, acikArtirma: false }
  }
};

// ---- Sunucu geneli ayarlar (yönetim panelinden değişir, dosyada saklanır) ----
// masaKurmaYetkisi: 'uyeler'  -> kayıtlı her üye masa kurabilir
//                   'yonetici'-> sadece yöneticiler masa kurabilir
const VARSAYILAN_SUNUCU_AYARLARI = {
  masaKurmaYetkisi: 'uyeler',
  varsayilanKurallar: { ...VARSAYILAN_KURALLAR }
};

let sunucuAyarlari = null;

function ayarlariOku() {
  if (sunucuAyarlari) return sunucuAyarlari;
  try {
    if (fs.existsSync(AYARLAR_DOSYASI)) {
      const kayitli = JSON.parse(fs.readFileSync(AYARLAR_DOSYASI, 'utf8'));
      sunucuAyarlari = {
        ...VARSAYILAN_SUNUCU_AYARLARI,
        ...kayitli,
        varsayilanKurallar: { ...VARSAYILAN_KURALLAR, ...(kayitli.varsayilanKurallar || {}) }
      };
      return sunucuAyarlari;
    }
  } catch (e) {
    console.error('ayarlar.json okunamadı, varsayılanlar kullanılıyor:', e.message);
  }
  sunucuAyarlari = JSON.parse(JSON.stringify(VARSAYILAN_SUNUCU_AYARLARI));
  return sunucuAyarlari;
}

function ayarlariKaydet(yeniAyarlar) {
  const eski = ayarlariOku();
  sunucuAyarlari = {
    ...eski,
    ...yeniAyarlar,
    varsayilanKurallar: {
      ...eski.varsayilanKurallar,
      ...(yeniAyarlar.varsayilanKurallar || {})
    }
  };
  fs.writeFileSync(AYARLAR_DOSYASI, JSON.stringify(sunucuAyarlari, null, 2), 'utf8');
  return sunucuAyarlari;
}

// Sayısal bir kural değerini güvenli aralığa sıkıştırır. Yönetim panelinden
// yanlışlıkla "0" veya "999999" girilse bile oyun oynanabilir kalır.
function sinirla(deger, min, max, varsayilan) {
  const n = parseInt(deger, 10);
  if (Number.isNaN(n)) return varsayilan;
  return Math.min(max, Math.max(min, n));
}

// Masa kurulurken gelen mod + özel kural isteğini, geçerli ve güvenli tek bir
// kural nesnesine dönüştürür. Oyun boyunca masanın gameState.kurallar'ı budur.
function kurallariOlustur(modAdi, ozelKurallar) {
  const taban = ayarlariOku().varsayilanKurallar;
  const mod = MODLAR[modAdi] ? modAdi : 'klasik';
  const birlesik = { ...taban, ...MODLAR[mod].kurallar, ...(ozelKurallar || {}) };

  return {
    mod,
    modAdi: MODLAR[mod].ad,
    baslangicParasi: sinirla(birlesik.baslangicParasi, 100, 10000, taban.baslangicParasi),
    gecisMaasi: sinirla(birlesik.gecisMaasi, 0, 2000, taban.gecisMaasi),
    tamTurBonusu: !!birlesik.tamTurBonusu,
    kefaletBedeli: sinirla(birlesik.kefaletBedeli, 0, 500, taban.kefaletBedeli),
    kodesMaxTur: sinirla(birlesik.kodesMaxTur, 1, 5, taban.kodesMaxTur),
    otoparkIkramiyesi: !!birlesik.otoparkIkramiyesi,
    acikArtirma: !!birlesik.acikArtirma,
    ipotekAcik: !!birlesik.ipotekAcik,
    hizliOyun: !!birlesik.hizliOyun,
    tamSetModu: !!birlesik.tamSetModu,
    tamSetSayisi: sinirla(birlesik.tamSetSayisi, 1, 3, 1),
    otelEsigi: birlesik.hizliOyun ? 4 : 5,
    maxOyuncu: sinirla(birlesik.maxOyuncu, 2, 6, taban.maxOyuncu)
  };
}

module.exports = {
  VARSAYILAN_KURALLAR,
  MODLAR,
  ayarlariOku,
  ayarlariKaydet,
  kurallariOlustur
};
