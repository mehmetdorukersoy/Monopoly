// =============================================================================
// ZAFER (OYUN SONU) EKRANI — kazanan, sıralama ve istatistik bilgisi.
// Sunucu 'game_over' olayını yolladığında açılır; masa 12 sn sonra sıfırlanır.
// =============================================================================
import { soundManager } from '../utils/soundManager';

export default function ZaferModali({ sonuc, onKapat }) {
  if (!sonuc) return null;

  return (
    <div
      style={{
        position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
        background: 'rgba(15, 23, 42, 0.9)', WebkitBackdropFilter: 'blur(12px)', backdropFilter: 'blur(12px)',
        zIndex: 50000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '18px'
      }}
    >
      <div style={{
        background: 'linear-gradient(180deg, #fffbeb 0%, #ffffff 55%)',
        borderRadius: '28px', padding: '30px 26px', width: '100%', maxWidth: '460px',
        textAlign: 'center', boxShadow: '0 30px 80px rgba(0,0,0,0.6), 0 0 40px rgba(241, 196, 15, 0.35)',
        border: '4px solid #f1c40f', maxHeight: '88vh', overflowY: 'auto'
      }}>
        <div style={{ fontSize: '4rem', lineHeight: 1, animation: 'floatCardIcon 2.5s ease-in-out infinite' }}>🏆</div>
        <h2 style={{ margin: '10px 0 2px 0', color: '#b7791f', fontSize: '1.6rem', fontWeight: 900, letterSpacing: '1px' }}>
          OYUN BİTTİ!
        </h2>
        {sonuc.kazanan && (
          <>
            <div style={{ fontSize: '2.6rem', margin: '8px 0 0 0' }}>{sonuc.kazanan.icon}</div>
            <h3 style={{ margin: '4px 0', color: '#2f3542', fontSize: '1.5rem', fontWeight: 900 }}>
              {sonuc.kazanan.name} KAZANDI!
            </h3>
            <div style={{ display: 'inline-block', background: 'linear-gradient(135deg, #2ed573, #26af5f)', color: '#fff', fontWeight: 900, padding: '6px 18px', borderRadius: '20px', fontSize: '1.05rem', boxShadow: '0 4px 14px rgba(46,213,115,0.4)' }}>
              💰 Toplam Servet: ${sonuc.kazanan.servet}
            </div>
          </>
        )}
        <p style={{ color: '#747d8c', fontSize: '0.85rem', fontWeight: 600, margin: '12px 0' }}>{sonuc.sebep}</p>

        {sonuc.siralama && sonuc.siralama.length > 0 && (
          <div style={{ background: '#f8f9fa', borderRadius: '16px', padding: '12px', margin: '10px 0', textAlign: 'left' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#747d8c', marginBottom: '8px', textAlign: 'center', letterSpacing: '1px' }}>SIRALAMA</div>
            {sonuc.siralama.map((o, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderRadius: '10px', background: i === 0 ? 'rgba(241, 196, 15, 0.18)' : 'transparent', fontWeight: 700, color: '#2f3542', fontSize: '0.92rem' }}>
                <span>{['🥇', '🥈', '🥉'][i] || `${i + 1}.`} {o.icon} {o.name}</span>
                <strong style={{ color: '#00b894' }}>${o.servet}</strong>
              </div>
            ))}
          </div>
        )}

        <p style={{ color: '#a4b0be', fontSize: '0.78rem', fontWeight: 600, margin: '8px 0 14px 0' }}>
          📈 Üye istatistikleri güncellendi. Masa birazdan otomatik sıfırlanır.
        </p>
        <button
          onClick={() => { soundManager.playCardDraw(); onKapat(); }}
          style={{ background: 'linear-gradient(135deg, #0984e3, #6c5ce7)', color: '#fff', border: 'none', padding: '14px 32px', borderRadius: '14px', fontWeight: 900, fontSize: '1rem', cursor: 'pointer', width: '100%', boxShadow: '0 8px 22px rgba(9,132,227,0.4)' }}
        >
          🚪 LOBİYE DÖN
        </button>
      </div>
    </div>
  );
}
