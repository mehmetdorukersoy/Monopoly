// Web Audio API ile sıfır gecikmeli, harici dosya indirmeye gerek kalmadan
// tüm Monopoly ses efektlerini üreten (synthesized audio) ses yöneticisi.

class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 1.0;
    this.init();
  }

  init() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
      }
    } catch (e) {
      console.warn('Web Audio API desteklenmiyor:', e);
    }
  }

  // Tarayıcı otomatik oynatma engellerini aşmak için contexti aktif et
  ensureContext() {
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.volume === 0) {
      this.muted = true;
    } else {
      this.muted = false;
    }
  }

  getVolume() {
    return Math.round(this.volume * 100);
  }

  getGainMultiplier() {
    return this.muted ? 0 : this.volume;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  // 1. Zar Atma / Dönme Sesi (Tahta üzerinde tıkırtılı yuvarlanma)
  playDiceRoll() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    // 1.2 saniyeye yayılmış 6 adet küçük ahşap tıkırtısı
    const count = 6;
    const interval = 0.18;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (this.muted) return;
        this.playWoodenTap(180 + Math.random() * 80, 0.06, 0.15);
      }, i * interval * 1000);
    }
  }

  // 2. Zar Durma / Sert Düşüş Sesi ("CLACK!")
  playDiceLand() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    this.playWoodenTap(320, 0.12, 0.45);
    setTimeout(() => {
      this.playWoodenTap(140, 0.15, 0.35);
    }, 40);
  }

  // 3. Piyon Zıplama / Adım Sesi (Tahtada kare kare ilerlerken kısa "plop" sesi)
  playPawnStep() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    // 260Hz'den 420Hz'e hızlı yükselen sevimli piyon adım sesi
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.07);

    gain.gain.setValueAtTime(0.22 * this.getGainMultiplier(), now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.08);
  }

  // 4. Arsa Satın Alma / Kasa Sesi ("Cha-Ching!")
  playCash() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const notes = [987.77, 1318.51, 1975.53]; // B5 -> E6 -> B6
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        if (this.muted) return;
        this.playChimeNote(freq, 0.45, 0.25);
      }, idx * 90);
    });
  }

  // 5. Şans & Kamu Fonu Kartı Çekme Sesi (Büyülü Arpej)
  playCardDraw() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        if (this.muted) return;
        this.playChimeNote(freq, 0.35, 0.18);
      }, idx * 75);
    });
  }

  // 6. Müzayede Teklif Sesi (Tokmak Vuruşu - "Thwack")
  playBid() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    this.playWoodenTap(160, 0.14, 0.4);
    setTimeout(() => {
      this.playWoodenTap(95, 0.18, 0.5);
    }, 25);
  }

  // 7. Kodese Girme / Kilit Sesi
  playJail() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.25);

    gain.gain.setValueAtTime(0.3 * this.getGainMultiplier(), now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.28);
  }

  // 8. Madeni Para / Kefalet Ödeme Sesi
  playCoin() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    this.playChimeNote(1200, 0.2, 0.2);
    setTimeout(() => {
      this.playChimeNote(1600, 0.25, 0.2);
    }, 80);
  }

  // 9. UI Buton Tıklama Sesi (Kısa ve net bir tıklama efekti)
  playClick() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    this.playWoodenTap(650, 0.06, 0.18);
  }

  // --- Yardımcı Sentezleyici Metotlar ---

  playWoodenTap(freq, duration, volume) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, now + duration);

    gain.gain.setValueAtTime(volume * this.getGainMultiplier(), now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  playChimeNote(freq, duration, volume) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(volume * this.getGainMultiplier(), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }
}

export const soundManager = new SoundManager();
