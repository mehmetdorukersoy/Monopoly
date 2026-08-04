// =============================================================================
// ÜYELİK SİSTEMİ: kayıt, giriş, şifre güvenliği, roller ve istatistikler
//
// Şifreler artık DÜZ METİN olarak saklanmaz. Node'un yerleşik crypto.scrypt
// fonksiyonu ile "tuzlanarak" (salt) özetlenir. Eski kayıtlarda düz metin şifre
// varsa, kullanıcı ilk kez doğru şifreyle giriş yaptığında kayıt otomatik
// olarak güvenli biçime dönüştürülür (kimse şifresini kaybetmez).
//
// Oturum: girişte rastgele bir "token" üretilir ve bellekte tutulur. Profil
// güncelleme ve yönetim paneli istekleri bu token ile doğrulanır. Sunucu
// yeniden başlarsa token'lar silinir; kullanıcı yeniden giriş yapar.
// =============================================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const USERS_FILE = path.join(__dirname, 'users.json');

// Süresi 7 gün olan basit oturum kayıtları: token -> { username, role, bitis }
const oturumlar = new Map();
const OTURUM_SURESI_MS = 7 * 24 * 60 * 60 * 1000;

function kullanicilariOku() {
  if (!fs.existsSync(USERS_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch (e) {
    console.error('users.json okunamadı:', e.message);
    return [];
  }
}

function kullanicilariYaz(kullanicilar) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(kullanicilar, null, 2), 'utf8');
}

// ---- Şifre özetleme ----
function sifreOzetle(sifre, tuz) {
  return crypto.scryptSync(String(sifre), tuz, 64).toString('hex');
}

function sifreAlanlariUret(sifre) {
  const tuz = crypto.randomBytes(16).toString('hex');
  return { sifreTuzu: tuz, sifreOzeti: sifreOzetle(sifre, tuz) };
}

// Kullanıcının şifresini doğrular. Eski (düz metin) kayıtları ilk doğru
// girişte güvenli biçime yükseltir ve diske yazar.
function sifreDogrula(kullanici, sifre, kullanicilar) {
  if (kullanici.sifreOzeti && kullanici.sifreTuzu) {
    const ozet = sifreOzetle(sifre, kullanici.sifreTuzu);
    const a = Buffer.from(ozet, 'hex');
    const b = Buffer.from(kullanici.sifreOzeti, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  // Eski biçim: düz metin. Doğruysa kaydı modern biçime taşı.
  if (typeof kullanici.password === 'string') {
    if (kullanici.password !== String(sifre)) return false;
    Object.assign(kullanici, sifreAlanlariUret(sifre));
    delete kullanici.password;
    kullanicilariYaz(kullanicilar);
    console.log(`Şifre güvenli biçime yükseltildi: ${kullanici.username}`);
    return true;
  }
  return false;
}

// Dışarıya (tarayıcıya) gönderilecek güvenli profil: şifre alanları asla çıkmaz.
function guvenliProfil(kullanici) {
  const { password, sifreOzeti, sifreTuzu, ...profil } = kullanici;
  return profil;
}

// ---- Oturum (token) yönetimi ----
function oturumAc(kullanici) {
  const token = crypto.randomUUID();
  oturumlar.set(token, {
    username: kullanici.username,
    role: kullanici.role || 'uye',
    bitis: Date.now() + OTURUM_SURESI_MS
  });
  return token;
}

function oturumDogrula(token) {
  if (!token) return null;
  const kayit = oturumlar.get(token);
  if (!kayit) return null;
  if (Date.now() > kayit.bitis) {
    oturumlar.delete(token);
    return null;
  }
  return kayit;
}

// Express ara katmanı: Authorization: Bearer <token> ister.
// gerekliRol verilirse (örn. 'admin') rol de kontrol edilir.
function oturumGerekli(gerekliRol) {
  return (req, res, next) => {
    const baslik = req.headers.authorization || '';
    const token = baslik.startsWith('Bearer ') ? baslik.slice(7) : null;
    const oturum = oturumDogrula(token);
    if (!oturum) {
      return res.status(401).json({ success: false, message: 'Oturum geçersiz. Lütfen yeniden giriş yapın.' });
    }
    if (gerekliRol && oturum.role !== gerekliRol) {
      return res.status(403).json({ success: false, message: 'Bu işlem için yetkiniz yok.' });
    }
    req.oturum = oturum;
    next();
  };
}

// ---- Kayıt / Giriş ----
function kayitOl({ username, password, icon }) {
  const ad = (username || '').trim();
  if (!ad || !password) {
    return { hata: 'Kullanıcı adı ve şifre zorunludur!' };
  }
  if (ad.length < 3 || ad.length > 20) {
    return { hata: 'Kullanıcı adı 3-20 karakter olmalı.' };
  }
  if (String(password).length < 3) {
    return { hata: 'Şifre en az 3 karakter olmalı.' };
  }

  const kullanicilar = kullanicilariOku();
  if (kullanicilar.some(u => u.username.toLowerCase() === ad.toLowerCase())) {
    return { hata: 'Bu kullanıcı adı zaten kullanılıyor!' };
  }

  const yeni = {
    id: 'u_' + Date.now(),
    username: ad,
    ...sifreAlanlariUret(password),
    icon: icon || '🦖',
    role: 'uye',
    wins: 0,
    gamesPlayed: 0,
    createdAt: new Date().toISOString()
  };
  kullanicilar.push(yeni);
  kullanicilariYaz(kullanicilar);
  return { kullanici: yeni, token: oturumAc(yeni) };
}

function girisYap({ username, password }) {
  const ad = (username || '').trim();
  if (!ad || !password) return { hata: 'Kullanıcı adı ve şifre zorunludur!' };

  const kullanicilar = kullanicilariOku();
  const bulunan = kullanicilar.find(u => u.username.toLowerCase() === ad.toLowerCase());
  if (!bulunan || !sifreDogrula(bulunan, password, kullanicilar)) {
    return { hata: 'Kullanıcı adı veya şifre hatalı!' };
  }
  bulunan.sonGiris = new Date().toISOString();
  kullanicilariYaz(kullanicilar);
  return { kullanici: bulunan, token: oturumAc(bulunan) };
}

// ---- Profil işlemleri (üye paneli) ----
function profilGuncelle(username, { icon }) {
  const kullanicilar = kullanicilariOku();
  const k = kullanicilar.find(u => u.username === username);
  if (!k) return { hata: 'Kullanıcı bulunamadı.' };
  if (icon) k.icon = icon;
  kullanicilariYaz(kullanicilar);
  return { kullanici: k };
}

function sifreDegistir(username, eskiSifre, yeniSifre) {
  if (!yeniSifre || String(yeniSifre).length < 3) {
    return { hata: 'Yeni şifre en az 3 karakter olmalı.' };
  }
  const kullanicilar = kullanicilariOku();
  const k = kullanicilar.find(u => u.username === username);
  if (!k) return { hata: 'Kullanıcı bulunamadı.' };
  if (!sifreDogrula(k, eskiSifre, kullanicilar)) {
    return { hata: 'Mevcut şifreniz hatalı!' };
  }
  Object.assign(k, sifreAlanlariUret(yeniSifre));
  kullanicilariYaz(kullanicilar);
  return { kullanici: k };
}

// ---- Oyun istatistikleri ----
// Oyun bittiğinde çağrılır: katılan kayıtlı üyelerin oyun sayısı, kazananın
// galibiyeti artar. (Misafir oyuncular users.json'da olmadığı için atlanır.)
function istatistikIsle(katilanAdlar, kazananAd) {
  if (!katilanAdlar || katilanAdlar.length === 0) return;
  const kullanicilar = kullanicilariOku();
  let degisti = false;
  kullanicilar.forEach(u => {
    if (katilanAdlar.some(ad => ad.toLowerCase() === u.username.toLowerCase())) {
      u.gamesPlayed = (u.gamesPlayed || 0) + 1;
      if (kazananAd && kazananAd.toLowerCase() === u.username.toLowerCase()) {
        u.wins = (u.wins || 0) + 1;
      }
      degisti = true;
    }
  });
  if (degisti) kullanicilariYaz(kullanicilar);
}

// ---- Yönetici işlemleri ----
function rolDegistir(id, rol) {
  const kullanicilar = kullanicilariOku();
  const k = kullanicilar.find(u => u.id === id);
  if (!k) return { hata: 'Kullanıcı bulunamadı.' };
  k.role = rol === 'admin' ? 'admin' : 'uye';
  kullanicilariYaz(kullanicilar);
  return { kullanici: k };
}

function sifreSifirla(id) {
  const kullanicilar = kullanicilariOku();
  const k = kullanicilar.find(u => u.id === id);
  if (!k) return { hata: 'Kullanıcı bulunamadı.' };
  // Kolay okunan geçici şifre üret (örn. "zar-4821")
  const yeniSifre = 'zar-' + Math.floor(1000 + Math.random() * 9000);
  Object.assign(k, sifreAlanlariUret(yeniSifre));
  kullanicilariYaz(kullanicilar);
  return { kullanici: k, yeniSifre };
}

function kullaniciSil(id) {
  const kullanicilar = kullanicilariOku();
  const kalan = kullanicilar.filter(u => u.id !== id);
  if (kalan.length === kullanicilar.length) return { hata: 'Kullanıcı bulunamadı.' };
  kullanicilariYaz(kalan);
  return { silindi: true };
}

// Sunucu ilk açıldığında hiç yönetici yoksa aile hesaplarını yönetici yap.
// (Mehmet buradaki listeyi değiştirebilir.)
function ilkYoneticileriAta() {
  const OTOMATIK_YONETICILER = ['MEMO', 'burhanersoy'];
  const kullanicilar = kullanicilariOku();
  if (kullanicilar.length === 0) return;
  if (kullanicilar.some(u => u.role === 'admin')) return;

  let atandi = false;
  kullanicilar.forEach(u => {
    if (OTOMATIK_YONETICILER.some(ad => ad.toLowerCase() === u.username.toLowerCase())) {
      u.role = 'admin';
      atandi = true;
      console.log(`Yönetici olarak atandı: ${u.username}`);
    }
  });
  if (atandi) kullanicilariYaz(kullanicilar);
}

module.exports = {
  kullanicilariOku,
  guvenliProfil,
  oturumGerekli,
  oturumDogrula,
  kayitOl,
  girisYap,
  profilGuncelle,
  sifreDegistir,
  istatistikIsle,
  rolDegistir,
  sifreSifirla,
  kullaniciSil,
  ilkYoneticileriAta
};
