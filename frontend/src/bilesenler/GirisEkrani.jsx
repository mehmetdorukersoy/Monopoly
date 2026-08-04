// =============================================================================
// GİRİŞ EKRANI: Giriş Yap / Kayıt Ol / Misafir sekmeleri
// (Görsel tasarım korunmuştur; artık oturum token'ı da saklanır.)
// =============================================================================
import { useState } from 'react';
import { API_BASE, tokenKaydet } from '../baglanti';
import { soundManager } from '../utils/soundManager';

export const ICONS = [
  '🚗', '👒', '🐕', '🚢',
  '🐈', '🦖', '🍔', '🎸',
  '👑', '🚀', '💎', '🎲',
  '🍕', '🤖', '👻', '💻'
];

function IkonSecici({ secili, onSec }) {
  return (
    <div style={{ margin: '18px 0 10px 0' }}>
      <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 700, color: '#485460', marginBottom: '8px', textAlign: 'left' }}>
        Piyon Simgesi Seçin:
      </label>
      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
        {ICONS.map((icon) => (
          <button
            type="button"
            key={icon}
            onClick={() => onSec(icon)}
            style={{
              fontSize: '1.4rem',
              padding: '6px 8px',
              borderRadius: '10px',
              border: secili === icon ? '3px solid #0984e3' : '2px solid rgba(0,0,0,0.08)',
              background: secili === icon ? 'rgba(9, 132, 227, 0.15)' : '#ffffff',
              cursor: 'pointer',
              transform: secili === icon ? 'scale(1.12)' : 'scale(1)',
              transition: 'all 0.2s ease',
              boxShadow: secili === icon ? '0 4px 10px rgba(9, 132, 227, 0.3)' : '0 2px 4px rgba(0,0,0,0.05)'
            }}
            title="Bu simgeyi seç"
          >
            {icon}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function GirisEkrani({ selectedIcon, setSelectedIcon, playerName, setPlayerName, onGiris, onMisafir }) {
  const [authTab, setAuthTab] = useState('login');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const istekGonder = async (yol, gowde, sesCal) => {
    setAuthError('');
    if (!usernameInput.trim() || !passwordInput.trim()) {
      setAuthError('Kullanıcı adı ve şifre zorunludur!');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}${yol}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(gowde)
      });
      const data = await res.json();
      if (!data.success) {
        setAuthError(data.message || 'İşlem başarısız!');
      } else {
        sesCal();
        tokenKaydet(data.token);
        localStorage.setItem('monopoly_user', JSON.stringify(data.user));
        onGiris(data.user);
      }
    } catch {
      setAuthError('Sunucuya bağlanılamadı. Lütfen daha sonra tekrar deneyin.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = (e) => {
    e.preventDefault();
    istekGonder('/api/login', { username: usernameInput, password: passwordInput }, () => soundManager.playCardDraw());
  };

  const handleRegister = (e) => {
    e.preventDefault();
    istekGonder('/api/register', { username: usernameInput, password: passwordInput, icon: selectedIcon }, () => soundManager.playCash());
  };

  const handleGuestJoin = (e) => {
    e.preventDefault();
    if (playerName.trim()) {
      soundManager.playCardDraw();
      onMisafir();
    } else {
      setAuthError('Lütfen bir oyuncu adı yazın.');
    }
  };

  const sekmeStili = (aktif) => ({
    flex: 1,
    padding: '10px',
    borderRadius: '10px',
    border: 'none',
    background: aktif ? '#0984e3' : 'transparent',
    color: aktif ? '#fff' : '#57606f',
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'all 0.2s'
  });

  return (
    <div className="login-box glass-panel" style={{ maxWidth: '440px' }}>
      <h1 className="title">MONOPOLY</h1>
      <p className="subtitle">Masaüstü Oyun Deneyimi</p>

      {/* Sekmeler */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', background: 'rgba(0,0,0,0.05)', padding: '5px', borderRadius: '14px' }}>
        <button type="button" onClick={() => { setAuthTab('login'); setAuthError(''); }} style={sekmeStili(authTab === 'login')}>
          🔑 Giriş Yap
        </button>
        <button type="button" onClick={() => { setAuthTab('register'); setAuthError(''); }} style={sekmeStili(authTab === 'register')}>
          ✨ Kayıt Ol
        </button>
        <button type="button" onClick={() => { setAuthTab('guest'); setAuthError(''); }} style={sekmeStili(authTab === 'guest')}>
          🏃 Misafir
        </button>
      </div>

      {authError && (
        <div style={{ padding: '10px 14px', background: 'rgba(232, 65, 24, 0.12)', border: '1px solid #e84118', borderRadius: '10px', color: '#e84118', fontSize: '0.88rem', fontWeight: 700, marginBottom: '15px', textAlign: 'center' }}>
          ⚠️ {authError}
        </div>
      )}

      {authTab === 'login' && (
        <form onSubmit={handleLogin}>
          <input
            type="text"
            placeholder="Kullanıcı Adınız..."
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            className="login-input"
            maxLength={20}
            autoComplete="username"
          />
          <input
            type="password"
            placeholder="Şifreniz..."
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            className="login-input"
            style={{ marginTop: '10px' }}
            autoComplete="current-password"
          />
          <button type="submit" className="login-btn" disabled={authLoading} style={{ marginTop: '20px', width: '100%' }}>
            {authLoading ? 'GİRİŞ YAPILIYOR...' : '🔑 GİRİŞ YAP VE OYNA'}
          </button>
        </form>
      )}

      {authTab === 'register' && (
        <form onSubmit={handleRegister}>
          <input
            type="text"
            placeholder="Kullanıcı Adı Belirleyin..."
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            className="login-input"
            maxLength={20}
            autoComplete="username"
          />
          <input
            type="password"
            placeholder="Şifre Belirleyin..."
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            className="login-input"
            style={{ marginTop: '10px' }}
            autoComplete="new-password"
          />
          <IkonSecici secili={selectedIcon} onSec={setSelectedIcon} />
          <button type="submit" className="login-btn" disabled={authLoading} style={{ marginTop: '15px', width: '100%', background: 'linear-gradient(135deg, #27ae60, #2ed573)' }}>
            {authLoading ? 'HESAP OLUŞTURULUYOR...' : '✨ KAYIT OL VE GİRİŞ YAP'}
          </button>
        </form>
      )}

      {authTab === 'guest' && (
        <form onSubmit={handleGuestJoin}>
          <input
            type="text"
            placeholder="Misafir Oyuncu Adınız..."
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            className="login-input"
            maxLength={15}
          />
          <IkonSecici secili={selectedIcon} onSec={setSelectedIcon} />
          <button type="submit" className="login-btn" style={{ marginTop: '15px', width: '100%', background: '#636e72' }}>
            🏃 MİSAFİR OLARAK OYNA
          </button>
        </form>
      )}
    </div>
  );
}
