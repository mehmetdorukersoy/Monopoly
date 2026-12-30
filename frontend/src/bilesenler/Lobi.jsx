// =============================================================================
// LOBİ EKRANI — hoş geldin kartı, açık masalar, çevrimiçi oyuncular, sohbet.
// (Mehmet'in tasarımı korunmuştur; profil ve yönetim butonları eklenmiştir.)
// =============================================================================
import { useState, useEffect, useRef } from 'react';
import { socket } from '../baglanti';
import { soundManager } from '../utils/soundManager';
import { bildir } from './Bildirimler';

const modRozeti = (mod) => {
  switch (mod) {
    case 'hizli': return { etiket: '⚡ Hızlı', bg: '#ffeaa7', renk: '#2f3542' };
    case 'tamset': return { etiket: '🏰 Tam Set', bg: '#dfe6e9', renk: '#2d3436' };
    case 'tamset2': return { etiket: '🂠 2x Tam Set', bg: '#e0c3fc', renk: '#2d3436' };
    case 'otopark': return { etiket: '🎰 Otopark', bg: '#dff9fb', renk: '#2f3542' };
    case 'zengin': return { etiket: '👑 Zengin', bg: '#fff3cd', renk: '#7a5200' };
    default: return null;
  }
};

export default function Lobi({
  currentUser, roomsList, onlineUsersList, chatMessages,
  onMasayaKatil, onMasaSil, onCikis, onProfilAc, onYonetimAc, onMasaKurAc
}) {
  const [chatInput, setChatInput] = useState('');
  const sohbetKutusu = useRef(null);

  const lobiMesajlari = chatMessages.filter(m => m.scope === 'lobby');

  // Yeni mesaj gelince sohbeti en alta kaydır.
  useEffect(() => {
    if (sohbetKutusu.current) {
      sohbetKutusu.current.scrollTop = sohbetKutusu.current.scrollHeight;
    }
  }, [lobiMesajlari.length]);

  const mesajGonder = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    socket.emit('send_chat', { message: chatInput.trim(), scope: 'lobby' });
    setChatInput('');
  };

  return (
    <div className="login-box glass-panel lobi-kutusu" style={{ maxWidth: '680px', width: '94%', textAlign: 'center', position: 'relative', zIndex: 10, margin: '10px auto', padding: '16px 20px', boxShadow: '0 20px 50px rgba(0,0,0,0.22), 0 0 30px rgba(9, 132, 227, 0.15)' }}>
      <h1 className="title" style={{ fontSize: '1.8rem', marginBottom: '2px' }}>MONOPOLY</h1>
      <p className="subtitle" style={{ fontSize: '0.84rem', margin: '0 0 10px 0' }}>Masaüstü Oyun Deneyimi &nbsp;|&nbsp; 🎲 Lobi Salonu</p>

      {/* Hoş Geldin Üst Kartı */}
      <div style={{ padding: '12px 18px', background: 'rgba(9, 132, 227, 0.08)', borderRadius: '16px', border: '2px solid rgba(9, 132, 227, 0.28)', margin: '10px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ fontSize: '2.6rem' }}>{currentUser.icon || '🦖'}</div>
          <div style={{ textAlign: 'left' }}>
            <h2 style={{ color: '#2f3542', margin: 0, fontSize: '1.35rem' }}>Hoş Geldin, {currentUser.username}!</h2>
            <p style={{ margin: '2px 0 0 0', color: '#747d8c', fontSize: '0.83rem', fontWeight: 600 }}>🎲 Masalara katıl veya kendi oyununu kur.</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', fontSize: '0.84rem', color: '#57606f', fontWeight: 700, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button
            onClick={() => { soundManager.playClick(); onProfilAc(); }}
            style={{ background: '#fff', color: '#2f3542', padding: '7px 13px', borderRadius: '10px', boxShadow: '0 2px 6px rgba(0,0,0,0.08)', border: '1px solid rgba(0,0,0,0.06)', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer' }}
            title="Profilim: istatistik, piyon, şifre"
          >
            🎮 {currentUser.gamesPlayed || 0} · 👑 {currentUser.wins || 0} &nbsp;|&nbsp; 👤 Profilim
          </button>
          {currentUser.role === 'admin' && (
            <button
              onClick={() => { soundManager.playClick(); onYonetimAc(); }}
              style={{ background: 'linear-gradient(135deg, #2d3436, #57606f)', color: '#fff', padding: '7px 13px', borderRadius: '10px', border: 'none', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.25)' }}
            >
              🛠️ Yönetim Paneli
            </button>
          )}
        </div>
      </div>

      {/* Geniş 2 Sütunlu Lobi İçeriği */}
      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '12px', textAlign: 'left' }}>
        {/* SOL SÜTUN: Masalar */}
        <div style={{ flex: '1 1 47%', minWidth: '260px', background: 'rgba(255, 255, 255, 0.45)', padding: '14px', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.8)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <h3 style={{ fontSize: '0.98rem', color: '#2f3542', margin: 0, fontWeight: 800 }}>🏠 Açık Oyun Masaları</h3>
            <button
              onClick={() => {
                soundManager.playClick();
                if ((currentUser?.username || '').trim().toLowerCase() !== 'memo') {
                  bildir('👑 Yeni masa kurma yetkisi sadece MEMO kullanıcısında! Diğer oyuncular mevcut masalara katılabilir.', 'hata');
                  return;
                }
                onMasaKurAc();
              }}
              style={{ background: '#0984e3', color: '#fff', border: 'none', padding: '8px 15px', borderRadius: '10px', fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer', boxShadow: '0 2px 6px rgba(9, 132, 227, 0.3)' }}
            >
              ➕ Yeni Masa Kur
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '310px', overflowY: 'auto', paddingRight: '4px' }}>
            {roomsList.length === 0 ? (
              <div style={{ background: '#fff', padding: '24px 16px', borderRadius: '12px', textAlign: 'center', color: '#747d8c', fontSize: '0.92rem', border: '1px dashed #ced6e0' }}>
                Henüz açık masa bulunmuyor... "Yeni Masa Kur" ile ilk masayı aç!
              </div>
            ) : (
              roomsList.map(r => (
                <div
                  key={r.id}
                  style={{
                    background: '#fff', padding: '10px 12px', borderRadius: '12px',
                    border: '1px solid rgba(0,0,0,0.08)', display: 'flex',
                    justifyContent: 'space-between', alignItems: 'center', gap: '8px',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                  }}
                >
                  <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                    <div style={{ fontWeight: 800, color: '#2f3542', fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {r.name}
                      {(() => {
                        const rozet = r.mod && r.mod !== 'klasik' ? modRozeti(r.mod) : null;
                        if (!rozet) return null;
                        return (
                          <span style={{ fontSize: '0.68rem', background: rozet.bg, color: rozet.renk, padding: '1px 6px', borderRadius: '8px', marginLeft: '6px', fontWeight: 700 }}>
                            {rozet.etiket}
                          </span>
                        );
                      })()}
                      {r.basladi && <span style={{ fontSize: '0.68rem', background: '#eccc68', color: '#2f3542', padding: '1px 6px', borderRadius: '8px', marginLeft: '6px', fontWeight: 700 }}>💾 Devam Ediyor</span>}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#747d8c', marginTop: '3px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        👑 Kurucu: <strong style={{ color: '#2f3542' }}>{r.host === 'Sistem' || !r.host ? 'Memo' : r.host}</strong>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}>
                        <span style={{ fontSize: '0.76rem', color: '#57606f', fontWeight: 700 }}>👥 Oyuncu:</span>
                        <span style={{ background: '#e8f4fd', color: '#0984e3', padding: '1px 7px', borderRadius: '6px', fontWeight: 800, fontSize: '0.76rem', display: 'inline-block' }}>
                          {r.playerCount} / {r.maxPlayers} Kişi
                        </span>
                        {r.cevrimici !== undefined && r.playerCount > r.cevrimici && (
                          <span style={{ fontSize: '0.7rem', color: '#a4b0be', fontWeight: 700 }}>({r.cevrimici} çevrimiçi)</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => onMasayaKatil(r)}
                      style={{
                        background: r.playerCount >= r.maxPlayers ? '#a4b0be' : 'linear-gradient(135deg, #0984e3, #00a8ff)',
                        color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '8px',
                        fontWeight: 700, fontSize: '0.78rem',
                        cursor: r.playerCount >= r.maxPlayers ? 'not-allowed' : 'pointer',
                        boxShadow: '0 2px 5px rgba(9, 132, 227, 0.25)', whiteSpace: 'nowrap'
                      }}
                      disabled={r.playerCount >= r.maxPlayers}
                    >
                      {r.playerCount >= r.maxPlayers ? 'Dolu' : 'Katıl 🚀'}
                    </button>
                    {r.id !== 'room_default' && (r.host === currentUser.username || currentUser.role === 'admin') && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onMasaSil(r.id); }}
                        style={{ background: '#ff4757', color: '#fff', border: 'none', padding: '6px 8px', borderRadius: '8px', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer', whiteSpace: 'nowrap' }}
                        title="Masayı Kapat ve Sil"
                      >
                        🗑️ Sil
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* SAĞ SÜTUN: Çevrimiçi Oyuncular ve Sohbet */}
        <div style={{ flex: '1 1 47%', minWidth: '260px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.45)', padding: '14px 16px', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.8)' }}>
            <h3 style={{ fontSize: '0.98rem', color: '#2f3542', margin: 0, marginBottom: '8px', fontWeight: 800 }}>
              🟢 Çevrimiçi Oyuncular ({onlineUsersList.length})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '115px', overflowY: 'auto' }}>
              {onlineUsersList.length === 0 && (
                <div style={{ color: '#a4b0be', fontSize: '0.8rem', textAlign: 'center', padding: '10px' }}>Şu an başka çevrimiçi oyuncu yok.</div>
              )}
              {onlineUsersList.map(u => (
                <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fff', padding: '8px 12px', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.06)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#2f3542' }}>
                    <span style={{ marginRight: '6px' }}>{u.icon}</span>
                    {u.username} {u.username === currentUser.username ? '(Sen)' : ''}
                    <span style={{ fontSize: '0.78rem', color: u.roomId ? '#e84118' : '#2ed573', marginLeft: '8px' }}>
                      {u.roomId ? '🎮 Oyunda' : '🟢 Lobide'}
                    </span>
                  </div>
                  {u.username !== currentUser.username && (
                    <button
                      type="button"
                      onClick={() => {
                        socket.emit('invite_to_table', { targetSocketId: u.id });
                        soundManager.playCoin();
                      }}
                      style={{ background: '#00cec9', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '8px', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
                    >
                      ✉️ Davet Et
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Genel Lobi Sohbeti */}
          <div style={{ background: 'rgba(255, 255, 255, 0.45)', padding: '14px 16px', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.8)' }}>
            <h3 style={{ fontSize: '0.98rem', color: '#2f3542', margin: 0, marginBottom: '8px', fontWeight: 800 }}>
              💬 Genel Lobi Sohbeti
            </h3>
            <div ref={sohbetKutusu} style={{ background: '#fff', borderRadius: '12px', padding: '8px 12px', height: '115px', overflowY: 'auto', border: '1px solid #dfe4ea', marginBottom: '8px', textAlign: 'left' }}>
              {lobiMesajlari.length === 0 ? (
                <div style={{ color: '#a4b0be', fontSize: '0.82rem', textAlign: 'center', marginTop: '35px' }}>Sohbet sessiz... İlk mesajı sen yaz!</div>
              ) : (
                lobiMesajlari.map((m, idx) => (
                  <div key={idx} style={{ marginBottom: '6px', fontSize: '0.84rem' }}>
                    <span style={{ color: '#747d8c', fontSize: '0.75rem', marginRight: '6px' }}>[{m.time}]</span>
                    <strong>{m.icon} {m.sender}:</strong> <span>{m.message}</span>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={mesajGonder} style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                placeholder="Lobiye bir mesaj yaz..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="login-input"
                style={{ margin: 0, fontSize: '0.88rem', padding: '8px 12px' }}
                maxLength={200}
              />
              <button type="submit" style={{ background: '#0984e3', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                Gönder 📨
              </button>
            </form>
          </div>
        </div>
      </div>

      <button
        onClick={onCikis}
        style={{ background: 'transparent', border: 'none', color: '#e84118', marginTop: '16px', cursor: 'pointer', fontWeight: 700, textDecoration: 'underline', fontSize: '0.92rem', boxShadow: 'none', padding: '6px' }}
      >
        Farklı Hesapla Giriş Yap / Çıkış
      </button>
    </div>
  );
}
