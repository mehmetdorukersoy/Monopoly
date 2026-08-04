// =============================================================================
// OYUN İÇİ MODALLAR — satın alma, ödeme, kart, kurallar, ikon, malvarlığı,
// davet ve masa kapatma onayı. (Görsel tasarım Mehmet'inkiyle aynıdır;
// App.jsx'ten buraya taşınarak düzenlenmiştir.)
// =============================================================================
import { socket } from '../baglanti';
import { boardData } from '../boardData';
import { soundManager } from '../utils/soundManager';

// ---------------------------------------------------------------------------
// 1) SATIN ALMA FIRSATI (paran varsa al/pas; yoksa "paran yok" ekranı)
// ---------------------------------------------------------------------------
export function SatinAlmaModali({ propertyOffer, gameState, myId, onKapat }) {
  if (!propertyOffer || propertyOffer.playerId !== myId) return null;

  const ben = gameState?.players?.find(p => p.id === myId);
  const param = ben?.money || 0;
  const yeterli = param >= propertyOffer.price;
  const kare = boardData.find(b => b.id === propertyOffer.squareId) || propertyOffer;
  const kira = propertyOffer.rent || kare?.rent;
  const acikArtirmaVar = gameState?.kurallar?.acikArtirma !== false;

  if (!yeterli) {
    return (
      <div className="property-offer-overlay">
        <div className="property-offer-modal" style={{ borderTop: '6px solid #c0392b', maxWidth: '360px', margin: 'auto', maxHeight: '85vh' }}>
          <div className="offer-header" style={{ backgroundColor: '#c0392b', padding: '12px 16px' }}>
            <span style={{ fontWeight: 900, letterSpacing: '1px', fontSize: '0.72rem' }}>💸 YETERSİZ BAKİYE</span>
            <h2 style={{ fontSize: '1.35rem', margin: '2px 0 0 0' }}>PARAN YOK!</h2>
          </div>
          <div className="offer-body" style={{ padding: '14px 16px', textAlign: 'center', gap: '6px' }}>
            <div style={{ fontSize: '2.4rem', marginBottom: '2px' }}>🚫</div>
            <h3 style={{ margin: '0 0 4px 0', color: '#2f3542', fontSize: '1.25rem', fontWeight: 900 }}>{propertyOffer.name}</h3>
            <div className="offer-price-tag" style={{ color: '#c0392b', margin: '4px auto', background: 'rgba(192, 57, 43, 0.08)', padding: '4px 14px', borderRadius: '14px', display: 'inline-block', fontSize: '1.05rem' }}>
              ${propertyOffer.price}
            </div>
            <div style={{ background: '#f8f9fa', border: '1px solid #dfe4ea', borderRadius: '12px', padding: '8px 12px', margin: '6px 0', display: 'flex', justifyContent: 'space-around', alignItems: 'center' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.72rem', color: '#747d8c', fontWeight: 700 }}>SENİN BAKİYEN</div>
                <div style={{ fontSize: '1.05rem', color: '#c0392b', fontWeight: 900 }}>${param}</div>
              </div>
              <div style={{ width: '1px', height: '24px', background: '#dfe4ea' }} />
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.72rem', color: '#747d8c', fontWeight: 700 }}>ARSA BEDELİ</div>
                <div style={{ fontSize: '1.05rem', color: '#2f3542', fontWeight: 900 }}>${propertyOffer.price}</div>
              </div>
            </div>
            <div style={{ background: 'rgba(192, 57, 43, 0.08)', border: '1px solid rgba(192, 57, 43, 0.25)', padding: '8px 10px', borderRadius: '10px', color: '#c0392b', fontWeight: 700, fontSize: '0.82rem', lineHeight: '1.35', margin: '4px 0 8px 0' }}>
              💡 Nakit paran yetersiz olduğu için bu arsayı satın alamıyorsun{acikArtirmaVar ? '; arsa açık artırmaya çıkacak' : ' ve pas geçiyorsun'}.
            </div>
            <button
              type="button"
              onClick={() => { soundManager.playClick(); socket.emit('skip_property'); onKapat(); }}
              style={{ width: '100%', padding: '12px', background: 'linear-gradient(135deg, #c0392b, #e74c3c)', color: '#fff', border: 'none', borderRadius: '12px', fontSize: '1rem', fontWeight: 900, cursor: 'pointer', boxShadow: '0 4px 15px rgba(192, 57, 43, 0.35)' }}
            >
              ✕ KAPAT VE DEVAM ET
            </button>
          </div>
        </div>
      </div>
    );
  }

  const kiraSatiri = (etiket, deger, renk = '#2d3436') => (
    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0' }}>
      <span>{etiket}</span> <strong style={{ color: renk }}>{deger}</strong>
    </div>
  );

  return (
    <div className="property-offer-overlay">
      <div className="property-offer-modal">
        <div className="offer-header" style={{ backgroundColor: propertyOffer.color || '#0984e3' }}>
          <span>SATIN ALMA FIRSATI</span>
          <h2>{propertyOffer.name}</h2>
        </div>
        <div className="offer-body">
          <div className="offer-price-tag">${propertyOffer.price}</div>
          <p>Bu mülk sahipsiz! Satın alarak tapusunu edinebilirsin{acikArtirmaVar ? ' — pas geçersen açık artırmaya çıkar!' : ' veya pas geçebilirsin.'}</p>

          {kare.type === 'station' && (
            <div style={{ background: '#f8f9fa', border: '1px solid #dfe4ea', borderRadius: '12px', padding: '8px 12px', margin: '6px 0', fontSize: '0.78rem', textAlign: 'left', color: '#2f3542', lineHeight: '1.4' }}>
              <div style={{ fontWeight: 800, borderBottom: '1px solid #dfe4ea', paddingBottom: '4px', marginBottom: '6px', color: '#0984e3' }}>🚂 İSTASYON KİRA TARİFESİ</div>
              {kiraSatiri('🔹 1 İstasyon Sahibiyseniz:', '$25')}
              {kiraSatiri('🔹 2 İstasyon Sahibiyseniz:', '$50', '#0984e3')}
              {kiraSatiri('🔹 3 İstasyon Sahibiyseniz:', '$100', '#00b894')}
              {kiraSatiri('👑 4 İstasyon Sahibiyseniz:', '$200', '#d63031')}
            </div>
          )}

          {kare.type === 'utility' && (
            <div style={{ background: '#f8f9fa', border: '1px solid #dfe4ea', borderRadius: '12px', padding: '8px 12px', margin: '6px 0', fontSize: '0.78rem', textAlign: 'left', color: '#2f3542', lineHeight: '1.4' }}>
              <div style={{ fontWeight: 800, borderBottom: '1px solid #dfe4ea', paddingBottom: '4px', marginBottom: '6px', color: '#0984e3' }}>⚡ KAMU TESİSİ KİRA TARİFESİ</div>
              {kiraSatiri('🔹 1 Tesis Sahibiyseniz:', 'Zar x 4')}
              {kiraSatiri('👑 2 Tesis Sahibiyseniz:', 'Zar x 10', '#d63031')}
            </div>
          )}

          {kare.type === 'property' && Array.isArray(kira) && (
            <div style={{ background: '#f8f9fa', border: '1px solid #dfe4ea', borderRadius: '12px', padding: '8px 12px', margin: '6px 0', fontSize: '0.78rem', textAlign: 'left', color: '#2f3542', lineHeight: '1.4' }}>
              <div style={{ fontWeight: 800, borderBottom: '1px solid #dfe4ea', paddingBottom: '4px', marginBottom: '5px', color: '#0984e3' }}>📜 KLASİK MONOPOLY KİRA TARİFESİ</div>
              {kiraSatiri('🔹 İlk Kira Bedeli:', `$${kira[0]}`)}
              {kiraSatiri('👑 Tam Set (Monopoly) Kirası:', `$${kira[0] * 2}`, '#0984e3')}
              {kiraSatiri('🏠 1 Ev Kirası:', `$${kira[1]}`, '#00b894')}
              {kiraSatiri('🏠 2 Ev Kirası:', `$${kira[2]}`, '#00b894')}
              {kiraSatiri('🏠 3 Ev Kirası:', `$${kira[3]}`, '#00b894')}
              {kiraSatiri('🏠 4 Ev Kirası:', `$${kira[4]}`, '#00b894')}
              {kiraSatiri('🏨 Otel Kirası:', `$${kira[5]}`, '#d63031')}
            </div>
          )}

          <div className="offer-buttons" style={{ flexWrap: 'wrap' }}>
            <button className="buy-btn" onClick={() => { soundManager.playCash(); socket.emit('buy_property'); onKapat(); }}>
              🏡 SATIN AL (${propertyOffer.price})
            </button>
            <button className="skip-btn" onClick={() => { socket.emit('skip_property'); onKapat(); }}>
              {acikArtirmaVar ? '🔨 İSTEMİYORUM (MÜZAYEDEYE ÇIKAR)' : '⏭️ İSTEMİYORUM (PAS GEÇ)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2) ÖDEME MODALI (kira / vergi / ceza — tıklayarak ödenir)
// ---------------------------------------------------------------------------
export function OdemeModali({ activePaymentModal, gameState, myId, onKapat, onMalvarligiAc }) {
  if (!activePaymentModal || activePaymentModal.playerId !== myId) return null;

  const ben = gameState?.players?.find(p => p.id === myId);
  const param = ben?.money || 0;
  const tutar = activePaymentModal.amount;
  const yetmiyor = param < tutar;

  return (
    <div className="property-offer-overlay">
      <div className="property-offer-modal" style={{ borderTop: '8px solid #e84118' }}>
        <div className="offer-header" style={{ backgroundColor: '#e84118' }}>
          <span>💸 ÖDEME YAPILMASI GEREKİYOR</span>
          <h2>{activePaymentModal.reason}</h2>
        </div>
        <div className="offer-body">
          <div className="offer-price-tag" style={{ color: '#e84118', background: 'rgba(232,65,24,0.1)' }}>${tutar}</div>
          <p style={{ fontSize: '1.02rem', fontWeight: 600, color: '#2f3542', margin: '12px 0' }}>
            <strong>{activePaymentModal.squareName}</strong> hanesine geldiniz.<br />
            <strong style={{ color: '#e84118' }}>{activePaymentModal.recipientName}</strong> alıcısına <strong>${tutar}</strong> ödemeniz gerekiyor!
          </p>

          {activePaymentModal.isUtility && (
            <div style={{ background: 'linear-gradient(135deg, #1e272e, #2f3542)', border: '2px solid #00cec9', borderRadius: '16px', padding: '14px', margin: '10px 0', color: '#fff', textAlign: 'center' }}>
              <div style={{ display: 'inline-block', background: 'rgba(0, 206, 201, 0.2)', color: '#00cec9', padding: '4px 12px', borderRadius: '20px', fontWeight: 900, fontSize: '0.78rem', marginBottom: '10px' }}>
                ⚡ ZAR EFEKTİYLE TESİS KİRASI
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', flexWrap: 'wrap', fontWeight: 900 }}>
                <span style={{ background: '#fff', color: '#2d3436', padding: '8px 12px', borderRadius: '12px' }}>🎲 {activePaymentModal.dice1 || '?'} + {activePaymentModal.dice2 || '?'} = {activePaymentModal.diceTotal || '?'}</span>
                <span style={{ color: '#747d8c' }}>×</span>
                <span style={{ background: 'linear-gradient(135deg, #e84118, #c23616)', color: '#fff', padding: '8px 12px', borderRadius: '12px' }}>{activePaymentModal.multiplier || 4}x Çarpan</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: '#ced6e0', marginTop: '10px', lineHeight: 1.45 }}>
                {activePaymentModal.utilsCount === 2
                  ? `👑 Mülk sahibi İKİ tesise de sahip: kira zar toplamının 10 KATI ($${tutar}) oldu!`
                  : `💡 Tek tesis: kira zar toplamının 4 KATI ($${tutar}) olarak hesaplandı.`}
              </div>
            </div>
          )}

          {yetmiyor && (
            <div style={{ background: '#fff5f5', border: '1.5px solid #feb2b2', padding: '12px 16px', borderRadius: '14px', color: '#c53030', fontWeight: 700, margin: '10px 0', fontSize: '0.9rem', textAlign: 'left', lineHeight: '1.45' }}>
              💡 <strong>NAKİTİNİZ YETERSİZ (${param} / ${tutar}):</strong> Hemen iflas etmeyin! <strong>"🏘️ Malvarlığını Yönet"</strong> ile ev satabilir veya tapunuzu ipotek edip nakit toplayabilirsiniz.
            </div>
          )}

          <div className="offer-buttons" style={{ flexDirection: 'column', gap: '10px', justifyContent: 'center' }}>
            <button
              className="buy-btn"
              disabled={yetmiyor}
              style={{
                background: yetmiyor ? '#b2bec3' : 'linear-gradient(135deg, #2ed573, #26de81)',
                boxShadow: yetmiyor ? 'none' : '0 8px 25px rgba(46, 213, 115, 0.5)',
                padding: '15px 30px', fontSize: '1.1rem', width: '100%',
                cursor: yetmiyor ? 'not-allowed' : 'pointer'
              }}
              onClick={() => {
                if (!yetmiyor) {
                  soundManager.playCoin();
                  socket.emit('pay_pending_payment');
                  onKapat();
                }
              }}
            >
              {yetmiyor ? `❌ NAKİT YETERSİZ (${param} / ${tutar})` : `💸 $${tutar} ÖDE VE DEVAM ET`}
            </button>

            <button
              type="button"
              onClick={() => { soundManager.playClick(); onMalvarligiAc(); }}
              style={{ background: 'linear-gradient(135deg, #0984e3, #74b9ff)', color: '#fff', border: 'none', padding: '13px 20px', borderRadius: '12px', fontWeight: 800, fontSize: '0.95rem', cursor: 'pointer', width: '100%', boxShadow: '0 4px 15px rgba(9, 132, 227, 0.35)' }}
            >
              🏘️ MALVARLIĞINI YÖNET &amp; NAKİT TOPLA
            </button>

            {yetmiyor && (
              <button
                onClick={() => { soundManager.playClick(); socket.emit('declare_bankruptcy'); }}
                style={{ background: 'rgba(235, 77, 75, 0.15)', border: '1.5px solid #eb4d4b', color: '#eb4d4b', padding: '12px 20px', fontSize: '0.92rem', width: '100%', cursor: 'pointer', borderRadius: '12px', fontWeight: 700, boxShadow: 'none' }}
              >
                💥 PARAM YETMİYOR / İFLAS ET (OYUNDAN ÇEKİL)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3) ŞANS / KAMU FONU KARTI (3D açılma animasyonlu)
// ---------------------------------------------------------------------------
export function KartModali({ drawnCard, cardFlipping, onKapat }) {
  if (!drawnCard) return null;

  return (
    <div className="card-drawn-overlay" onClick={onKapat}>
      <div className={`card-3d-scene ${cardFlipping ? 'is-flipping' : 'flipped-open'}`} onClick={(e) => e.stopPropagation()}>
        <div className="card-3d-flipper">
          <div className={`card-back-face ${drawnCard.type}`}>
            <div className="card-back-pattern">
              <div className="card-back-emblem">
                {drawnCard.type === 'chance' ? '❓' : drawnCard.type === 'chest' ? '🎁' : '👑'}
              </div>
              <h3 className="card-back-title">
                {drawnCard.type === 'chance' ? 'ŞANS KARTI' : drawnCard.type === 'chest' ? 'KAMU FONU' : 'MONOPOLY'}
              </h3>
              <span className="card-back-subtitle">KART AÇILIYOR...</span>
            </div>
          </div>

          <div className={`card-drawn-modal card-front-face ${drawnCard.type}`}>
            <div className="card-drawn-header">
              <span>
                {drawnCard.type === 'chance' ? '❓ ŞANS KARTI' :
                 drawnCard.type === 'chest' ? '🎁 KAMU FONU KARTI' :
                 drawnCard.type === 'parking' ? '🚗 ÜCRETSİZ OTOPARK' :
                 drawnCard.type === 'tax' ? '💸 VERGİ ÖDEMESİ' :
                 drawnCard.type === 'jail' ? '🔒 KODES ALANI' :
                 drawnCard.type === 'go' ? '🚀 BAŞLANGIÇ NOKTASI' : '🎯 ÖZEL KARE'}
              </span>
              <h3>{drawnCard.playerName}</h3>
            </div>
            <div className="card-drawn-body">
              <div className="card-drawn-icon">{drawnCard.icon}</div>
              <h2 className="card-drawn-title">{drawnCard.title}</h2>
              <p className="card-drawn-desc">{drawnCard.description}</p>
              <div className={`card-amount-banner ${drawnCard.amountText?.includes('-') ? 'penalty' : 'reward'}`}>
                {drawnCard.amountText || 'TALİMATI UYGULA'}
              </div>
              <button className="card-drawn-btn" onClick={onKapat}>✓ KARTI KAPAT</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4) BANKA BİLDİRİMİ (sol alt köşe)
// ---------------------------------------------------------------------------
export function BankaBildirimi({ bankTx }) {
  if (!bankTx) return null;
  return (
    <div className="bank-tx-toast">
      <div style={{ fontSize: '0.84rem', color: '#fff', lineHeight: '1.45' }}>
        <span style={{ color: '#2ed573', fontWeight: 900 }}>
          {bankTx.type === 'salary' ? '🏛️ BANKA ÖDEMESİ: ' : '🏛️ BANKA TAHSİLATI: '}
        </span>
        <strong style={{ color: '#fff' }}>{bankTx.playerName}</strong>
        {bankTx.type === 'salary' ? ', bankadan ' : ', bankaya '}
        <strong style={{ color: '#2ed573' }}>${bankTx.amount}</strong>
        {bankTx.type === 'salary' ? ' aldı!' : ' ödedi!'}
        <span style={{ color: '#a4b0be', marginLeft: '5px' }}>({bankTx.reason})</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5) KURALLAR / YARDIM MODALI
// ---------------------------------------------------------------------------
export function KurallarModali({ acik, onKapat, kurallar }) {
  if (!acik) return null;

  const madde = (renk, baslik, icerik) => (
    <div style={{ background: '#f8f9fa', padding: '14px', borderRadius: '14px', borderLeft: `5px solid ${renk}` }}>
      <strong style={{ color: renk, display: 'block', marginBottom: '4px', fontSize: '1.02rem' }}>{baslik}</strong>
      {icerik}
    </div>
  );

  return (
    <div
      onClick={onKapat}
      style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.88)', WebkitBackdropFilter: 'blur(12px)', backdropFilter: 'blur(12px)', zIndex: 99999999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}
    >
      <div
        className="property-popup-card"
        style={{ maxWidth: '680px', width: '100%', maxHeight: '88vh', overflowY: 'auto', background: '#fff', borderRadius: '24px', boxShadow: '0 25px 60px rgba(0,0,0,0.6)', border: '2px solid rgba(0,0,0,0.08)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="property-popup-header special-header" style={{ position: 'relative', background: 'linear-gradient(135deg, #0984e3, #6c5ce7)', padding: '22px' }}>
          <button
            type="button"
            onClick={() => { soundManager.playClick(); onKapat(); }}
            style={{ position: 'absolute', top: '16px', right: '16px', background: 'rgba(255, 255, 255, 0.22)', color: '#fff', border: '1px solid rgba(255, 255, 255, 0.4)', width: '38px', height: '38px', borderRadius: '50%', fontSize: '1.25rem', fontWeight: 900, cursor: 'pointer', zIndex: 10, padding: 0, boxShadow: 'none' }}
          >
            ✕
          </button>
          <span className="property-popup-icon" style={{ fontSize: '2.5rem' }}>📖</span>
          <h3 className="property-popup-name" style={{ fontSize: '1.45rem', margin: '4px 0' }}>MONOPOLY KURALLAR &amp; YARDIM REHBERİ</h3>
          {kurallar && (
            <div style={{ fontSize: '0.85rem', opacity: 0.95, background: 'rgba(255,255,255,0.18)', display: 'inline-block', padding: '3px 12px', borderRadius: '12px', marginTop: '4px' }}>
              Bu masanın modu: <strong>{kurallar.modAdi}</strong>
            </div>
          )}
        </div>
        <div className="property-popup-body" style={{ textAlign: 'left', padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.92rem', color: '#2f3542', lineHeight: '1.55' }}>
          {kurallar && madde('#6c5ce7', '🎮 0. BU MASANIN AYARLARI',
            <>Başlangıç parası <strong>${kurallar.baslangicParasi}</strong>, geçiş maaşı <strong>${kurallar.gecisMaasi}</strong>, kefalet <strong>${kurallar.kefaletBedeli}</strong>.
            {kurallar.acikArtirma ? ' Açık artırma AÇIK.' : ' Açık artırma kapalı.'}
            {kurallar.otoparkIkramiyesi ? ' 🎰 Otopark İkramiyesi modu: vergiler ortada birikir, Otopark\'a gelen alır!' : ''}
            {kurallar.hizliOyun ? ' ⚡ Hızlı oyun: 2\'şer tapu dağıtıldı, otel için 3 ev yeter, İLK iflasta en zengin kazanır!' : ''}
            {kurallar.tamTurBonusu ? ' 🎯 Başlangıç\'ın tam üstünde durana çift maaş!' : ''}</>)}
          {madde('#00b894', '💰 1. BAŞLANGIÇ, MAAŞ & AMAÇ',
            <>Her oyuncu oyuna belirlenen bakiye ile başlar. Başlangıç (GO) noktasından her geçişte bankadan maaş alınır. Amaç: en çok varlığa sahip olmak ve rakipleri iflas ettirmek.</>)}
          {madde('#e84118', '🎲 2. ÇİFT ZAR & 3x ÇİFT KODES KURALI',
            <>Zarda çift atan oyuncu tekrar oynar. Ancak <strong>3 kez üst üste çift</strong> atarsanız doğrudan <strong>Kodes'e</strong> gönderilirsiniz!</>)}
          {madde('#6c5ce7', '🔒 3. KODESTEN ÇIKIŞ YOLLARI',
            <>Kodeste her tur ücretsiz çift zar deneyebilir veya kefalet ödeyip çıkabilirsiniz. Süre dolunca zorunlu ceza kesilir ve ilerlersiniz.</>)}
          {madde('#0984e3', '🏠 4. ARSA ALIMI & AÇIK ARTIRMA',
            <>Sahipsiz kareye gelen oyuncu satın alabilir. <strong>Almazsa (resmî kural) arsa AÇIK ARTIRMAYA çıkar</strong>: 15 saniye içinde en yüksek teklifi veren tapuyu kapar!</>)}
          {madde('#00cec9', '🏗️ 5. EŞİT İNŞAAT KURALI',
            <>Bir renk grubunun tüm arsalarına birer ev kurmadan herhangi birine ikinci ev kurulamaz. Satarken de tersi geçerlidir.</>)}
          {madde('#d35400', '🏦 6. İPOTEK & TAPU SATIŞI',
            <>Nakit lazımsa: binasız tapuyu <strong>ipotek edin</strong> (%50 bedel; kira işlemez, %10 faizle geri alınır) veya tapuyu bankaya satın (%50 bedel; sahipsiz kalır).</>)}
          {madde('#d63031', '💸 7. ÖDEMELER & İFLAS',
            <>Borcunuz nakitten fazlaysa hemen iflas etmeyin: ev satın, ipotek edin. Hiçbiri yetmiyorsa iflas edersiniz; tapularınız alacaklıya geçer. Son ayakta kalan oyunu kazanır ve <strong>istatistiklere galibiyet olarak işlenir</strong>.</>)}
          {madde('#2d3436', '🚗 8. ÜCRETSİZ OTOPARK',
            <>Klasik kurallarda burada hiçbir şey olmaz. "Otopark İkramiyesi" modunda ise vergiler ortada birikir ve buraya gelen hepsini alır!</>)}
          {madde('#e84393', '🎭 9. PİYON SİMGESİ',
            <>Üst menüdeki "🎭 Piyon Seç" ile simgenizi istediğiniz an değiştirebilirsiniz.</>)}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6) PİYON SİMGESİ DEĞİŞTİRME MODALI
// ---------------------------------------------------------------------------
export function IkonSecmeModali({ acik, onKapat, onSecildi }) {
  if (!acik) return null;
  const ikonlar = ['🚗', '🎩', '🐕', '🚢', '🐈', '🦖', '🍔', '🎸', '👑', '🚀', '💎', '🎲', '🍕', '⚽', '🤖', '👻'];

  return (
    <div
      onClick={onKapat}
      style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.85)', WebkitBackdropFilter: 'blur(10px)', backdropFilter: 'blur(10px)', zIndex: 99999999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}
    >
      <div
        style={{ background: '#fff', padding: '28px', borderRadius: '24px', textAlign: 'center', maxWidth: '480px', width: '100%', boxShadow: '0 25px 60px rgba(0,0,0,0.5)', border: '2px solid rgba(0,0,0,0.08)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ fontSize: '3rem', marginBottom: '6px' }}>🎭</div>
        <h3 style={{ margin: 0, color: '#2f3542', fontSize: '1.45rem', fontWeight: 900 }}>PİYON SİMGENİ SEÇ</h3>
        <p style={{ color: '#57606f', margin: '10px 0 20px 0', fontSize: '0.95rem' }}>
          Tahtadaki ve skor tablosundaki simgeni istediğin zaman değiştirebilirsin:
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '22px' }}>
          {ikonlar.map(icon => (
            <button
              key={icon}
              type="button"
              onClick={() => { soundManager.playClick(); onSecildi(icon); }}
              style={{ background: '#f1f2f6', border: '2px solid #dfe4ea', padding: '16px', borderRadius: '16px', fontSize: '2rem', cursor: 'pointer', transition: 'all 0.2s ease', boxShadow: 'none' }}
            >
              {icon}
            </button>
          ))}
        </div>
        <button
          onClick={onKapat}
          style={{ background: '#636e72', color: '#fff', border: 'none', padding: '12px 24px', borderRadius: '12px', fontWeight: 800, cursor: 'pointer', width: '100%' }}
        >
          Kapat
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7) MALVARLIĞI YÖNETİM MODALI (ev kur/sat, ipotek, tapu sat)
// ---------------------------------------------------------------------------
export function MalvarligiModali({ acik, onKapat, gameState, myId }) {
  if (!acik) return null;

  const ben = gameState?.players?.find(p => p.id === myId);
  const tapularim = boardData.filter(k => ben && ben.properties && ben.properties.includes(k.id));
  const otelEsigi = gameState?.kurallar?.otelEsigi || 5;
  const ipotekAcik = gameState?.kurallar?.ipotekAcik !== false;

  const btn = (renk, golge) => ({
    background: renk, color: '#fff', border: 'none', padding: '8px 12px',
    borderRadius: '10px', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer',
    boxShadow: golge || 'none'
  });

  return (
    <div
      onClick={onKapat}
      style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.88)', WebkitBackdropFilter: 'blur(12px)', backdropFilter: 'blur(12px)', zIndex: 99999999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}
    >
      <div
        style={{ background: '#fff', padding: '24px', borderRadius: '24px', maxWidth: '640px', width: '100%', maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 25px 60px rgba(0,0,0,0.6)', border: '2px solid rgba(0,0,0,0.08)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #f1f2f6', paddingBottom: '14px', marginBottom: '16px', gap: '10px', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0, color: '#2f3542', fontSize: '1.3rem', fontWeight: 900 }}>🏘️ TAPU &amp; BİNA YÖNETİMİ</h3>
            <div style={{ fontSize: '0.82rem', color: '#57606f', marginTop: '4px' }}>
              Ev/otel kur, sat, ipotek et veya tapunu bankaya sat
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.74rem', color: '#747d8c', fontWeight: 700 }}>NAKİT KASANIZ</div>
            <div style={{ fontSize: '1.4rem', color: '#2ed573', fontWeight: 900 }}>${ben?.money || 0}</div>
          </div>
        </div>

        {tapularim.length === 0 ? (
          <div style={{ padding: '30px', textAlign: 'center', color: '#a4b0be', fontWeight: 700, fontSize: '1rem' }}>
            Henüz sahip olduğunuz bir tapu bulunmuyor.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {tapularim.map(kare => {
              const tamSet = kare.color && boardData
                .filter(s => s.type === 'property' && s.color === kare.color)
                .every(s => ben?.properties?.includes(s.id));
              const evSayisi = (tamSet && gameState?.houses && gameState.houses[kare.id]) || 0;
              const ipotekli = (gameState?.mortgaged && gameState.mortgaged[kare.id]) || false;
              const ipotekBedeli = Math.round(kare.price * 0.5);
              const ipotekKaldirma = Math.round(kare.price * 0.5 * 1.1);
              const evSatisBedeli = Math.round((kare.housePrice || 100) * 0.5);

              return (
                <div
                  key={kare.id}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '13px 15px', background: ipotekli ? '#fff5f5' : '#f8f9fa',
                    borderRadius: '16px', border: ipotekli ? '2px dashed #feb2b2' : '1px solid #dfe4ea',
                    gap: '12px', flexWrap: 'wrap'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {kare.color && <div style={{ width: '20px', height: '36px', borderRadius: '6px', backgroundColor: kare.color, boxShadow: '0 2px 5px rgba(0,0,0,0.2)' }} />}
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#2f3542' }}>
                        {kare.name}
                        {ipotekli && <span style={{ color: '#d63031', fontSize: '0.72rem', marginLeft: '8px', background: '#ffeaa7', padding: '2px 8px', borderRadius: '6px', fontWeight: 800 }}>⚠️ İPOTEKLİ</span>}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#747d8c', marginTop: '2px' }}>
                        Bedel: <strong>${kare.price}</strong>
                        {tamSet && <span> | Bina: <strong>{evSayisi >= otelEsigi ? '🏨 Otel' : `${evSayisi} Ev`}</strong></span>}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap' }}>
                    {tamSet && !ipotekli && evSayisi < otelEsigi && (
                      <>
                        <button style={btn('linear-gradient(135deg, #00b894, #00cec9)', '0 3px 8px rgba(0,184,148,0.3)')} onClick={() => { soundManager.playCoin(); socket.emit('upgrade_property', { squareId: kare.id }); }}>
                          🏗️ +1 Ev (${kare.housePrice || 100})
                        </button>
                        <button style={btn('linear-gradient(135deg, #0984e3, #74b9ff)', '0 3px 8px rgba(9,132,227,0.3)')} onClick={() => { soundManager.playCoin(); socket.emit('upgrade_color_group', { color: kare.color }); }}>
                          ✨ Gruba 1'er Ev
                        </button>
                      </>
                    )}
                    {evSayisi > 0 && (
                      <button style={btn('#e17055')} onClick={() => { soundManager.playCoin(); socket.emit('downgrade_property', { squareId: kare.id }); }}>
                        🏠 1 Ev Sat (+${evSatisBedeli})
                      </button>
                    )}
                    {evSayisi === 0 && !ipotekli && ipotekAcik && (
                      <button style={btn('linear-gradient(135deg, #636e72, #b2bec3)')} onClick={() => { soundManager.playCoin(); socket.emit('mortgage_property', { squareId: kare.id }); }}>
                        🏦 İpotek Et (+${ipotekBedeli})
                      </button>
                    )}
                    {ipotekli && (
                      <button style={btn('linear-gradient(135deg, #0984e3, #74b9ff)')} onClick={() => { soundManager.playCoin(); socket.emit('unmortgage_property', { squareId: kare.id }); }}>
                        🔓 İpoteği Kaldır (${ipotekKaldirma})
                      </button>
                    )}
                    {evSayisi === 0 && !ipotekli && (
                      <button style={btn('#d63031')} onClick={() => { soundManager.playCoin(); socket.emit('sell_property_to_bank', { squareId: kare.id }); }}>
                        💰 Bankaya Sat (+${ipotekBedeli})
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onKapat}
          style={{ marginTop: '20px', background: 'linear-gradient(135deg, #2ed573, #26de81)', color: '#fff', border: 'none', padding: '14px', borderRadius: '14px', fontWeight: 900, fontSize: '1rem', cursor: 'pointer', width: '100%', boxShadow: '0 8px 20px rgba(46, 213, 115, 0.4)' }}
        >
          ✔ Yönetimi Kapat
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 8) MASA DAVETİ MODALI
// ---------------------------------------------------------------------------
export function DavetModali({ pendingInvite, onKabul, onRed }) {
  if (!pendingInvite) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.65)', WebkitBackdropFilter: 'blur(8px)', backdropFilter: 'blur(8px)', zIndex: 11000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
      <div style={{ background: '#fff', padding: '30px', borderRadius: '22px', textAlign: 'center', maxWidth: '440px', width: '100%', boxShadow: '0 15px 40px rgba(0,0,0,0.3)', border: '4px solid #00cec9' }}>
        <div style={{ fontSize: '3.2rem', marginBottom: '10px' }}>💌</div>
        <h2 style={{ margin: 0, color: '#2f3542', fontSize: '1.45rem', fontWeight: 900 }}>MASA DAVETİ ALDINIZ!</h2>
        <p style={{ color: '#57606f', margin: '15px 0 22px 0', fontSize: '1rem', lineHeight: '1.5' }}>
          <strong>{pendingInvite.senderIcon} {pendingInvite.senderName}</strong>, sizi <strong>"{pendingInvite.roomName}"</strong> masasına davet ediyor. Katılmak ister misiniz?
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <button
            onClick={onKabul}
            style={{ background: 'linear-gradient(135deg, #00b894, #00cec9)', color: '#fff', border: 'none', padding: '12px 22px', borderRadius: '12px', fontWeight: 800, fontSize: '0.95rem', cursor: 'pointer', boxShadow: '0 4px 12px rgba(0, 184, 148, 0.4)' }}
          >
            🚀 Kabul Et &amp; Otur
          </button>
          <button
            onClick={onRed}
            style={{ background: '#dfe6e9', color: '#2d3436', border: 'none', padding: '12px 18px', borderRadius: '12px', fontWeight: 700, fontSize: '0.95rem', cursor: 'pointer' }}
          >
            ✕ Reddet
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 9) ONAY MODALI (masadan ayrılma / masa kapatma gibi geri dönüşsüz işler)
// ---------------------------------------------------------------------------
export function OnayModali({ acik, baslik, mesaj, onaylaMetni, onOnay, onVazgec }) {
  if (!acik) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.9)', zIndex: 10000025, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div style={{ background: 'linear-gradient(135deg, #2d3436, #1e272e)', width: '90%', maxWidth: '460px', borderRadius: '24px', padding: '28px', boxShadow: '0 25px 60px rgba(0,0,0,0.7)', border: '2px solid #e17055', textAlign: 'center', color: '#fff' }}>
        <div style={{ fontSize: '3.2rem', marginBottom: '10px' }}>⚠️</div>
        <h2 style={{ margin: '0 0 12px 0', fontSize: '1.3rem', fontWeight: 900, color: '#ff7675' }}>{baslik}</h2>
        <p style={{ color: '#ced6e0', fontSize: '0.94rem', lineHeight: '1.6', marginBottom: '22px' }}>{mesaj}</p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={onVazgec}
            style={{ background: 'rgba(255, 255, 255, 0.15)', color: '#fff', border: '1px solid rgba(255, 255, 255, 0.3)', padding: '12px 20px', borderRadius: '14px', fontWeight: 800, cursor: 'pointer', flex: 1 }}
          >
            ❌ Vazgeç
          </button>
          <button
            type="button"
            onClick={onOnay}
            style={{ background: 'linear-gradient(135deg, #d63031, #ff7675)', color: '#fff', border: 'none', padding: '12px 20px', borderRadius: '14px', fontWeight: 900, cursor: 'pointer', flex: 1, boxShadow: '0 6px 18px rgba(214, 48, 49, 0.5)' }}
          >
            {onaylaMetni || 'Evet, Devam Et'}
          </button>
        </div>
      </div>
    </div>
  );
}
