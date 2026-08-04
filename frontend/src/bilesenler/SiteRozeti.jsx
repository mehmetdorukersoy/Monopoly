// =============================================================================
// SİTE ROZETİ — giriş ve lobi ekranının altında duran şık marka etiketi:
// Türk bayrağı (SVG) + mehmetdorukersoy.tr
//
// Bayrak emoji (🇹🇷) yerine SVG çizilir; çünkü Windows tarayıcıları bayrak
// emojilerini renkli gösteremez ("TR" harfleri görünür). SVG her yerde nettir.
// =============================================================================

export function TurkBayragi({ genislik = 22 }) {
  // Resmî oranlara uygun Türk bayrağı (2:3, ay-yıldız ölçüleri standart).
  return (
    <svg
      width={genislik}
      height={(genislik * 2) / 3}
      viewBox="0 0 1200 800"
      style={{ borderRadius: '3px', boxShadow: '0 1px 3px rgba(0,0,0,0.3)', display: 'block' }}
      aria-label="Türk Bayrağı"
    >
      <rect width="1200" height="800" fill="#E30A17" />
      <circle cx="425" cy="400" r="200" fill="#ffffff" />
      <circle cx="475" cy="400" r="160" fill="#E30A17" />
      <polygon
        points="583.334,400 764.235,458.779 652.431,304.894 652.431,495.106 764.235,341.221"
        fill="#ffffff"
      />
    </svg>
  );
}

// Derleme anında gömülen sürüm bilgileri (vite.config.js üretir).
const SURUM = import.meta.env.VITE_SURUM;
const SURUM_TARIHI = import.meta.env.VITE_SURUM_TARIHI;

export default function SiteRozeti() {
  return (
    <div
      style={{
        position: 'fixed',
        bottom: '14px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: '9px',
        padding: '8px 18px',
        borderRadius: '30px',
        background: 'rgba(255, 255, 255, 0.72)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        border: '1px solid rgba(255, 255, 255, 0.9)',
        boxShadow: '0 8px 24px rgba(9, 84, 160, 0.16), 0 2px 6px rgba(0,0,0,0.06)',
        pointerEvents: 'none',
        userSelect: 'none',
        maxWidth: '94vw'
      }}
    >
      <TurkBayragi genislik={24} />
      <span
        style={{
          fontWeight: 800,
          fontSize: '0.92rem',
          letterSpacing: '0.4px',
          background: 'linear-gradient(90deg, #E30A17, #8b1a1a 45%, #2f3542)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
          whiteSpace: 'nowrap'
        }}
      >
        mehmetdorukersoy.tr
      </span>
      {SURUM && (
        <>
          <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'rgba(47, 53, 66, 0.35)' }} />
          <span
            style={{
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
              fontSize: '0.74rem',
              fontWeight: 700,
              color: 'rgba(47, 53, 66, 0.75)',
              whiteSpace: 'nowrap'
            }}
            title="Yayındaki sürüm ve tarihi"
          >
            sürüm {SURUM}{SURUM_TARIHI ? ` · ${SURUM_TARIHI}` : ''}
          </span>
        </>
      )}
    </div>
  );
}
