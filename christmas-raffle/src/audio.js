// 효과음과 배경음악을 Web Audio로 직접 합성 (외부 파일 없이 오프라인 동작)
let ctx = null;
let master, sfxGain, bgmGain;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.8;
    sfxGain.connect(master);
    bgmGain = ctx.createGain();
    bgmGain.gain.value = 0.22;
    bgmGain.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

function bell(freq, at, dur, vol, dest) {
  const c = ctx;
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  g.connect(dest);
  [[1, 1], [2.0, 0.35], [3.01, 0.18], [4.2, 0.08]].forEach(([m, v]) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq * m;
    const og = c.createGain();
    og.gain.value = v;
    o.connect(og).connect(g);
    o.start(at);
    o.stop(at + dur + 0.05);
  });
}

export const audio = {
  sfx: true,
  unlock() { ac(); },

  tick(pitch = 1) {
    if (!this.sfx || !ac()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = 900 * pitch;
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(g).connect(sfxGain);
    o.start(t);
    o.stop(t + 0.08);
  },

  // 긴장감 있는 상승음
  riser(seconds) {
    if (!this.sfx || !ac()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o2.type = 'sawtooth';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(440, t + seconds);
    o2.frequency.setValueAtTime(111.5, t);
    o2.frequency.exponentialRampToValueAtTime(446, t + seconds);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(3000, t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + seconds * 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.05);
    o.connect(f); o2.connect(f); f.connect(g).connect(sfxGain);
    o.start(t); o2.start(t);
    o.stop(t + seconds + 0.1); o2.stop(t + seconds + 0.1);
    // 드럼롤
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const p = i / len;
      const rate = 14 + p * 16;
      phase += rate / ctx.sampleRate;
      const env = Math.pow(1 - (phase % 1), 6);
      d[i] = (Math.random() * 2 - 1) * env * (0.25 + p * 0.75);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.7;
    const dg = ctx.createGain();
    dg.gain.value = 0.35;
    src.connect(bp).connect(dg).connect(sfxGain);
    src.start(t);
  },

  fanfare() {
    if (!this.sfx || !ac()) return;
    const t = ctx.currentTime + 0.02;
    // 심벌
    const len = ctx.sampleRate * 1.6;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 5000;
    const cg = ctx.createGain(); cg.gain.value = 0.35;
    src.connect(hp).connect(cg).connect(sfxGain);
    src.start(t);
    // 종소리 아르페지오 + 화음
    [72, 76, 79, 84].forEach((n, i) => bell(midi(n), t + i * 0.09, 1.4, 0.22, sfxGain));
    [72, 76, 79, 84, 88].forEach((n) => bell(midi(n), t + 0.45, 2.6, 0.14, sfxGain));
  },

  chime() {
    if (!this.sfx || !ac()) return;
    const t = ctx.currentTime;
    bell(midi(84), t, 0.8, 0.16, sfxGain);
    bell(midi(91), t + 0.08, 0.9, 0.12, sfxGain);
  },

  // ---- 배경음악: 징글벨 (공공 저작물) ----
  bgmOn: false,
  _timer: null,
  _next: 0,
  _idx: 0,
  duck(on) {
    if (!ctx) return;
    bgmGain.gain.setTargetAtTime(on ? 0.06 : 0.22, ctx.currentTime, 0.3);
  },
  startBgm() {
    if (!ac() || this.bgmOn) return;
    this.bgmOn = true;
    this._next = ctx.currentTime + 0.1;
    this._idx = 0;
    const B = 0.27; // 한 박자 길이 (초)
    // [음, 박자]  E=76 F=77 G=79 C=72 D=74
    const S = [
      [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2],
      [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
      [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
      [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2],
      [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2],
      [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
      [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
      [79, 1], [79, 1], [77, 1], [74, 1], [72, 4],
    ];
    const bass = { 72: 48, 74: 43, 76: 48, 77: 53, 79: 43 };
    let beat = 0;
    const tickFn = () => {
      if (!this.bgmOn) return;
      while (this._next < ctx.currentTime + 0.5) {
        const [n, len] = S[this._idx];
        bell(midi(n), this._next, Math.max(0.35, len * B * 1.3), 0.17, bgmGain);
        if (beat % 2 === 0) bell(midi(bass[n] || 48), this._next, 0.6, 0.09, bgmGain);
        // 썰매 방울 소리
        const j = ctx.createOscillator(); const jg = ctx.createGain();
        j.type = 'square'; j.frequency.value = 2600 + Math.random() * 400;
        jg.gain.setValueAtTime(0.012, this._next); jg.gain.exponentialRampToValueAtTime(0.0005, this._next + 0.08);
        j.connect(jg).connect(bgmGain); j.start(this._next); j.stop(this._next + 0.1);
        this._next += len * B;
        beat += len;
        this._idx = (this._idx + 1) % S.length;
        if (this._idx === 0) this._next += B * 2;
      }
      this._timer = setTimeout(tickFn, 120);
    };
    tickFn();
  },
  stopBgm() {
    this.bgmOn = false;
    clearTimeout(this._timer);
  },
};
