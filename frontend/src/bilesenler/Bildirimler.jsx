// =============================================================================
// TOAST BİLDİRİM SİSTEMİ — alert() yerine köşede beliren şık bildirimler.
// Kullanım: bildir('Mesaj', 'hata' | 'basari' | 'bilgi' | 'duyuru')
// =============================================================================
import { useState, useEffect } from 'react';

let disaridanBildir = null;

export function bildir(mesaj, tur = 'bilgi') {
  if (disaridanBildir) disaridanBildir(mesaj, tur);
}

const RENKLER = {
  bilgi: { zemin: 'linear-gradient(135deg, #0984e3, #74b9ff)', ikon: 'ℹ️' },
  basari: { zemin: 'linear-gradient(135deg, #00b894, #2ed573)', ikon: '✅' },
  hata: { zemin: 'linear-gradient(135deg, #d63031, #ff7675)', ikon: '⚠️' },
  duyuru: { zemin: 'linear-gradient(135deg, #6c5ce7, #a29bfe)', ikon: '📢' }
};

export default function Bildirimler() {
  const [liste, setListe] = useState([]);

  useEffect(() => {
    disaridanBildir = (mesaj, tur) => {
      const id = Date.now() + Math.random();
      setListe(prev => [...prev.slice(-3), { id, mesaj, tur }]);
      // Duyurular biraz daha uzun kalır.
      setTimeout(() => {
        setListe(prev => prev.filter(b => b.id !== id));
      }, tur === 'duyuru' ? 8000 : 4200);
    };
    return () => { disaridanBildir = null; };
  }, []);

  if (liste.length === 0) return null;

  return (
    <div style={{
      position: 'fixed',
      top: '52px',
      right: '12px',
      zIndex: 100000000,
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      maxWidth: 'min(340px, 92vw)',
      pointerEvents: 'none'
    }}>
      {liste.map(b => {
        const stil = RENKLER[b.tur] || RENKLER.bilgi;
        return (
          <div
            key={b.id}
            style={{
              background: stil.zemin,
              color: '#fff',
              padding: '10px 14px',
              borderRadius: '14px',
              fontWeight: 700,
              fontSize: '0.88rem',
              boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
              border: '1px solid rgba(255,255,255,0.35)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              lineHeight: 1.35,
              animation: 'slideUpToast 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)'
            }}
          >
            <span>{stil.ikon}</span>
            <span>{b.mesaj}</span>
          </div>
        );
      })}
    </div>
  );
}
