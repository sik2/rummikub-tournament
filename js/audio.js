/**
 * 사운드 엔진 (Web Audio API)
 *  - 내장 갈라 배경음악 (실시간 생성, 무한 반복)
 *  - 사용자 배경음악 파일 (loop 재생)
 *  - "쿵!" 카운트다운, 스네어 드럼롤, 박수 + 환호성 + 축포 소리
 *  - 사용자 축하 음원 파일 우선 재생
 *  - 오디오 덕킹: 효과음이 나오는 동안 배경음악 볼륨을 부드럽게 낮췄다가 복원
 */
const PREF_KEY = 'rk:audio-prefs';
const BGM_LEVEL = 0.5;
const DUCK_LEVEL = 0.14;

let ctx = null;
let master, bgmBus, duckGain, sfxBus, reverb, reverbSend;
let duckCount = 0;
let noiseBuf = null;
let applauseBuf = null;

const prefs = loadPrefs();
const userMedia = { bgm: null, celeb: null }; // { url, name, type, el, node }
let builtin = null; // 내장 BGM 스케줄러
let celebGroup = null; // 현재 재생 중인 축하 사운드 묶음
const changeListeners = new Set();

function loadPrefs() {
  try { return { sfx: true, bgm: true, ...JSON.parse(localStorage.getItem(PREF_KEY)) }; } catch { return { sfx: true, bgm: true }; }
}
function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* noop */ } }
const notify = () => changeListeners.forEach((cb) => cb());

/* ---------------------------------------------------------------- */
/* 컨텍스트 / 버스                                                     */
/* ---------------------------------------------------------------- */
function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
  master.connect(comp).connect(ctx.destination);

  duckGain = ctx.createGain(); duckGain.gain.value = 1;
  bgmBus = ctx.createGain(); bgmBus.gain.value = prefs.bgm ? BGM_LEVEL : 0;
  bgmBus.connect(duckGain).connect(master);

  sfxBus = ctx.createGain(); sfxBus.gain.value = 1;
  sfxBus.connect(master);

  reverb = ctx.createConvolver();
  reverb.buffer = makeImpulse(2.8, 2.6);
  reverbSend = ctx.createGain(); reverbSend.gain.value = 1;
  reverbSend.connect(reverb).connect(master);

  noiseBuf = makeNoise(2);
  return ctx;
}

function makeNoise(sec) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function makeImpulse(sec, decay) {
  const len = ctx.sampleRate * sec;
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return b;
}
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

/** 배경음악 덕킹 (참조 카운트 방식) */
function duck() {
  if (!ctx) return;
  duckCount++;
  const t = ctx.currentTime;
  duckGain.gain.cancelScheduledValues(t);
  duckGain.gain.setValueAtTime(duckGain.gain.value, t);
  duckGain.gain.linearRampToValueAtTime(DUCK_LEVEL, t + 0.35);
}
function unduck() {
  if (!ctx) return;
  duckCount = Math.max(0, duckCount - 1);
  if (duckCount > 0) return;
  const t = ctx.currentTime;
  duckGain.gain.cancelScheduledValues(t);
  duckGain.gain.setValueAtTime(duckGain.gain.value, t);
  duckGain.gain.linearRampToValueAtTime(1, t + 1.4);
}
/** fn이 끝날 때까지(또는 ms 동안) 덕킹 */
function duckFor(ms) { duck(); setTimeout(unduck, ms); }

/* ---------------------------------------------------------------- */
/* 내장 갈라 BGM: D장조 8마디 진행, 스트링 패드 + 브라스 멜로디 +       */
/* 팀파니 + 벨 아르페지오 + 베이스, 리버브                               */
/* ---------------------------------------------------------------- */
const TEMPO = 74;
// [근음, 화음(MIDI)]
const PROG = [
  [50, [62, 66, 69]],      // D
  [47, [62, 66, 71]],      // Bm
  [43, [62, 67, 71]],      // G
  [45, [61, 64, 69]],      // A
  [42, [62, 66, 69]],      // D/F#
  [43, [62, 67, 71]],      // G
  [40, [62, 67, 71, 64]],  // Em7
  [45, [61, 64, 69, 67]],  // A7
];
// 마디별 멜로디 [음, 박자]
const MELODY = [
  [[69, 2], [74, 1], [76, 1]],
  [[78, 3], [74, 1]],
  [[71, 2], [74, 1], [79, 1]],
  [[76, 4]],
  [[78, 2], [81, 1], [78, 1]],
  [[79, 2], [83, 1], [81, 1]],
  [[79, 1], [78, 1], [76, 1], [74, 1]],
  [[76, 2], [73, 1], [69, 1]],
];

function startBuiltin() {
  if (builtin || !ensure()) return;
  const out = ctx.createGain(); out.gain.value = 0;
  out.connect(bgmBus);
  const send = ctx.createGain(); send.gain.value = 0.35;
  out.connect(send).connect(reverbSend);
  out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2.5);

  const beat = 60 / TEMPO;
  const step = beat / 2; // 8분음표
  let next = ctx.currentTime + 0.15;
  let i = 0; // 8분음표 인덱스
  const timer = setInterval(() => {
    while (next < ctx.currentTime + 0.4) {
      scheduleStep(out, i, next, step);
      next += step; i++;
    }
  }, 60);
  builtin = { out, timer };
}

function stopBuiltin() {
  if (!builtin) return;
  const { out, timer } = builtin;
  clearInterval(timer);
  const t = ctx.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setValueAtTime(out.gain.value, t);
  out.gain.linearRampToValueAtTime(0, t + 0.8);
  setTimeout(() => out.disconnect(), 3000);
  builtin = null;
}

function scheduleStep(out, i, t, step) {
  const perBar = 8;
  const bar = Math.floor(i / perBar) % PROG.length;
  const cycle = Math.floor(i / (perBar * PROG.length));
  const pos = i % perBar;
  const [root, chord] = PROG[bar];
  const barLen = step * perBar;

  if (pos === 0) {
    pad(out, chord, t, barLen);
    bass(out, root, t, barLen * 0.5);
    timpani(out, root - 12 < 33 ? root : root - 12, t, bar === 0 ? 0.55 : 0.32);
    if (bar % 2 === 0) brassStab(out, chord, t, barLen * 0.45, cycle % 2 === 0 ? 0.08 : 0.06);
    // 멜로디는 두 번째 사이클마다 등장 (변화감)
    if (cycle % 2 === 1) {
      let off = 0;
      for (const [n, beats] of MELODY[bar]) {
        horn(out, n, t + off * step * 2, beats * step * 2);
        off += beats;
      }
    }
  }
  if (pos === 4) bass(out, root + 7, t, barLen * 0.5);
  // 팀파니 롤로 다음 프레이즈 준비 (4·8마디 마지막 박)
  if ((bar === 3 || bar === 7) && pos >= 6) {
    for (let k = 0; k < 4; k++) timpani(out, root - 12 < 33 ? root : root - 12, t + k * step / 4, 0.08 + k * 0.03);
  }
  // 벨 아르페지오
  const arp = [...chord, chord[1] + 12, chord[0] + 12];
  const note = arp[[0, 1, 2, 3, 4, 3, 2, 1][pos]] + 12;
  bell(out, note, t, pos % 2 === 0 ? 0.045 : 0.03);
}

function pad(out, chord, t, dur) {
  chord.forEach((n) => {
    [-7, 7].forEach((det) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = midi(n - 12); o.detune.value = det;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; f.Q.value = 0.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.022, t + 0.5);
      g.gain.setValueAtTime(0.022, t + dur - 0.2);
      g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
      o.connect(f).connect(g).connect(out);
      o.start(t); o.stop(t + dur + 0.7);
    });
  });
}
function bass(out, n, t, dur) {
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(n - 12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.04, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.1);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.15);
}
function timpani(out, n, t, vel) {
  const o = ctx.createOscillator(); o.type = 'sine';
  const f0 = midi(n);
  o.frequency.setValueAtTime(f0 * 1.25, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.08);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
  o.connect(g).connect(out); o.start(t); o.stop(t + 1.5);
  const nz = ctx.createBufferSource(); nz.buffer = noiseBuf;
  const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 400;
  const ng = ctx.createGain(); ng.gain.setValueAtTime(vel * 0.35, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  nz.connect(nf).connect(ng).connect(out); nz.start(t); nz.stop(t + 0.2);
}
function brassStab(out, chord, t, dur, vel) {
  chord.slice(0, 3).forEach((n) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1;
    f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2600, t + 0.12); f.frequency.linearRampToValueAtTime(1200, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.06);
    g.gain.linearRampToValueAtTime(vel * 0.6, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.25);
    o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + dur + 0.3);
  });
}
function horn(out, n, t, dur) {
  const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n - 12);
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = midi(n - 12);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 5; const lg = ctx.createGain(); lg.gain.value = 4;
  lfo.connect(lg).connect(o.detune);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; f.Q.value = 0.7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.08);
  g.gain.setValueAtTime(0.07, t + Math.max(0.1, dur - 0.1)); g.gain.linearRampToValueAtTime(0, t + dur + 0.15);
  o.connect(f); o2.connect(f); f.connect(g).connect(out);
  [o, o2, lfo].forEach((x) => { x.start(t); x.stop(t + dur + 0.2); });
}
function bell(out, n, t, vel) {
  [1, 2.01].forEach((m, k) => {
    const o = ctx.createOscillator(); o.type = k ? 'sine' : 'triangle'; o.frequency.value = midi(n) * m;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel / (k + 1), t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
    o.connect(g).connect(out); o.start(t); o.stop(t + 1);
  });
}

/* ---------------------------------------------------------------- */
/* 사용자 미디어 (배경음악/축하 음원)                                     */
/* ---------------------------------------------------------------- */
function makeMediaEl(rec) {
  const isVideo = (rec.type || '').startsWith('video') || /\.(mp4|mov|webm|m4v)$/i.test(rec.name || '');
  const el = document.createElement(isVideo ? 'video' : 'audio');
  el.src = URL.createObjectURL(rec.blob);
  el.preload = 'auto';
  el.playsInline = true;
  el.setAttribute('playsinline', '');
  el.style.display = 'none';
  document.body.appendChild(el);
  return el;
}

function attachUserBgm(rec) {
  detachUserBgm();
  if (!rec) return;
  const el = makeMediaEl(rec);
  el.loop = true; // 파일이 끝나면 처음부터 자동 반복
  el.addEventListener('ended', () => { el.currentTime = 0; el.play().catch(() => {}); });
  userMedia.bgm = { name: rec.name, el, node: null };
}
function detachUserBgm() {
  const m = userMedia.bgm;
  if (!m) return;
  m.el.pause(); URL.revokeObjectURL(m.el.src); m.el.remove();
  try { m.node?.disconnect(); } catch { /* noop */ }
  userMedia.bgm = null;
}
function routeEl(m, bus) {
  if (!m.node && ensure()) {
    try { m.node = ctx.createMediaElementSource(m.el); m.node.connect(bus); } catch (e) { console.warn(e); }
  }
}

function attachUserCeleb(rec) {
  detachUserCeleb();
  if (!rec) return;
  const el = makeMediaEl(rec);
  el.loop = false;
  userMedia.celeb = { name: rec.name, el, node: null };
}
function detachUserCeleb() {
  const m = userMedia.celeb;
  if (!m) return;
  m.el.pause(); URL.revokeObjectURL(m.el.src); m.el.remove();
  try { m.node?.disconnect(); } catch { /* noop */ }
  userMedia.celeb = null;
}

/* ---------------------------------------------------------------- */
/* BGM 재생 제어                                                       */
/* ---------------------------------------------------------------- */
function refreshBgm() {
  if (!ctx) return; // 첫 사용자 동작 전
  const t = ctx.currentTime;
  bgmBus.gain.cancelScheduledValues(t);
  bgmBus.gain.setValueAtTime(bgmBus.gain.value, t);
  bgmBus.gain.linearRampToValueAtTime(prefs.bgm ? BGM_LEVEL : 0, t + 0.6);

  if (!prefs.bgm) {
    stopBuiltin();
    userMedia.bgm?.el.pause();
    return;
  }
  if (userMedia.bgm) {
    stopBuiltin();
    routeEl(userMedia.bgm, bgmBus);
    userMedia.bgm.el.play().catch(() => {});
  } else {
    startBuiltin();
  }
}

/* ---------------------------------------------------------------- */
/* 효과음                                                             */
/* ---------------------------------------------------------------- */
function sfxReady() { return prefs.sfx && ensure(); }

/** 묵직한 "쿵!" */
function boom(strength = 1) {
  if (!sfxReady()) return;
  duckFor(1300);
  const t = ctx.currentTime + 0.01;
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(36, t + 0.45);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.1 * strength, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
  o.connect(g).connect(sfxBus); o.start(t); o.stop(t + 1.4);

  const sub = ctx.createOscillator(); sub.type = 'triangle'; sub.frequency.value = 48;
  const sg = ctx.createGain(); sg.gain.setValueAtTime(0.5 * strength, t); sg.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
  sub.connect(sg).connect(sfxBus); sub.start(t); sub.stop(t + 1);

  const nz = ctx.createBufferSource(); nz.buffer = noiseBuf;
  const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 260;
  const ng = ctx.createGain(); ng.gain.setValueAtTime(0.9 * strength, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  nz.connect(nf).connect(ng); ng.connect(sfxBus); ng.connect(reverbSend);
  nz.start(t); nz.stop(t + 0.3);
  const rv = ctx.createGain(); rv.gain.value = 0.4; g.connect(rv).connect(reverbSend);
}

function snareHit(t, vel, dest) {
  const nz = ctx.createBufferSource(); nz.buffer = noiseBuf;
  nz.playbackRate.value = 0.9 + Math.random() * 0.2;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
  const bp = ctx.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 3800; bp.gain.value = 6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  nz.connect(hp).connect(bp).connect(g).connect(dest);
  nz.start(t, Math.random()); nz.stop(t + 0.1);
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.05);
  const og = ctx.createGain(); og.gain.setValueAtTime(vel * 0.5, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  o.connect(og).connect(dest); o.start(t); o.stop(t + 0.07);
}
function crash(t, vel = 0.5) {
  const nz = ctx.createBufferSource(); nz.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4500;
  const g = ctx.createGain(); g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
  nz.connect(hp).connect(g); g.connect(sfxBus); g.connect(reverbSend);
  nz.start(t); nz.stop(t + 2.3);
}

/** 두구두구두구 스네어 드럼롤 (sec초 동안, 끝에 심벌) */
function drumRoll(sec = 3.2) {
  if (!sfxReady()) return () => {};
  duck();
  const bus = ctx.createGain(); bus.connect(sfxBus);
  const t0 = ctx.currentTime + 0.02;
  let t = t0; let k = 0;
  while (t < t0 + sec) {
    const p = (t - t0) / sec;
    const vel = (0.12 + 0.55 * p * p) * (k % 2 ? 0.8 : 1);
    snareHit(t, vel, bus);
    t += 0.06 - 0.022 * p; k++;
  }
  crash(t0 + sec, 0.55);
  boomAt(t0 + sec, 0.8);
  let done = false;
  const finish = () => { if (done) return; done = true; unduck(); };
  const timer = setTimeout(finish, (sec + 1.2) * 1000);
  return () => { // 중단
    clearTimeout(timer);
    const n = ctx.currentTime;
    bus.gain.setValueAtTime(bus.gain.value, n); bus.gain.linearRampToValueAtTime(0, n + 0.1);
    finish();
  };
}
function boomAt(t, s) {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(100, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.4);
  const g = ctx.createGain(); g.gain.setValueAtTime(s, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1);
  o.connect(g).connect(sfxBus); o.start(t); o.stop(t + 1.1);
}

/** 박수 소리 버퍼 생성 (수백 번의 짧은 손뼉을 직접 합성) */
function buildApplause() {
  const sec = 5.5;
  const sr = ctx.sampleRate;
  const b = ctx.createBuffer(2, sr * sec, sr);
  const L = b.getChannelData(0); const R = b.getChannelData(1);
  const people = 60;
  for (let p = 0; p < people; p++) {
    const rate = 3.2 + Math.random() * 2.2; // 초당 박수 횟수
    const pan = Math.random();
    const tone = 0.25 + Math.random() * 0.5; // 손뼉 음색 (필터 대신 감쇠 속도)
    let t = Math.random() * 0.35;
    const end = sec - 0.2 - Math.random() * 1.6;
    while (t < end) {
      const env = Math.min(1, t / 0.4) * (t > end - 1.2 ? Math.max(0, (end - t) / 1.2) : 1);
      const amp = (0.5 + Math.random() * 0.5) * env * 0.09;
      const start = Math.floor(t * sr);
      const len = Math.floor(sr * 0.022);
      let lp = 0;
      for (let i = 0; i < len && start + i < L.length; i++) {
        const decay = Math.exp(-i / (sr * 0.0035 * (1 + tone)));
        const n = Math.random() * 2 - 1;
        lp += (n - lp) * (0.35 + tone * 0.5); // 간단한 저역 통과로 손뼉 질감
        const v = (n - lp * 0.6) * decay * amp;
        L[start + i] += v * (1 - pan * 0.7);
        R[start + i] += v * (0.3 + pan * 0.7);
      }
      t += (1 / rate) * (0.85 + Math.random() * 0.3);
    }
  }
  return b;
}

/** "우와~~~~!" 군중 환호성 (포먼트 합성) */
function cheer(dest, t0) {
  const voices = 16;
  for (let v = 0; v < voices; v++) {
    const t = t0 + Math.random() * 0.35;
    const dur = 2.3 + Math.random() * 1.1;
    const female = Math.random() < 0.55;
    const f0 = female ? 260 + Math.random() * 140 : 140 + Math.random() * 80;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 0.82, t);
    o.frequency.linearRampToValueAtTime(f0 * 1.28, t + 0.45);   // "우" → "와" 상승
    o.frequency.linearRampToValueAtTime(f0 * 1.18, t + dur * 0.7);
    o.frequency.linearRampToValueAtTime(f0 * 0.9, t + dur);      // 끝에서 살짝 내려감
    const vib = ctx.createOscillator(); vib.frequency.value = 5 + Math.random() * 2;
    const vg = ctx.createGain(); vg.gain.value = f0 * 0.03; vib.connect(vg).connect(o.frequency);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.25);
    g.gain.setValueAtTime(0.05, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0, t + dur);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) pan.pan.value = Math.random() * 1.6 - 0.8;

    // 포먼트 F1/F2: 우(u: 320/800) → 아(a: 800/1250) → 아~오
    const formants = [[320, 800, 0.9], [800, 1250, 0.6], [2600, 2700, 0.18]];
    const mix = ctx.createGain(); mix.gain.value = 1;
    formants.forEach(([from, to, amp]) => {
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = from > 2000 ? 8 : 6;
      f.frequency.setValueAtTime(from, t);
      f.frequency.linearRampToValueAtTime(to, t + 0.4);
      f.frequency.linearRampToValueAtTime(to * 0.9, t + dur);
      const fg = ctx.createGain(); fg.gain.value = amp * 3;
      o.connect(f).connect(fg).connect(mix);
    });
    // 숨소리
    const nz = ctx.createBufferSource(); nz.buffer = noiseBuf; nz.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1100; nf.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.value = 0.12;
    nz.connect(nf).connect(ng).connect(mix);

    mix.connect(g);
    if (pan) g.connect(pan).connect(dest); else g.connect(dest);
    [o, vib, nz].forEach((x) => { x.start(t); x.stop(t + dur + 0.05); });
  }
}

/** 축포 "펑!" + 잔불 소리 */
function confettiPop(dest, t) {
  const nz = ctx.createBufferSource(); nz.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1800; hp.Q.value = 0.6;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  nz.connect(hp).connect(g).connect(dest); nz.start(t); nz.stop(t + 0.2);
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.15);
  const og = ctx.createGain(); og.gain.setValueAtTime(0.8, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  o.connect(og).connect(dest); o.start(t); o.stop(t + 0.3);
  for (let i = 0; i < 18; i++) { // 반짝이 크래클
    const ct = t + 0.12 + Math.random() * 0.9;
    const c = ctx.createBufferSource(); c.buffer = noiseBuf;
    const cf = ctx.createBiquadFilter(); cf.type = 'highpass'; cf.frequency.value = 5000;
    const cg = ctx.createGain(); cg.gain.setValueAtTime(0.12 + Math.random() * 0.15, ct); cg.gain.exponentialRampToValueAtTime(0.001, ct + 0.03);
    c.connect(cf).connect(cg).connect(dest); c.start(ct, Math.random()); c.stop(ct + 0.04);
  }
}

function stopCeleb() {
  if (!celebGroup) return;
  const g = celebGroup; celebGroup = null;
  g.stop();
}

/** 축하 음원: 사용자 파일 우선, 없으면 박수 + 환호 + 축포 */
function celebrate({ big = true } = {}) {
  if (!sfxReady()) return;
  stopCeleb();
  const m = userMedia.celeb;
  if (m) {
    routeEl(m, sfxBus);
    duck();
    let done = false;
    const end = () => { if (done) return; done = true; m.el.removeEventListener('ended', end); unduck(); };
    m.el.pause(); m.el.currentTime = 0;
    m.el.addEventListener('ended', end);
    m.el.play().catch(end);
    celebGroup = { stop: () => { m.el.pause(); end(); } };
    return;
  }
  duck();
  const bus = ctx.createGain(); bus.gain.value = big ? 1 : 0.75; bus.connect(sfxBus);
  const rv = ctx.createGain(); rv.gain.value = 0.25; bus.connect(rv).connect(reverbSend);
  const t = ctx.currentTime + 0.02;
  confettiPop(bus, t);
  if (big) setTimeout(() => celebGroup && confettiPop(bus, ctx.currentTime), 380);
  cheer(bus, t + 0.08);
  if (!applauseBuf) applauseBuf = buildApplause();
  const ap = ctx.createBufferSource(); ap.buffer = applauseBuf;
  const af = ctx.createBiquadFilter(); af.type = 'highpass'; af.frequency.value = 350;
  const ag = ctx.createGain(); ag.gain.value = 1.6;
  ap.connect(af).connect(ag).connect(bus); ap.start(t + 0.1);
  let done = false;
  const end = () => { if (done) return; done = true; unduck(); };
  const timer = setTimeout(end, 5200);
  celebGroup = {
    stop: () => {
      clearTimeout(timer);
      const n = ctx.currentTime;
      bus.gain.cancelScheduledValues(n); bus.gain.setValueAtTime(bus.gain.value, n); bus.gain.linearRampToValueAtTime(0, n + 0.15);
      try { ap.stop(n + 0.2); } catch { /* noop */ }
      setTimeout(() => bus.disconnect(), 400);
      end();
    },
  };
}

/* ---------------------------------------------------------------- */
/* 공개 API                                                           */
/* ---------------------------------------------------------------- */
export const audio = {
  get prefs() { return { ...prefs }; },
  get started() { return !!ctx && ctx.state === 'running'; },
  get bgmFileName() { return userMedia.bgm?.name || ''; },
  get celebFileName() { return userMedia.celeb?.name || ''; },
  onChange(cb) { changeListeners.add(cb); return () => changeListeners.delete(cb); },

  /** 첫 사용자 동작 때 호출 → 오디오 시작 (브라우저 자동재생 정책) */
  unlock() {
    const wasRunning = this.started;
    if (!ensure()) return;
    if (!wasRunning) { refreshBgm(); notify(); }
  },
  setSfx(on) { prefs.sfx = on; savePrefs(); if (!on) stopCeleb(); notify(); },
  setBgm(on) { prefs.bgm = on; savePrefs(); ensure(); refreshBgm(); notify(); },
  setUserBgm(rec) { attachUserBgm(rec); refreshBgm(); notify(); },
  setUserCeleb(rec) { attachUserCeleb(rec); notify(); },
  boom,
  drumRoll,
  celebrate,
  stopCelebrate: stopCeleb,
};
