
/* ----- 소리: 녹음 파일 없이 Web Audio로 만든다. 첫 클릭 뒤에 켜진다. ----- */
const Snd = (() => {
  let ac = null, master, sfx, bgm, noise, next = 0, rate = 1, timer = 0, rain, hum, pad = null, zone = -1; // zone: 지금 있는 우주 구역(-1은 땅)
  const live = () => ac && ac.state === 'running';
  function init() {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { ac = new AC(); } catch { ac = null; return; }
    const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
    master = ac.createGain(); master.connect(comp);
    sfx = ac.createGain(); bgm = ac.createGain(); sfx.connect(master); bgm.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    rain = loop('bandpass', 5200, 0.5, 0.035); hum = loop('lowpass', 150, 0.7, 0.16); if (zone >= 0) space(zone); // 빗소리, 차체가 웅웅거리는 소리
    apply(); next = ac.currentTime + 0.3; clearInterval(timer); timer = setInterval(wheels, 400);
  }
  function loop(type, f, q, g) {
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.value = g; s.connect(b).connect(v).connect(bgm); s.start(); return v;
  }
  // 우주로 나가면 빗소리가 멎고, 구역마다 다른 화음이 낮게 깔린다
  const CHORD = [[0, 7, 16], [0, 7, 14], [0, 5, 12], [0, 3, 10], [0, 7, 10], [0, 4, 11], [0, 4, 14], [0, 1, 7]], slide = (p, v, t) => p.setTargetAtTime(v, ac.currentTime, t);
  function space(k) {
    zone = k; if (!ac) return; const on = k >= 0; slide(rain.gain, on ? 0.0001 : 0.035, on ? 1.500 : 0.8); slide(hum.gain, on ? 0.09 : 0.16, 1.200); if (!on && !pad) return;
    if (!pad) { const lp = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), dep = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = 520; lfo.frequency.value = 0.07; dep.gain.value = 180; lfo.connect(dep).connect(lp.frequency); lfo.start(); g.gain.value = 0.0001; lp.connect(g).connect(bgm); pad = { g, v: [0, 1, 2].flatMap(i => [-4, 4].map(d => { const o = ac.createOscillator(), a = ac.createGain(); o.type = i ? 'triangle' : 'sawtooth'; o.detune.value = d; a.gain.value = i ? 0.3 : 0.14; o.connect(a).connect(lp); o.start(); return { o, i }; })) }; }
    slide(pad.g.gain, on ? 0.075 : 0.0001, on ? 2.500 : 0.8); if (on) for (const { o, i } of pad.v) slide(o.frequency, 98 * Math.pow(2, (CHORD[k][i] - (k === 7 ? 5 : 0)) / 12), 0.9);
  }
  function apply() { if (!ac) return; const s = store.set, v = x => s.mute ? 0 : Math.pow(x, 1.6); sfx.gain.value = v(s.sfx); bgm.gain.value = v(s.bgm); }
  function burst(at, f, g, d, type = 'bandpass', q = 1, out = sfx) {
    const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q;
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.002); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(b).connect(v).connect(out); s.start(t, Math.random() * 1.5, d + 0.05);
  }
  function tone(at, f, g, d, o = {}) {
    const t = ac.currentTime + at, s = ac.createOscillator(), v = ac.createGain();
    s.type = o.type || 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + d);
    const a = o.a || 0.004; v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + a);
    if (o.hold) v.gain.setValueAtTime(g, t + a + o.hold); v.gain.exponentialRampToValueAtTime(0.0001, t + a + (o.hold || 0) + d);
    s.connect(v).connect(o.out || sfx); s.start(t); s.stop(t + a + (o.hold || 0) + d + 0.05);
  }
  function wheels() { // 덜컹덜컹. 열차가 빠를수록 간격이 좁아진다
    if (!live() || document.hidden) { if (ac) next = Math.max(next, ac.currentTime + 0.1); return; }
    while (next < ac.currentTime + 0.9) {
      const at = Math.max(0, next - ac.currentTime);
      const far = zone >= 0 ? 0.34 : 1; if (rate > 0.05) for (const [x, k] of [[0, 0.5], [0.13, 0.36], [0.46, 0.44], [0.59, 0.3]]) { const g = k * far; burst(at + x / rate, 190, g, 0.11, 'lowpass', 1, bgm); burst(at + x / rate, 900, g * 0.05, 0.03, 'bandpass', 2, bgm); }
      next += 1.900 / Math.max(0.25, rate);
    }
  }
  document.addEventListener('visibilitychange', () => { if (ac) (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}); });
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
  const f = (fn) => (...a) => { if (live()) try { fn(...a); } catch { /* 소리는 없어도 게임은 계속된다 */ } };
  return {
    init, apply, setRate: r => { rate = r; }, space: k => { try { space(k); } catch { zone = k; } },
    rise: f((k = 1) => { // 종점을 떠나 하늘로 오르는 소리. k는 연출 빠르기에 맞춘 길이
      tone(0, 58, 0.34, 3.600 * k, { to: 210, a: 1.600 * k, type: 'triangle' }); [0, 0.7, 1.500, 2.400].forEach((at, i) => burst(at * k, 420 + i * 520, 0.16, 2.200 * k, 'bandpass', 0.6)); [0, 4, 7, 12, 16, 19].forEach((n, i) => tone((4.200 + i * 0.17) * k, 523.25 * Math.pow(2, n / 12), 0.08, 1.600)); }),
    mirror: f(() => [19, 12, 7, 4, 0].forEach((n, i) => { tone(i * 0.11, 523.25 * Math.pow(2, n / 12), 0.1, 0.9); tone(i * 0.11 + 0.055, 523.25 * Math.pow(2, n / 12) * 1.012, 0.06, 0.9); })), // 거울 속으로 넘어가는 소리
    tick: f((at = 0) => burst(at, 2100 + Math.random() * 1300, 0.11, 0.02)),
    hush: f((at, d) => { tone(at, 196, 0.12, d * 0.96, { to: 415, type: 'triangle', a: d * 0.5 }); for (let i = 0; i < 9; i++) burst(at + d * (1 - Math.pow(1 - i / 9, 1.4)), 320, 0.13 + 0.02 * i, 0.05, 'lowpass'); }), // 마지막 열을 기다리는 소리
    clack: f((at = 0) => { burst(at, 700, 0.5, 0.05, 'lowpass'); burst(at, 1900, 0.16, 0.025); }),
    chime: f(i => { const p = 523.25 * Math.pow(2, SCALE[Math.min(i, SCALE.length - 1)] / 12); tone(0, p, 0.17, 0.5); tone(0, p * 2.76, 0.045, 0.2); burst(0, 6000, 0.04, 0.02); }),
    ring: f(i => { const p = 1046.5 * Math.pow(2, SCALE[Math.min(i, 9)] / 12); [0, 0.085].forEach((at, k) => { tone(at, p * (k ? 1.335 : 1), 0.15, 0.45); tone(at, p * (k ? 3.68 : 2.76), 0.035, 0.16); }); }),
    press: f(() => { burst(0, 420, 0.6, 0.07, 'lowpass'); tone(0, 110, 0.3, 0.12, { to: 60 }); [0.09, 0.19].forEach(at => { tone(at, 880, 0.11, 0.3); tone(at, 2217, 0.05, 0.22); }); }),
    bite: f(() => { [0, 0.11, 0.2].forEach(at => burst(at, 1500 + at * 2600, 0.24, 0.045, 'bandpass', 0.8)); tone(0.26, 392, 0.07, 0.16, { to: 523.25 }); }),
    mult: f(i => { const p = 392 * Math.pow(2, i * 5 / 12); tone(0, p, 0.12, 0.35, { type: 'triangle' }); tone(0.05, p * 1.500, 0.12, 0.4, { type: 'triangle' }); }),
    sum: f(() => { [0, 4, 7].forEach((s, i) => tone(i * 0.035, 784 * Math.pow(2, s / 12), 0.1, 0.5)); }),
    miss: f(() => tone(0, 196, 0.1, 0.22, { to: 165, type: 'triangle' })),
    whistle: f(() => { for (const [p, g] of [[277.2, 0.13], [329.6, 0.12], [415.3, 0.06]]) tone(0, p * 0.985, g, 0.7, { type: 'triangle', a: 0.16, hold: 0.9, to: p }); burst(0, 1100, 0.05, 1.500, 'bandpass', 0.7); }),
    tunnel: f(n => { burst(0, 130, 0.5 + 0.12 * n, 0.8, 'lowpass'); tone(0, 64, 0.22, 0.6, { to: 48 }); }),
    cut: f(() => { const t = ac.currentTime; tone(0, 58, 0.5, 0.5, { to: 34 }); master.gain.setValueAtTime(1, t + 0.12); master.gain.linearRampToValueAtTime(0.0001, t + 0.18); master.gain.setValueAtTime(0.0001, t + 1.050); master.gain.linearRampToValueAtTime(1, t + 1.700); }),
    stamp: f(() => { tone(0, 130, 0.35, 0.12, { to: 70 }); burst(0, 480, 0.4, 0.06, 'lowpass'); }),
    tie: f(() => { [0, 0.11, 0.2].forEach((at, i) => burst(at, 700 + i * 420, 0.2, 0.09, 'bandpass', 2.2)); tone(0.3, 150, 0.4, 0.14, { to: 74 }); burst(0.3, 420, 0.4, 0.07, 'lowpass'); [0, 4, 7, 12].forEach((n, i) => tone(0.36 + i * 0.07, 587.33 * Math.pow(2, n / 12), 0.11, 0.6)); }), // 끈을 조여 묶는 소리
    paper: f(() => { burst(0, 3800, 0.09, 0.09, 'highpass'); burst(0.05, 5200, 0.05, 0.07, 'highpass'); }),
    ratchet: f((i, heavy) => { burst(0, 1150 + i * 190, 0.26, 0.022, 'bandpass', 1.4); burst(0, 380 + i * 30, 0.3, 0.035, 'lowpass'); if (heavy) tone(0, 74 - i * 3, 0.16, 0.12, { type: 'triangle' }); }), // 레버가 한 칸씩 걸리는 소리
    clunk: f((g = 1) => { burst(0, 260, 0.85 * g, 0.1, 'lowpass'); burst(0, 2300, 0.2 * g, 0.035); tone(0, 118, 0.42 * g, 0.16, { to: 52 }); tone(0.012, 640, 0.05 * g, 0.2, { type: 'triangle', to: 600 }); burst(0.07, 900, 0.14 * g, 0.05); }), // 끝까지 당겨 철컥
    spring: f((g = 1) => { burst(0, 760, 0.2 * g, 0.035); tone(0, 210, 0.07 * g, 0.1, { to: 150 }); }), // 튕겨 올라가 멈춤쇠에 닿는 소리
    click: f(() => burst(0, 1500, 0.14, 0.02)),
    deny: f(() => tone(0, 150, 0.12, 0.14, { type: 'square', to: 120 })),
    station: f(() => [392, 523.25, 659.25, 587.33].forEach((p, i) => { tone(i * 0.26, p, 0.15, 0.9); tone(i * 0.26, p * 2, 0.04, 0.5); })),
    over: f(() => [392, 349.23, 311.13, 233.08].forEach((p, i) => tone(i * 0.34, p, 0.14, 0.8, { type: 'triangle' }))),
    end: f(() => [523.25, 659.25, 783.99, 659.25, 880, 1046.5].forEach((p, i) => { tone(i * 0.2, p, 0.14, 1); tone(i * 0.2, p / 2, 0.08, 1.100, { type: 'triangle' }); }))
  };
})();
