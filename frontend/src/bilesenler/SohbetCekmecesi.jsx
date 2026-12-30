// =============================================================================
// OYUN İÇİ SOHBET ÇEKMECESİ — masa sohbeti + okunmamış mesaj rozeti.
// Masaüstünde sağ altta kendi düğmesiyle açılır; mobilde alt kontrol çubuğu
// üzerinden (kontrollü prop'larla) açılıp kapanır, üst üste binme olmaz.
// =============================================================================
import { useState, useEffect, useRef } from 'react';
import { socket } from '../baglanti';

export default function SohbetCekmecesi({ chatMessages, acikProp, onAcikDegistir, onOkunmamisDegistir }) {
  const [icAcik, setIcAcik] = useState(false);
  const [mesajMetni, setMesajMetni] = useState('');
  const [okunanSayisi, setOkunanSayisi] = useState(0);
  const kutu = useRef(null);

  const kontrollu = typeof acikProp === 'boolean' && typeof onAcikDegistir === 'function';
  const acik = kontrollu ? acikProp : icAcik;
  const setAcik = (deger) => {
    const yeni = typeof deger === 'function' ? deger(acik) : deger;
    if (kontrollu) onAcikDegistir(yeni);
    else setIcAcik(yeni);
  };

  const odaMesajlari = chatMessages.filter(m => m.scope === 'room');
  const okunmamis = acik ? 0 : Math.max(0, odaMesajlari.length - okunanSayisi);

  // Çekmece açıkken gelen mesajlar okunmuş sayılır ve en alta kaydırılır.
  useEffect(() => {
    if (acik) {
      setOkunanSayisi(odaMesajlari.length);
      if (kutu.current) kutu.current.scrollTop = kutu.current.scrollHeight;
    }
  }, [acik, odaMesajlari.length]);

  useEffect(() => {
    if (typeof onOkunmamisDegistir === 'function') {
      onOkunmamisDegistir(okunmamis);
    }
  }, [okunmamis, onOkunmamisDegistir]);

  const gonder = (e) => {
    e.preventDefault();
    if (!mesajMetni.trim()) return;
    socket.emit('send_chat', { message: mesajMetni.trim(), scope: 'room' });
    setMesajMetni('');
  };

  return (
    <div className="chat-drawer-container" style={{ position: 'fixed', bottom: '20px', right: '20px', zIndex: 9900 }}>
      {acik && (
        <div className="chat-drawer" style={{
          background: '#ffffff', width: 'min(320px, 92vw)', borderRadius: '16px',
          boxShadow: '0 10px 30px rgba(0,0,0,0.25)', border: '2px solid #0984e3',
          marginBottom: '12px', overflow: 'hidden', display: 'flex', flexDirection: 'column'
        }}>
          <div style={{ background: '#0984e3', color: '#fff', padding: '10px 14px', fontWeight: 800, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>💬 Masa Sohbeti</span>
            <button onClick={() => setAcik(false)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', fontWeight: 900, boxShadow: 'none', padding: '2px 6px' }}>✕</button>
          </div>
          <div ref={kutu} style={{ padding: '10px', height: '180px', overflowY: 'auto', background: '#f8f9fa', fontSize: '0.84rem' }}>
            {odaMesajlari.length === 0 ? (
              <div style={{ color: '#a4b0be', textAlign: 'center', marginTop: '60px' }}>Henüz masada mesaj yok...</div>
            ) : (
              odaMesajlari.map((m, idx) => (
                <div key={idx} style={{ marginBottom: '8px' }}>
                  <span style={{ color: '#747d8c', fontSize: '0.72rem', marginRight: '5px' }}>[{m.time}]</span>
                  <strong style={{ color: '#2f3542' }}>{m.icon} {m.sender}:</strong>
                  <span style={{ marginLeft: '4px' }}>{m.message}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={gonder} style={{ display: 'flex', borderTop: '1px solid #dfe4ea' }}>
            <input
              type="text"
              placeholder="Masadakilere mesaj yaz..."
              value={mesajMetni}
              onChange={(e) => setMesajMetni(e.target.value)}
              style={{ flex: 1, border: 'none', padding: '10px 12px', outline: 'none', fontSize: '0.85rem', margin: 0, width: 'auto', textAlign: 'left', borderRadius: 0, background: '#fff' }}
              maxLength={200}
            />
            <button type="submit" style={{ background: '#00cec9', color: '#fff', border: 'none', padding: '0 14px', fontWeight: 800, cursor: 'pointer', borderRadius: 0, boxShadow: 'none' }}>
              ➤
            </button>
          </form>
        </div>
      )}
      <button
        className="chat-toggle-btn"
        onClick={() => setAcik(!acik)}
        style={{
          background: 'linear-gradient(135deg, #0984e3, #6c5ce7)', color: '#fff', border: 'none',
          padding: '12px 20px', borderRadius: '30px', fontWeight: 800, fontSize: '0.92rem',
          cursor: 'pointer', boxShadow: '0 4px 15px rgba(9, 132, 227, 0.4)',
          display: 'flex', alignItems: 'center', gap: '8px', position: 'relative'
        }}
      >
        💬 Sohbet
        {okunmamis > 0 && (
          <span style={{
            position: 'absolute', top: '-6px', right: '-4px', background: '#ff4757', color: '#fff',
            minWidth: '22px', height: '22px', borderRadius: '11px', fontSize: '0.72rem', fontWeight: 900,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px',
            border: '2px solid #fff', boxShadow: '0 2px 6px rgba(255,71,87,0.5)'
          }}>
            {okunmamis}
          </span>
        )}
      </button>
    </div>
  );
}
