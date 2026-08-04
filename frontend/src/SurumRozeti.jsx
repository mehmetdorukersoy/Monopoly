// Sayfanın sağ alt köşesinde duran küçük sürüm etiketi.
//
// Neden var: bir güncelleme GitHub'a gönderildikten sonra sunucu onu en geç
// 5 dakika içinde kendisi yayına alıyor. Etiketteki commit numarası, sayfada
// gerçekten hangi sürümün açık olduğunu gösterir; "yayına geçti mi?" sorusu
// böylece sayfaya bakarak yanıtlanır.
//
// Değerler derleme sırasında vite.config.js tarafından gömülür (git'ten okunur),
// çalışma anında hesaplanmaz.

const SURUM = import.meta.env.VITE_SURUM
const SURUM_TARIHI = import.meta.env.VITE_SURUM_TARIHI

export default function SurumRozeti() {
  // Git bilgisi okunamadıysa (örneğin depo dışında derlendiyse) hiç gösterme.
  if (!SURUM) return null

  return (
    <div
      title={`Sürüm ${SURUM}${SURUM_TARIHI ? ` — ${SURUM_TARIHI}` : ''}`}
      style={{
        position: 'fixed',
        right: '8px',
        bottom: '6px',
        zIndex: 9999,
        // Etiket hiçbir tıklamayı yakalamaz: oyun ekranındaki bir düğmenin
        // üstüne denk gelse bile tıklama altındaki düğmeye gider.
        pointerEvents: 'none',
        padding: '2px 8px',
        borderRadius: '10px',
        // Koyu zemin + açık yazı: hem açık hem koyu arka planda okunur.
        background: 'rgba(0, 0, 0, 0.35)',
        color: 'rgba(255, 255, 255, 0.88)',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: '11px',
        fontWeight: 600,
        whiteSpace: 'nowrap'
      }}
    >
      sürüm {SURUM}
      {SURUM_TARIHI ? ` · ${SURUM_TARIHI}` : ''}
    </div>
  )
}
