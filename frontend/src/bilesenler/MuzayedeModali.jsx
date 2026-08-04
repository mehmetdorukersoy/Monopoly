// =============================================================================
// AÇIK ARTIRMA (MÜZAYEDE) MODALI
//
// Sunucudaki müzayede sistemi baştan beri vardı ama arayüzü hiç yazılmamıştı;
// bu yüzden pas geçilen mülkler sessizce "sahipsiz" kalıyordu. Bu bileşen o
// eksiği kapatır. CSS sınıfları index.css'te zaten hazırdı (auction-*).
// =============================================================================
import { socket } from '../baglanti';
import { soundManager } from '../utils/soundManager';

export default function MuzayedeModali({ auction, gameState, myId }) {
  if (!auction) return null;

  const ben = gameState?.players?.find(p => p.id === myId);
  const katilimciyim = auction.participants?.includes(myId);
  const enYuksekBende = auction.highestBidder === myId;

  const teklifVer = (artis) => {
    soundManager.playBid();
    socket.emit('place_bid', { amount: auction.currentBid + artis });
  };

  const cekil = () => {
    soundManager.playClick();
    socket.emit('withdraw_auction');
  };

  return (
    <div className="auction-overlay">
      <div className="auction-modal">
        <div className="auction-header">
          <span>🔨 AÇIK ARTIRMA SALONU</span>
          <h2>{auction.name}</h2>
        </div>
        <div className="auction-body">
          <div className="auction-timer-badge">⏳ {auction.timer} saniye</div>

          <div className="auction-bid-card">
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#747d8c', letterSpacing: '1px' }}>EN YÜKSEK TEKLİF</div>
            <div className="auction-current-price">${auction.currentBid}</div>
            <div className="auction-highest-bidder">
              {auction.highestBidder
                ? <>🏆 <strong>{auction.highestBidderName}</strong>{enYuksekBende ? ' (Sensin!)' : ''}</>
                : 'Henüz teklif veren yok — ilk teklifi sen ver!'}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#a4b0be', marginTop: '6px', fontWeight: 600 }}>
              Etiket fiyatı: ${auction.price} · Süre bitince en yüksek teklif kazanır
            </div>
          </div>

          {katilimciyim && ben ? (
            <>
              <div className="auction-buttons">
                {[10, 25, 50].map(artis => {
                  const yeni = auction.currentBid + artis;
                  const yetmez = !ben || ben.money < yeni;
                  return (
                    <button
                      key={artis}
                      className="bid-btn"
                      disabled={yetmez}
                      onClick={() => teklifVer(artis)}
                      title={yetmez ? 'Bakiye yetersiz' : `Teklifi $${yeni} yap`}
                    >
                      +${artis}
                    </button>
                  );
                })}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#57606f', fontWeight: 700 }}>
                💵 Kasan: <strong style={{ color: '#2ed573' }}>${ben.money}</strong>
              </div>
              {!enYuksekBende && (
                <button className="withdraw-btn" onClick={cekil}>
                  ❌ Açık Artırmadan Çekil
                </button>
              )}
            </>
          ) : (
            <div style={{ color: '#747d8c', fontWeight: 700, fontSize: '0.9rem', textAlign: 'center' }}>
              👀 Müzayedeyi izliyorsun...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
