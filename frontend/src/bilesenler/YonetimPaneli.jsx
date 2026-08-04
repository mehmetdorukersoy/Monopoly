// =============================================================================
// YÖNETİM PANELİ — sadece role='admin' kullanıcılara görünür.
// Sekmeler: 📊 Özet | 👥 Üyeler | 🏠 Masalar | ⚙️ Kurallar (Config) | 📢 Duyuru
// =============================================================================
import { useState, useEffect, useCallback } from 'react';
import { apiIstek } from '../baglanti';
import { soundManager } from '../utils/soundManager';
import { bildir } from './Bildirimler';

const SEKMELER = [
  { id: 'ozet', ad: '📊 Özet' },
  { id: 'uyeler', ad: '👥 Üyeler' },
  { id: 'masalar', ad: '🏠 Masalar' },
  { id: 'kurallar', ad: '⚙️ Kurallar' },
  { id: 'duyuru', ad: '📢 Duyuru' }
];

const kutuStili = {
  background: '#fff', borderRadius: '16px', padding: '16px',
  border: '1px solid rgba(0,0,0,0.07)', boxShadow: '0 2px 10px rgba(0,0,0,0.05)'
};

const kucukBtn = (renk) => ({
  background: renk, color: '#fff', border: 'none', padding: '6px 12px',
  borderRadius: '8px', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer', boxShadow: 'none'
});

function sureYaz(sn) {
  const g = Math.floor(sn / 86400), s = Math.floor((sn % 86400) / 3600), d = Math.floor((sn % 3600) / 60);
  if (g > 0) return `${g} gün ${s} sa`;
  if (s > 0) return `${s} sa ${d} dk`;
  return `${d} dk`;
}

export default function YonetimPaneli({ acik, onKapat }) {
  const [sekme, setSekme] = useState('ozet');
  const [ozet, setOzet] = useState(null);
  const [uyeler, setUyeler] = useState([]);
  const [masalar, setMasalar] = useState([]);
  const [ayarlar, setAyarlar] = useState(null);
  const [duyuruMetni, setDuyuruMetni] = useState('');

  const yukle = useCallback(async (hangi) => {
    try {
      if (hangi === 'ozet') {
        const d = await apiIstek('/api/yonetim/ozet');
        if (d.success) setOzet(d.ozet);
      } else if (hangi === 'uyeler') {
        const d = await apiIstek('/api/yonetim/uyeler');
        if (d.success) setUyeler(d.uyeler);
      } else if (hangi === 'masalar') {
        const d = await apiIstek('/api/yonetim/masalar');
        if (d.success) setMasalar(d.masalar);
      } else if (hangi === 'kurallar') {
        const d = await apiIstek('/api/yonetim/ayarlar');
        if (d.success) setAyarlar(d.ayarlar);
      }
    } catch {
      bildir('Yönetim verisi alınamadı (oturum düşmüş olabilir).', 'hata');
    }
  }, []);

  useEffect(() => {
    if (acik) yukle(sekme);
  }, [acik, sekme, yukle]);

  if (!acik) return null;

  // ---- Üye işlemleri ----
  const rolDegistir = async (u) => {
    const yeniRol = u.role === 'admin' ? 'uye' : 'admin';
    const d = await apiIstek(`/api/yonetim/uyeler/${u.id}/rol`, { method: 'POST', body: JSON.stringify({ rol: yeniRol }) }).catch(() => null);
    if (d && d.success) { bildir(`${u.username} artık ${yeniRol === 'admin' ? 'Yönetici 👑' : 'Üye'}.`, 'basari'); yukle('uyeler'); }
    else bildir((d && d.message) || 'Rol değiştirilemedi.', 'hata');
  };

  const sifreSifirla = async (u) => {
    const d = await apiIstek(`/api/yonetim/uyeler/${u.id}/sifre-sifirla`, { method: 'POST' }).catch(() => null);
    if (d && d.success) bildir(`${u.username} için geçici şifre: ${d.yeniSifre} (not alın!)`, 'duyuru');
    else bildir((d && d.message) || 'Şifre sıfırlanamadı.', 'hata');
  };

  const uyeSil = async (u) => {
    if (!window.confirm(`${u.username} hesabını silmek istediğinize emin misiniz?`)) return;
    const d = await apiIstek(`/api/yonetim/uyeler/${u.id}`, { method: 'DELETE' }).catch(() => null);
    if (d && d.success) { bildir(`${u.username} silindi.`, 'basari'); yukle('uyeler'); }
    else bildir((d && d.message) || 'Silinemedi.', 'hata');
  };

  // ---- Masa işlemleri ----
  const masaIslem = async (id, islem) => {
    const yollar = {
      kilitCoz: [`/api/yonetim/masalar/${id}/kilit-coz`, 'POST', 'Kilit çözüldü.'],
      sifirla: [`/api/yonetim/masalar/${id}/sifirla`, 'POST', 'Masa sıfırlandı.'],
      sil: [`/api/yonetim/masalar/${id}`, 'DELETE', 'Masa kapatıldı.']
    };
    const [yol, metod, mesaj] = yollar[islem];
    if (islem !== 'kilitCoz' && !window.confirm('Bu işlem masadaki oyunu etkiler. Emin misiniz?')) return;
    const d = await apiIstek(yol, { method: metod }).catch(() => null);
    if (d && d.success) { bildir(mesaj, 'basari'); yukle('masalar'); }
    else bildir((d && d.message) || 'İşlem başarısız.', 'hata');
  };

  // ---- Kural (config) kaydetme ----
  const kuralKaydet = async () => {
    const d = await apiIstek('/api/yonetim/ayarlar', { method: 'PUT', body: JSON.stringify(ayarlar) }).catch(() => null);
    if (d && d.success) { setAyarlar(d.ayarlar); bildir('Sunucu ayarları kaydedildi! Yeni masalar bu kurallarla açılır.', 'basari'); }
    else bildir((d && d.message) || 'Kaydedilemedi.', 'hata');
  };

  const varsayilanKural = (anahtar, deger) => {
    setAyarlar(prev => ({
      ...prev,
      varsayilanKurallar: { ...prev.varsayilanKurallar, [anahtar]: deger }
    }));
  };

  const duyuruGonder = async (e) => {
    e.preventDefault();
    if (!duyuruMetni.trim()) return;
    const d = await apiIstek('/api/yonetim/duyuru', { method: 'POST', body: JSON.stringify({ mesaj: duyuruMetni.trim() }) }).catch(() => null);
    if (d && d.success) { bildir('Duyuru tüm oyunculara gönderildi! 📢', 'basari'); setDuyuruMetni(''); }
    else bildir((d && d.message) || 'Duyuru gönderilemedi.', 'hata');
  };

  const ozetKart = (etiket, deger, ikon, renk) => (
    <div style={{ ...kutuStili, flex: '1 1 130px', textAlign: 'center' }}>
      <div style={{ fontSize: '1.7rem' }}>{ikon}</div>
      <div style={{ fontSize: '1.6rem', fontWeight: 900, color: renk }}>{deger}</div>
      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#747d8c' }}>{etiket}</div>
    </div>
  );

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
      background: 'linear-gradient(180deg, #1e272e 0%, #2f3542 100%)',
      zIndex: 13000, display: 'flex', flexDirection: 'column', overflow: 'hidden'
    }}>
      {/* Başlık çubuğu */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
        <h2 style={{ margin: 0, color: '#fff', fontSize: '1.2rem', fontWeight: 900 }}>🛠️ Yönetim Paneli</h2>
        <button
          onClick={() => { soundManager.playClick(); onKapat(); }}
          style={{ background: '#ff4757', color: '#fff', border: 'none', padding: '8px 18px', borderRadius: '12px', fontWeight: 800, cursor: 'pointer', fontSize: '0.85rem' }}
        >
          ✕ Paneli Kapat
        </button>
      </div>

      {/* Sekmeler */}
      <div style={{ display: 'flex', gap: '6px', padding: '10px 18px', flexWrap: 'wrap' }}>
        {SEKMELER.map(s => (
          <button
            key={s.id}
            onClick={() => { soundManager.playClick(); setSekme(s.id); }}
            style={{
              background: sekme === s.id ? '#0984e3' : 'rgba(255,255,255,0.08)',
              color: '#fff', border: 'none', padding: '9px 16px', borderRadius: '12px',
              fontWeight: 800, fontSize: '0.85rem', cursor: 'pointer', boxShadow: 'none'
            }}
          >
            {s.ad}
          </button>
        ))}
      </div>

      {/* İçerik */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 18px 24px 18px' }}>
        {sekme === 'ozet' && (
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            {ozet ? (
              <>
                {ozetKart('Kayıtlı Üye', ozet.uyeSayisi, '👥', '#0984e3')}
                {ozetKart('Yönetici', ozet.yoneticiSayisi, '👑', '#e1b12c')}
                {ozetKart('Açık Masa', ozet.masaSayisi, '🏠', '#00b894')}
                {ozetKart('Çevrimiçi Oyuncu', ozet.aktifOyuncu, '🟢', '#2ed573')}
                {ozetKart('Masada Oturan', ozet.toplamOturan, '🪑', '#6c5ce7')}
                {ozetKart('Çalışma Süresi', sureYaz(ozet.calismaSuresiSn), '⏱️', '#e17055')}
                {ozetKart('Bellek', `${ozet.bellekMB} MB`, '💾', '#57606f')}
              </>
            ) : <div style={{ color: '#a4b0be' }}>Yükleniyor...</div>}
          </div>
        )}

        {sekme === 'uyeler' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {uyeler.map(u => (
              <div key={u.id} style={{ ...kutuStili, display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '1.6rem' }}>{u.icon || '🦖'}</span>
                <div style={{ flex: '1 1 150px' }}>
                  <div style={{ fontWeight: 900, color: '#2f3542' }}>
                    {u.username} {u.role === 'admin' && <span style={{ background: '#ffeaa7', color: '#d35400', padding: '1px 8px', borderRadius: '8px', fontSize: '0.7rem', marginLeft: '4px' }}>👑 YÖNETİCİ</span>}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#747d8c', fontWeight: 600 }}>
                    🎮 {u.gamesPlayed || 0} oyun · 👑 {u.wins || 0} galibiyet
                    {u.sonGiris ? ` · Son giriş: ${new Date(u.sonGiris).toLocaleDateString('tr-TR')}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button style={kucukBtn(u.role === 'admin' ? '#636e72' : '#e1b12c')} onClick={() => rolDegistir(u)}>
                    {u.role === 'admin' ? 'Yöneticiliği Al' : '👑 Yönetici Yap'}
                  </button>
                  <button style={kucukBtn('#0984e3')} onClick={() => sifreSifirla(u)}>🔑 Şifre Sıfırla</button>
                  <button style={kucukBtn('#d63031')} onClick={() => uyeSil(u)}>🗑️ Sil</button>
                </div>
              </div>
            ))}
            {uyeler.length === 0 && <div style={{ color: '#a4b0be' }}>Kayıtlı üye yok.</div>}
          </div>
        )}

        {sekme === 'masalar' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {masalar.map(m => (
              <div key={m.id} style={{ ...kutuStili }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 200px' }}>
                    <div style={{ fontWeight: 900, color: '#2f3542' }}>
                      {m.name}
                      <span style={{ fontSize: '0.7rem', background: '#e8f4fd', color: '#0984e3', padding: '1px 8px', borderRadius: '8px', marginLeft: '6px' }}>{m.mod}</span>
                      {m.kilitli && <span style={{ fontSize: '0.7rem', background: '#ffe0e0', color: '#d63031', padding: '1px 8px', borderRadius: '8px', marginLeft: '4px' }}>🔒 İşlem bekliyor</span>}
                      {m.otoparkKasasi > 0 && <span style={{ fontSize: '0.7rem', background: '#fff4d6', color: '#b7791f', padding: '1px 8px', borderRadius: '8px', marginLeft: '4px' }}>🎰 ${m.otoparkKasasi}</span>}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#747d8c', fontWeight: 600, marginTop: '3px' }}>
                      👑 {m.host} · {m.oyuncular.length}/{m.maxPlayers} oyuncu {m.basladi ? '· ▶️ Oyun başladı' : '· ⏸️ Henüz başlamadı'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button style={kucukBtn('#00b894')} onClick={() => masaIslem(m.id, 'kilitCoz')}>🔧 Kilit Çöz</button>
                    <button style={kucukBtn('#e17055')} onClick={() => masaIslem(m.id, 'sifirla')}>🔄 Sıfırla</button>
                    {m.id !== 'room_default' && (
                      <button style={kucukBtn('#d63031')} onClick={() => masaIslem(m.id, 'sil')}>🗑️ Kapat</button>
                    )}
                  </div>
                </div>
                {m.oyuncular.length > 0 && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px', borderTop: '1px dashed rgba(0,0,0,0.08)', paddingTop: '10px' }}>
                    {m.oyuncular.map((o, i) => (
                      <span key={i} style={{ background: o.online ? '#eafaf1' : '#f5f5f5', border: '1px solid rgba(0,0,0,0.06)', padding: '4px 10px', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 700, color: '#2f3542' }}>
                        {o.icon} {o.name} · ${o.money} · 📜{o.tapuSayisi} {o.online ? '🟢' : '⚪'} {o.inJail ? '🔒' : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {masalar.length === 0 && <div style={{ color: '#a4b0be' }}>Masa yok.</div>}
          </div>
        )}

        {sekme === 'kurallar' && ayarlar && (
          <div style={{ ...kutuStili, maxWidth: '560px' }}>
            <h3 style={{ margin: '0 0 4px 0', color: '#2f3542', fontSize: '1.05rem', fontWeight: 900 }}>⚙️ Sunucu Geneli Varsayılan Kurallar</h3>
            <p style={{ margin: '0 0 14px 0', fontSize: '0.78rem', color: '#747d8c', fontWeight: 600 }}>
              Bu değerler YENİ kurulan masaların varsayılanıdır; masa kurarken mod ve özel kurallar bunların üstüne yazılır.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {[
                ['baslangicParasi', '💵 Başlangıç Parası', 100, 10000, 50],
                ['gecisMaasi', '💰 Geçiş Maaşı (GO)', 0, 2000, 50],
                ['kefaletBedeli', '🔓 Kodes Kefaleti', 0, 500, 10],
                ['kodesMaxTur', '🔒 Kodeste Maks. Tur', 1, 5, 1]
              ].map(([anahtar, etiket, min, max, adim]) => (
                <label key={anahtar} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.88rem', fontWeight: 700, color: '#2f3542' }}>
                  <span>{etiket}</span>
                  <input
                    type="number" min={min} max={max} step={adim}
                    value={ayarlar.varsayilanKurallar[anahtar] ?? ''}
                    onChange={(e) => varsayilanKural(anahtar, parseInt(e.target.value, 10) || 0)}
                    style={{ width: '100px', margin: 0, padding: '7px 8px', fontSize: '0.9rem', textAlign: 'center' }}
                  />
                </label>
              ))}
              {[
                ['acikArtirma', '🔨 Açık Artırma (isteğe bağlı)'],
                ['otoparkIkramiyesi', '🎰 Otopark İkramiyesi (ev kuralı)'],
                ['tamTurBonusu', '🎯 Başlangıçta Çift Maaş (ev kuralı)'],
                ['ipotekAcik', '🏦 İpotek Sistemi']
              ].map(([anahtar, etiket]) => (
                <label key={anahtar} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.88rem', fontWeight: 700, color: '#2f3542', cursor: 'pointer' }}>
                  <span>{etiket}</span>
                  <input
                    type="checkbox"
                    checked={!!ayarlar.varsayilanKurallar[anahtar]}
                    onChange={(e) => varsayilanKural(anahtar, e.target.checked)}
                    style={{ width: '20px', height: '20px', margin: 0, cursor: 'pointer' }}
                  />
                </label>
              ))}
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.88rem', fontWeight: 700, color: '#2f3542' }}>
                <span>🏗️ Masa Kurma Yetkisi</span>
                <select
                  value={ayarlar.masaKurmaYetkisi}
                  onChange={(e) => setAyarlar(prev => ({ ...prev, masaKurmaYetkisi: e.target.value }))}
                  style={{ padding: '7px 10px', borderRadius: '10px', border: '2px solid #e9ecef', fontWeight: 700, fontSize: '0.85rem', background: '#fff', cursor: 'pointer' }}
                >
                  <option value="uyeler">Tüm Üyeler</option>
                  <option value="yonetici">Sadece Yöneticiler</option>
                </select>
              </label>
              <button
                onClick={kuralKaydet}
                style={{ background: 'linear-gradient(135deg, #00b894, #2ed573)', color: '#fff', border: 'none', padding: '13px', borderRadius: '12px', fontWeight: 900, cursor: 'pointer', fontSize: '0.95rem', marginTop: '4px' }}
              >
                💾 AYARLARI KAYDET
              </button>
            </div>
          </div>
        )}

        {sekme === 'duyuru' && (
          <form onSubmit={duyuruGonder} style={{ ...kutuStili, maxWidth: '560px' }}>
            <h3 style={{ margin: '0 0 4px 0', color: '#2f3542', fontSize: '1.05rem', fontWeight: 900 }}>📢 Tüm Oyunculara Duyuru</h3>
            <p style={{ margin: '0 0 12px 0', fontSize: '0.78rem', color: '#747d8c', fontWeight: 600 }}>
              Mesaj, o an bağlı olan HERKESİN ekranında bildirim olarak belirir.
            </p>
            <textarea
              value={duyuruMetni}
              onChange={(e) => setDuyuruMetni(e.target.value)}
              placeholder="Örn: Sunucu 5 dakika sonra yeniden başlatılacak!"
              maxLength={200}
              rows={3}
              style={{ width: '100%', padding: '12px', borderRadius: '12px', border: '2px solid #e9ecef', fontSize: '0.92rem', fontFamily: 'inherit', resize: 'vertical', outline: 'none' }}
            />
            <button
              type="submit"
              disabled={!duyuruMetni.trim()}
              style={{ background: 'linear-gradient(135deg, #6c5ce7, #a29bfe)', color: '#fff', border: 'none', padding: '13px', borderRadius: '12px', fontWeight: 900, cursor: 'pointer', fontSize: '0.95rem', marginTop: '10px', width: '100%', opacity: duyuruMetni.trim() ? 1 : 0.5 }}
            >
              📣 DUYURUYU GÖNDER
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
