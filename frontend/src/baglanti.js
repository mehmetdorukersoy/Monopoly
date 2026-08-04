// =============================================================================
// SUNUCU BAĞLANTISI — socket ve API adresi TEK yerden yönetilir.
//
//  - Yayında (build): arayüz ile sunucu aynı adresten servis edildiği için
//    BACKEND_URL boş kalır; istekler /api/... şeklinde göreli gider.
//  - Geliştirmede (npm run dev): sunucu 3001 portunda ayrı çalışır.
// =============================================================================
import { io } from 'socket.io-client';

export const BACKEND_URL =
  import.meta.env.VITE_BACKEND_URL ?? `${window.location.protocol}//${window.location.hostname}:3001`;

// Sayfanın servis edildiği taban yol: kökte "", alt yolda "/~kullanici" gibi.
export const APP_BASE = new URL('.', document.baseURI).pathname.replace(/\/$/, '');
export const API_BASE = BACKEND_URL || APP_BASE;

// Taşıma türü socket.io'nun kendi sırasına bırakıldı: önce polling, sonra
// WebSocket'e yükseltmeyi kendisi dener (LiteSpeed şu an yükseltmiyor, sıra
// tabanlı oyun için polling yeterli).
export const socket = io(BACKEND_URL || undefined, { path: `${APP_BASE}/socket.io` });

// ---- Oturum (token) yardımcıları ----
export function tokenAl() {
  try {
    return localStorage.getItem('monopoly_token') || null;
  } catch {
    return null;
  }
}

export function tokenKaydet(token) {
  try {
    if (token) localStorage.setItem('monopoly_token', token);
    else localStorage.removeItem('monopoly_token');
  } catch { /* localStorage kapalıysa sessizce geç */ }
}

// Oturum gerektiren istekler için hazır fetch: Authorization başlığını ekler.
export async function apiIstek(yol, secenekler = {}) {
  const basliklar = { 'Content-Type': 'application/json', ...(secenekler.headers || {}) };
  const token = tokenAl();
  if (token) basliklar.Authorization = `Bearer ${token}`;
  const yanit = await fetch(`${API_BASE}${yol}`, { ...secenekler, headers: basliklar });
  return yanit.json();
}
