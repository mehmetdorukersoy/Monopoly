// =============================================================================
// OYUN EKRANI — üst bilgi rozeti, oyuncular paneli, tahta, aksiyon paneli.
// (Mehmet'in düzeni korunmuştur; sadece bileşenlere ayrılıp hatalar giderildi.)
// =============================================================================
import { useState, useRef } from 'react';
import { socket } from '../baglanti';
import Board, { DiceOverlay } from '../components/Board';
import { boardData } from '../boardData';
import { soundManager } from '../utils/soundManager';

// Oyuncunun tapularını renk grubuna göre topla (sol paneldeki portföy).
const grupla = (tapular) => {
  if (!tapular || !tapular.length) return [];
  const gruplar = {};
  tapular.forEach(id => {
    const kare = boardData.find(s => s.id === id);
    if (!kare) return;
    const anahtar = kare.color || kare.type || 'diger';
    if (!gruplar[anahtar]) gruplar[anahtar] = { color: kare.color || '#57606f', type: kare.type, items: [] };
    gruplar[anahtar].items.push(kare);
  });
  return Object.values(gruplar);
};

const tamSetMi = (tapular, renk) => {
  if (!tapular || !renk) return false;
  const renkKareleri = boardData.filter(k => k.type === 'property' && k.color === renk);
  return renkKareleri.length > 0 && renkKareleri.every(k => tapular.includes(k.id));
};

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

export default function OyunEkrani({
  gameState, diceResult, logs, isRollingOrMoving, propertyOffer, auctionState,
  isMuted, volume, onSesAyar, onLobiyeDon, onMasaKapat, onIkonSec, onKurallarAc,
  onMalvarligiAc, onTapularAc, onIflasIstegi, onSohbetToggle, okunmamisMesaj = 0
}) {
  const [leftOpen, setLeftOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth > 900);
  const [rightOpen, setRightOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth > 900);
  const [showVolumePopup, setShowVolumePopup] = useState(false);

  const toggleLeft = () => {
    const yeni = !leftOpen;
    setLeftOpen(yeni);
    if (yeni && window.innerWidth <= 900) setRightOpen(false);
  };
  const toggleRight = () => {
    const yeni = !rightOpen;
    setRightOpen(yeni);
    if (yeni && window.innerWidth <= 900) setLeftOpen(false);
  };

  const activePlayer = gameState?.players[gameState?.turnIndex];
  const isMyTurn = activePlayer && activePlayer.id === socket.id;
  const kurallar = gameState?.kurallar;
  const otelEsigi = kurallar?.otelEsigi || 5;
  const ben = gameState?.players?.find(p => p.id === socket.id);
  const benimAdim = ben?.name || '';

  // Oyuncunun sahip olduğu tam renk setleri ve yükseltilebilir set sayısı
  const benimRenkler = [...new Set(
    (ben?.properties || [])
      .map(id => boardData.find(k => k.id === id))
      .filter(k => k && k.type === 'property' && k.color)
      .map(k => k.color)
  )];
  const tamSetSayisi = benimRenkler.filter(renk => tamSetMi(ben?.properties, renk)).length;
  const yukseltilebilirSetSayisi = benimRenkler.filter(renk => {
    if (!tamSetMi(ben?.properties, renk)) return false;
    const grup = boardData.filter(k => k.type === 'property' && k.color === renk);
    if (grup.some(k => gameState?.mortgaged?.[k.id])) return false;
    const evFiyati = grup[0]?.housePrice || 100;
    const otelDegil = grup.some(k => (gameState?.houses?.[k.id] || 0) < otelEsigi);
    return otelDegil && (ben?.money || 0) >= evFiyati;
  }).length;

  const lastRollClickRef = useRef(0);
  const handleRollDice = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const simdi = Date.now();
    if (simdi - lastRollClickRef.current < 1500) return;
    if (isRollingOrMoving || diceResult) return;
    lastRollClickRef.current = simdi;
    soundManager.playCoin();
    socket.emit('roll_dice');
  };

  const ustButon = (stil) => ({
    color: '#fff', border: 'none', padding: '3px 10px', borderRadius: '16px',
    fontWeight: 700, fontSize: '0.72rem', cursor: 'pointer', marginLeft: '4px',
    pointerEvents: 'auto', ...stil
  });

  return (
    <div className="app-container game-layout">
      {/* ÜST BİLGİ ROZETİ */}
      <div className="table-info-badge" style={{
        position: 'fixed', top: '6px', left: '50%', transform: 'translateX(-50%)',
        zIndex: 9999999, background: 'rgba(255, 255, 255, 0.98)', padding: '4px 14px',
        borderRadius: '35px', boxShadow: '0 4px 14px rgba(0,0,0,0.15)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', gap: '6px',
        border: '1px solid rgba(0,0,0,0.08)', fontWeight: 700, fontSize: '0.74rem',
        color: '#2f3542', flexWrap: 'wrap', maxWidth: 'min(94vw, 820px)', pointerEvents: 'auto'
      }}>
        <span>🏠 <strong>{gameState?.roomInfo?.name || 'Genel Masa'}</strong></span>
        {(() => {
          const rozet = kurallar && kurallar.mod !== 'klasik' ? modRozeti(kurallar.mod) : null;
          if (!rozet) return null;
          return (
            <span style={{ background: rozet.bg, color: rozet.renk, padding: '1px 8px', borderRadius: '10px', fontSize: '0.68rem', fontWeight: 800 }}>
              {rozet.etiket}
            </span>
          );
        })()}
        {kurallar?.otoparkIkramiyesi && (gameState?.otoparkKasasi || 0) > 0 && (
          <span style={{ background: '#fff4d6', color: '#b7791f', padding: '1px 8px', borderRadius: '10px', fontSize: '0.68rem', fontWeight: 800 }} title="Otopark'a gelen bu parayı alır!">
            🎰 Ortada: ${gameState.otoparkKasasi}
          </span>
        )}
        <span className="rozet-detay" style={{ color: '#ced6e0' }}>|</span>
        <span className="rozet-detay">👥 <strong>{gameState?.players?.length || 1} / {gameState?.roomInfo?.maxPlayers || 4}</strong></span>

        <button onClick={onLobiyeDon} style={ustButon({ background: '#ff4757', boxShadow: '0 2px 5px rgba(255,71,87,0.3)' })} title="Masadan ayrıl ve lobiye dön">
          🚪 Lobiye Dön
        </button>
        {onMasaKapat && (
          <button type="button" onClick={onMasaKapat} style={ustButon({ background: '#d63031', boxShadow: '0 2px 5px rgba(214,48,49,0.4)' })} title="Masayı Kapat ve Sil">
            🗑️ Masayı Kapat
          </button>
        )}

        {/* Ses ayarı */}
        <div style={{ position: 'relative', display: 'inline-block', marginLeft: '4px' }}>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); soundManager.playClick(); setShowVolumePopup(!showVolumePopup); }}
            style={{ background: isMuted ? '#e84118' : '#2ed573', color: '#fff', border: 'none', width: '26px', height: '26px', borderRadius: '50%', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'auto', padding: 0 }}
            title="Ses Ayarları"
          >
            {isMuted ? '🔇' : (volume < 30 ? '🔈' : (volume < 70 ? '🔉' : '🔊'))}
          </button>
          {showVolumePopup && (
            <>
              <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', zIndex: 999999990 }} onClick={(e) => { e.stopPropagation(); setShowVolumePopup(false); }} />
              <div style={{ position: 'absolute', top: '30px', right: '-10px', background: 'rgba(15, 23, 42, 0.95)', padding: '4px 8px', borderRadius: '20px', boxShadow: '0 8px 20px rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.18)', zIndex: 999999999, display: 'flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                {[['🔇 Hiç', 0], ['🔉 Orta', 50], ['🔊 Fazla', 100]].map(([etiket, deger]) => (
                  <button
                    key={deger}
                    type="button"
                    onClick={(e) => { e.stopPropagation(); soundManager.playClick(); onSesAyar(deger); setShowVolumePopup(false); }}
                    style={{ background: (deger === 0 && (isMuted || volume === 0)) || (deger > 0 && !isMuted && ((deger === 50 && volume > 0 && volume <= 50) || (deger === 100 && volume > 50))) ? (deger === 0 ? '#e84118' : deger === 50 ? '#0984e3' : '#2ed573') : 'rgba(255,255,255,0.12)', color: '#fff', border: 'none', padding: '3px 9px', borderRadius: '14px', fontWeight: 800, fontSize: '0.72rem', cursor: 'pointer', boxShadow: 'none' }}
                  >
                    {etiket}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button type="button" className="rozet-masaustu" onClick={(e) => { e.stopPropagation(); soundManager.playClick(); onTapularAc(); }} style={ustButon({ background: 'linear-gradient(135deg, #00b894, #00a8ff)', boxShadow: '0 2px 5px rgba(0,184,148,0.35)' })} title="Kimde hangi tapu var?">
          🗺️ Tapular
        </button>
        <button type="button" onClick={(e) => { e.stopPropagation(); soundManager.playClick(); onIkonSec(); }} style={ustButon({ background: 'linear-gradient(135deg, #e84393, #fd79a8)', boxShadow: '0 2px 5px rgba(232,67,147,0.35)' })} title="Piyon simgeni değiştir">
          🎭 Piyon
        </button>
        <button type="button" onClick={(e) => { e.stopPropagation(); soundManager.playClick(); onKurallarAc(); }} style={ustButon({ background: 'linear-gradient(135deg, #0984e3, #6c5ce7)', boxShadow: '0 2px 5px rgba(9,132,227,0.35)' })} title="Kurallar ve yardım">
          📜 Yardım
        </button>
      </div>

      {/* SOL PANEL: Oyuncular */}
      <div className={`sidebar glass-panel ${!leftOpen ? 'collapsed' : ''}`}>
        <button className="collapse-btn" onClick={toggleLeft}>
          {leftOpen ? '✖ Kapat' : '👥 Tapular'}
        </button>
        <h2 style={{ borderBottom: '2px dashed rgba(0,0,0,0.1)', paddingBottom: '15px', color: '#2f3542', marginTop: leftOpen ? '30px' : '0' }}>Oyuncular</h2>
        <div className="players-list">
          {gameState?.players.map((p, index) => (
            <div
              key={p.id}
              className={`player-card ${gameState.turnIndex === index ? 'active' : ''}`}
              style={{ borderLeftColor: p.color, opacity: p.online === false ? 0.55 : 1 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <div className="player-name">
                  <span style={{ fontSize: '1.25rem', marginRight: '6px' }}>{p.icon || '🦖'}</span>
                  {p.name} {p.id === socket.id ? <span style={{ color: p.color }}>(Sen)</span> : ''}
                  {p.inJail ? <span style={{ color: '#e84118', fontWeight: 800 }}> [👮 KODESTE]</span> : ''}
                  {p.online === false ? <span style={{ color: '#a4b0be', fontWeight: 700, fontSize: '0.78rem' }}> ⚪ çevrimdışı</span> : ''}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div className="player-money">${p.money}</div>
                  {/* Oyuncu atma butonu: sadece masa kurucusu (host) görür, kendisi hariç */}
                  {p.id !== socket.id && benimAdim && gameState?.roomInfo?.host &&
                    benimAdim.toLowerCase() === gameState.roomInfo.host.toLowerCase() && (
                    <button
                      title={`${p.name} oyuncusunu masadan at`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`${p.name} oyuncusunu masadan atmak istediğinize emin misiniz?`)) {
                          socket.emit('kick_player', { playerId: p.id });
                        }
                      }}
                      style={{
                        background: 'rgba(214, 48, 49, 0.12)', color: '#d63031', border: '1.5px solid #d63031',
                        width: '26px', height: '26px', borderRadius: '50%', fontSize: '0.72rem', fontWeight: 900,
                        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        padding: 0, flexShrink: 0, boxShadow: 'none'
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {p.properties && p.properties.length > 0 && (
                <div className="player-properties-grouped">
                  {grupla(p.properties).map((grup, gIdx) => {
                    const setVar = grup.items[0]?.type === 'property' && tamSetMi(p.properties, grup.color);
                    return (
                      <div key={gIdx} className="property-group-pill" style={{ borderLeftColor: grup.color, display: 'flex', flexDirection: 'column', gap: '6px', width: '100%', padding: '8px 10px' }}>
                        {grup.items.map((kare) => {
                          const ev = (setVar && gameState?.houses?.[kare.id]) || 0;
                          const ipotekli = gameState?.mortgaged?.[kare.id];
                          return (
                            <div key={kare.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', width: '100%', borderBottom: grup.items.length > 1 ? '1px solid rgba(0,0,0,0.04)' : 'none', paddingBottom: '4px', paddingTop: '2px', flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 auto', minWidth: 0 }}>
                                <span className="group-color-dot" style={{ backgroundColor: grup.color, flexShrink: 0 }}></span>
                                <span className="grouped-prop-item" title={`${kare.name} ($${kare.price})`} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.88rem', fontWeight: 800, color: ipotekli ? '#a4b0be' : '#2f3542', textDecoration: ipotekli ? 'line-through' : 'none', lineHeight: '1.25' }}>
                                  {kare.name}
                                </span>
                                {ipotekli && <span style={{ flexShrink: 0, fontSize: '0.7rem', color: '#d63031', fontWeight: 800 }}>🏦</span>}
                                {setVar && (
                                  <span style={{ flexShrink: 0, fontSize: '0.76rem', fontWeight: 800, color: ev >= otelEsigi ? '#d63031' : ev > 0 ? '#00b894' : '#2f3542', background: 'rgba(0,0,0,0.08)', padding: '2px 6px', borderRadius: '6px', whiteSpace: 'nowrap' }}>
                                    {ev >= otelEsigi ? '(Otel 🏨)' : `(${ev} Ev 🏠)`}
                                  </span>
                                )}
                              </div>
                              {p.id === socket?.id && setVar && ev < otelEsigi && !ipotekli && (
                                <button
                                  title={`${kare.name} için ev/otel kur ($${kare.housePrice || 100})`}
                                  style={{ background: 'linear-gradient(135deg, #00b894, #00cec9)', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '6px', fontSize: '0.74rem', fontWeight: 800, cursor: 'pointer', flexShrink: 0, boxShadow: '0 2px 5px rgba(0,184,148,0.3)', display: 'flex', alignItems: 'center', gap: '3px' }}
                                  onClick={(e) => { e.stopPropagation(); socket.emit('upgrade_property', { squareId: kare.id }); }}
                                >
                                  <span>+🏗️</span>
                                  <span style={{ fontSize: '0.68rem', opacity: 0.9 }}>${kare.housePrice || 100}</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          {gameState?.players.length < 2 && (
            <div style={{ textAlign: 'center', opacity: 0.6, marginTop: '20px', padding: '20px', background: 'rgba(0,0,0,0.03)', borderRadius: '12px' }}>
              En az 2 kişi gerekiyor...<br />
              Arkadaşını davet et veya başka cihazdan katıl!
            </div>
          )}
        </div>
      </div>

      {/* ORTA: Oyun Tahtası */}
      <div className="board-area">
        <Board
          players={gameState?.players}
          diceResult={diceResult}
          gameState={gameState}
          socket={socket}
          myId={socket.id}
        />
      </div>

      {/* ZAR OVERLAY — .board-area dışında render edilir; overflow:hidden kırpmasına takılmaz */}
      <DiceOverlay diceResult={diceResult} />

      {/* SAĞ PANEL: Aksiyonlar ve Geçmiş */}
      <div className={`sidebar action-panel glass-panel ${!rightOpen ? 'collapsed' : ''}`}>
        <button className="collapse-btn" onClick={toggleRight}>
          {rightOpen ? '✖ Kapat' : '⚡ Menü'}
        </button>
        <h2 style={{ borderBottom: '2px dashed rgba(0,0,0,0.1)', paddingBottom: '15px', color: '#2f3542', marginTop: rightOpen ? '30px' : '0' }}>Aksiyonlar</h2>

        {isMyTurn ? (
          <div style={{ textAlign: 'center', padding: '22px', background: 'rgba(46, 213, 115, 0.15)', borderRadius: '16px', marginTop: '15px', border: '2px solid rgba(46, 213, 115, 0.3)' }}>
            <h3 style={{ color: '#27ae60', marginBottom: '15px', fontSize: '1.35rem' }}>Sıra Sende!</h3>
            {propertyOffer && propertyOffer.playerId === socket.id ? (
              <div style={{ fontSize: '0.95rem', color: '#2f3542', fontWeight: 600 }}>
                🏡 Satın alma kararı bekleniyor...
              </div>
            ) : (isRollingOrMoving || diceResult) ? (
              <button className="roll-btn" disabled style={{ width: '100%', padding: '16px', fontSize: '1.1rem', background: '#95a5a6', cursor: 'not-allowed', opacity: 0.9, boxShadow: 'none' }}>
                ⏳ PİYON İLERLİYOR...
              </button>
            ) : activePlayer?.inJail ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <button className="jail-bail-btn" onClick={() => { soundManager.playCoin(); socket.emit('pay_jail_fine'); }}>
                  🔓 ${kurallar?.kefaletBedeli ?? 50} KEFALET ÖDE VE ÇIK
                </button>
                <button className="roll-btn" onClick={handleRollDice} style={{ width: '100%', padding: '14px', fontSize: '1.05rem' }}>
                  🎲 ÇİFT ZAR DENE (Ücretsiz)
                </button>
              </div>
            ) : (
              <button className="roll-btn" onClick={handleRollDice} style={{ width: '100%', padding: '18px', fontSize: '1.3rem' }}>🎲 ZAR AT</button>
            )}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '22px', opacity: 0.6, background: 'rgba(0,0,0,0.03)', borderRadius: '16px', marginTop: '15px' }}>
            <h3 style={{ color: '#57606f' }}>Sıra {activePlayer?.name || 'Diğerinde'}...</h3>
            <p style={{ fontSize: '0.9rem', marginTop: '5px' }}>
              {auctionState ? '🔨 Açık artırma devam ediyor!' : propertyOffer ? '⏳ Mülk kararı bekleniyor...' : 'Lütfen bekle'}
            </p>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '15px', width: '100%' }}>
          <button
            onClick={() => { soundManager.playClick(); onTapularAc(); }}
            style={{ width: '100%', background: 'linear-gradient(135deg, #0984e3, #6c5ce7)', color: '#fff', border: 'none', padding: '10px 8px', borderRadius: '14px', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer', boxShadow: '0 4px 10px rgba(9, 132, 227, 0.28)' }}
            title="Kimde Yeniköy, Taksim veya diğer tapular var gör"
          >
            🗺️ KİMDE HANGİ TAPU?
          </button>
          <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
            <button
              onClick={() => { soundManager.playClick(); onMalvarligiAc(); }}
              style={{ flex: 1, background: 'linear-gradient(135deg, #00b894, #00cec9)', color: '#fff', border: 'none', padding: '10px 8px', borderRadius: '14px', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer', boxShadow: '0 4px 10px rgba(0, 184, 148, 0.3)' }}
              title="Tapularını ve binalarını yönet"
            >
              {tamSetSayisi > 0 ? `🏗️ YÜKSELT (${tamSetSayisi})` : '🏘️ MAL VARLIĞI'}
            </button>
            <button
              onClick={() => { soundManager.playClick(); onIflasIstegi(); }}
              style={{ flex: 1, background: 'rgba(235, 77, 75, 0.12)', color: '#eb4d4b', border: '2px dashed #eb4d4b', padding: '10px 8px', borderRadius: '14px', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer', boxShadow: 'none' }}
              title="Tüm varlıkları devret ve oyundan çekil"
            >
              💥 İFLAS ET
            </button>
          </div>
        </div>

        <h2 style={{ marginTop: '25px', borderBottom: '2px dashed rgba(0,0,0,0.1)', paddingBottom: '10px', color: '#2f3542' }}>Oyun Geçmişi</h2>
        <div className="log-panel">
          {logs.slice().reverse().map((log, i) => (
            <div key={logs.length - i} className="log-entry">{log}</div>
          ))}
        </div>
      </div>

      {/* MOBİL ALT KONTROL ÇUBUĞU — çakışma olmadan tüm tuşlara tek dokunuşla erişim */}
      <div className="mobile-only-floating-bar mobile-bottom-dock">
        {/* Sıra bendeyken kontekst aksiyon satırı (ZAR AT / KODESTEN ÇIK) */}
        {isMyTurn && !propertyOffer && !activePlayer?.inJail && !diceResult && !isRollingOrMoving && (
          <button
            type="button"
            className="mobile-dock-roll-btn"
            onClick={handleRollDice}
          >
            🎲 ZAR AT
          </button>
        )}

        {isMyTurn && !propertyOffer && activePlayer?.inJail && !diceResult && !isRollingOrMoving && (
          <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
            <button
              type="button"
              onClick={() => { soundManager.playCoin(); socket.emit('pay_jail_fine'); }}
              style={{ flex: 1, background: 'linear-gradient(135deg, #e84118, #c23616)', color: '#fff', border: '2px solid #fff', padding: '11px 10px', borderRadius: '14px', fontSize: '0.88rem', fontWeight: 900, cursor: 'pointer', boxShadow: '0 4px 14px rgba(232,65,24,0.45)' }}
            >
              🔓 ${kurallar?.kefaletBedeli ?? 50} Öde
            </button>
            <button
              type="button"
              onClick={handleRollDice}
              style={{ flex: 1, background: 'linear-gradient(135deg, #0984e3, #6c5ce7)', color: '#fff', border: '2px solid #fff', padding: '11px 10px', borderRadius: '14px', fontSize: '0.88rem', fontWeight: 900, cursor: 'pointer', boxShadow: '0 4px 14px rgba(9,132,227,0.45)' }}
            >
              🎲 Çift Zar
            </button>
          </div>
        )}

        {/* Her zaman görünür 5 hızlı düğme: Tapular | Yükselt | Sohbet | İflas | Geçmiş */}
        <div className="mobile-dock-row">
          <button
            type="button"
            className="mobile-dock-btn"
            onClick={() => { soundManager.playClick(); onTapularAc(); }}
            style={{ background: 'linear-gradient(135deg, #0984e3, #74b9ff)' }}
          >
            <span className="mobile-dock-icon">🗺️</span>
            <span className="mobile-dock-label">Tapular</span>
          </button>

          <button
            type="button"
            className={`mobile-dock-btn ${yukseltilebilirSetSayisi > 0 ? 'dock-pulse' : ''}`}
            onClick={() => { soundManager.playClick(); onMalvarligiAc(); }}
            style={{ background: tamSetSayisi > 0 ? 'linear-gradient(135deg, #00b894, #00cec9)' : 'linear-gradient(135deg, #6c5ce7, #a29bfe)' }}
          >
            {tamSetSayisi > 0 && (
              <span className="mobile-dock-badge" style={{ background: yukseltilebilirSetSayisi > 0 ? '#f1c40f' : '#2f3542', color: yukseltilebilirSetSayisi > 0 ? '#2f3542' : '#fff' }}>
                {tamSetSayisi}
              </span>
            )}
            <span className="mobile-dock-icon">{tamSetSayisi > 0 ? '🏗️' : '🏘️'}</span>
            <span className="mobile-dock-label">{tamSetSayisi > 0 ? 'Yükselt' : 'Malım'}</span>
          </button>

          <button
            type="button"
            className="mobile-dock-btn"
            onClick={() => { soundManager.playClick(); if (onSohbetToggle) onSohbetToggle(); }}
            style={{ background: 'linear-gradient(135deg, #3742fa, #5352ed)' }}
          >
            {okunmamisMesaj > 0 && (
              <span className="mobile-dock-badge">{okunmamisMesaj}</span>
            )}
            <span className="mobile-dock-icon">💬</span>
            <span className="mobile-dock-label">Sohbet</span>
          </button>

          <button
            type="button"
            className="mobile-dock-btn"
            onClick={() => { soundManager.playClick(); onIflasIstegi(); }}
            style={{ background: 'linear-gradient(135deg, #eb4d4b, #d63031)' }}
          >
            <span className="mobile-dock-icon">💥</span>
            <span className="mobile-dock-label">İflas</span>
          </button>

          <button
            type="button"
            className="mobile-dock-btn"
            onClick={() => { soundManager.playClick(); toggleRight(); }}
            style={{ background: 'linear-gradient(135deg, #57606f, #2f3542)' }}
          >
            <span className="mobile-dock-icon">📋</span>
            <span className="mobile-dock-label">Geçmiş</span>
          </button>
        </div>
      </div>
    </div>
  );
}
