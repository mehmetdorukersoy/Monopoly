// =============================================================================
// TAPULAR REHBERİ MODALI — "Kimde hangi tapu var?" (Yeniköy, Taksim, vb.)
// Tüm 28 tapu renk grubuna göre listelenir, oyuncu/tapu adıyla anında aranır.
// =============================================================================
import { useState, useMemo } from 'react';
import { boardData } from '../boardData';
import { soundManager } from '../utils/soundManager';

const RENK_ADLARI = {
  '#8b4513': 'Kahverengi Set',
  '#87ceeb': 'Açık Mavi Set',
  '#ff69b4': 'Pembe Set',
  '#ffa500': 'Turuncu Set',
  '#ff0000': 'Kırmızı Set',
  '#ffff00': 'Sarı Set',
  '#008000': 'Yeşil Set',
  '#00008b': 'Lacivert Set',
  '#111': 'İstasyonlar'
};

const RENK_SIRASI = [
  '#8b4513',
  '#87ceeb',
  '#ff69b4',
  '#ffa500',
  '#ff0000',
  '#ffff00',
  '#008000',
  '#00008b',
  '#111',
  'utility'
];

// Türkçe karakterlere duyarlı küçük harf normalizasyonu (Yeniköy -> yenikoy de eşleşsin)
const normalizasyon = (metin) =>
  String(metin || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');

const tamSetMi = (oyuncu, renk) => {
  if (!oyuncu || !oyuncu.properties || !renk || renk === '#111') return false;
  const grup = boardData.filter(k => k.type === 'property' && k.color === renk);
  return grup.length > 0 && grup.every(k => oyuncu.properties.includes(k.id));
};

export default function TapularModali({ acik, onKapat, gameState, myId }) {
  const [arama, setArama] = useState('');
  const [sekme, setSekme] = useState('tapular'); // 'tapular' | 'oyuncular'
  const [filtre, setFiltre] = useState('tumu');  // 'tumu' | 'sahipsiz' | 'tamset'

  const oyuncular = gameState?.players || [];
  const otelEsigi = gameState?.kurallar?.otelEsigi || 5;

  // Her kare id'si için sahip haritası
  const sahipHaritasi = useMemo(() => {
    const map = {};
    oyuncular.forEach(p => {
      (p.properties || []).forEach(id => {
        map[id] = p;
      });
    });
    return map;
  }, [oyuncular]);

  // Tüm satın alınabilir kareler (28 adet), renk grubuna göre
  const gruplar = useMemo(() => {
    const arsaGruplari = {};
    boardData
      .filter(k => ['property', 'station', 'utility'].includes(k.type))
      .forEach(kare => {
        const anahtar = kare.type === 'utility' ? 'utility' : (kare.color || 'diger');
        if (!arsaGruplari[anahtar]) {
          arsaGruplari[anahtar] = {
            anahtar,
            baslik: anahtar === 'utility' ? 'Kamu Tesisleri' : (RENK_ADLARI[anahtar] || 'Diğer'),
            renk: anahtar === 'utility' ? '#0984e3' : anahtar,
            kareler: []
          };
        }
        arsaGruplari[anahtar].kareler.push(kare);
      });

    return RENK_SIRASI
      .filter(a => arsaGruplari[a])
      .map(a => {
        const g = arsaGruplari[a];
        const ilkSahip = sahipHaritasi[g.kareler[0]?.id];
        const hepsiAyniOyuncuda =
          g.anahtar !== 'utility' &&
          g.anahtar !== '#111' &&
          ilkSahip &&
          g.kareler.every(k => sahipHaritasi[k.id]?.id === ilkSahip.id);
        return {
          ...g,
          tamSetSahibi: hepsiAyniOyuncuda ? ilkSahip : null
        };
      });
  }, [sahipHaritasi]);

  if (!acik) return null;

  const q = normalizasyon(arama.trim());

  const filtrelenmisGruplar = gruplar
    .map(g => {
      if (filtre === 'tamset' && !g.tamSetSahibi) return null;
      const eslesenKareler = g.kareler.filter(kare => {
        const sahip = sahipHaritasi[kare.id];
        if (filtre === 'sahipsiz' && sahip) return false;
        if (!q) return true;
        return (
          normalizasyon(kare.name).includes(q) ||
          normalizasyon(g.baslik).includes(q) ||
          (sahip && normalizasyon(sahip.name).includes(q)) ||
          (!sahip && 'banka sahipsiz'.includes(q))
        );
      });
      if (eslesenKareler.length === 0) return null;
      return { ...g, kareler: eslesenKareler };
    })
    .filter(Boolean);

  const filtrelenmisOyuncular = oyuncular.filter(p => {
    if (!q) return true;
    if (normalizasyon(p.name).includes(q)) return true;
    return (p.properties || []).some(id => {
      const k = boardData.find(s => s.id === id);
      return k && normalizasyon(k.name).includes(q);
    });
  });

  const toplamSahipli = Object.keys(sahipHaritasi).length;
  const toplamSatilik = boardData.filter(k => ['property', 'station', 'utility'].includes(k.type)).length;

  return (
    <div
      onClick={onKapat}
      style={{
        position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
        background: 'rgba(15, 23, 42, 0.88)',
        WebkitBackdropFilter: 'blur(12px)', backdropFilter: 'blur(12px)',
        zIndex: 99999999,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '12px'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#fff',
          borderRadius: '22px',
          width: '100%',
          maxWidth: '640px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 60px rgba(0,0,0,0.6)',
          border: '2px solid rgba(0,0,0,0.08)'
        }}
      >
        {/* SABİT ÜST BAŞLIK */}
        <div style={{
          padding: '14px 16px',
          background: 'linear-gradient(135deg, #0984e3, #6c5ce7)',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexShrink: 0
        }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900 }}>
              🗺️ KİMDE HANGİ TAPU VAR?
            </h3>
            <div style={{ fontSize: '0.74rem', opacity: 0.9, marginTop: '2px', fontWeight: 600 }}>
              {toplamSahipli} / {toplamSatilik} tapu sahipli · {toplamSatilik - toplamSahipli} sahipsiz
            </div>
          </div>
          <button
            type="button"
            onClick={() => { soundManager.playClick(); onKapat(); }}
            style={{
              background: 'rgba(255,255,255,0.22)', color: '#fff',
              border: '1px solid rgba(255,255,255,0.45)',
              width: '36px', height: '36px', borderRadius: '50%',
              fontSize: '1.15rem', fontWeight: 900, cursor: 'pointer',
              padding: 0, boxShadow: 'none', flexShrink: 0
            }}
            aria-label="Kapat"
          >
            ✕
          </button>
        </div>

        {/* ARAMA + SEKMELER */}
        <div style={{
          padding: '12px 14px 10px 14px',
          borderBottom: '1px solid #eceff4',
          background: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          flexShrink: 0
        }}>
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder="Tapu veya oyuncu ara (ör. Yeniköy, Taksim)..."
              style={{
                width: '100%',
                margin: 0,
                padding: '10px 38px 10px 14px',
                fontSize: '0.9rem',
                borderRadius: '12px',
                border: '2px solid #dfe4ea',
                textAlign: 'left',
                background: '#fff'
              }}
            />
            {arama && (
              <button
                type="button"
                onClick={() => setArama('')}
                style={{
                  position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)',
                  background: '#dfe4ea', color: '#2f3542', border: 'none',
                  width: '24px', height: '24px', borderRadius: '50%',
                  fontSize: '0.75rem', fontWeight: 900, cursor: 'pointer', padding: 0, boxShadow: 'none'
                }}
              >
                ✕
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[
                ['tapular', '📋 Tapular'],
                ['oyuncular', '👥 Oyuncular']
              ].map(([id, etiket]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => { soundManager.playClick(); setSekme(id); }}
                  style={{
                    background: sekme === id ? '#0984e3' : '#fff',
                    color: sekme === id ? '#fff' : '#2f3542',
                    border: sekme === id ? '2px solid #0984e3' : '2px solid #dfe4ea',
                    padding: '6px 12px', borderRadius: '10px',
                    fontSize: '0.8rem', fontWeight: 800, cursor: 'pointer', boxShadow: 'none'
                  }}
                >
                  {etiket}
                </button>
              ))}
            </div>

            {sekme === 'tapular' && (
              <div style={{ display: 'flex', gap: '5px' }}>
                {[
                  ['tumu', 'Tümü'],
                  ['sahipsiz', 'Sahipsiz'],
                  ['tamset', '👑 Tam Set']
                ].map(([id, etiket]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { soundManager.playClick(); setFiltre(id); }}
                    style={{
                      background: filtre === id ? '#00b894' : '#fff',
                      color: filtre === id ? '#fff' : '#57606f',
                      border: filtre === id ? '1.5px solid #00b894' : '1.5px solid #dfe4ea',
                      padding: '5px 9px', borderRadius: '999px',
                      fontSize: '0.73rem', fontWeight: 800, cursor: 'pointer', boxShadow: 'none'
                    }}
                  >
                    {etiket}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* KAYDIRILABİLİR İÇERİK */}
        <div style={{ padding: '12px 14px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {sekme === 'tapular' ? (
            filtrelenmisGruplar.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 12px', color: '#747d8c', fontWeight: 700, fontSize: '0.92rem' }}>
                Aramaya uygun tapu bulunamadı.
              </div>
            ) : (
              filtrelenmisGruplar.map(grup => (
                <div
                  key={grup.anahtar}
                  style={{
                    borderRadius: '14px',
                    border: grup.tamSetSahibi ? `2px solid ${grup.renk}` : '1px solid #dfe4ea',
                    overflow: 'hidden',
                    background: '#fff'
                  }}
                >
                  <div style={{
                    background: grup.renk,
                    color: grup.anahtar === '#ffff00' ? '#2f3542' : '#fff',
                    padding: '7px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontWeight: 900,
                    fontSize: '0.84rem'
                  }}>
                    <span>{grup.baslik}</span>
                    {grup.tamSetSahibi && (
                      <span style={{
                        background: 'rgba(0,0,0,0.22)',
                        color: '#fff',
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '0.7rem',
                        fontWeight: 800
                      }}>
                        👑 TAM SET · {grup.tamSetSahibi.icon} {grup.tamSetSahibi.name}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {grup.kareler.map((kare, idx) => {
                      const sahip = sahipHaritasi[kare.id];
                      const ev = (sahip && grup.tamSetSahibi && gameState?.houses?.[kare.id]) || 0;
                      const ipotekli = !!(gameState?.mortgaged?.[kare.id]);
                      const ben = sahip && sahip.id === myId;
                      return (
                        <div
                          key={kare.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            padding: '9px 12px',
                            borderTop: idx > 0 ? '1px solid #f1f2f6' : 'none',
                            background: ben ? 'rgba(0, 184, 148, 0.06)' : (ipotekli ? '#fff5f5' : '#fff'),
                            flexWrap: 'wrap'
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                            <div style={{
                              fontWeight: 800,
                              fontSize: '0.92rem',
                              color: ipotekli ? '#95a5a6' : '#2f3542',
                              textDecoration: ipotekli ? 'line-through' : 'none',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              flexWrap: 'wrap'
                            }}>
                              <span>{kare.name}</span>
                              {ipotekli && (
                                <span style={{ fontSize: '0.68rem', color: '#d63031', background: '#ffeaa7', padding: '1px 6px', borderRadius: '6px', fontWeight: 800, textDecoration: 'none' }}>
                                  İPOTEKLİ
                                </span>
                              )}
                              {ev > 0 && (
                                <span style={{ fontSize: '0.72rem', color: ev >= otelEsigi ? '#d63031' : '#00b894', background: 'rgba(0,0,0,0.06)', padding: '1px 6px', borderRadius: '6px', fontWeight: 800 }}>
                                  {ev >= otelEsigi ? '🏨 Otel' : `🏠 ${ev} Ev`}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.73rem', color: '#747d8c', fontWeight: 600 }}>
                              Fiyat: ${kare.price}
                              {kare.housePrice ? ` · Ev: $${kare.housePrice}` : ''}
                            </div>
                          </div>

                          {sahip ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '5px 10px',
                              borderRadius: '999px',
                              background: sahip.color,
                              color: '#fff',
                              fontWeight: 800,
                              fontSize: '0.76rem',
                              boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                              whiteSpace: 'nowrap'
                            }}>
                              <span>{sahip.icon || '🦖'}</span>
                              <span>{sahip.name}{ben ? ' (Sen)' : ''}</span>
                            </span>
                          ) : (
                            <span style={{
                              padding: '5px 10px',
                              borderRadius: '999px',
                              background: '#f1f2f6',
                              color: '#747d8c',
                              fontWeight: 700,
                              fontSize: '0.74rem',
                              border: '1px dashed #ced6e0',
                              whiteSpace: 'nowrap'
                            }}>
                              🏦 Sahipsiz
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )
          ) : (
            filtrelenmisOyuncular.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 12px', color: '#747d8c', fontWeight: 700 }}>
                Aramaya uygun oyuncu bulunamadı.
              </div>
            ) : (
              filtrelenmisOyuncular.map(p => {
                const tapular = boardData.filter(k => (p.properties || []).includes(k.id));
                const renkSetleri = [...new Set(tapular.filter(k => k.type === 'property' && k.color).map(k => k.color))]
                  .filter(r => tamSetMi(p, r));
                return (
                  <div
                    key={p.id}
                    style={{
                      borderRadius: '14px',
                      border: `2px solid ${p.color}`,
                      padding: '12px',
                      background: '#fff'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                      <div style={{ fontWeight: 900, fontSize: '0.96rem', color: '#2f3542', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '1.25rem' }}>{p.icon || '🦖'}</span>
                        <span>{p.name}{p.id === myId ? ' (Sen)' : ''}</span>
                        {renkSetleri.length > 0 && (
                          <span style={{ fontSize: '0.68rem', background: '#ffeaa7', color: '#7a5200', padding: '2px 7px', borderRadius: '999px', fontWeight: 800 }}>
                            👑 {renkSetleri.length} Tam Set
                          </span>
                        )}
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ color: '#2ed573', fontWeight: 900, fontSize: '0.95rem' }}>${p.money}</div>
                        <div style={{ color: '#747d8c', fontSize: '0.7rem', fontWeight: 700 }}>{tapular.length} tapu</div>
                      </div>
                    </div>

                    {tapular.length === 0 ? (
                      <div style={{ fontSize: '0.8rem', color: '#a4b0be', fontWeight: 600 }}>Henüz tapusu yok.</div>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {tapular.map(k => {
                          const setVar = k.type === 'property' && tamSetMi(p, k.color);
                          const ev = (setVar && gameState?.houses?.[k.id]) || 0;
                          const ipotekli = !!(gameState?.mortgaged?.[k.id]);
                          const acikRenk = k.color === '#ffff00';
                          return (
                            <span
                              key={k.id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '4px 9px',
                                borderRadius: '999px',
                                fontSize: '0.75rem',
                                fontWeight: 800,
                                background: ipotekli ? '#f1f2f6' : (k.color || '#0984e3'),
                                color: ipotekli ? '#747d8c' : (acikRenk ? '#2f3542' : '#fff'),
                                textDecoration: ipotekli ? 'line-through' : 'none',
                                border: setVar ? '2px solid #2f3542' : '1px solid rgba(0,0,0,0.1)'
                              }}
                            >
                              <span>{k.name}</span>
                              {ev > 0 && <span>{ev >= otelEsigi ? '🏨' : `${ev}🏠`}</span>}
                              {ipotekli && <span>🏦</span>}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )
          )}
        </div>

        {/* SABİT ALT KAPAT */}
        <div style={{ padding: '10px 14px', borderTop: '1px solid #eceff4', background: '#f8fafc', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => { soundManager.playClick(); onKapat(); }}
            style={{
              width: '100%',
              background: 'linear-gradient(135deg, #0984e3, #6c5ce7)',
              color: '#fff', border: 'none', padding: '11px',
              borderRadius: '12px', fontWeight: 900, fontSize: '0.94rem', cursor: 'pointer'
            }}
          >
            ✔ Kapat
          </button>
        </div>
      </div>
    </div>
  );
}
