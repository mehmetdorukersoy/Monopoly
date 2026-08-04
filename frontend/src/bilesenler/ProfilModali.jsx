// =============================================================================
// PROFİL MODALI (Üye Paneli) — istatistikler, piyon simgesi, şifre değiştirme
// =============================================================================
import { useState, useEffect } from 'react';
import { apiIstek } from '../baglanti';
import { soundManager } from '../utils/soundManager';
import { bildir } from './Bildirimler';
import { ICONS } from './GirisEkrani';

export default function ProfilModali({ acik, onKapat, currentUser, onGuncellendi }) {
  const [profil, setProfil] = useState(currentUser);
  const [eskiSifre, setEskiSifre] = useState('');
  const [yeniSifre, setYeniSifre] = useState('');
  const [sifreBolumu, setSifreBolumu] = useState(false);
  const [mesgul, setMesgul] = useState(false);

  // Açılınca istatistikleri sunucudan tazele.
  useEffect(() => {
    if (!acik || !currentUser) return;
    setProfil(currentUser);
    apiIstek('/api/profil')
      .then(d => {
        if (d.success) {
          setProfil(d.user);
          onGuncellendi(d.user);
        }
      })
      .catch(() => {});
  }, [acik]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!acik || !profil) return null;

  const oran = profil.gamesPlayed > 0 ? Math.round(((profil.wins || 0) / profil.gamesPlayed) * 100) : 0;

  const ikonDegistir = async (icon) => {
    soundManager.playClick();
    setProfil(prev => ({ ...prev, icon }));
    const d = await apiIstek('/api/profil', { method: 'PUT', body: JSON.stringify({ icon }) }).catch(() => null);
    if (d && d.success) {
      onGuncellendi(d.user);
      bildir('Piyon simgen güncellendi!', 'basari');
    } else {
      bildir((d && d.message) || 'Simge kaydedilemedi (yeniden giriş gerekebilir).', 'hata');
    }
  };

  const sifreyiDegistir = async (e) => {
    e.preventDefault();
    if (!eskiSifre || !yeniSifre) return bildir('İki alanı da doldurun.', 'hata');
    setMesgul(true);
    const d = await apiIstek('/api/profil/sifre', {
      method: 'POST',
      body: JSON.stringify({ eskiSifre, yeniSifre })
    }).catch(() => null);
    setMesgul(false);
    if (d && d.success) {
      bildir('Şifren başarıyla değiştirildi! 🔒', 'basari');
      setEskiSifre('');
      setYeniSifre('');
      setSifreBolumu(false);
    } else {
      bildir((d && d.message) || 'Şifre değiştirilemedi.', 'hata');
    }
  };

  const istKart = (etiket, deger, renk) => (
    <div style={{ flex: 1, background: '#fff', borderRadius: '14px', padding: '12px 8px', textAlign: 'center', border: '1px solid rgba(0,0,0,0.06)', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
      <div style={{ fontSize: '1.5rem', fontWeight: 900, color: renk }}>{deger}</div>
      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#747d8c', marginTop: '2px' }}>{etiket}</div>
    </div>
  );

  return (
    <div
      onClick={onKapat}
      style={{
        position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
        background: 'rgba(15, 23, 42, 0.72)', WebkitBackdropFilter: 'blur(10px)', backdropFilter: 'blur(10px)',
        zIndex: 12000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'linear-gradient(180deg, #f8fbff 0%, #ffffff 100%)',
          borderRadius: '24px', padding: '24px', width: '100%', maxWidth: '460px',
          maxHeight: '88vh', overflowY: 'auto',
          boxShadow: '0 25px 60px rgba(0,0,0,0.45)', border: '2px solid rgba(9,132,227,0.2)'
        }}
      >
        {/* Üst kısım: avatar + ad */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px' }}>
          <div style={{
            width: '68px', height: '68px', borderRadius: '20px', fontSize: '2.4rem',
            background: 'linear-gradient(135deg, #74b9ff, #0984e3)', display: 'flex',
            alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(9,132,227,0.35)'
          }}>
            {profil.icon || '🦖'}
          </div>
          <div style={{ flex: 1 }}>
            <h3 style={{ margin: 0, color: '#2f3542', fontSize: '1.35rem', fontWeight: 900 }}>{profil.username}</h3>
            <div style={{ fontSize: '0.78rem', color: '#747d8c', fontWeight: 700, marginTop: '2px' }}>
              {profil.role === 'admin' ? '👑 Yönetici' : '🎲 Üye'}
              {profil.createdAt ? ` · Kayıt: ${new Date(profil.createdAt).toLocaleDateString('tr-TR')}` : ''}
            </div>
          </div>
          <button onClick={onKapat} style={{ background: '#f1f2f6', color: '#2f3542', border: 'none', width: '34px', height: '34px', borderRadius: '50%', fontWeight: 900, cursor: 'pointer', padding: 0, boxShadow: 'none' }}>✕</button>
        </div>

        {/* İstatistikler */}
        <div style={{ display: 'flex', gap: '10px', marginBottom: '18px' }}>
          {istKart('🎮 Oyun', profil.gamesPlayed || 0, '#0984e3')}
          {istKart('👑 Galibiyet', profil.wins || 0, '#2ed573')}
          {istKart('📈 Kazanma', `%${oran}`, '#e17055')}
        </div>

        {/* Piyon simgesi */}
        <div style={{ marginBottom: '18px' }}>
          <label style={{ display: 'block', fontSize: '0.86rem', fontWeight: 800, color: '#485460', marginBottom: '8px', textAlign: 'left' }}>
            🎭 Piyon Simgen:
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: '6px' }}>
            {ICONS.map(icon => (
              <button
                key={icon}
                type="button"
                onClick={() => ikonDegistir(icon)}
                style={{
                  fontSize: '1.3rem', padding: '7px 0', borderRadius: '10px',
                  border: profil.icon === icon ? '2.5px solid #0984e3' : '2px solid rgba(0,0,0,0.07)',
                  background: profil.icon === icon ? 'rgba(9,132,227,0.12)' : '#fff',
                  cursor: 'pointer', boxShadow: 'none', transition: 'all 0.15s'
                }}
              >
                {icon}
              </button>
            ))}
          </div>
        </div>

        {/* Şifre değiştirme */}
        <div style={{ border: '1px dashed #ced6e0', borderRadius: '14px', padding: '12px 14px', textAlign: 'left' }}>
          <button
            type="button"
            onClick={() => setSifreBolumu(!sifreBolumu)}
            style={{ background: 'transparent', border: 'none', color: '#0984e3', fontWeight: 800, cursor: 'pointer', padding: 0, fontSize: '0.9rem', boxShadow: 'none' }}
          >
            🔒 Şifre Değiştir {sifreBolumu ? '▲' : '▼'}
          </button>
          {sifreBolumu && (
            <form onSubmit={sifreyiDegistir} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
              <input
                type="password"
                placeholder="Mevcut şifreniz"
                value={eskiSifre}
                onChange={(e) => setEskiSifre(e.target.value)}
                className="login-input"
                style={{ margin: 0, width: '100%', fontSize: '0.9rem', padding: '10px 14px' }}
                autoComplete="current-password"
              />
              <input
                type="password"
                placeholder="Yeni şifreniz (en az 3 karakter)"
                value={yeniSifre}
                onChange={(e) => setYeniSifre(e.target.value)}
                className="login-input"
                style={{ margin: 0, width: '100%', fontSize: '0.9rem', padding: '10px 14px' }}
                autoComplete="new-password"
              />
              <button
                type="submit"
                disabled={mesgul}
                style={{ background: 'linear-gradient(135deg, #e17055, #d63031)', color: '#fff', border: 'none', padding: '11px', borderRadius: '12px', fontWeight: 800, cursor: 'pointer', fontSize: '0.92rem' }}
              >
                {mesgul ? 'DEĞİŞTİRİLİYOR...' : '🔐 ŞİFREYİ DEĞİŞTİR'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
