// 효과음과 배경 캐롤을 Web Audio로 직접 합성 (외부 파일 없이 오프라인 동작)
let ctx = null;
let master, sfxGain, bgmGain, reverb, reverbIn;

const BGM_LEVEL = 0.3;

function makeImpulse(c, seconds = 2.6) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  return buf;
}

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    // 공간감(잔향)
    reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx);
    reverbIn = ctx.createGain();
    reverbIn.gain.value = 0.35;
    reverbIn.connect(reverb).connect(master);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.8;
    sfxGain.connect(master);
    sfxGain.connect(reverbIn);
    bgmGain = ctx.createGain();
    bgmGain.gain.value = BGM_LEVEL;
    bgmGain.connect(master);
    bgmGain.connect(reverbIn);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

function noiseBuffer(seconds) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// 종/첼레스타 소리
function bell(freq, at, dur, vol, dest) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  g.connect(dest);
  [[1, 1], [2.0, 0.35], [3.01, 0.16], [4.2, 0.07]].forEach(([m, v]) => {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq * m;
    const og = ctx.createGain();
    og.gain.value = v;
    o.connect(og).connect(g);
    o.start(at);
    o.stop(at + dur + 0.05);
  });
}

// 부드러운 현악 패드
function pad(freqs, at, dur, vol, dest) {
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 1200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + Math.min(0.35, dur * 0.3));
  g.gain.setValueAtTime(vol, at + dur * 0.8);
  g.gain.linearRampToValueAtTime(0.0001, at + dur + 0.25);
  f.connect(g).connect(dest);
  freqs.forEach((fr) => {
    [-5, 5].forEach((det) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = fr;
      o.detune.value = det;
      o.connect(f);
      o.start(at);
      o.stop(at + dur + 0.3);
    });
  });
}

function bass(freq, at, dur, vol, dest) {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  o.connect(g).connect(dest);
  o.start(at);
  o.stop(at + dur + 0.05);
}

function sleigh(at, vol, dest) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.12);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7000;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0005, at + 0.1);
  src.connect(hp).connect(g).connect(dest);
  src.start(at);
}

// 금관 화음
function brass(notes, at, dur, vol) {
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 2;
  f.frequency.setValueAtTime(500, at);
  f.frequency.linearRampToValueAtTime(3200, at + 0.08);
  f.frequency.exponentialRampToValueAtTime(1400, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.04);
  g.gain.setValueAtTime(vol * 0.8, at + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur + 0.2);
  f.connect(g).connect(sfxGain);
  notes.forEach((n) => {
    [-7, 0, 7].forEach((det) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midi(n);
      o.detune.value = det;
      o.connect(f);
      o.start(at);
      o.stop(at + dur + 0.3);
    });
  });
}

function cymbal(at, vol, len = 1.8) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(len);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 5000;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0005, at + len);
  src.connect(hp).connect(g).connect(sfxGain);
  src.start(at);
}

function drum(at, vol, f0 = 110, f1 = 55, len = 0.6) {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f0, at);
  o.frequency.exponentialRampToValueAtTime(f1, at + len * 0.6);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0008, at + len);
  o.connect(g).connect(sfxGain);
  o.start(at);
  o.stop(at + len + 0.05);
}

// ---------------- 캐롤 (모두 공공 저작물) ----------------
// m: [음, 길이], c: [화음 근음, 장/단('M'|'m'|'7'), 길이], beat: 한 단위 길이(초)
const N = { C4: 60, D4: 62, E4: 64, F4: 65, Fs4: 66, G4: 67, A4: 69, B4: 71, C5: 72, D5: 74, E5: 76, F5: 77, G5: 79 };
const chordNotes = (root, type) => {
  const third = type === 'm' ? 3 : 4;
  const out = [root, root + third, root + 7];
  if (type === '7') out.push(root + 10);
  return out;
};

const SONGS = [
  {
    title: '징글벨',
    beat: 0.27,
    jingle: true,
    m: (() => {
      const { C5, D5, E5, F5, G5 } = N;
      const a = [[E5, 1], [E5, 1], [E5, 2], [E5, 1], [E5, 1], [E5, 2], [E5, 1], [G5, 1], [C5, 1.5], [D5, 0.5], [E5, 4],
        [F5, 1], [F5, 1], [F5, 1.5], [F5, 0.5], [F5, 1], [E5, 1], [E5, 1], [E5, 0.5], [E5, 0.5]];
      return [...a, [E5, 1], [D5, 1], [D5, 1], [E5, 1], [D5, 2], [G5, 2], ...a, [G5, 1], [G5, 1], [F5, 1], [D5, 1], [C5, 4]];
    })(),
    c: [[48, 'M', 16], [53, 'M', 4], [48, 'M', 4], [43, '7', 8], [48, 'M', 16], [53, 'M', 4], [48, 'M', 4], [43, '7', 4], [48, 'M', 4]],
  },
  {
    title: '우리는 성탄을 기뻐해요 (We Wish You a Merry Christmas)',
    beat: 0.36,
    m: (() => {
      const o = 12;
      const { D4, E4, Fs4, G4, A4, B4, C5 } = N;
      const x = (n) => n + o;
      const phrase = [[x(D4), 1], [x(G4), 1], [x(G4), 0.5], [x(A4), 0.5], [x(G4), 0.5], [x(Fs4), 0.5], [x(E4), 1], [x(E4), 1], [x(E4), 1],
        [x(A4), 1], [x(A4), 0.5], [x(B4), 0.5], [x(A4), 0.5], [x(G4), 0.5], [x(Fs4), 1], [x(D4), 1], [x(D4), 1],
        [x(B4), 1], [x(B4), 0.5], [x(C5), 0.5], [x(B4), 0.5], [x(A4), 0.5], [x(G4), 1], [x(E4), 1], [x(D4), 0.5], [x(D4), 0.5],
        [x(E4), 1], [x(A4), 1], [x(Fs4), 1], [x(G4), 2]];
      return [...phrase, ...phrase];
    })(),
    c: (() => {
      const bar = [[43, 'M', 1], [43, 'M', 3], [48, 'M', 3], [45, '7', 3], [50, 'M', 3], [47, '7', 3], [52, 'm', 3], [48, 'M', 2], [50, '7', 1], [43, 'M', 2]];
      return [...bar, ...bar];
    })(),
  },
  {
    title: '고요한 밤 거룩한 밤',
    beat: 0.3,
    m: (() => {
      const { C4, D4, E4, F4, G4, A4, B4, C5, D5, E5, F5 } = N;
      const sv = [[G4, 1.5], [A4, 0.5], [G4, 1], [E4, 3]];
      const virgin = [[A4, 2], [A4, 1], [C5, 1.5], [B4, 0.5], [A4, 1], [G4, 1.5], [A4, 0.5], [G4, 1], [E4, 3]];
      const sleep = [[C5, 1.5], [G4, 0.5], [E4, 1], [G4, 1.5], [F4, 0.5], [D4, 1], [C4, 6]];
      return [...sv, ...sv, [D5, 2], [D5, 1], [B4, 3], [C5, 2], [C5, 1], [G4, 3], ...virgin, ...virgin,
        [D5, 2], [D5, 1], [F5, 1.5], [D5, 0.5], [B4, 1], [C5, 3], [E5, 3], ...sleep, ...sleep];
    })(),
    c: [[48, 'M', 12], [43, '7', 6], [48, 'M', 6], [53, 'M', 6], [48, 'M', 6], [53, 'M', 6], [48, 'M', 6], [43, '7', 6], [48, 'M', 6],
      [48, 'M', 3], [43, '7', 3], [48, 'M', 6], [48, 'M', 3], [43, '7', 3], [48, 'M', 6]],
  },
];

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
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(g).connect(sfxGain);
    o.start(t);
    o.stop(t + 0.08);
  },

  // 긴장감: 상승음 + 드럼롤 (등급이 높을수록 크고 길게)
  riser(seconds, tier = 1) {
    if (!this.sfx || !ac()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = o2.type = 'sawtooth';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(440, t + seconds);
    o2.frequency.setValueAtTime(111.5, t);
    o2.frequency.exponentialRampToValueAtTime(446, t + seconds);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(3000, t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05 + tier * 0.015, t + seconds * 0.95);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.05);
    o.connect(f); o2.connect(f); f.connect(g).connect(sfxGain);
    o.start(t); o2.start(t);
    o.stop(t + seconds + 0.1); o2.stop(t + seconds + 0.1);
    // 스네어 드럼롤
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const p = i / len;
      phase += (14 + p * 16) / ctx.sampleRate;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - (phase % 1), 6) * (0.25 + p * 0.75);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.7;
    const dg = ctx.createGain();
    dg.gain.value = 0.3 + tier * 0.08;
    src.connect(bp).connect(dg).connect(sfxGain);
    src.start(t);
    // 팀파니 (특별·대상)
    if (tier >= 2) {
      let at = t;
      while (at < t + seconds - 0.05) {
        const p = (at - t) / seconds;
        drum(at, 0.12 + p * (tier === 3 ? 0.45 : 0.25), 95, 70, 0.35);
        at += Math.max(0.07, 0.42 - p * 0.36);
      }
    }
  },

  // 결과 발표 팡파레
  fanfare(tier = 1) {
    if (!this.sfx || !ac()) return;
    const t = ctx.currentTime + 0.02;
    cymbal(t, 0.3 + tier * 0.1, 1.2 + tier * 0.6);
    if (tier === 1) {
      [72, 76, 79, 84].forEach((n, i) => bell(midi(n), t + i * 0.09, 1.4, 0.22, sfxGain));
      [72, 76, 79, 84, 88].forEach((n) => bell(midi(n), t + 0.45, 2.6, 0.14, sfxGain));
      return;
    }
    drum(t, 0.8, 120, 45, 1.2);
    if (tier === 2) {
      // 따-따-따-따안!
      brass([67, 72, 76], t, 0.14, 0.05);
      brass([67, 72, 76], t + 0.18, 0.14, 0.05);
      brass([67, 72, 76], t + 0.36, 0.14, 0.05);
      brass([72, 76, 79, 84], t + 0.56, 1.8, 0.06);
      [84, 88, 91, 96].forEach((n, i) => bell(midi(n), t + 0.56 + i * 0.08, 2, 0.14, sfxGain));
      return;
    }
    // 대상: 웅장한 금관 팡파레
    const seq = [
      [[60, 67, 72], 0, 0.16], [[60, 67, 72], 0.2, 0.16], [[60, 67, 72], 0.4, 0.16],
      [[65, 69, 77], 0.6, 0.55], [[67, 71, 79], 1.2, 0.55],
      [[60, 64, 67, 72, 76, 84], 1.85, 3.2],
    ];
    seq.forEach(([n, d, len]) => brass(n, t + d, len, 0.055));
    drum(t + 0.6, 0.6, 110, 50, 0.8);
    drum(t + 1.2, 0.6, 110, 50, 0.8);
    drum(t + 1.85, 1, 130, 40, 1.8);
    cymbal(t + 1.85, 0.5, 3);
    [72, 76, 79, 84, 88, 91, 96].forEach((n, i) => bell(midi(n), t + 1.85 + i * 0.07, 3, 0.12, sfxGain));
  },

  // 폭죽 터지는 소리
  boom(vol = 1) {
    if (!this.sfx || !ac()) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(1.2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    src.connect(lp).connect(g).connect(sfxGain);
    src.start(t);
    // 타닥타닥
    for (let i = 0; i < 14; i++) {
      const at = t + 0.25 + Math.random() * 0.9;
      const c = ctx.createBufferSource();
      c.buffer = noiseBuffer(0.02);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.12 * vol * Math.random(), at);
      cg.gain.exponentialRampToValueAtTime(0.0005, at + 0.02);
      c.connect(cg).connect(sfxGain);
      c.start(at);
    }
  },

  chime() {
    if (!this.sfx || !ac()) return;
    const t = ctx.currentTime;
    bell(midi(84), t, 0.8, 0.16, sfxGain);
    bell(midi(91), t + 0.08, 0.9, 0.12, sfxGain);
  },

  // ---------------- 배경 캐롤 ----------------
  bgmOn: false,
  songTitle: '',
  onSong: null,
  _timer: null,
  _song: -1,
  _gen: 0,
  // level: 1 = 보통, 0.3 = 작게(추첨 중), 0 = 멈춤(대상 추첨)
  duck(level = 1) {
    if (!ctx) return;
    bgmGain.gain.cancelScheduledValues(ctx.currentTime);
    bgmGain.gain.setTargetAtTime(BGM_LEVEL * level, ctx.currentTime, level === 0 ? 0.25 : 0.5);
  },
  startBgm() {
    if (!ac() || this.bgmOn) return;
    this.bgmOn = true;
    const gen = ++this._gen;
    let next = ctx.currentTime + 0.3;
    const playSong = () => {
      if (!this.bgmOn || gen !== this._gen) return;
      this._song = (this._song + 1) % SONGS.length;
      const s = SONGS[this._song];
      this.songTitle = s.title;
      if (this.onSong) this.onSong(s.title);
      const B = s.beat;
      let mi = 0, ci = 0, mt = next, ct = next;
      const step = () => {
        if (!this.bgmOn || gen !== this._gen) return;
        // 끊김 없이 0.6초 앞까지 미리 예약
        const horizon = ctx.currentTime + 0.6;
        while (mi < s.m.length && mt < horizon) {
          const [n, len] = s.m[mi++];
          bell(midi(n), mt, Math.max(0.5, len * B * 1.6), 0.15, bgmGain);
          if (s.jingle) for (let k = 0; k < len; k++) sleigh(mt + k * B, 0.04, bgmGain);
          mt += len * B;
        }
        while (ci < s.c.length && ct < horizon) {
          const [root, type, len] = s.c[ci++];
          const notes = chordNotes(root + 12, type).map(midi);
          pad(notes, ct, len * B, 0.035, bgmGain);
          const per = s.jingle ? 2 : 3;
          for (let k = 0; k < len; k += per) bass(midi(root - 12 + (k % (per * 2) === 0 ? 0 : 7)), ct + k * B, per * B * 0.95, 0.16, bgmGain);
          ct += len * B;
        }
        if (mi >= s.m.length && ci >= s.c.length) {
          next = Math.max(mt, ct) + 1.6; // 곡 사이 쉼
          this._timer = setTimeout(playSong, Math.max(0, (next - ctx.currentTime - 0.6) * 1000));
          return;
        }
        this._timer = setTimeout(step, 150);
      };
      step();
    };
    playSong();
  },
  stopBgm() {
    this.bgmOn = false;
    this._gen++;
    clearTimeout(this._timer);
    if (ctx) {
      // 이미 예약된 음을 부드럽게 끊기
      const g = bgmGain;
      g.gain.cancelScheduledValues(ctx.currentTime);
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      const fresh = ctx.createGain();
      fresh.gain.value = BGM_LEVEL;
      fresh.connect(master);
      fresh.connect(reverbIn);
      setTimeout(() => g.disconnect(), 1500);
      bgmGain = fresh;
    }
  },
};
