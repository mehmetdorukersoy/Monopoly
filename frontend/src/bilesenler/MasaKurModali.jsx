// =============================================================================
// MASA KURMA MODALI — masa adı + OYUN MODU seçimi + özel kural ayarları.
// Modlar sunucudan gelir (/api/modlar); yenisi eklenirse burada otomatik görünür.
// =============================================================================
import { useState, useEffect } from 'react';
import { API_BASE, tokenAl } from '../baglanti';
import { soundManager } from '../utils/soundManager';
import { bildir } from './Bildirimler';

export default function MasaKurModali({ acik, onKapat, onKuruldu, kurucuAdi }) {
  const [modlar, setModlar] = useState(null);
  const [masaAdi, setMasaAdi] = useState('');
  const [seciliMod, setSeciliMod] = useState('klasik');
  const [maxOyuncu, setMaxOyuncu] = useState(4);
  const [ozelAcik, setOzelAcik] = useState(false);
  const [ozelKurallar, setOzelKurallar] = useState({});
  const [gonderiliyor, setGonderiliyor] = useState(false);

  useEffect(() => {
    if (!acik) return;
    fetch(`${API_BASE}/api/modlar`)
      .then(r => r.json())
      .then(d => { if (d.success) setModlar(d); })
      .catch(() => {});
  }, [acik]);

  if (!acik) return null;

  const varsayilan = modlar?.varsayilanKurallar || {};

  const sayiAyar = (anahtar, etiket, min, max, adim = 50) => (
    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '0.86rem', fontWeight: 700, color: '#2f3542' }}>
      <span>{etiket}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={adim}
        value={ozelKurallar[anahtar] ?? varsayilan[anahtar] ?? ''}
        onChange={(e) => setOzelKurallar(prev => ({ ...prev, [anahtar]: e.target.value }))}
        style={{ width: '90px', margin: 0, padding: '6px 8px', fontSize: '0.9rem', textAlign: 'center' }}
      />
    </label>
  );

  const anahtarAyar = (anahtar, etiket, aciklama) => {
    const deger = ozelKurallar[anahtar] ?? varsayilan[anahtar] ?? false;
    return (
      <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '0.86rem', fontWeight: 700, color: '#2f3542', cursor: 'pointer' }} title={aciklama}>
        <span>{etiket}</span>
        <input
          type="checkbox"
          checked={!!deger}
          onChange={(e) => setOzelKurallar(prev => ({ ...prev, [anahtar]: e.target.checked }))}
          style={{ width: '20px', height: '20px', margin: 0, cursor: 'pointer' }}
        />
      </label>
    );
  };

  const kur = async (e) => {
    e.preventDefault();
    const gonderilecekAd = masaAdi.trim() || `${kurucuAdi || 'MEMO'}'nun Masası`;
    setGonderiliyor(true);
    try {
      const res = await fetch(`${API_BASE}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: gonderilecekAd,
          host: kurucuAdi,
          maxPlayers: maxOyuncu,
          mod: seciliMod,
          ozelKurallar: ozelAcik ? ozelKurallar : {},
          token: tokenAl()
        })
      });
      const data = await res.json();
      if (data.success) {
        soundManager.playCardDraw();
        onKuruldu(data.room);
        setMasaAdi('');
        setOzelKurallar({});
      } else {
        bildir(data.message || 'Masa oluşturulamadı!', 'hata');
      }
    } catch {
      bildir('Sunucuya ulaşılamadı.', 'hata');
    } finally {
      setGonderiliyor(false);
    }
  };

  return (
    <div
      onClick={onKapat}
      style={{
        position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
        background: 'rgba(15, 23, 42, 0.72)', WebkitBackdropFilter: 'blur(10px)', backdropFilter: 'blur(10px)',
        zIndex: 12000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
      }}
    >
      <form
        onSubmit={kur}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#fff', borderRadius: '22px', padding: '22px',
          width: '100%', maxWidth: '520px', maxHeight: '88vh', overflowY: 'auto',
          boxShadow: '0 25px 60px rgba(0,0,0,0.4)', border: '2px solid rgba(9,132,227,0.25)',
          display: 'flex', flexDirection: 'column', gap: '14px', textAlign: 'left'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, color: '#2f3542', fontSize: '1.3rem', fontWeight: 900 }}>➕ Yeni Masa Kur</h3>
          <button type="button" onClick={onKapat} style={{ background: '#f1f2f6', color: '#2f3542', border: 'none', width: '34px', height: '34px', borderRadius: '50%', fontWeight: 900, cursor: 'pointer', padding: 0 }}>✕</button>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.86rem', fontWeight: 700, color: '#485460', marginBottom: '6px' }}>Masa Adı:</label>
          <input
            type="text"
            placeholder="Örn: Aile Masası, Babamla Oyun..."
            value={masaAdi}
            onChange={(e) => setMasaAdi(e.target.value)}
            className="login-input"
            style={{ margin: 0, width: '100%', fontSize: '0.95rem', padding: '10px 14px', textAlign: 'left' }}
            maxLength={30}
            autoFocus
          />
        </div>

        {/* OYUN MODU SEÇİMİ */}
        <div>
          <label style={{ display: 'block', fontSize: '0.86rem', fontWeight: 700, color: '#485460', marginBottom: '8px' }}>Oyun Modu:</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {modlar?.modlar ? Object.entries(modlar.modlar).map(([anahtar, mod]) => {
              let aciklamaMetni = mod.aciklama;
              if (anahtar === 'klasik') {
                const acikArtirmaAktif = ozelAcik && ozelKurallar.acikArtirma !== undefined
                  ? !!ozelKurallar.acikArtirma
                  : !!mod.kurallar?.acikArtirma;
                aciklamaMetni = `Bildiğin Monopoly: resmî kurallar, açık artırma ${acikArtirmaAktif ? 'açık' : 'kapalı'}.`;
              }
              return (
                <button
                  key={anahtar}
                  type="button"
                  onClick={() => { soundManager.playClick(); setSeciliMod(anahtar); }}
                  style={{
                    textAlign: 'left',
                    background: seciliMod === anahtar ? 'rgba(9, 132, 227, 0.1)' : '#f8f9fa',
                    border: seciliMod === anahtar ? '2px solid #0984e3' : '2px solid #e9ecef',
                    borderRadius: '14px',
                    padding: '10px 14px',
                    cursor: 'pointer',
                    color: '#2f3542',
                    boxShadow: 'none',
                    display: 'flex',
                    gap: '10px',
                    alignItems: 'flex-start',
                    fontSize: '0.9rem'
                  }}
                >
                  <span style={{ fontSize: '1.5rem', lineHeight: 1 }}>{mod.ikon}</span>
                  <span style={{ flex: 1 }}>
                    <strong style={{ display: 'block', fontSize: '0.95rem' }}>{mod.ad}</strong>
                    <span style={{ fontSize: '0.78rem', color: '#57606f', fontWeight: 500, lineHeight: 1.35, display: 'block', marginTop: '2px' }}>{aciklamaMetni}</span>
                  </span>
                  {seciliMod === anahtar && <span style={{ color: '#0984e3', fontWeight: 900 }}>✓</span>}
                </button>
              );
            }) : <div style={{ color: '#a4b0be', fontSize: '0.85rem' }}>Modlar yükleniyor...</div>}
          </div>
        </div>

        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.86rem', fontWeight: 700, color: '#2f3542' }}>
          <span>👥 En Fazla Oyuncu:</span>
          <select
            value={maxOyuncu}
            onChange={(e) => setMaxOyuncu(parseInt(e.target.value, 10))}
            style={{ padding: '8px 12px', borderRadius: '10px', border: '2px solid #e9ecef', fontWeight: 700, fontSize: '0.9rem', background: '#fff', cursor: 'pointer' }}
          >
            {[2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n} Kişi</option>)}
          </select>
        </label>

        {/* ÖZEL KURALLAR (isteğe bağlı ince ayar) */}
        <div style={{ border: '1px dashed #ced6e0', borderRadius: '14px', padding: '12px 14px' }}>
          <button
            type="button"
            onClick={() => setOzelAcik(!ozelAcik)}
            style={{ background: 'transparent', border: 'none', color: '#0984e3', fontWeight: 800, cursor: 'pointer', padding: 0, fontSize: '0.9rem', boxShadow: 'none' }}
          >
            ⚙️ Özel Kurallar {ozelAcik ? '▲' : '▼'} <span style={{ color: '#a4b0be', fontWeight: 600 }}>(isteğe bağlı)</span>
          </button>
          {ozelAcik && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
              {sayiAyar('baslangicParasi', '💵 Başlangıç Parası', 100, 10000)}
              {sayiAyar('gecisMaasi', '💰 Geçiş Maaşı (GO)', 0, 2000)}
              {sayiAyar('kefaletBedeli', '🔓 Kodes Kefaleti', 0, 500, 10)}
              {anahtarAyar('acikArtirma', '🔨 Açık Artırma', 'Pas geçilen mülk müzayedeye çıkar (isteğe bağlı)')}
              {anahtarAyar('otoparkIkramiyesi', '🎰 Otopark İkramiyesi', 'Vergiler ortada birikir, Otopark\'a gelen alır')}
              {anahtarAyar('tamTurBonusu', '🎯 Başlangıçta Çift Maaş', 'Başlangıç karesinin tam üstünde durana maaş 2 katı')}
              {anahtarAyar('ipotekAcik', '🏦 İpotek Sistemi', 'Mülkler bankaya ipotek edilebilir')}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={gonderiliyor || !masaAdi.trim()}
          style={{
            background: 'linear-gradient(135deg, #00cec9, #0984e3)',
            color: '#fff', border: 'none', padding: '14px', borderRadius: '14px',
            fontWeight: 900, fontSize: '1.02rem', cursor: 'pointer', width: '100%',
            opacity: (!masaAdi.trim() || gonderiliyor) ? 0.6 : 1
          }}
        >
          {gonderiliyor ? 'MASA KURULUYOR...' : '🚀 MASAYI AÇ VE OTUR'}
        </button>
      </form>
    </div>
  );
}
