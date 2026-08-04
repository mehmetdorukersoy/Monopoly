import React, { useState, useEffect, useRef } from 'react';
import { boardData } from '../boardData';
import { soundManager } from '../utils/soundManager';
import './Board.css';

function getGridPosition(id) {
  if (id === 0) return { gridRow: 11, gridColumn: 11 };
  if (id >= 1 && id <= 9) return { gridRow: 11, gridColumn: 11 - id };
  if (id === 10) return { gridRow: 11, gridColumn: 1 };
  if (id >= 11 && id <= 19) return { gridRow: 11 - (id - 10), gridColumn: 1 };
  if (id === 20) return { gridRow: 1, gridColumn: 1 };
  if (id >= 21 && id <= 29) return { gridRow: 1, gridColumn: 1 + (id - 20) };
  if (id === 30) return { gridRow: 1, gridColumn: 11 };
  if (id >= 31 && id <= 39) return { gridRow: 1 + (id - 30), gridColumn: 11 };
  return { gridRow: 1, gridColumn: 1 };
}

// 3D Zar Yüzü Bileşeni (Noktalı)
function DieFace({ number }) {
  const getDots = (num) => {
    switch (num) {
      case 1: return ['center'];
      case 2: return ['top-left', 'bottom-right'];
      case 3: return ['top-left', 'center', 'bottom-right'];
      case 4: return ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
      case 5: return ['top-left', 'top-right', 'center', 'bottom-left', 'bottom-right'];
      case 6: return ['top-left', 'top-right', 'middle-left', 'middle-right', 'bottom-left', 'bottom-right'];
      default: return ['center'];
    }
  };

  const dots = getDots(number);

  return (
    <div className="die-face-box">
      {dots.map((pos, i) => (
        <span key={i} className={`die-dot dot-${pos}`} />
      ))}
    </div>
  );
}

// Şık Yüzen Zar Bildirim Efekti (Ekranı Küçültmeyen / Şekil Bozmayan 2D HUD Katman)
function DiceOverlay({ diceResult }) {
  const [spinning, setSpinning] = useState(true);
  const [randomFace1, setRandomFace1] = useState(1);
  const [randomFace2, setRandomFace2] = useState(1);

  useEffect(() => {
    if (!diceResult) return;
    setSpinning(true);
    soundManager.playDiceRoll();

    const spinInterval = setInterval(() => {
      setRandomFace1(Math.floor(Math.random() * 6) + 1);
      setRandomFace2(Math.floor(Math.random() * 6) + 1);
    }, 80);

    const timer = setTimeout(() => {
      clearInterval(spinInterval);
      setSpinning(false);
      soundManager.playDiceLand();
    }, 650);

    return () => {
      clearInterval(spinInterval);
      clearTimeout(timer);
    };
  }, [diceResult]);

  if (!diceResult) return null;

  return (
    <div style={{
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate3d(-50%, -50%, 0)',
      WebkitTransform: 'translate3d(-50%, -50%, 0)',
      zIndex: 99999999,
      pointerEvents: 'none',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '92%',
      maxWidth: '360px'
    }}>
      <div style={{
        background: 'rgba(15, 23, 42, 0.96)',
        WebkitBackdropFilter: 'blur(20px)', backdropFilter: 'blur(20px)',
        padding: '12px 18px',
        borderRadius: '20px',
        border: '2px solid rgba(255, 255, 255, 0.3)',
        boxShadow: '0 15px 40px rgba(0, 0, 0, 0.7), 0 0 25px rgba(9, 132, 227, 0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '12px',
        color: '#fff',
        fontWeight: 800,
        fontSize: '1rem',
        width: '100%',
        boxSizing: 'border-box'
      }}>
        {/* Gerçek zar görünümü: dönerken die-spin, durunca die-land animasyonu */}
        <div className="dice-pair">
          <div className={`die-wrapper ${spinning ? 'die-spin-1' : 'die-land'}`}>
            <DieFace number={spinning ? randomFace1 : diceResult.dice1} />
          </div>
          <div className={`die-wrapper ${spinning ? 'die-spin-2' : 'die-land'}`}>
            <DieFace number={spinning ? randomFace2 : diceResult.dice2} />
          </div>
        </div>
        <div style={{ textAlign: 'left', minWidth: 0, flex: 1 }}>
          <span style={{ color: '#74b9ff', display: 'block', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {diceResult.playerName} Attı
          </span>
          <span style={{ fontSize: '1.05rem', fontWeight: 900, whiteSpace: 'nowrap' }}>
            {spinning ? 'Zarlar Dökülüyor...' : `Toplam: ${diceResult.total} ${diceResult.dice1 === diceResult.dice2 ? '(ÇİFT!)' : ''}`}
          </span>
        </div>
      </div>
    </div>
  );
}

const hasFullColorSetFront = (playerProps, color) => {
  if (!playerProps || !color) return false;
  const colorSquares = boardData.filter(sq => sq.type === 'property' && sq.color === color);
  if (colorSquares.length === 0) return false;
  return colorSquares.every(sq => playerProps.includes(sq.id));
};

function PropertyDetailPopup({ square, onClose, isPinned, players, gameState, myId, socket }) {
  if (!square) return null;

  const owner = players?.find(p => p.properties && p.properties.includes(square.id));
  const isOwnerMe = owner && myId && owner.id === myId;
  const hasSet = owner && hasFullColorSetFront(owner.properties, square.color);
  const houseCount = (hasSet && gameState?.houses && gameState.houses[square.id]) || 0;
  // Otel eşiği masanın kurallarından gelir (hızlı oyunda 4, klasikte 5).
  const otelEsigi = gameState?.kurallar?.otelEsigi || 5;

  return (
    <div className="property-popup-overlay">
      <div className="property-popup-card">
        {square.color ? (
          <div className="property-popup-header" style={{ backgroundColor: square.color }}>
            <span className="deed-title">TAPU SENEDİ</span>
            <h3 className="property-popup-name">{square.name}</h3>
          </div>
        ) : (
          <div className="property-popup-header special-header">
            <span className="property-popup-icon">{square.icon || "🎲"}</span>
            <h3 className="property-popup-name">{square.name}</h3>
          </div>
        )}

        <div className="property-popup-body">
          {square.type === 'property' && (
            <>
              <div className="popup-price-badge">FİYAT: ${square.price}</div>
              <div className="rent-table">
                <div className="rent-row"><span>İlk Kira Bedeli</span><strong>${square.rent ? square.rent[0] : Math.round(square.price * 0.1)}</strong></div>
                <div className="rent-row"><span>Tam Set (Monopoly)</span><strong>${square.rent ? square.rent[0] * 2 : Math.round(square.price * 0.2)}</strong></div>
                <div className="rent-row"><span>1 Ev ile</span><strong>${square.rent ? square.rent[1] : Math.round(square.price * 0.5)}</strong></div>
                <div className="rent-row"><span>2 Ev ile</span><strong>${square.rent ? square.rent[2] : Math.round(square.price * 1.5)}</strong></div>
                <div className="rent-row"><span>3 Ev ile</span><strong>${square.rent ? square.rent[3] : Math.round(square.price * 3.5)}</strong></div>
                <div className="rent-row"><span>4 Ev ile</span><strong>${square.rent ? square.rent[4] : Math.round(square.price * 4.5)}</strong></div>
                <div className="rent-row"><span>OTEL ile</span><strong style={{color: '#d63031'}}>${square.rent ? square.rent[5] : Math.round(square.price * 5.5)}</strong></div>
              </div>
              <div className="popup-divider"></div>
              <div className="rent-table mini">
                <div className="rent-row"><span>Ev / Otel Maliyeti (Adet)</span><strong>${square.housePrice || 100}</strong></div>
                <div className="rent-row"><span>İpotek Değeri</span><strong>${Math.round(square.price * 0.5)}</strong></div>
              </div>
            </>
          )}

          {square.type === 'station' && (
            <>
              <div className="popup-price-badge">FİYAT: ${square.price}</div>
              <div className="rent-table">
                <div className="rent-row"><span>1 İstasyon Sahibiyseniz</span><strong>$25</strong></div>
                <div className="rent-row"><span>2 İstasyon Sahibiyseniz</span><strong>$50</strong></div>
                <div className="rent-row"><span>3 İstasyon Sahibiyseniz</span><strong>$100</strong></div>
                <div className="rent-row"><span>4 İstasyon Sahibiyseniz</span><strong>$200</strong></div>
              </div>
              <div className="popup-divider"></div>
              <div className="rent-table mini">
                <div className="rent-row"><span>İpotek Değeri</span><strong>$100</strong></div>
              </div>
            </>
          )}

          {square.type === 'utility' && (
            <>
              <div className="popup-price-badge">FİYAT: ${square.price}</div>
              <div className="rent-table">
                <div className="rent-row" style={{flexDirection: 'column', textAlign: 'center', gap: '8px'}}>
                  <span>🎲 1 Tesis Sahibiyseniz: <strong>Zar Efekti (Zar Toplamı x 4)</strong></span>
                  <span>⚡ 2 Tesis Sahibiyseniz: <strong>Zar Efekti (Zar Toplamı x 10)</strong></span>
                </div>
              </div>
            </>
          )}

          {square.type === 'tax' && (
            <div className="popup-special-desc">
              <div className="popup-price-badge">VERGİ: ${square.price}</div>
              <p>Bu alana geldiğinizde bankaya <strong>${square.price}</strong> vergi ödemek zorundasınız.</p>
            </div>
          )}

          {['go', 'jail', 'parking', 'gotojail', 'chance', 'chest'].includes(square.type) && (
            <div className="popup-special-desc">
              {square.type === 'go' && <p>Başlangıç noktasından her geçtiğinizde bankadan <strong>$200 maaş</strong> alırsınız!</p>}
              {square.type === 'jail' && <p>Sadece ziyaretçisiniz. Hapiste değilseniz endişelenmeyin!</p>}
              {square.type === 'parking' && <p>Ücretsiz otopark alanı! Burada hiçbir ücret ödemez, sadece dinlenirsiniz.</p>}
              {square.type === 'gotojail' && <p>Doğruca Kodes'e gidilir! Başlangıç noktasından geçseniz bile maaş alamazsınız.</p>}
              {square.type === 'chance' && <p>Şans kartı çekilir ve kartta yazan sürpriz talimat uygulanır!</p>}
              {square.type === 'chest' && <p>Kamu Fonu kartı çekilir ve karttaki toplumsal talimat uygulanır!</p>}
            </div>
          )}

          {(() => {
            const isMortgaged = gameState?.mortgaged && gameState.mortgaged[square.id];
            return (
              <>
                <div className="popup-owner-status">
                  <span>Mülkiyet: </span>
                  <strong>{owner ? owner.name : (square.price ? '🟢 Sahipsiz (Alınabilir)' : '🏛️ Kamu Alanı')}</strong>
                </div>

                {isMortgaged && (
                  <div style={{ marginTop: '8px', padding: '6px 10px', background: '#ffeaa7', color: '#d63031', borderRadius: '8px', fontSize: '0.82rem', textAlign: 'center', fontWeight: 800, border: '1px solid #fab1a0' }}>
                    🏦 İPOTEKLİ MÜLK — Kira Alınamaz
                  </div>
                )}

                {square.type === 'property' && owner && !isMortgaged && hasSet && (
                  <div style={{ marginTop: '8px', fontSize: '0.85rem', color: '#2f3542', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f1f2f6', padding: '6px 10px', borderRadius: '8px' }}>
                    <span>Arsa Seviyesi:</span>
                    <strong>{houseCount >= otelEsigi ? '🏨 OTEL' : (houseCount > 0 ? `🏠 ${houseCount} Ev` : '0 Ev')}</strong>
                  </div>
                )}

                {isOwnerMe && (['property', 'station', 'utility'].includes(square.type)) && (
                  <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {isMortgaged ? (
                      <button
                        style={{
                          background: 'linear-gradient(135deg, #0984e3, #74b9ff)',
                          color: '#fff',
                          border: 'none',
                          padding: '10px 18px',
                          borderRadius: '10px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          width: '100%',
                          boxShadow: '0 4px 12px rgba(9, 132, 227, 0.35)',
                          fontSize: '0.9rem'
                        }}
                        onClick={() => {
                          if (socket) socket.emit('unmortgage_property', { squareId: square.id });
                        }}
                      >
                        🔓 İpoteği Kaldır (${Math.round(square.price * 0.5 * 1.1)})
                      </button>
                    ) : (
                      <>
                        {square.type === 'property' && hasSet && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', background: 'rgba(0, 184, 148, 0.1)', padding: '10px', borderRadius: '12px', border: '1px solid rgba(0, 184, 148, 0.3)' }}>
                            <div style={{ fontSize: '0.8rem', color: '#00b894', fontWeight: 800, textAlign: 'center' }}>
                              👑 TAM SET (Otomatik Eşit İnşaat Aktif)
                            </div>
                            <button
                              style={{
                                background: houseCount >= otelEsigi ? '#b2bec3' : 'linear-gradient(135deg, #00b894, #00cec9)',
                                color: '#fff',
                                border: 'none',
                                padding: '10px 14px',
                                borderRadius: '10px',
                                fontWeight: 800,
                                cursor: houseCount >= otelEsigi ? 'not-allowed' : 'pointer',
                                width: '100%',
                                boxShadow: houseCount >= otelEsigi ? 'none' : '0 4px 12px rgba(0, 184, 148, 0.35)',
                                fontSize: '0.88rem'
                              }}
                              disabled={houseCount >= otelEsigi}
                              onClick={() => {
                                if (socket && houseCount < otelEsigi) socket.emit('upgrade_property', { squareId: square.id });
                              }}
                            >
                              {houseCount >= otelEsigi ? '🏨 Maksimum Seviye (OTEL)' : `🏗️ +1 Ev / Otel Kur ($${square.housePrice || 100})`}
                            </button>
                            {houseCount < otelEsigi && (
                              <button
                                style={{
                                  background: 'linear-gradient(135deg, #0984e3, #74b9ff)',
                                  color: '#fff',
                                  border: 'none',
                                  padding: '9px 14px',
                                  borderRadius: '10px',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  width: '100%',
                                  boxShadow: '0 4px 12px rgba(9, 132, 227, 0.35)',
                                  fontSize: '0.84rem'
                                }}
                                onClick={() => {
                                  if (socket) socket.emit('upgrade_color_group', { color: square.color });
                                }}
                              >
                                ✨ Tüm Renk Grubuna 1'er Ev Kur
                              </button>
                            )}
                          </div>
                        )}

                        {square.type === 'property' && houseCount > 0 && (
                          <button
                            style={{
                              background: 'linear-gradient(135deg, #e17055, #fab1a0)',
                              color: '#fff',
                              border: 'none',
                              padding: '10px 18px',
                              borderRadius: '10px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              width: '100%',
                              fontSize: '0.88rem'
                            }}
                            onClick={() => {
                              if (socket) socket.emit('downgrade_property', { squareId: square.id });
                            }}
                          >
                            🏠 1 Ev/Otel Bankaya Sat (+${Math.round((square.housePrice || 100) * 0.5)})
                          </button>
                        )}

                        {houseCount === 0 && (
                          <>
                            <button
                              style={{
                                background: 'linear-gradient(135deg, #636e72, #b2bec3)',
                                color: '#fff',
                                border: 'none',
                                padding: '10px 18px',
                                borderRadius: '10px',
                                fontWeight: 800,
                                cursor: 'pointer',
                                width: '100%',
                                fontSize: '0.85rem'
                              }}
                              onClick={() => {
                                if (socket) socket.emit('mortgage_property', { squareId: square.id });
                              }}
                            >
                              🏦 Bankaya İpotek Et (+${Math.round(square.price * 0.5)})
                            </button>
                            <button
                              style={{
                                background: 'linear-gradient(135deg, #d63031, #ff7675)',
                                color: '#fff',
                                border: 'none',
                                padding: '10px 18px',
                                borderRadius: '10px',
                                fontWeight: 800,
                                cursor: 'pointer',
                                width: '100%',
                                fontSize: '0.85rem'
                              }}
                              onClick={() => {
                                if (window.confirm(`${square.name} tapusunu $${Math.round(square.price * 0.5)} bedelle bankaya satmak istediğinize emin misiniz?`)) {
                                  if (socket) socket.emit('sell_property_to_bank', { squareId: square.id });
                                }
                              }}
                            >
                              💰 Tapuyu Bankaya Sat (+${Math.round(square.price * 0.5)})
                            </button>
                          </>
                        )}

                        {square.type === 'property' && !hasSet && houseCount === 0 && (
                          <div style={{ padding: '8px 10px', background: '#fff3cd', color: '#856404', borderRadius: '8px', fontSize: '0.78rem', textAlign: 'center', fontWeight: 700, border: '1px solid #ffeeba' }}>
                            ℹ️ Ev / Otel yükseltmek için bu rengin tüm tapularına (Tam Set) sahip olmalısınız.
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </div>

        {isPinned && onClose && (
          <button className="popup-close-btn" onClick={(e) => { e.stopPropagation(); onClose(); }}>
            ✕ Kapat
          </button>
        )}
      </div>
    </div>
  );
}

export default function Board({ players, diceResult, gameState, socket, myId }) {
  const [visualPositions, setVisualPositions] = useState({});
  const [hoveredSquare, setHoveredSquare] = useState(null);
  const [clickedSquare, setClickedSquare] = useState(null);
  // Tahta karelerindeki 🏨/🏠 göstergesi için otel eşiği (hızlı oyunda 4).
  const otelEsigiTahta = gameState?.kurallar?.otelEsigi || 5;

  const targetPositionsRef = useRef({});
  const diceResultRef = useRef(null);
  const playersRef = useRef(players);

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  useEffect(() => {
    diceResultRef.current = diceResult;
  }, [diceResult]);

  // Oyuncuların gerçek (hedef) pozisyonlarını kaydet
  useEffect(() => {
    if (!players) return;
    players.forEach(p => {
      targetPositionsRef.current[p.id] = p.position;
    });
  }, [players]);

  // Yeni bağlanan VEYA oyun başlangıcındaki (position 0 ve zar atılmamış) oyuncuları dönüp dolaşmadan hemen 0'a yerleştir
  useEffect(() => {
    if (!players) return;
    setVisualPositions(prev => {
      const next = { ...prev };
      let changed = false;
      players.forEach(p => {
        if (next[p.id] === undefined || (p.position === 0 && !diceResult && prev[p.id] !== 0)) {
          next[p.id] = p.position;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [players, diceResult]);

  // Kesintisiz ve Çakışmayan Piyon Hareket Motoru (Her adım 180ms)
  useEffect(() => {
    const interval = setInterval(() => {
      setVisualPositions(prev => {
        // İLK ÖNCE ZAR ATILSIN SONRA PİYON İLERLESİN:
        // Eğer zar ekrandaysa (zar animasyonu dönüyorsa), piyon zar ekrandan kaybolana kadar (1350ms) HİÇ HAREKET ETMEZ!
        if (diceResultRef.current) return prev;

        let anyMoved = false;
        const next = { ...prev };

        Object.keys(targetPositionsRef.current).forEach(id => {
          const currentPos = prev[id];
          const targetPos = targetPositionsRef.current[id];

          if (currentPos !== undefined && targetPos !== undefined && currentPos !== targetPos) {
            // Eğer oyuncu Kodes'e (10) gönderilmişse VEYA Şans/Kamu Fonu kartıyla (isCardMove) bir yere ilerliyor/geri gidiyorsa:
            // Bütün tahtayı kare kare dolanmak yerine DİREKT OLARAK hedef kareye IŞINLA!
            const playerObj = playersRef.current?.find(p => String(p.id) === String(id));
            if ((playerObj?.inJail && targetPos === 10) || playerObj?.isCardMove) {
              next[id] = targetPos; // DİREKT OLARAK HEDEF KAREYE IŞINLA!
              soundManager.playPawnStep();
              anyMoved = true;
              return;
            }

            next[id] = (currentPos + 1) % 40; // Normal yürümelerde 1 kare ileri yürü
            soundManager.playPawnStep();
            anyMoved = true;
          }
        });

        return anyMoved ? next : prev;
      });
    }, 180);

    return () => clearInterval(interval);
  }, []);

  const activeSquare = clickedSquare || hoveredSquare;

  return (
    <>
      <div className="monopoly-board-grid" onClick={() => setClickedSquare(null)}>
        <div className="board-center-logo">
          <span style={{color: '#ff6b81'}}>M</span>ONOPOLY
        </div>
      
      {boardData.map((square) => {
        const { gridRow, gridColumn } = getGridPosition(square.id);
        
        const playersHere = players?.filter(p => visualPositions[p.id] === square.id) || [];

        let rotateClass = '';
        if (square.id > 0 && square.id < 10) rotateClass = 'bottom-row';
        else if (square.id > 10 && square.id < 20) rotateClass = 'left-col';
        else if (square.id > 20 && square.id < 30) rotateClass = 'top-row';
        else if (square.id > 30 && square.id < 40) rotateClass = 'right-col';
        else rotateClass = 'corner-square';

        return (
          <div 
            key={square.id} 
            className={`board-square ${rotateClass} ${activeSquare?.id === square.id ? 'active-highlight' : ''}`}
            style={{ gridRow, gridColumn }}
            onMouseEnter={() => setHoveredSquare(square)}
            onMouseLeave={() => setHoveredSquare(null)}
            onClick={(e) => {
              e.stopPropagation();
              setClickedSquare(square);
            }}
          >
            {square.color && (() => {
              const ownerPlayer = gameState?.players?.find(p => p.properties && p.properties.includes(square.id));
              const hasSet = ownerPlayer && hasFullColorSetFront(ownerPlayer.properties, square.color);
              const validHouses = (hasSet && gameState?.houses?.[square.id]) || 0;
              return (
                <div className="square-header" style={{ backgroundColor: square.color, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2px', flexWrap: 'wrap', overflow: 'hidden' }}>
                  {validHouses >= otelEsigiTahta ? (
                    <span style={{ fontSize: '0.75rem', background: '#d63031', color: '#fff', padding: '0px 2px', borderRadius: '3px', fontWeight: 900, lineHeight: 1 }}>🏨</span>
                  ) : (
                    Array.from({ length: validHouses }).map((_, i) => (
                      <span key={i} style={{ fontSize: '0.6rem', background: '#00b894', color: '#fff', padding: '0px 2px', borderRadius: '2px', lineHeight: 1 }}>🏠</span>
                    ))
                  )}
                </div>
              );
            })()}
            {square.type === 'chest' && (
              <div className="square-header chest-header" style={{
                backgroundColor: '#0984e3',
                color: '#ffffff',
                fontWeight: '900',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                letterSpacing: '0.6px',
                fontSize: '0.62rem',
                textShadow: '0 1px 2px rgba(0,0,0,0.4)',
                boxShadow: 'inset 0 0 5px rgba(0,0,0,0.2)'
              }}>
                KAMU FONU
              </div>
            )}
            {square.type === 'chance' && (
              <div className="square-header chance-header" style={{
                backgroundColor: '#e84393',
                color: '#ffffff',
                fontWeight: '900',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                letterSpacing: '0.6px',
                fontSize: '0.62rem',
                textShadow: '0 1px 2px rgba(0,0,0,0.4)',
                boxShadow: 'inset 0 0 5px rgba(0,0,0,0.2)'
              }}>
                ŞANS
              </div>
            )}
            {square.type === 'utility' && (
              <div className="square-header utility-header" style={{
                backgroundColor: square.id === 12 ? '#f39c12' : '#00a8ff',
                color: '#ffffff',
                fontWeight: '900',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                letterSpacing: '0.5px',
                fontSize: '0.56rem',
                textShadow: '0 1px 2px rgba(0,0,0,0.4)',
                boxShadow: 'inset 0 0 5px rgba(0,0,0,0.2)'
              }}>
                {square.id === 12 ? 'ELEKTRİK İDARESİ' : 'SULAR İDARESİ'}
              </div>
            )}
            <div className="square-content">
              <div className="square-name-container">
                <svg 
                  viewBox="0 0 100 24" 
                  style={{ 
                    width: '100%', 
                    height: '100%', 
                    display: 'block',
                    overflow: 'hidden'
                  }}
                >
                  <text
                    x="50"
                    y="20"
                    textAnchor="middle"
                    fill="#1e272e"
                    fontWeight="900"
                    fontSize={
                      square.name.length > 20 ? "16" :
                      square.name.length > 15 ? "18" : "21"
                    }
                    textLength="96"
                    lengthAdjust="spacingAndGlyphs"
                  >
                    {square.name.toUpperCase()}
                  </text>
                </svg>
              </div>
              {square.icon && <div className="square-icon">{square.icon}</div>}
              {square.price && <div className="square-price">${square.price}</div>}
            </div>
            
            {/* Piyonlar (Kare kare hoplayan animasyonlu) */}
            <div className="pawns-container">
              {playersHere.map(p => (
                <div 
                  key={`${p.id}-${visualPositions[p.id]}`} 
                  className="pawn pawn-hop" 
                  style={{ backgroundColor: p.color }}
                  title={p.name}
                >
                  <span className="pawn-initial">{p.icon || p.name.charAt(0).toUpperCase()}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>

      {/* 3D Dönen Zar Alanı (Ekran üzerinde sabit ve ızgaradan bağımsız katman) */}
      <DiceOverlay diceResult={diceResult} />

      {/* Tapu/Arsa Detay Kartı (Ekran üzerinde sabit ve ızgaradan bağımsız katman) */}
      {activeSquare && !diceResult && (
        <PropertyDetailPopup 
          square={activeSquare} 
          onClose={() => setClickedSquare(null)} 
          isPinned={!!clickedSquare}
          players={players} 
          gameState={gameState}
          myId={myId}
          socket={socket}
        />
      )}
    </>
  );
}
