
/* ----- 도우미 ----- */
const $ = s => document.querySelector(s);
const app = $('#app'), sheet = $('#sheet'), dlg = $('#dlg'), rack = $('#rack');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const UNITS = [...'극재정간구양자해경조억만'].map((s, i) => [10 ** (48 - 4 * i), s]);
const fmt = n => { // 100만부터는 큰 단위로 줄여 쓴다. 실제보다 크게 보이지 않도록 버린다.
  n = Math.floor(n); if (n < 1e6) return n.toLocaleString('ko-KR');
  const [u, s] = UNITS.find(x => n >= x[0]), k = n / u < 100 ? 100 : 1; return (Math.floor(n / u * k) / k).toLocaleString('ko-KR') + s;
};
const glue = t => t.replace(/([%)](?:<\/b>)?)(?=[가-힣])/g, '$1\u2060'); // '10%'와 '를', '(+100%)'와 '이'가 두 줄로 갈라지지 않게
const r1 = x => x >= 1e6 ? fmt(x) : (Math.round(x * 10) / 10).toLocaleString('ko-KR');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ----- 저장: 막혀 있어도 게임은 그대로 된다 ----- */
const KEY = 'musung.v1';
const store = {
  set: { sfx: 0.8, bgm: 0.5, mute: false, speed: 1, shake: true, calm: null, buzz: true, stay: true, lefty: false },
  seen: {}, log: { items: {}, comps: {}, met: {}, pass: {}, runs: 0, clears: 0, edge: 0, far: 0, hit: 0, day: {} },
  dest: '', diff: 'normal', pass: 'none', nextSeed: '', run: null
};
// 예전 버전에서 하던 판을 지금 규칙에 맞춘다. 선반이 5칸이던 때의 판은 칸을 2개 늘리고 운임은 그대로 둔다
const upgrade = r => { if (r.held == null) r.held = 1; if (!r.perm) { permOf(r); r.slots += 2; r.old = 1; } return r; };
function merge(old) { // 저장된 것을 기본값 위에 얹는다
  for (const k in store) if (old[k] != null) store[k] = store[k] && typeof store[k] === 'object' ? Object.assign(store[k], old[k]) : old[k];
  const l = store.log, r = store.run; if (r) store.run = r.v === 1 ? upgrade(r) : null;
  for (const k of [...Object.keys(l.items), ...Object.keys(l.comps)]) l.met[k] = 1; // 예전 기록에도 승차권과 도감을 채워 준다
  if (l.far >= 3) l.pass.stand = 1; if (l.far >= 6) l.pass.group = 1; if (l.clears) l.pass.sleeper = 1; if (l.far >= 11) l.pass.galaxy = 1; SPOTS.forEach((z, i) => { if (l.far >= 9 + i) l.met[z.id] = 1; });
  if (!PASS[store.pass] || !l.pass[store.pass]) store.pass = 'none';
}
try { merge(JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* 저장이 막힌 곳에서는 처음 상태로 시작한다 */ }
let run = null, busy = false, holdSel = -1, view = null;
function save() { store.run = run ? (run.phase === 'over' ? null : run) : store.run; try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* 저장 없이 계속 */ } }

/* ----- 시간: 속도 설정과 건너뛰기를 함께 다룬다 ----- */
let fast = false; const waits = new Set();
const pace = () => store.set.speed || 1;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => store.set.calm == null ? still.matches : store.set.calm;
const wait = ms => fast || ms <= 0 ? Promise.resolve() : new Promise(r => { const w = { r, t: setTimeout(() => { waits.delete(w); r(); }, ms / pace()) }; waits.add(w); });
function hurry() { fast = true; if (navigator.vibrate) buzz(0); for (const w of [...waits]) { clearTimeout(w.t); w.r(); } waits.clear(); Board.finish(); }

/* ----- 플랩 표시판 ----- */
const Board = {
  el: $('#board'), g: null, cw: 0, ch: 0, gap: 5, dpr: 0, keys: Array(CELLS).fill(''), tiles: new Map(),
  anim: null, mark: null, win: null, mods: null, sparks: [], raf: 0, held: -1, ice: -1, lift: 0,
  size(cw, ch, gap) {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    if (cw === this.cw && ch === this.ch && dpr === this.dpr) return;
    Object.assign(this, { cw, ch, gap, dpr }); this.tiles.clear();
    this.w = cw * 5 + gap * 4; this.h = ch * 4 + gap * 3;
    this.el.width = Math.round(this.w * dpr); this.el.height = Math.round(this.h * dpr);
    this.el.style.width = $('#holds').style.width = this.w + 'px'; this.el.style.height = this.h + 'px';
    this.g = this.el.getContext('2d'); this.paint(performance.now());
  },
  tile(key) { // 숫자는 그림, 글자는 글자 그대로
    let t = this.tiles.get(key); if (t) return t;
    const { cw, ch, dpr } = this; t = document.createElement('canvas'); t.width = Math.round(cw * dpr); t.height = Math.round(ch * dpr);
    const g = t.getContext('2d'); g.scale(dpr, dpr);
    const bg = g.createLinearGradient(0, 0, 0, ch); bg.addColorStop(0, '#343A43'); bg.addColorStop(0.49, '#262A31'); bg.addColorStop(0.5, '#1E2127'); bg.addColorStop(1, '#17191E');
    g.beginPath(); g.roundRect ? g.roundRect(0, 0, cw, ch, 6) : g.rect(0, 0, cw, ch); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
    g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(0, 0, cw, 1.500);
    if (typeof key === 'number') { const s = Math.min(cw, ch) * 0.88; g.translate((cw - s) / 2, (ch - s) / 2); g.scale(s / 100, s / 100); drawArt(g, ART[SYM_ART[key]]); }
    else if (key) { g.fillStyle = '#F3E9D2'; g.font = `${Math.min(cw, ch) * 0.84}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(key, cw / 2, ch * 0.53); }
    this.tiles.set(key, t); return t;
  },
  leaf(x, y, cur, next, p) { // 한 칸. p가 0에서 1로 가며 위쪽 장이 접혀 내려온다
    const { g, cw, ch, dpr } = this, half = ch / 2, C = this.tile(cur), W = C.width, H = C.height, h2 = H / 2;
    if (next === undefined) g.drawImage(C, x, y, cw, ch);
    else {
      const T = this.tile(next);
      g.drawImage(T, 0, 0, W, h2, x, y, cw, half); g.drawImage(C, 0, h2, W, h2, x, y + half, cw, half);
      if (p < 0.5) { const a = Math.cos(p * Math.PI), hh = half * a; g.drawImage(C, 0, 0, W, h2, x, y + half - hh, cw, hh); g.fillStyle = `rgba(0,0,0,${0.55 * (1 - a)})`; g.fillRect(x, y + half - hh, cw, hh); }
      else { const a = Math.sin((p - 0.5) * Math.PI), hh = half * a; g.drawImage(T, 0, h2, W, h2, x, y + half, cw, hh); g.fillStyle = `rgba(0,0,0,${0.5 * (1 - a)})`; g.fillRect(x, y + half, cw, hh); }
    }
    g.fillStyle = '#07080B'; g.fillRect(x, y + half - 1, cw, 2); g.fillStyle = '#5B6678'; g.fillRect(x, y + half - 4, 3, 8); g.fillRect(x + cw - 3, y + half - 4, 3, 8);
  },
  at(i) { return [(i % 5) * (this.cw + this.gap), Math.floor(i / 5) * (this.ch + this.gap)]; },
  kick() { if (!this.raf) this.raf = requestAnimationFrame(t => { this.raf = 0; this.paint(t); }); },
  paint(now) {
    const { g, cw, ch, gap, dpr } = this; if (!g) return; const up = this.anim ? 0 : this.lift, stay = this.ice >= 0 ? this.ice : holdSel; let live = up > 0.5; // 레버를 당기는 동안 붙잡지 않은 열의 플랩이 들썩인다
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, this.w, this.h);
    for (let i = 0; i < CELLS; i++) {
      const [x, y] = this.at(i), a = this.anim && this.anim.cells[i];
      if (!a) { if (up > 0.02 && i % 5 !== stay) this.leaf(x, y, this.keys[i], '', up * 0.27 + (up > 0.5 ? Math.sin(now * 0.05 + i * 1.7) * 0.012 : 0)); else this.leaf(x, y, this.keys[i]); continue; }
      const end = a.at.length - 1; if (now >= a.at[end]) { this.leaf(x, y, a.seq[end]); continue; }
      live = true; if (now < a.at[0]) { this.leaf(x, y, a.seq[0]); continue; }
      let k = 0; while (now >= a.at[k + 1]) k++;
      this.leaf(x, y, a.seq[k], a.seq[k + 1], (now - a.at[k]) / (a.at[k + 1] - a.at[k]));
    }
    if (this.mods) for (let i = 0; i < CELLS; i++) { const a = this.anim && this.anim.cells[i]; if (this.mods[i] && (!a || now >= a.at[a.at.length - 1])) this.badge(i, this.mods[i]); }
    if (this.anim && this.anim.hot && now >= this.anim.hot[0]) { const q = 0.5 + 0.5 * Math.sin((now - this.anim.hot[0]) * 0.022); g.strokeStyle = `rgba(255,214,120,${0.45 + 0.5 * q})`; g.lineWidth = 3 + 2 * q; for (const i of this.anim.wait) { const [x, y] = this.at(i); g.strokeRect(x + 2, y + 2, cw - 4, ch - 4); } } // 마지막 열을 기다리는 동안 이어질 칸이 빛난다
    if (this.anim && !live) { const d = this.anim; this.anim = null; this.keys = d.keys; d.done(); }
    if (this.win && !this.anim && !this.mark) { g.strokeStyle = '#F2A541'; g.lineWidth = 2.5; for (const i of this.win) { const [x, y] = this.at(i); g.beginPath(); g.roundRect ? g.roundRect(x + 1.5, y + 1.5, cw - 3, ch - 3, 5) : g.rect(x + 1.5, y + 1.5, cw - 3, ch - 3); g.stroke(); } }
    const col = (c, tint, edge) => { const x = c * (cw + gap); g.fillStyle = tint; g.fillRect(x, 0, cw, this.h); g.fillStyle = edge; g.fillRect(x, 0, cw, 5); g.fillRect(x, this.h - 5, cw, 5); };
    if (this.ice >= 0) { col(this.ice, 'rgba(169,203,228,.24)', '#A9CBE4'); }
    const h = this.held >= 0 ? this.held : holdSel; if (h >= 0 && h !== this.ice) col(h, 'rgba(242,165,65,.13)', '#F2A541');
    if (this.mark && this.drawMark(now)) live = true;
    if (this.sparks.length) {
      this.sparks = this.sparks.filter(s => now < s.t + s.d); live = true;
      for (const s of this.sparks) { const k = clamp((now - s.t) / s.d, 0, 1); if (k <= 0) continue; const e = k * k, x = s.x + (s.tx - s.x) * e + s.bx * Math.sin(k * Math.PI), y = s.y + (s.ty - s.y) * e; g.fillStyle = '#7A5A1E'; g.beginPath(); g.arc(x, y + 1.500, 6, 0, 7); g.fill(); g.fillStyle = '#F2C36B'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.fillStyle = '#A8781F'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
    }
    if (live || this.sparks.length) this.kick();
  },
  badge(i, m) { // 특수 칸: 금빛은 칸 전체가 빛나고, 나머지는 오른쪽 위에 표가 붙는다
    const { g, cw, ch } = this, [x, y] = this.at(i), c = CELL_ART[m]; g.save(); g.beginPath(); g.roundRect ? g.roundRect(x, y, cw, ch, 6) : g.rect(x, y, cw, ch); g.clip();
    if (m === GOLD) { const f = g.createLinearGradient(x, y, x + cw, y + ch); f.addColorStop(0, 'rgba(255,226,140,.50)'); f.addColorStop(0.45, 'rgba(255,206,92,.12)'); f.addColorStop(1, 'rgba(255,196,64,.42)'); g.fillStyle = f; g.fillRect(x, y, cw, ch); }
    g.strokeStyle = c.c; g.lineWidth = m === GOLD ? 5 : 3; g.strokeRect(x + 1.5, y + 1.5, cw - 3, ch - 3); g.restore();
    const r = clamp(Math.min(cw, ch) * 0.36, 15, 24); g.save(); g.translate(x + cw - r - 2, y + 2); g.scale(r / 100, r / 100); drawArt(g, c.art); g.restore();
  },
  drawMark(now) { // 점수가 난 칸은 톡 튀어 오르고, 점수표가 튀어나온다. 움직이는 동안 true를 돌려준다
    const { g, cw, ch } = this, m = this.mark, on = [...new Set(m.cells)], rect = (x, y, w, h, r) => { g.beginPath(); rr(g, x, y, w, h, r); }; if (m.t0 == null) m.t0 = now;
    const k = calm() || fast ? 1 : clamp((now - m.t0) * pace() / 200, 0, 1), hop = 1 + 0.12 * Math.sin(Math.PI * k), edge = m.red ? '#FF6A4D' : m.again ? '#FFF6DA' : '#FFB64F', aura = m.red ? 'rgba(255,106,77,.30)' : 'rgba(255,196,96,.34)'; let sx = 0, sy = 0;
    g.fillStyle = 'rgba(5,10,10,.66)'; for (let i = 0; i < CELLS; i++) if (!on.includes(i)) { const [x, y] = this.at(i); g.fillRect(x, y, cw, ch); }
    for (const i of on) {
      const [x, y] = this.at(i), cx = x + cw / 2, cy = y + ch / 2; sx += cx; sy += cy; g.save(); g.translate(cx, cy); g.scale(hop, hop); g.translate(-cx, -cy); this.leaf(x, y, this.keys[i]); if (this.mods && this.mods[i]) this.badge(i, this.mods[i]);
      g.strokeStyle = aura; g.lineWidth = 9; rect(x + 1, y + 1, cw - 2, ch - 2, 7); g.stroke(); g.strokeStyle = edge; g.lineWidth = m.again ? 5 : 3.5; rect(x + 2, y + 2, cw - 4, ch - 4, 6); g.stroke(); g.restore();
    }
    if (m.text) {
      const f = clamp(ch * 0.46, 20, 38), cx = clamp(sx / on.length, 42, this.w - 42), cy = clamp(sy / on.length, f, this.h - f), s = k >= 1 ? 1 : 1 + 2.6 * Math.pow(k - 1, 3) + 1.6 * Math.pow(k - 1, 2); g.font = `${f * 1.12}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const tw = g.measureText(m.text).width + f * 0.95, th = f * 1.36;
      g.save(); g.translate(cx, cy); g.scale(Math.max(0.05, s), Math.max(0.05, s)); g.fillStyle = 'rgba(0,0,0,.5)'; rect(-tw / 2, -th / 2 + 3, tw, th, th / 2); g.fill(); g.fillStyle = '#7A4A0E'; rect(-tw / 2 - 2, -th / 2 - 2, tw + 4, th + 4, th / 2 + 2); g.fill();
      const c = g.createLinearGradient(0, -th / 2, 0, th / 2); c.addColorStop(0, m.again ? '#FFFFFF' : '#FFD58A'); c.addColorStop(1, m.again ? '#FFE9B4' : '#F5A63A'); g.fillStyle = c; rect(-tw / 2, -th / 2, tw, th, th / 2); g.fill(); g.fillStyle = '#241804'; g.fillText(m.text, 0, f * 0.05); g.restore();
    }
    return k < 1;
  },
  burst(cells, n) {
    if (calm() || fast) return; const now = performance.now(), k = 1 / pace();
    for (let i = 0; i < n; i++) { const [x, y] = this.at(cells[i % cells.length]); this.sparks.push({ x: x + this.cw / 2, y: y + this.ch / 2, tx: this.w * 0.32, ty: -14, bx: (Math.random() - 0.5) * 90, t: now + i * 22 * k, d: (430 + Math.random() * 160) * k }); }
    this.kick();
  },
  set(keys, mods = null) { this.finish(); this.keys = keys.slice(); this.mods = mods; this.kick(); },
  flipTo(keys, o = {}) { // 왼쪽 열부터 0.12초 간격으로 멈춘다
    this.finish(); const from = this.keys, k = 1 / pace(), t0 = performance.now();
    this.mods = o.mods || null; if (fast || calm()) { this.set(keys, this.mods); if (!fast && !o.quiet) Snd.clack(); return wait(calm() ? 280 : 0); }
    const cells = [], cols = new Set(), pow = o.power || 0, spin = 440 + 260 * pow;
    for (let i = 0; i < CELLS; i++) {
      const c = i % 5, r = Math.floor(i / 5);
      if (c === o.held || (o.only && !o.only.has(i))) { cells.push(null); continue; }
      const n = 6 + Math.floor(Math.random() * 4) + Math.round(3 * pow), slow = o.late && c === 4 ? 5 : 0, at = [t0 + ((o.only ? 0 : c * 120) + r * 8) * k], seq = [from[i]];
      for (let j = 1; j <= n + slow; j++) { at.push(at[j - 1] + (j > n ? 90 + 26 * (j - n) : spin / n) * k); seq.push(j === n + slow ? keys[i] : Math.floor(Math.random() * 7)); }
      cells.push({ at, seq });
      if (!o.quiet && !cols.has(c)) { cols.add(c); for (let j = 1; j < at.length - 1; j++) Snd.tick((at[j] - t0) / 1000); Snd.clack((at[at.length - 1] - t0) / 1000); }
    }
    const last = cells.find((a, i) => a && i % 5 === 4), hot = o.late && last && last.at.length > 6 ? [last.at[last.at.length - 6], last.at[last.at.length - 1]] : null; if (hot && !o.quiet) Snd.hush((hot[0] - t0) / 1000, (hot[1] - hot[0]) / 1000);
    if (!o.quiet) { const stops = cells.slice(0, 5).filter(Boolean).map(a => a.at[a.at.length - 1] - t0); buzz(stops.reduce((p, t, i) => [...p, Math.max(1, i ? t - stops[i - 1] - 9 : t - 24), i === stops.length - 1 ? 16 : 9], [24]).map(Math.round)); } // 덜컹 하고 돌기 시작해, 열이 하나씩 멈출 때마다 손에도 톡톡
    return new Promise(done => { this.anim = { cells, keys: keys.slice(), done, hot, wait: hot ? o.late : null }; this.kick(); });
  },
  finish() { if (!this.anim) return; const d = this.anim; this.anim = null; this.keys = d.keys; d.done(); this.kick(); }
};
// 마지막 열이 4칸 이상 줄을 완성할 수 있으면 조금 더 뜸을 들인다. 이어질 칸들을 돌려준다
const nearBig = b => { const out = []; for (let r = 0; r < 4; r++) for (const d of [-1, 0, 1]) { const at = [1, 2, 3].map(k => { const q = r - d * k; return q >= 0 && q < 4 ? q * 5 + 4 - k : -1; }); if (at.some(i => i < 0)) continue; const a = at.map(i => b[i]); if (a[0] !== TUNNEL && a[0] === a[1] && a[1] === a[2]) out.push(...at); } return out.length ? [...new Set(out)] : null; };
function words(text) { // 표시판에 글자 띄우기
  const k = Array(CELLS).fill(''), a = [...text].slice(0, 10), n = a.length > 5 ? Math.ceil(a.length / 2) : a.length;
  [a.slice(0, n), a.slice(n)].forEach((row, r) => row.forEach((c, j) => { k[(1 + r) * 5 + Math.floor((5 - row.length) / 2) + j] = c; }));
  return k;
}

function arrivalBoard(name) { // 종점: 행선지 둘레를 등불과 달로 채운다
  const k = words(name); return k.map((c, i) => c || (Math.floor(i / 5) === 0 || Math.floor(i / 5) === 3 ? (i % 2 ? LAMP : MOON) : ''));
}

/* ----- 창밖 ----- */
const dyeOf = p => { const h = p && (p.uni || p.back) ? (((p.uni || 1) - 1) * 70 + (p.back ? 165 : 0)) % 360 : 0; return h ? `hue-rotate(${h}deg)` : ''; }; // 거울 우주와 다음 우주는 색이 다르다
const Scene = {
  el: $('#scene'), g: null, dist: 400, speed: 1, sign: null, boost: 0, tun: -1e9, last: 0, q: 1, lag: 17, tick: 0, slow: 0, // q: 기기가 느리면 낮추는 풍경의 선명도
  at: { route: 'main' }, old: null, kind: '', t0: 0, dur: 1, near: 0, nearOld: 0, tmp: document.createElement('canvas'), // at: 지금 창밖, old: 막 떠나온 곳, near: 구역에 다가간 정도
  size() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w) return; const d = Math.max(0.6, Math.min(2, window.devicePixelRatio || 1, Math.sqrt(520000 / (w * h))) * this.q); if (w === this.w && h === this.h && d === this.d) return; // 큰 창에서는 점의 수를 줄여 끊기지 않게 한다
    this.w = w; this.h = h; this.H = Math.min(h, w / 1.1); this.top = h - this.H; this.el.width = Math.round(w * d); this.el.height = Math.round(h * d); this.g = this.el.getContext('2d'); this.g.setTransform(d, 0, 0, d, 0, 0); this.tmp.width = this.el.width; this.tmp.height = this.el.height; this.d = d; this.draw(performance.now());
  },
  go(p, now2) { // 창밖을 바꾼다. 종점을 떠날 때는 떠오르고, 거울 우주를 드나들 때는 창이 뒤집힌다
    if (JSON.stringify(p) === JSON.stringify(this.at)) return; const was = this.at, now = performance.now(); this.at = p; this.nearOld = this.near; this.near = now2 || calm() ? this.goal() : 0;
    this.old = now2 || calm() || !this.g ? null : was; this.kind = !was.zone && p.zone === 'cloud' && !p.back ? 'rise' : !was.back !== !p.back ? 'flip' : 'fade'; this.dur = { rise: 6400, flip: 1500, fade: 2600 }[this.kind] / pace(); this.t0 = now;
    const dye = () => { this.el.style.filter = dyeOf(p); }; clearTimeout(this.dt); if (this.old && this.kind !== 'fade') this.dt = setTimeout(dye, this.dur / 2); else dye();
    document.body.classList.toggle('space', !!p.zone); const bar = $('meta[name="theme-color"]'); if (bar) bar.content = p.zone ? '#0B1024' : '#2C4B3C'; /* 휴대폰 앱의 맨 위 띠 */ Snd.space(p.zone ? ZONES.findIndex(z => z.id === p.zone) : -1); if (this.old && this.kind === 'rise') { this.boost = now + 6000 / pace(); Snd.rise(1 / pace()); } else if (this.old && this.kind === 'flip') Snd.mirror(); this.draw(now);
  },
  goal() { // 구역을 얼마나 지나왔는지: 라운드와 넘긴 횟수로 잰다
    if (!run || !this.at.zone) return 0; const ph = run.phase, rd = run.rd; if (ph === 'arrive' || ph === 'end' || ph === 'route') return 1;
    return 0.28 + 0.66 * clamp((run.round + (ph === 'flip' && rd ? rd.done / Math.max(1, rd.done + rd.left) : 0)) / roundsFor(run), 0, 1);
  },
  arrive(name, now = performance.now()) { this.sign = { name, end: this.at.route === 'dawn' || (run && run.sec % 8 === 0 && !placeOf(run.sec)?.zone), t: calm() ? now - 5000 : now, out: 0 }; this.draw(now); },
  leave() { if (this.sign) { if (calm()) this.sign = null; else if (!this.sign.out) this.sign.out = performance.now(); } this.draw(performance.now()); },
  step(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    this.near += (this.goal() - this.near) * (1 - Math.exp(-dt * (this.sign ? 1.6 : 0.6))); let want = (this.at.route === 'express' ? 1.700 : this.at.route === 'local' ? 0.7 : 1) + (now < this.boost ? 2.200 : 0);
    if (this.sign && !this.sign.out) want = 0;
    this.speed += (want - this.speed) * Math.min(1, dt * 2.200); this.dist += this.speed * 150 * dt * this.H / 100; Snd.setRate(this.speed < 0.08 ? 0 : clamp(this.speed, 0.4, 2.600));
    if (this.sign && this.sign.out && now - this.sign.out > 1700) this.sign = null;
  },
  paint(g, p, near, now) { // 한 곳의 풍경과 날씨. 창이 세로로 길면 풍경은 아래에 두고 위는 하늘로 채운다
    const { w, H: h, top } = this, u = h / 100; g.save(); if (p.back) { g.translate(w, 0); g.scale(-1, 1); }
    if (top > 0.5) { g.fillStyle = p.zone ? TOP[p.zone](near) : SKY[p.route][0]; g.fillRect(0, 0, w, top + 1); if (p.zone) stars(g, w, top, now, this.dist, w * top / (30 * h), p.zone === 'cloud' ? 0.7 : 1); g.translate(0, top); }
    if (p.zone) { paintSpace(g, w, h, p.zone, p.route, this.dist, near, now); g.restore(); return; }
    paintLand(g, w, h, p.route, this.dist, now, true); const n = Math.round(w / 13);
    if (p.route === 'snow') { g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < n; i++) { const x = ((noise1(i) * w * 1.400 - now * 0.02 * (1 + this.speed * 1.500)) % (w * 1.400) + w * 1.400) % (w * 1.400) - w * 0.2, y = (noise1(i + 60) * h + now * (0.012 + 0.014 * noise1(i + 9))) % (h * 1.100); g.beginPath(); g.arc(x, y, (0.9 + 1.300 * noise1(i + 3)) * u, 0, 7); g.fill(); } }
    else if (p.route !== 'coast' && p.route !== 'dawn') { g.strokeStyle = 'rgba(196,216,235,.30)'; g.lineWidth = 1.200; g.beginPath(); for (let i = 0; i < n; i++) { const x = ((noise1(i) * w * 1.400 - now * 0.05 * (0.6 + this.speed)) % (w * 1.400) + w * 1.400) % (w * 1.400) - w * 0.2, y = (noise1(i + 60) * h + now * (0.28 + 0.14 * noise1(i + 9))) % (h * 1.200) - h * 0.1; g.moveTo(x, y); g.lineTo(x - (2 + 6 * this.speed), y + 13 * u); } g.stroke(); }
    g.fillStyle = 'rgba(215,230,245,.34)'; if (p.route !== 'snow' && p.route !== 'dawn') for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(noise1(i + 200) * w, (noise1(i + 230) * h + now * 0.003 * (0.4 + noise1(i))) % h, (0.8 + 1.400 * noise1(i + 260)) * u, 0, 7); g.fill(); } g.restore();
  },
  over(p, near, now, a) { // 다른 풍경을 a만큼 겹친다
    const t = this.tmp.getContext('2d'); t.setTransform(this.d, 0, 0, this.d, 0, 0); this.paint(t, p, near, now); this.g.save(); this.g.globalAlpha = a; this.g.drawImage(this.tmp, 0, 0, this.w, this.h); this.g.restore();
  },
  draw(now) {
    const { g, w, h } = this; if (!g) return; const u = h / 100, k = this.old ? clamp((now - this.t0) / this.dur, 0, 1) : 1; if (k >= 1) this.old = null;
    if (!this.old) this.paint(g, this.at, this.near, now);
    else if (this.kind === 'flip') { const c = Math.cos(Math.PI * k); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, 0); g.scale(Math.max(0.01, Math.abs(c)), 1); g.translate(-w / 2, 0); if (c > 0) this.paint(g, this.old, this.nearOld, now); else this.paint(g, this.at, this.near, now); g.restore(); }
    else if (this.kind === 'rise') { // 땅이 아래로 멀어지고, 비구름을 뚫고 올라간다
      const y = this.top + h * 1.7 * Math.pow(clamp(k / 0.62, 0, 1), 2.2), f = g.createLinearGradient(0, y - h * 1.5, 0, y); f.addColorStop(0, '#101A44'); f.addColorStop(1, SKY.dawn[0]); g.fillStyle = f; g.fillRect(0, 0, w, h); if (y < h) { g.save(); g.beginPath(); g.rect(0, y - 0.5, w, h); g.clip(); g.translate(0, y); if (this.old.back) { g.translate(w, 0); g.scale(-1, 1); } paintLand(g, w, this.H, 'dawn', this.dist, now, true); g.restore(); }
      const a = smooth(0.5, 0.8, k); if (a >= 1) this.paint(g, this.at, this.near, now); else if (a > 0) this.over(this.at, this.near, now, a);
      const cu = Math.min(u, w / 135); if (k > 0.16 && k < 0.92) for (let i = 0; i < 14; i++) { const q = (k - 0.16) / 0.76 * (1.7 + noise1(i + 5)) - noise1(i + 9) * 1.1, r = (20 + 24 * noise1(i + 1)) * cu; if (q < -0.2 || q > 1.3) continue; g.fillStyle = `rgba(${i % 2 ? '226,214,226' : '196,190,214'},${0.82 * smooth(-0.2, 0.05, q) * (1 - smooth(0.95, 1.3, q))})`; const x = (noise1(i + 3) * 1.1 - 0.05) * w, yy = lerp(-55, 160, q) * u; g.beginPath(); for (const [dx, dy, s] of [[0, 0, 1], [0.9, 0.2, 0.72], [-0.95, 0.24, 0.66], [0.3, -0.45, 0.7]]) { g.moveTo(x + (dx + s) * r, yy + dy * r); g.arc(x + dx * r, yy + dy * r, r * s, 0, 7); } g.fill(); }
    } else { // 옛 풍경은 한 번만 찍어 두고 그 위에서 옅어지게 한다
      const t = this.tmp.getContext('2d'); if (this.shotAt !== this.t0 || this.shotW !== this.tmp.width) { this.shotAt = this.t0; this.shotW = this.tmp.width; t.setTransform(this.d, 0, 0, this.d, 0, 0); this.paint(t, this.old, this.nearOld, now); }
      this.paint(g, this.at, this.near, now); g.save(); g.globalAlpha = 1 - smooth(0, 1, k); g.drawImage(this.tmp, 0, 0, w, h); g.restore();
    }
    if (this.sign) { const s = this.sign, sh = Math.min(this.H, w / 2.1), tall = sh < this.H, flip = this.old && this.kind === 'flip', back = flip && k < 0.5 ? this.old.back : this.at.back, sx = flip ? Math.max(0.01, Math.abs(Math.cos(Math.PI * k))) : 1, // 창이 세로로 길면 역 이름판을 작게 아래에 둔다
      q = clamp((now - s.t) / 1700, 0, 1), o = s.out ? clamp((now - s.out) / 1600, 0, 1) : 0; const x = w * ((w < 420 ? 0.69 : 0.73) + 1.200 * Math.pow(1 - q, 3) - 1.700 * o * o * o), up = this.old && this.kind === 'rise' ? h * 1.7 * Math.pow(clamp(k / 0.62, 0, 1), 2.2) : 0; g.save(); g.translate(w / 2 * (1 - sx), h - sh + up); g.scale(sx, 1); if (back) { g.translate(2 * x, 0); g.scale(-1, 1); } if (s.end) paintShip(g, tall ? w / 1.7 : sh, x - (tall ? w * 0.4 : Math.max(w * 0.46, 74 * sh / 100)), now, tall ? sh - w / 1.7 : 0); paintSign(g, w, sh, x, s.name); g.restore(); }
    const t = (now - this.tun) / 620; if (t >= 0 && t < 1) { g.fillStyle = '#020305'; g.fillRect(w * (1.050 - 2.700 * t), 0, w * 1.600, h); }
  },
  frame(now) {
    requestAnimationFrame(t => Scene.frame(t)); const gap = now - Scene.tick; Scene.tick = now; if (document.hidden || !Scene.g) return;
    if (gap < 300) Scene.lag += (gap - Scene.lag) * 0.06;
    if (Scene.lag < 45 || Scene.q < 0.5) Scene.slow = 0; else if (!Scene.slow) Scene.slow = now; else if (now - Scene.slow > 1200) { Scene.q *= 0.75; Scene.slow = 0; Scene.lag = 30; Scene.size(); } // 화면이 1초에 22번도 못 바뀌는 때가 이어지면 풍경을 조금 거칠게 그린다
    if (now - Scene.last < 32) return; Scene.step(now); if (!calm()) Scene.draw(now);
  }
};

const josa = (w, a, b) => (w.charCodeAt(w.length - 1) - 0xAC00) % 28 ? a : b; // 받침이 있으면 a

/* ----- 차장의 말 ----- */
const LINES = {
  depart: ['표가 없으시군요. 그럼 조금 비쌉니다.', '출입문 닫습니다. 토큰은 잘 챙기세요.', '창문은 열지 마세요. 비가 들이칩니다.', '졸리시면 주무세요. 운임은 깨워서 받습니다.', '이 열차는 종점까지 갑니다. 아마도요.'],
  arrive: ['운임 확인했습니다. 앉아 계셔도 됩니다.', '정확하시군요. 요즘 드문 일입니다.', '다음 역은 조금 더 멀고, 조금 더 비쌉니다.', '영수증은 없습니다. 제가 기억합니다.', '잘 내셨습니다. 차 한 잔 드릴까요.'],
  tight: ['조금 모자랍니다. 못 본 척은 어렵습니다.', '마지막 라운드입니다. 천천히 하세요.', '주머니를 한 번 더 뒤져 보시지요.', '저도 응원은 합니다. 규정은 규정이고요.', '역이 보입니다. 서두르셔야겠습니다.'],
  black: ['터널입니다. 손에 든 건 놓치셨겠군요.', '불이 나갔습니다. 저도 안 보입니다.', '금방 켜집니다. 토큰은 안 돌아옵니다.', '어두울 땐 가만히 계시는 게 낫습니다.', '다음엔 한 번 일찍 멈춰 보시지요.'],
  dark: ['여기부터는 터널이 있습니다. 불이 꺼지기 전에 멈추셔야 손에 든 것을 지킵니다.', '이제 산을 지납니다. 터널이 겹치면 불이 나가니 욕심은 적당히 부리세요.', '여기서부터는 불이 가끔 나갑니다. 손에 많이 들고 계시면 위험합니다.'],
  big: ['기관사가 놀라서 기적을 울렸습니다.', '표시판이 저러는 건 저도 처음 봅니다.', '열차가 빨라졌습니다. 기분 탓은 아닙니다.', '토큰 줍느라 승무원이 총출동했습니다.', '그 정도면 일등석도 타시겠습니다.'],
  over: ['여기까지입니다. 발밑을 조심하세요.', '운임이 모자랍니다. 우산은 가져가세요.', '이 역은 이름이 없습니다. 저도 유감입니다.', '내리실 문은 이쪽입니다. 또 뵙겠습니다.', '비가 그치면 다음 열차가 옵니다.']
};
const SPACE_LINES = { // 종점 뒤에서 하는 말
  depart: ['출입문 닫습니다. 밖에는 공기가 없습니다.', '창문은 열지 마세요. 이번에는 진심입니다.', '걸어서 돌아가시려면 지금 내리셔야 합니다. 오래 걸립니다.', '여기부터는 무전이 안 됩니다. 저도 조금 심심합니다.', '정거장 사이가 멉니다. 빛으로도 한참 걸립니다.'],
  arrive: ['운임 확인했습니다. 별도 요금은 없습니다. 별은 많지만요.', '이 역에는 시계가 없습니다. 그래서 늘 정시 도착입니다.', '정확하시군요. 여기까지 와서도 셈은 셈입니다.', '도장은 제가 찍겠습니다. 손을 놓으시면 떠다닙니다.', '잘 내셨습니다. 여기까지 표 없이 오신 분은 처음 봅니다.'],
  black: ['불이 나갔습니다. 원래도 밖은 어두웠습니다.', '별빛으로는 토큰을 못 찾습니다.', '금방 켜집니다. 토큰은 떠내려갔습니다.', '방금 지나간 건 구멍입니다. 다행히 작았습니다.'],
  over: ['여기서 내리시면 걸어서는 못 돌아가십니다.', '운임이 모자랍니다. 별은 구경하고 가셔도 됩니다.', '이 별은 이름이 없습니다. 저도 유감입니다.', '우주복은 분실물 보관소에 한 벌 있습니다. 조금 작습니다.'],
  back: ['아까 지나온 곳입니다. 방향만 반대입니다.', '역 이름은 거꾸로 읽으시면 됩니다.', '왼손잡이셨습니까? 아까는 아니셨는데요.', '제 이름표도 뒤집혔습니다. 원래도 안 읽으셨겠지만요.']
};
const HINTS = {
  zone: '종점 뒤로는 구역마다 규칙이 하나씩 붙습니다. 지금 구역의 규칙은 노선도 옆이나 모양표에서 볼 수 있습니다.',
  cart: '스탬프로 수하물을 사서 선반에 올리세요. 효과가 계속됩니다.',
  flip: '레버를 끝까지 당기세요. 같은 그림이 3칸 이상 이어지면 토큰입니다. 넘기기 버튼을 눌러도 됩니다.',
  stay: '레버를 당긴 채로 있으면 이어서 돕니다. 멈추려면 놓으세요.',
  stop: `그만 넘기기를 누르면 라운드가 일찍 끝납니다. 남은 넘기기 ${CONFIG.leftoverPerStamp}번마다 스탬프 1개를 드립니다.`,
  hold: '집게를 누르면 그 열은 이번 넘기기에서 그대로 남습니다.',
  again: '노란 줄이 생긴 집게를 눌러 보세요. 세로로 이어진 열은 붙잡으면 다음에도 같은 점수가 납니다.',
  reach: '지금 멈추면 이자까지 더해 운임이 됩니다. 계속 넘길지는 손님이 정하세요.',
  keep: '스탬프가 모자라면 그림 아래 ‘맡기기’를 누르세요. 다음 카트에도 그대로 가져오겠습니다.',
  tunnel: '터널이 나오면 어둠이 쌓입니다. 다 차면 정전되어 손에 든 토큰을 잃으니, 위험하면 그만 넘기세요.',
  settle: '라운드가 끝나면 지갑의 10%를 이자로 드립니다.',
  early: '일찍 출발하면 건너뛴 라운드마다 스탬프 3개를 드립니다.',
  star: '가진 수하물을 또 사면 ★이 올라 효과가 커집니다.',
  comp: '합승객은 이번 판이 끝날 때까지 함께 탑니다.',
  call: '마음에 드는 손님이 없으면 스탬프를 내고 다른 손님을 부를 수 있습니다.',
  mate: '‘잘 맞음’이라고 적힌 것은 지금 가진 것과 서로 힘을 키웁니다. 같이 두면 더 셉니다.',
  route: '고른 노선의 규칙은 이번 구간에만 적용됩니다.',
  pity: '꽝이 이어지면 행운이 붙어 그림이 더 잘 이어집니다.',
  ring: '모양이 한 번 더 울리면 점수도 한 번 더 받습니다. 여러 번 울려야 힘을 내는 수하물도 있습니다.',
  cell: '표가 붙은 칸은 특수 칸입니다. 점수가 난 모양에 들어 있으면 효과가 납니다.',
  button: '빨간 호출 버튼을 누르면 충전된 버튼 수하물이 한꺼번에 작동합니다.',
  snack: '맨 아래 간식은 선반에 올리지 않고 바로 먹습니다. 스탬프 하나면 되는 것도 있습니다.',
  pack: '끈 표시가 붙은 두 수하물은 합칠 수 있습니다. 선반에서 눌러 보세요.',
  vary: '색 이름표가 붙은 수하물은 변종입니다. 같은 물건에 효과가 하나 더 붙어 있습니다.',
  evil: '정전 뒤에는 위험한 손님이 찾아옵니다. 받을 것도 크고 잃을 것도 큽니다. 혼자 앉아도 됩니다.'
};
let sayTimer = 0, hintAt = -1e9, hintPh = '', loud = false; // loud: 방금 크게 터졌으니 한마디 할 차례
const anyOf = a => a[Math.floor(Math.random() * a.length)], linesOf = k => (run && run.sec > 8 && SPACE_LINES[k]) || LINES[k];
function say(t, hint) {
  if (linesOf(t)) t = anyOf(linesOf(t));
  const q = $('#say'), g = $('#bSet'); $('#sayText').textContent = glue(t); q.className = 'say' + (hint ? ' hint' : '');
  if (q.offsetTop < g.offsetTop + g.offsetHeight && q.offsetLeft + q.offsetWidth > g.offsetLeft) q.classList.add('aside'); // 말이 길어 설정 버튼에 닿으면 옆으로 비킨다
  clearTimeout(sayTimer); sayTimer = setTimeout(() => $('#say').classList.add('off'), hint ? 15000 : 7000);
}
function hint(k, must) { // 같은 화면에서 앞의 도움말을 읽을 틈은 남긴다. 그사이에 밀린 것은 다음 기회에 나온다
  if (store.seen[k] || (!must && hintPh === phase() && performance.now() - hintAt < 5000)) return false; store.seen[k] = 1; say(HINTS[k], true); hintAt = performance.now(); hintPh = phase(); return true;
}

/* ----- 화면 그리기 ----- */
const withYeok = n => /역$/.test(n) ? n : n + '역';
const destName = () => run ? (run.dest.replace(/역$/, '') || run.dest) : '집', flipWord = t => [...t].reverse().join(''); // 거울 우주에서는 이름도 거꾸로 적혀 있다
const stationName = sec => { const p = placeOf(sec); if (!p) return sec === 8 ? destName() : STATIONS[sec - 1]; const n = p.zone ? p.zone.st : destName(); return p.back ? flipWord(n) : n; };
const goalName = sec => sec <= 8 ? run.dest : stationName(Math.ceil(sec / 8) * 8); // 행선지판에 적힌 곳: 종점, 우주 끝, 거꾸로 된 종점
const placeName = sec => { const p = placeOf(sec); return !p ? '' : (p.uni > 1 ? `${p.uni}번째 우주, ` : '') + (p.back ? '거꾸로 된 ' : '') + (p.zone ? p.zone.n : '땅'); };
const zoneRule = sec => { const p = placeOf(sec); return !p ? '' : [p.zone && p.zone.d, p.back && MIRROR.d].filter(Boolean).join('. '); }, zoneShort = sec => { const p = placeOf(sec); return !p ? '' : [p.zone && p.zone.s, p.back && MIRROR.s].filter(Boolean).join(', '); };
const sceneOf = () => { // 지금 창밖에 보여야 하는 곳
  if (!run) return { route: 'main' }; const rest = between(), sec = run.phase === 'route' ? run.sec - 1 : run.sec, p = placeOf(sec), end = rest && sec % 8 === 0; if (!p) return { route: end ? 'dawn' : run.route };
  return p.zone ? { route: run.route, zone: p.zone.id, back: p.back, uni: p.uni } : { route: end ? 'dawn' : run.route, back: true, uni: p.uni };
};
const phase = () => run ? run.phase : 'title';
const between = () => phase() === 'arrive' || phase() === 'route' || phase() === 'end'; // 역에 서 있어서 노선이 아직 없을 때
const now = () => calc(run, between() ? 'main' : run.route);
const MODE = { title: 'under', end: 'under', over: 'under', flip: 'play' };

function drawTrip() {
  const ph = phase(); if (!run) return;
  const past = run.sec - 1 + (ph === 'arrive' || ph === 'end' ? 1 : 0), loop = Math.floor((run.sec - 1) / 8) * 8, d = [...goalName(run.sec)], show = Math.floor(d.length * Math.min(8, past - loop) / 8); app.classList.toggle('sky', run.sec > 8); app.classList.toggle('back', !!placeOf(run.sec)?.back);
  $('#dest').innerHTML = d.map((c, i) => `<i${i < show ? ' class="on"' : ''}>${esc(c)}</i>`).join('') + '<span>행</span>';
  $('#dest').setAttribute('aria-label', `행선지 ${d.join('')}`);
  $('#line').innerHTML = Array.from({ length: 8 }, (_, i) => {
    const s = loop + i + 1, done = s <= past, here = s === past + 1, p = done ? 1 : here && !between() ? run.round / roundsFor(run) : 0;
    const dk = tunnelAt(run, s) > 0, q = placeOf(s), z = q && q.zone, pl = q ? `;--pl:${PLANET[z ? z.id : 'home']}` : '', at2 = q ? ` ${z ? z.n : '거꾸로 된 종점'}` : '';
    return `<li class="${done ? 'done' : here ? 'now' : ''}${i === 7 ? ' last' : ''}${dk ? ' dk' : ''}" style="--p:${p}${pl}" title="${s}번째 역${at2}${dk ? ', 터널 있음' : ''}"><span class="hide">${s}번째 역${at2}${done ? ' 지남' : here ? ' 다음 역' : ''}${dk ? ', 터널 있음' : ''}</span></li>`;
  }).join('');
  const r = ROUTE[run.route], at = placeOf(run.sec);
  $('#routeText').innerHTML = between() ? `<b>${past}번째 역</b><span>${esc(stationName(past))}</span>` : at ? `<b>${run.sec}구간 ${at.zone ? at.zone.n : '거꾸로 된 땅'}</b><span>${[zoneShort(run.sec), r.s].filter(Boolean).join(', ')}</span>` : `<b>${run.sec}구간 ${r.n}</b><span>${r.s}</span>`;
}
function drawFare() {
  if (!run) return; const ph = phase(), rd = run.rd, hand = ph === 'flip' ? (view ? view.hand : rd.hand) : 0, n = roundsFor(run);
  const fare = ph === 'arrive' ? fareAt(run, run.sec + 1) : fareFor(run, between() ? 'main' : run.route), will = ph === 'flip' && !rd.black && hand ? (busy ? run.wallet + hand + interestOn(run, run.wallet + hand).n : settleOf(run).wallet) : run.wallet + hand, top = Math.max(fare, will);
  $('#oWhat').textContent = between() ? '다음 운임' : '운임';
  $('#oFare').textContent = fmt(fare); $('#oWal').textContent = fmt(run.wallet); $('#oHand').textContent = fmt(hand);
  $('#oRnd').textContent = between() ? '-' : `${Math.min(n, run.round + (ph === 'settle' ? 0 : 1))}/${n}`;
  const [w, h, x, f] = $('#track').children; w.style.width = run.wallet / top * 100 + '%'; h.style.left = w.style.width; h.style.width = hand / top * 100 + '%'; x.style.left = (run.wallet + hand) / top * 100 + '%'; x.style.width = (will - run.wallet - hand) / top * 100 + '%';
  f.style.left = `calc(${fare / top * 100}% - 3px)`; $('#fare').classList.toggle('ok', run.wallet >= fare);
  $('#track').setAttribute('role', 'img'); $('#track').setAttribute('aria-label', `운임 ${fare} 중 지갑 ${run.wallet}, 손 ${hand}${ph === 'flip' ? `, 지금 멈추면 ${will}` : ''}`);
}
const r2 = x => x >= 1e6 ? fmt(x) : (Math.round(x * 100) / 100).toLocaleString('ko-KR');
function cellRows(s) { // 칸 하나가 특수 칸이 될 확률. 금빛은 그림마다 달라서 평균을 낸다
  if (!s.cells) return ''; const c = s.cell, gold = c.gold + s.w.reduce((a, w, i) => a + w * c.sym[i], 0) / s.total;
  return [['금빛 칸', gold], ['도장 칸', c.stamp], ['메아리 칸', c.echo], ['전지 칸', c.spark]].filter(x => x[1] > 0.0005).map(([n, v]) => `<div><dt>${n}</dt><dd class="n">${r1(v * 100)}%</dd></div>`).join('');
}
const arrow = (v, base, text, eps = 0.001) => v > base + eps ? `<td class="up n">▲${text}</td>` : v < base - eps ? `<td class="down n">▼${text}</td>` : `<td class="n">${text}</td>`;
function drawTables() {
  if (!run) return; const s = now(), b0 = tunnelAt(run), T0 = 98 + b0;
  const row = (i, w, v) => `<tr><th scope="row" title="${symName(i)}">${svg(ART[SYM_ART[i]], '', symName(i))}<span>${symName(i)}</span></th>${arrow(w / s.total * 100, (i === TUNNEL ? b0 : SYMBOLS[i].w) / T0 * 100, (w / s.total * 100).toFixed(i === TUNNEL ? 1 : 0) + '%', 0.45)}${i === TUNNEL ? '<td></td>' : arrow(v, SYMBOLS[i].v, fmt(v))}</tr>`;
  $('#tSym').innerHTML = `<h2>그림표</h2><table class="sym"><thead><tr><th><span class="hide">그림</span></th><th scope="col">확률</th><th scope="col">값</th></tr></thead><tbody>${SYMBOLS.map((_, i) => row(i, s.w[i], s.v[i])).join('')}${s.tw ? row(TUNNEL, s.tw) : `<tr><th scope="row" title="터널">${svg(ART[SYM_ART[TUNNEL]], '', '터널')}<span>터널</span></th><td colspan="2" class="later">${darkFrom(run)}구간부터</td></tr>`}</tbody></table>
    <dl><div><dt>전체 배수</dt><dd class="n">×${r2(1 + s.bonus + (phase() === 'flip' ? s.glow * run.rd.seen + roundMult(run.rd, s, run.rd.done + 1) : 0))}</dd></div>${s.glow ? `<div><dt>터널 1칸마다</dt><dd class="n">+${s.glow}</dd></div>` : ''}<div><dt>행운</dt><dd class="n">${r1(s.luck + (run.miss > 0 ? s.tea : 0) + pityOf(run) + (phase() === 'flip' && run.rd.fx ? run.rd.fx.luck : 0))}</dd></div><div><dt>이자</dt><dd class="n">${pct(s.interest)}</dd></div>${cellRows(s)}</dl>`;
  const ln = (n, k, a) => `<tr><th scope="row">${n}</th>${[3, 4, 5].map(l => l > a ? '<td></td>' : arrow(CONFIG.line[l] + s.add[k] + (l === 3 ? s.small : s.large), CONFIG.line[l], r1(CONFIG.line[l] + s.add[k] + (l === 3 ? s.small : s.large))).replace('▲', '')).join('')}</tr>`;
  const list = Object.entries(run.comps), ticket = passOf(run).id === 'none' ? null : passOf(run);
  $('#tShp').innerHTML = `<h2>모양표</h2><table><thead><tr><th><span class="hide">모양</span></th><th scope="col">3칸</th><th scope="col">4칸</th><th scope="col">5칸</th></tr></thead><tbody>${ln('가로', 'h', 5)}${ln('세로', 'v', 4)}${ln('대각', 'd', 4)}
    <tr><th scope="row" colspan="3">2×2 묶음</th>${arrow(CONFIG.block + s.add.b, CONFIG.block, r1(CONFIG.block + s.add.b)).replace('▲', '')}</tr>${[['지그재그 5칸', CONFIG.zig], ['십자 5칸', CONFIG.cross]].map(([n, v]) => `<tr><th scope="row" colspan="3">${n}</th>${arrow(v + (s.big5 || 0) + s.large, v, r1(v + (s.big5 || 0) + s.large)).replace('▲', '')}</tr>`).join('')}<tr><th scope="row" colspan="3">만석 20칸</th><td class="n">${CONFIG.full}</td></tr></tbody></table>
    <h2>${ticket ? '승차권과 합승객' : '합승객'}</h2>${ticket || list.length ? `<button type="button" class="riders" data-act="riders" aria-label="${ticket ? '승차권과 ' : ''}합승객 효과 보기">${ticket ? `<span class="tk" title="${ticket.n}: ${ticket.d}">${svg(PASS_ART[ticket.id], '', ticket.n)}</span>` : ''}${list.map(([id, n]) => `<span data-id="${id}" title="${COMP[id].n}: ${COMP[id].d}">${svg(COMP_ART[id], '', COMP[id].n)}${n > 1 ? `<b class="n">${n}</b>` : ''}</span>`).join('')}</button>` : '<p class="none">아직 혼자 탔습니다.</p>'}`;
}
const canReach = () => phase() === 'flip' && !busy && run.rd.done > 0 && !run.rd.black && run.wallet < fareFor(run) && settleOf(run).wallet >= fareFor(run);
const holdBtns = Array.from({ length: 5 }, (_, c) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.act = 'hold:' + c; $('#holds').append(b); return b; });
function drawPlay() {
  const rd = run && run.rd; if (!rd || phase() !== 'flip') return;
  const s = calc(run), ice = iceNow(rd), left = view ? view.left : rd.left, ok = canHold(rd) && left > 0; Board.ice = ice ? rd.ice : -1;
  Board.win = !busy && rd.done && rd.board ? new Set(findShapes(rd.board).flatMap(x => x.cells)) : null; Board.kick();
  holdBtns.forEach((b, c) => {
    const f = ice && rd.ice === c, on = holdSel === c, good = ok && !busy && rd.cols.includes(c); b.className = f ? 'ice' : good ? 'good' : ''; b.disabled = !ok; b.setAttribute('aria-pressed', on); // good: 세로로 이어져 붙잡을 만한 열
    b.setAttribute('aria-label', f ? `${c + 1}열은 얼어 있음` : `${c + 1}열 붙잡기${good ? ', 세로로 이어진 열' : ''}`); b.innerHTML = svg(f ? ICON.ice : ICON.clip) + `<span class="n">${c + 1}</span>`;
  });
  const more = stopStamps({ left }); // 도는 중에 버튼을 누르면 바로 결과를 보여 준다
  Lever.n.textContent = Math.max(0, left); Lever.el.classList.toggle('off', !busy && rd.left <= 0); Lever.el.classList.toggle('tip', !store.seen.pull && !busy); Lever.el.classList.toggle('still', calm()); Lever.el.classList.toggle('heavy', !busy && risky());
  $('#bFlip').innerHTML = `넘기기<small>${left > 0 ? `${left}번 남음` : '마지막'}</small>`; $('#bFlip').disabled = !busy && rd.left <= 0;
  const reach = canReach(); $('#bStop').classList.toggle('reach', reach); // 이자까지 더하면 지금 멈춰도 운임이 되는지
  $('#bStop').innerHTML = `그만 넘기기<small>${!rd.done ? '한 번 넘긴 뒤에' : reach ? `운임 달성${more ? `, ${svg(ICON.stamp, 'mini', '스탬프')}+${more}` : ''}` : more ? `스탬프 +${more}` : '보너스 없음'}</small>`; $('#bStop').disabled = !rd.done; delete $('#bStop').dataset.sure;
  const g = view ? view.gauge : rd.gauge, p = busy ? null : blackoutChance(run, holdSel), near = g >= s.limit - 1 && !rd.black && !shielded(rd, s);
  const btns = run.shelf.filter(x => ITEM[x.id].btn), on = view && view.on != null ? view.on : ready(run).length, call = $('#bCall'); call.hidden = !btns.length; $('#acts').classList.toggle('has', !!btns.length);
  if (btns.length) { call.disabled = busy || !on || rd.black; call.innerHTML = `${svg(ICON.button)}<small>호출 ${on}/${btns.length}</small>`; call.setAttribute('aria-label', `호출 버튼. 충전된 버튼 수하물 ${on}개`); }
  const long = s.limit > 8, holds = ice ? '붙잡기 얼어붙음' : `붙잡기 <b class="n">${rd.holds}번</b> 남음`; $('#gauge').className = 'gauge' + (near || p > 0.3 ? ' bad' : '') + (long ? ' long' : '');
  $('#gauge').innerHTML = !s.tw && !g ? `<p>터널은 ${darkFrom(run)}구간부터<br>${holds}</p>` : `${long ? `<div class="dbar" aria-hidden="true"><i style="width:${Math.min(100, g / s.limit * 100)}%"></i></div>` : `<div class="pips" aria-hidden="true">${Array.from({ length: s.limit }, (_, i) => `<i class="${i < g ? 'on' : ''}"></i>`).join('')}</div>`}<p><span class="dk">어둠 <b class="n">${Math.min(g, s.limit)}/${s.limit}</b>, </span>${p == null ? '정전 확률 <b>…</b>' : `정전 확률 <b class="n">${p > 0 && p < 0.01 ? '1% 미만' : pct(p)}</b>`}<br>${holds}</p>`;
  $('#vig').classList.toggle('on', near);
  if (rd.board && !busy) Board.el.setAttribute('aria-label', '표시판. ' + [0, 1, 2, 3].map(r => `${r + 1}줄 ` + rd.board.slice(r * 5, r * 5 + 5).map(symName).join(' ')).join(', '));
}
function drawRack() {
  if (!run) return; const s = now(), cart = phase() === 'cart';
  const knots = new Map(cart ? packsOf(run).flatMap((z, i) => z.of.map(id => [id, i % 3])) : []), // 합칠 수 있는 짝. 두 쌍이면 색으로 나눈다
     sets = Object.entries(TAGS).filter(([k]) => s.tags[k]), n = Math.max(run.slots + run.shelf.length - usedSlots(run), run.shelf.length), two = n > 8;
  const html = `<div class="rh"><p class="st">${svg(ICON.stamp, '', '스탬프')}스탬프 <b class="n">${run.stamps}</b></p>${sets.length ? `<button type="button" class="sets" data-act="sets" aria-label="세트 효과 보기">${sets.map(([k, t]) => { const lv = s.sets[k], goal = lv ? s.bigNeed : s.need; return `<span class="${lv === 2 ? 'on five' : lv ? 'on' : ''}" style="--c:var(--${k})">${svg(TAG_ART[k], 'tg')}<em>${t.n}</em>${s.tags[k]}${lv === 2 ? '' : `<i>/${goal}</i>`}</span>`; }).join('')}</button>` : ''}<div class="peek"><button type="button" data-act="peek:tSym">그림표</button><button type="button" data-act="peek:tShp">모양표</button></div></div>
  <div class="slots${two ? ' two' : n < 8 ? ' few' : ''}" style="--n:${n};--h:${Math.ceil(n / 2)}">${Array.from({ length: n }, (_, i) => { const it = run.shelf[i]; if (!it) return `<div class="slot empty"><span>빈 칸</span></div>`; const d = ITEM[it.id], va = VARS[it.va]; return `<button type="button" class="slot full${d.of ? ' pack' : ''}${va ? ' va va-' + it.va : ''}" data-i="${i}" data-id="${it.id}" data-act="slot:${i}" title="${d.n}" style="--c:var(--${d.t})" aria-label="${va ? va.n + ' 변종 ' : ''}${d.n} ★${it.lv}, ${d.d(powerOf(it), it)}${d.btn ? (it.ch ? ', 충전됨' : ', 충전 안 됨') : ''}${d.uses ? `, ${it.n}번 남음` : ''}${knots.has(it.id) ? ', 합칠 수 있음' : ''}"><span class="pic">${svg(ITEM_ART[it.id])}${knots.has(it.id) ? `<u class="tie t${knots.get(it.id)}">${svg(ICON.tie)}</u>` : ''}${d.btn ? `<u class="ch${it.ch ? ' on' : ''}">${svg(ICON.bolt)}</u>` : d.uses ? `<u class="left n">${it.n}</u>` : ''}</span><span class="lb">${svg(TAG_ART[d.t], 'tg')}<b>${d.s || d.n}</b>${it.lv > 1 ? `<em>★${it.lv}</em>` : ''}</span></button>`; }).join('')}</div>`;
  if (rack.shown !== html || rack.querySelector('.drag')) { rack.innerHTML = html; rack.shown = html; } rack.classList.toggle('cart', cart); if (rack.had !== run.stamps) { if (rack.had != null) stampPop = 1; rack.had = run.stamps; } app.classList.toggle('deep', two);
}

/* ----- 종이 화면들 ----- */
const main = 'data-main';
function odds(a, b, tun = true) { // 더 자주 나온다는 말이 실제로 몇 %인지
  const out = []; b.w.forEach((w, i) => { if (Math.abs(w - a.w[i]) > 1e-9) out.push(`${symName(i)} ${pct(a.w[i] / a.total)} → ${pct(w / b.total)}`); });
  if (tun && Math.abs(b.tw - a.tw) > 1e-9) out.push(`터널 ${r1(a.tw / a.total * 100)}% → ${r1(b.tw / b.total * 100)}%`);
  return out;
}
const nameOf = id => (ITEM[id] || COMP[id]).s || (ITEM[id] || COMP[id]).n, wa = (w, a = '과', b = '와') => w + josa(w, a, b), ro = w => w + ((w.charCodeAt(w.length - 1) - 0xAC00) % 28 % 8 ? '으로' : '로');
const tagName = d => d.t2 && d.t2 !== d.t ? `${wa(TAGS[d.t].n)} ${TAGS[d.t2].n}` : TAGS[d.t].n, kindOf = d => `${tagName(d)} (${RARITY[d.r]})`;
const via = id => owned(run, id) || !ITEM[id] ? id : (run.shelf.find(x => ITEM[x.id].of && ITEM[x.id].of.includes(id)) || { id }).id; // 합친 뒤에는 꾸러미가 재료 대신 일한다
function preLine(id, list) { // 고르기 전에 볼 것: 지금 가진 것 가운데 서로 힘을 키우는 짝, 그리고 달라지는 숫자
  const z = CONFIG.packs && ITEM[id] && !owned(run, id) ? run.shelf.map(x => recipeOf(x.id, id)).filter(Boolean) : [], parts = z.flatMap(x => x.of), w = matesOf(run, id).filter(x => !parts.includes(x)).map(nameOf), m = w.length > 2 ? [w[0], `${w[1]} 외 ${w.length - 2}개`] : w, all = [...z.map(x => `<b class="pk">${wa(nameOf(x.of.find(k => k !== id)))} 합치면 ${x.n}</b>`), ...(m.length ? [`<b>${m.join(', ')}${josa(m[m.length - 1], '과', '와')} 잘 맞음</b>`] : []), ...list.map(x => `<span class="${/세트/.test(x) ? 'st ' : ''}${x.length > 15 ? 'wr' : ''}">${x}</span>`)];
  return all.length ? `<p class="pre${z.length && m.length ? ' both' : ''}">${all.join(' ')}</p>` : '';
}
function compOdds(id) { const t = { ...run, sec: run.sec + (run.phase === 'guest' ? 0 : 1) }; return preLine(id, odds(calc(t, 'main'), calc({ ...t, comps: { ...run.comps, [id]: (run.comps[id] || 0) + 1 } }, 'main'))); }
function previewText(id) { // 사면 실제로 무엇이 달라지는지
  const a = calc(run), t = { ...run, shelf: run.shelf.map(x => ({ ...x })) }, o = t.shelf.find(x => x.id === id), va = varOf(run, id);
  if (o) { o.lv++; if (va && !o.va) o.va = va; } else t.shelf.push(make(id, va)); const b = calc(t), out = odds(a, b, false);
  if (o || usedSlots(run) < run.slots) for (const k in TAGS) if (b.sets[k] > a.sets[k]) out.push(`${TAGS[k].n} ${b.sets[k] === 2 ? '5개 세트' : '세트'} 완성: ${b.sets[k] === 2 ? TAGS[k].big : TAGS[k].set}`);
  return preLine(id, out);
}
function advice() { // 진 판에서 무엇을 바꾸면 좋을지 하나만 짚어 준다. 앞에 있을수록 크게 진 까닭이다
  const s = calc(run, 'main'), z = packsOf(run)[0], free = run.slots - usedSlots(run), syms = [...new Set(run.shelf.map(x => ITEM[x.id].sym).filter(x => x != null))], rings = Object.values(s.ring).reduce((a, x) => a + x, 0), shape = s.add.h + s.add.v + s.add.d + s.add.b + s.small + s.large, grown = SYMBOLS.some((x, i) => s.v[i] > x.v);
  if (run.sec > 8) return '여기까지 온 손님은 드뭅니다.';
  if (run.blackouts >= 2) return `정전만 ${run.blackouts}번이었습니다. 위험하면 그만 넘기세요.`;
  if (run.stamps >= 8) return `스탬프가 ${run.stamps}개 남았습니다. 아끼지 말고 쓰세요.`;
  if (z) return `${wa(nameOf(z.of[0]))} ${nameOf(z.of[1])}${josa(nameOf(z.of[1]), '을', '를')} 합칠 수 있었습니다.`;
  if (free >= 2 && run.sec >= 3) return `선반이 ${free}칸 비었습니다. 수하물을 더 실으세요.`;
  if (syms.length >= 3) return '그림은 하나만 골라 키워야 셉니다.';
  if (run.sec >= 3 && !shape && !rings) return '모양 배수도 함께 올리면 훨씬 셉니다.';
  if (run.sec >= 3 && !grown) return '그림값도 함께 올리면 훨씬 셉니다.';
  if (!run.held) return '세로로 이어진 열은 붙잡아 보세요.';
  if (run.shelf.length > 1 && !run.shelf.some(x => run.shelf.some(y => x !== y && isMate(x.id, y.id)))) return '서로 ‘잘 맞음’인 수하물을 모아 보세요.';
  return '다음 막차는 금방 옵니다.';
}
const fareTag = k => { const x = Math.round((CONFIG.difficulty[k] - 1) * 100); return x ? `운임 ${x > 0 ? '+' : ''}${x}%` : '기본 운임'; }; // 난이도마다 운임이 얼마나 다른지
const crowd = (c, n) => { // 같은 손님이 여럿이면 모두 합쳐 얼마인지
  if (n < 2 || c.once) return ''; const t = c.d.split(', 대신 선반')[0];
  const all = c.id === 'robot' ? `라운드의 마지막 넘기기 점수 ×${1 + 2 * n}` : c.id === 'singer' ? `라운드의 첫 넘기기에 난 모양이 ${2 * n}번 더 울린다` : c.id === 'fogman' ? `귤과 달걀이 ${r1(100 * 0.5 ** n)}%만 나온다` : /확률/.test(t) ? t.replace(/(\d+)%/, (_, x) => x * n + '%') : /[+-]\d/.test(t) ? t.replace(/([+-])(\d+(?:\.\d+)?)/g, (_, s, x) => s + r2(x * n)) : ''; return all ? `<em>모두 합쳐: ${all}</em>` : '';
};
const haveStamps = () => `<p class="have">${svg(ICON.stamp, '', '가진 스탬프')}<b class="n">${run.stamps}</b></p>`;
const callFoot = () => `<footer><button class="btn alt" type="button" data-act="call" ${run.stamps < callCost(run) ? 'disabled' : ''}>다른 손님 부르기<small>스탬프 ${callCost(run)}</small></button>${run.phase === 'guest' ? '' : `<button class="btn alt" type="button" data-act="comp:">혼자 앉기<small>스탬프 +${CONFIG.stampAlone}</small></button>`}</footer>`;
const bold = t => glue(t.replace(/(\d×\d)|[+\-×]\d+(?:\.\d+)?(?:%p?)?|\d+(?:\.\d+)?%p?/g, (m, sq) => sq ? m : `<b class="nu">${m}</b>`)); // 훑어볼 때 숫자가 먼저 보이게. 2×2는 그대로 둔다
const riderList = () => `<div class="picks" tabindex="-1" data-focus>${run.offer.map(id => { const c = COMP[id]; return `<button class="rider${c.evil ? ' evil' : ''}" type="button" data-pick data-act="comp:${id}">${svg(COMP_ART[id])}<span><h3>${c.n}${c.risk ? '<small>위험</small>' : ''}${run.comps[id] && !c.once ? '<small class="again">또 만남</small>' : ''}</h3><p>${bold(c.d)}</p>${compOdds(id)}<q>“${c.q}”</q></span></button>`; }).join('')}</div>`;
const BUFF = { luck: v => `행운 +${v}`, flips: v => `넘기기 +${v}`, holds: v => `붙잡기 +${v}`, first: v => v > 1 ? `첫 넘기기 ×${v}` : '', bonus: v => `전체 배수 +${v}`, limit: v => `정전 한도 +${v}`, gold: v => `금빛 칸 ${Math.round(v * 100)}%` };
const buffText = () => Object.entries(run.buff || {}).map(([k, v]) => v && BUFF[k] ? BUFF[k](k === 'gold' ? v : r1(v)) : '').filter(Boolean).join(', ');
const descOf = x => ITEM[x.id].d(powerOf(x), x), vaTag = va => VARS[va] ? `<b class="vt va-${va}">${VARS[va].n}</b> ` : '';
const SHEETS = {
  title() {
    const s = store.run;
    return `<p class="intro${s ? ' warn' : ''}">${s ? `새로 타면 ${s.sec}구간까지 온 판은 지워집니다.` : '표 없이 탄 야간열차. 표시판을 넘겨 토큰을 모으고, 역마다 오르는 운임을 내며 종점까지 가 보세요.'}</p>
    ${s ? `<button class="btn go" type="button" data-act="resume">이어 타기<small>${s.sec}구간, ${s.day ? `${s.day === dayKey() ? '오늘' : dayText(s.day)}의 표` : `행선지 ${esc(s.dest)}`}</small></button>` : ''}<div class="ask" id="ask"><div class="form">${svg(CONDUCTOR)}<div><label class="q" for="inDest">어디까지 가십니까?</label><p class="to"><input type="text" id="inDest" maxlength="8" autocomplete="off" enterkeyhint="go" placeholder="집" value="${esc(store.dest)}"><b aria-hidden="true">행</b></p></div></div>
    <div class="span go2"><fieldset class="seg"><legend class="hide">난이도</legend>${[['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']].map(([k, n]) => [k, n, fareTag(k)]).map(([k, n, d]) => `<label><input type="radio" name="diff" id="diff-${k}" value="${k}" ${store.diff === k ? 'checked' : ''}><span>${n}<small>${d}</small></span></label>`).join('')}</fieldset>
    <button class="btn ${s ? 'alt' : 'go'}" type="button" data-act="board" ${main}>${s ? '새로 타기' : '열차 타기'}</button></div></div>
    <div class="row four"><button class="btn alt" type="button" data-act="passes">승차권<small id="passNow">${PASS[store.pass].n}</small></button><button class="btn alt" type="button" data-act="today">오늘의 표<small>${dayNote(store.log.day[dayKey()])}</small></button><button class="btn alt" type="button" data-act="howto">게임 방법</button><button class="btn alt" type="button" data-act="journal">운행 일지</button></div>`;
  },
  guest() {
    return `<header><div><h2>누구와 함께 떠날까요?</h2><p class="lead">단체표로 타셨습니다. 이번 판 내내 함께 갈 손님을 한 명 고르세요.</p></div></header>${riderList()}${callFoot()}`;
  },
  cart() {
    const row = id => {
      if (!id) return `<div class="tag sold"><span class="pic">${svg(ICON.cart)}</span><p>선반에 올렸습니다.</p></div>`;
      const d = ITEM[id], o = owned(run, id), lv = o ? o.lv + 1 : 1, no = buyBlock(run, id), pre = previewText(id), kept = run.keep === id, va = varOf(run, id), v = VARS[va], p = priceOf(run, id), now2 = powerOf({ id, lv, va: (o && o.va) || va });
      const full = no === 'full' || (no === 'stamps' && !o && usedSlots(run) >= run.slots && va !== 'feather'), can = full && run.shelf.some((_, i) => canSwap(run, i, id)), tie = full && canJoin(run, id), price = `<small>${svg(ICON.stamp, 'mini')}${p < d.p ? `<s>${d.p}</s>` : ''}${p}</small>`;
      return `<article class="tag r-${d.r}${kept ? ' kept' : ''}${v ? ' va va-' + va : ''}"><button type="button" class="pic" data-act="keep:${id}" aria-pressed="${kept}" aria-label="${d.n} 맡기기">${svg(ITEM_ART[id])}<span>${kept ? '맡김' : '맡기기'}</span></button><div><h3>${o ? d.s || d.n : d.n}${o ? ` <span class="star">★${o.lv}→★${lv}</span>` : ''} <small style="--c:var(--${d.t})">${svg(TAG_ART[d.t], 'tg')}<span class="tn">${TAGS[d.t].n}</span><i> (${RARITY[d.r]})</i></small></h3><p>${bold(d.d(now2, o))}</p>${v ? `<p class="vn">${vaTag(va)}${o && o.va ? '이미 다른 변종이 붙어 있음' : v.s || v.d}</p>` : ''}${pre}</div>
      ${tie ? `<button class="btn" type="button" data-pick data-act="trade:${id}" aria-label="${d.n} 사서 합치기, 스탬프 ${p}와 ${fmt(packCost(run))}토큰">합치기${price}</button>` : full ? `<button class="btn" type="button" data-pick data-act="trade:${id}" ${can ? '' : 'disabled'} aria-label="${d.n} 바꿔 올리기, 스탬프 ${p}">바꾸기${price}</button>` : `<button class="btn${o ? ' up' : ''}" type="button" data-pick data-act="buy:${id}" ${no ? 'disabled' : ''} aria-label="${d.n} ${o ? '별 올리기' : '사기'}, 스탬프 ${p}">${o ? '★ 올리기' : '사기'}${price}</button>`}</article>`;
    };
    const q = SNACK[run.snack], cost = rollCost(run);
    return `<header><div><h2>간식 카트가 왔습니다</h2><p class="lead">${run.shelf.length ? '선반의 수하물을 눌러 팔거나 옮기세요.' : '첫 수하물을 하나 골라 보세요.'}</p></div>${haveStamps()}</header>
    <div class="picks">${run.offer.map(row).join('')}${q ? `<article class="tag snack"><span class="pic">${svg(SNACK_ART[q.id])}</span><div><h3>${q.n} <small>바로 먹는 간식</small></h3><p>${bold(q.d)}</p></div><button class="btn" type="button" data-pick data-act="eat" ${snackBlock(run) ? 'disabled' : ''} aria-label="${q.n} 먹기, 스탬프 ${snackPrice(run)}">먹기<small>${svg(ICON.stamp, 'mini')}${snackPrice(run)}</small></button></article>` : buffText() ? `<div class="tag snack eaten"><span class="pic">${svg(ICON.cart)}</span><p>이번 라운드에 붙은 간식 효과: ${buffText()}</p></div>` : ''}</div>
    <footer><button class="btn alt" type="button" data-act="reroll" ${run.stamps < cost ? 'disabled' : ''}>다시 부르기<small>스탬프 ${cost}</small></button><button class="btn go" type="button" data-act="go" ${main}>${run.round + 1}라운드 시작</button></footer>`;
  },
  settle() {
    const o = run.last, fare = fareFor(run), left = roundsLeft(run), ok = run.wallet >= fare, hammer = hammerOf(run);
    const st = [o.base ? `라운드 ${o.base}` : '', o.left ? `그만 넘기기 ${o.left}` : '', o.sticker ? `여행사 스티커 ${o.sticker}` : ''].filter(Boolean).join(', ');
    const li = (t, v, c = '') => `<div class="${c}"><dt>${t}</dt><dd>${v}</dd></div>`;
    return `<div class="slip"><h2>${o.black ? '정전으로 라운드가 끝났습니다' : `${run.round}라운드 정산`}</h2><dl>${o.lost ? li('어둠 속에서 놓친 토큰', '-' + fmt(o.lost), 'bad') : ''}${li('손에 들고 온 토큰', '+' + fmt(o.hand))}${o.encore ? li(`막차 시간표 (마지막 점수 ${o.encoreN}번 더)`, '+' + fmt(o.encore), 'good') : ''}${o.rate ? li(o.capped ? `이자 (운임의 ${pct(CONFIG.loopInterestCap)}까지)` : `이자 ${pct(o.rate)}`, '+' + fmt(o.interest)) : li('이자', '없음')}${li('지갑', fmt(run.wallet), 'tot')}${li('이번 운임', fmt(fare), ok ? 'good' : 'bad')}${li(`스탬프 (${st})`, '+' + (o.base + o.left + o.sticker))}${o.umb ? li('비닐우산: 우산 그림값', '+' + r2(o.umb), 'good') : ''}${o.gone ? li(o.gone.map(nameOf).join(', '), '다 녹음', 'bad') : ''}${o.charged ? li('손 발전기', o.charged.length + '개 충전', 'good') : ''}</dl></div>
    <p class="lead">${ok ? (left ? `운임이 모였습니다. 지금 출발하면 스탬프 ${left * CONFIG.stampPerSkippedRound}개를 더 받고 ${fmt(run.wallet - fare)}토큰이 남습니다.` : `운임을 내면 ${fmt(run.wallet - fare)}토큰이 남습니다.`) + (run.sec % 8 === 0 ? '' : ` 다음 운임은 ${fmt(fareAt(run, run.sec + 1))}입니다.`) : left ? `운임까지 ${fmt(fare - run.wallet)}토큰 남았습니다. 라운드가 ${left}번 더 있습니다.` : `운임이 ${fmt(fare - run.wallet)}토큰 모자랍니다.${hammer ? ` ${ro(nameOf(hammer.id))} 한 번 통과할 수 있습니다.` : ''}`}</p>
    <footer>${left ? `${ok ? `<button class="btn alt" type="button" data-act="pay">일찍 출발<small>스탬프 +${left * CONFIG.stampPerSkippedRound}</small></button>` : ''}<button class="btn go" type="button" data-act="next" ${main}>다음 라운드</button>` : `<button class="btn go" type="button" data-act="pay" ${main}>${ok ? `운임 ${fmt(fare)} 내기` : hammer ? `${ro(nameOf(hammer.id))} 통과하기` : '여기서 내리기'}</button>`}</footer>`;
  },
  arrive() {
    const o = run.last || {}, got = (o.station || 0) + (o.skip || 0) + (o.route || 0) + (o.walnut || 0) + (o.coupon || 0), evil = run.offer.some(id => COMP[id] && COMP[id].evil);
    return `<header><div><h2>${esc(withYeok(stationName(run.sec)))}에 도착했습니다</h2><p class="lead">${o.hammer ? '비상 망치를 깨고 통과했습니다. ' : ''}${got ? `스탬프를 ${got}개 받았습니다. ` : ''}${evil ? (run.evil ? '정전을 겪고 온 역에는 위험한 손님만 기다리고 있습니다.' : '이 역에는 위험한 손님만 기다리고 있습니다.') : '함께 갈 손님을 고르세요.'}</p></div></header>
    ${riderList()}${callFoot()}`;
  },
  route() {
    const at = placeOf(run.sec);
    return `<header><div><h2>${at ? `${run.sec}구간, ${placeName(run.sec)}` : `${run.sec}구간은 어느 쪽으로 갈까요?`}</h2><p class="lead">${run.sec === darkFrom(run) ? '이 구간부터 터널이 나옵니다. ' : ''}${at ? `<b class="zr"><span class="full">${zoneRule(run.sec)}.</span><span class="brief">${zoneShort(run.sec)}.</span></b> 어느 쪽으로 갈까요?` : '노선마다 운임과 라운드 수, 규칙이 다릅니다.'}</p></div></header>
    <div class="picks" tabindex="-1" data-focus>${run.offer.map(id => { const r = ROUTE[id]; return `<button class="ticket" type="button" data-pick data-act="route:${id}"><canvas data-land="${id}" aria-hidden="true"></canvas><div><h3>${routeName(r, run.sec)}</h3><p>${bold(r.d)}</p>${preLine(id, odds(calc(run, 'main'), calc(run, id)))}<p class="n"><span>운임 <b>${fmt(fareFor(run, id))}</b></span><span>라운드 <b>${roundsFor(run, id)}</b>번</span></p></div></button>`; }).join('')}</div>`;
  },
  recap() {
    const past = run.phase === 'end' ? run.sec : run.sec - 1, was = run.prev || {}, li = (t, v, rec) => `<div><dt>${t}</dt><dd>${rec ? '<em class="new">신기록</em>' : ''}${v}</dd></div>`;
    const got = (run.got || []).map(id => PASS[id]).filter(Boolean), next = PASSES.find(p => p.how && !store.log.pass[p.id]), t = passOf(run);
    return `${got.map(p => `<p class="goal got">${svg(PASS_ART[p.id])}<span><b>${p.n}</b>${josa(p.n, '을', '를')} 주웠습니다. ${p.d}</span></p>`).join('')}<div class="slip"><dl>${li('지나온 역' + (t.id === 'none' ? '' : ` (${t.n})`), past + '개' + (past > 8 ? `, ${placeName(past)}` : ''), was.far > 0 && past > was.far)}${li('최고 한 방' + (run.bestText ? ` <small>(${esc(run.bestText).replace(' 묶음', '')})</small>` : ''), fmt(run.best), was.hit > 0 && run.best > was.hit)}${li('넘긴 횟수, 함께 탄 손님', `${run.flips}번, ${Object.values(run.comps).reduce((a, b) => a + b, 0)}명`)}${run.day ? li('오늘의 표', dayText(run.day)) : li('씨앗값', `<span style="font-size:16px">${esc(run.seed)}</span>`)}</dl>
    ${run.shelf.length ? `<div class="riders last" role="group" aria-label="마지막 선반" style="--n:${run.shelf.length}">${run.shelf.map(x => `<span title="${ITEM[x.id].n} ★${x.lv}">${svg(ITEM_ART[x.id], '', `${ITEM[x.id].n} ★${x.lv}`)}</span>`).join('')}</div>` : ''}</div>
    ${run.day ? `<div class="goal day"><span>${dayLine(store.log.day[run.day])}</span><button class="btn alt" type="button" data-act="copyDay:${run.day}">${canShare() ? '결과 보내기' : '결과 복사'}</button></div>` : next ? `<p class="goal">${svg(ICON.find)}<span>다음 승차권: ${next.how}</span></p>` : ''}`;
  },
  over() {
    return `<header><div><h2>이름 없는 ${run.sec > 8 ? '별' : '역'}에 내렸습니다</h2><p class="lead">운임이 ${fmt(run.last.short)}토큰 모자랐습니다. ${advice()}</p></div></header>${SHEETS.recap()}<footer><button class="btn alt" type="button" data-act="home">처음 화면</button><button class="btn go" type="button" data-act="again" ${main}>다시 타기</button></footer>`;
  },
  end() {
    const d = esc(stationName(run.sec)), e = ENDS(run.sec);
    return `<header><div><h2>이번 역은 ${d}, ${withYeok(d)}입니다</h2><p class="lead">${e.lead}</p></div></header>${SHEETS.recap()}<footer><button class="btn alt" type="button" data-act="home">내리기</button><button class="btn go" type="button" data-act="loop" ${main}>${e.go}<small>운임이 역마다 ${e.rate}배</small></button></footer>`;
  }
};
// 여덟 역마다 한 번씩 내릴 수 있다: 종점, 우주 끝, 거꾸로 된 종점, 다음 우주의 끝
function ENDS(sec) {
  const k = sec / 8, uni = Math.ceil((k - 1) / 2), C = CONFIG, rate = k > 1 ? C.mirrorGrowth : C.spaceGrowth;
  if (k === 1) return { rate, come: '다 왔습니다. 밖은 벌써 아침입니다.', bye: '비가 그쳤습니다. 우산은 두고 내리지 마세요.', lead: '종점입니다. 맞은편 승강장에는 우주선이 서 있습니다. 배가 아니라 노선입니다. 우주 끝까지 갑니다.', go: '우주선 타기', say: `우주선으로 모시겠습니다. 이제 운임은 역마다 ${rate}배가 되고, 이자는 운임의 ${pct(C.loopInterestCap)}까지만 드립니다.` };
  if (k % 2 === 0) return { rate, come: uni > 1 ? `${uni}번째 우주의 끝입니다. 이쯤 되면 제가 표를 사 드려야 할 것 같습니다.` : '우주 끝입니다. 여기까지 태워 드린 손님은 처음입니다.', bye: '더 가실 분은 안 계시지요. 계시는군요.', lead: `${uni > 1 ? `${uni}번째 우주의 끝입니다.` : '우주 끝입니다. 더 갈 곳이 없습니다.'} 선로는 검은 구멍을 한 바퀴 돌아 거울 속으로 이어집니다.`, go: '거울 속으로 가기', say: `꽉 잡으세요. 거울 속에서는 운임이 역마다 ${rate}배가 됩니다.` };
  return { rate, come: '이상합니다. 저희가 떠난 곳으로 돌아왔습니다.', bye: '여기서 내리시면 오른손이 왼손이 됩니다. 잘 생각하세요.', lead: '떠난 곳과 똑같이 생겼는데 모든 것이 거꾸로입니다. 거울 우주의 종점입니다.', go: '다음 우주로 가기', say: `${uni + 1}번째 우주로 갑니다. 이번에도 표는 없으시군요.` };
}
// 연달아 누르다가 상점이나 손님을 건너뛰지 않게, 새 화면의 버튼은 잠깐 흐렸다가 켜진다
let stampPop = 0, sheetAt = -1e9, sheetPh = '', freshT = 0; const GUARD = { settle: 500, cart: 400 }, guardMs = () => GUARD[phase()] || 300, tooSoon = () => performance.now() - sheetAt < guardMs();
function drawSheet() {
  const ph = phase(); sheet.classList.toggle('enter', ph !== sheetPh && ph !== 'title' && !calm()); if (ph !== sheetPh) { sheetPh = ph; sheetAt = ph === 'title' ? -1e9 : performance.now(); sheet.classList.toggle('fresh', ph !== 'title' && ph !== 'flip'); clearTimeout(freshT); freshT = setTimeout(() => sheet.classList.remove('fresh'), guardMs()); } if (ph === 'flip') { sheet.innerHTML = ''; return; }
  if (ph === 'cart' || ph === 'arrive' || ph === 'guest') for (const id of ph === 'cart' ? [...run.offer, run.snack] : run.offer) if (id) store.log.met[id] = 1;
  sheet.innerHTML = SHEETS[ph]();
  for (const c of sheet.querySelectorAll('canvas[data-land]')) { const w = c.clientWidth || 150, h = c.clientHeight || 112, d = Math.min(2, devicePixelRatio || 1); c.width = w * d; c.height = h * d; const g = c.getContext('2d'), p = placeOf(run.sec); g.scale(d, d); if (p && p.back) { g.translate(w, 0); g.scale(-1, 1); } c.style.filter = dyeOf(p); if (p && p.zone) paintSpace(g, w, h, p.zone.id, c.dataset.land, 700, 0.62, 3000); else paintLand(g, w, h, c.dataset.land, 700); }
}
const lying = matchMedia('(max-height:540px) and (min-width:560px)'); // 1-head.html의 같은 조건과 짝
function fit() { // 남는 높이에 맞춰 표시판 크기를 정한다
  if (app.dataset.mode === 'ride') return Scene.size();
  app.classList.remove('tight', 'tighter', 'tightest', 'dense', 'quote', 'line'); $('.win').style.height = '';
  const under = app.dataset.mode === 'under', flat = lying.matches, side = flat || (under && innerWidth >= 980), W = $('#center').clientWidth - 20 - (under ? 0 : Lever.el.offsetWidth + 8), gap = 5, narrow = innerWidth < 680 && !flat, win = $('.win');
  win.classList.toggle('low', win.clientHeight < 90 && innerWidth >= 560); win.style.setProperty('--sx', $('#dest').offsetWidth + 'px');
  const others = [...app.children].filter(e => !e.classList.contains('cabin') && !(flat && e === rack) && e.offsetHeight > 2).reduce((a, e) => a + e.offsetHeight + 9, 16);
  app.classList.toggle('dense', !narrow && !flat && !under && others + Math.max($('#tSym').scrollHeight, $('#tShp').scrollHeight) > innerHeight); // 옆 표가 길어 넘치면 표만 촘촘하게
  const around = flat ? (under ? 34 : $('#rig').offsetHeight - Board.el.offsetHeight) : side ? 50 : under ? 50 + sheet.offsetHeight : $('#play').offsetHeight - Board.el.offsetHeight;
  const cw = Math.floor((Math.min(W, under ? (flat ? innerWidth * 0.46 - 20 : 460) : 640) - gap * 4) / 5), ch = clamp(Math.floor((innerHeight - others - around - gap * 3) / 4), flat || (under && innerHeight < 801) ? 36 : 40, Math.floor(cw * (innerWidth >= 680 && innerWidth < 980 && innerHeight >= 780 ? 1.12 : 0.96)));
  const w = Math.min(cw, Math.floor(ch * (narrow && !under ? 1.500 : 1.300))), rig = w * 5 + gap * 4 + 20 + (under ? 0 : Lever.el.offsetWidth + 8); Board.size(w, ch, gap); $('#rig').classList.toggle('lefty', !!store.set.lefty || !!(run && placeOf(run.sec)?.back)); /* 거울 우주에서는 레버도 반대쪽에 있다 */ Lever.size();
  if (app.dataset.mode === 'play') { app.style.setProperty('--rig', rig + 'px'); app.style.setProperty('--play', flat ? 'none' : Math.max(rig, narrow || $('#bCall').hidden ? 420 : 560) + 'px'); } else { app.style.removeProperty('--rig'); app.style.removeProperty('--play'); }
  if (!flat && (app.dataset.mode === 'over' || /over|end|title/.test(app.dataset.phase))) for (const c of narrow ? ['tight', 'tighter', 'tightest'] : ['tight']) if (document.documentElement.scrollHeight > innerHeight + 1) app.classList.add(c); // 한 화면을 넘칠 때만 촘촘하게
  const over = () => document.documentElement.scrollHeight > innerHeight + 1; if (app.classList.contains('tighter')) { app.classList.add('line'); if (over()) app.classList.remove('line'); } // 촘촘하게 하고도 자리가 남으면 노선도를 살린다
  if (under && !flat && (side || app.dataset.phase === 'title')) { const room = innerHeight - app.scrollHeight + ($('.cabin').offsetHeight - $('#center').offsetHeight - 16); if (room > 6) win.style.height = win.offsetHeight + Math.min(room, side ? 420 : innerWidth < 680 ? 130 : 90) + 'px'; } // 첫 화면에서 남는 높이는 창밖 풍경에 준다
  if (app.classList.contains('tight') && sheet.querySelector('.rider q')) { app.classList.add('quote'); if (document.documentElement.scrollHeight > innerHeight + 1) app.classList.remove('quote'); } // 촘촘하게 하고도 자리가 남으면 손님의 한마디는 살린다
  Scene.size();
}
function refresh(focus) {
  const ph = phase(); app.dataset.phase = ph; app.dataset.mode = MODE[ph] || 'over'; if (ph !== 'flip') { Board.ice = -1; Board.win = null; $('#vig').classList.remove('on'); }
  drawTrip(); drawFare(); drawTables(); drawRack(); drawSheet(); drawPlay(); fit(); Board.kick(); if (stampPop) { stampPop = 0; if (!calm()) for (const e of document.querySelectorAll('.have b,.rack .st b')) e.classList.add('pop'); } // 스탬프가 늘거나 줄면 숫자가 톡 튄다
  if (focus) { const m = ph === 'flip' ? $('#bFlip') : sheet.querySelector('[data-main],[data-focus]'); if (m) m.focus({ preventScroll: true }); if (scrollY > 0 && ph !== 'title') scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); }
}

/* ----- 넘기기 한 번의 연출 ----- */
function meter(v, label) { const e = $('#mVal'); e.textContent = typeof v === 'number' ? fmt(v) : v; if (label) $('#mLabel').textContent = label; e.classList.remove('pop'); if (v && !calm()) { void e.offsetWidth; e.classList.add('pop'); } }
function blink(cls) { const d = $('#dark'); d.className = 'dark'; if (calm()) return; void d.offsetWidth; d.className = 'dark ' + cls; }
function ping(id) { // 선반의 수하물이나 함께 탄 손님이 힘을 낸 순간
  id = via(id);
  if (!calm()) for (const el of document.querySelectorAll(`[data-id="${id}"]`)) { el.classList.remove('ping'); void el.offsetWidth; el.classList.add('ping'); }
}
const spot = e => e ? [e, e.getBoundingClientRect()] : null, slotOf = id => rack.querySelector(`.slot[data-id="${id}"] .pic>svg`), cardOf = id => sheet.querySelector(`[data-act="keep:${id}"] svg`);
function fly(id, ...from) { // 산 수하물은 카드에서 선반으로 날아가 앉고, 합친 둘은 한자리로 모인다. from: 떠나온 [그림, 자리]
  const pic = slotOf(id), land = () => { if (run) pingAt(run.shelf.findIndex(x => x.id === id)); }; from = from.filter(Boolean); if (!pic || !from.length || calm() || !pic.animate) return land();
  const b = pic.getBoundingClientRect(); let left = from.length; pic.style.opacity = 0;
  for (const [e, a] of from) { const c = e.cloneNode(true), x = a.left - b.left, y = a.top - b.top, s = a.width / b.width; c.setAttribute('class', 'fly'); c.style.cssText = `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`; document.body.append(c);
    c.animate([{ transform: `translate(${x}px,${y}px) scale(${s})` }, { transform: `translate(${x * 0.5}px,${y * 0.42 - 26}px) scale(${Math.max(1.2, s * 1.1)})`, offset: 0.45 }, { transform: 'none' }], { duration: 400 / Math.min(2, pace()), easing: 'cubic-bezier(.35,.1,.35,1)' }).onfinish = () => { c.remove(); if (!--left) { pic.style.opacity = ''; land(); } }; }
}
const ringName = id => id === 'echo' ? '메아리 칸' : nameOf(via(id)), names = list => [...new Set(list)].map(nameOf).join(', ');
// 표시판 위의 풀이 칸. 긴 글부터 넣어 보고 칸을 넘치면 더 짧은 글로 바꾼다
function log(...list) { const el = $('#log'), box = el.parentElement; for (const t of list) { el.innerHTML = t; if (el.offsetHeight <= box.clientHeight && el.scrollWidth <= el.clientWidth + 1) break; } }
function writeLog(ev) {
  if (ev.black) return log(...(ev.lost ? [`<b>정전.</b> 손에 든 ${fmt(ev.lost)}토큰을 놓쳤습니다.`, `<b>정전.</b> ${fmt(ev.lost)}토큰을 잃었습니다.`] : ['<b>정전.</b> 손에 든 것이 없어 잃은 것도 없습니다.', '<b>정전.</b> 잃은 토큰은 없습니다.']));
  if (!ev.shapes.length) return log(...(ev.tip ? [`<b>꽝.</b> 빈 병 값으로 ${fmt(ev.tip)}토큰을 받았습니다.`, `<b>꽝.</b> 빈 병 값 ${fmt(ev.tip)}토큰`] : [`<b>꽝.</b> ${run.miss > 1 ? `${run.miss}번 이어졌습니다.` : '이어진 그림이 없습니다.'}`]));
  const all = ev.shapes.slice().sort((a, b) => b.pts - a.pts), end = ev.steps.length ? ' = ' + fmt(ev.pay) : '', sum = mid => ev.steps.length || ev.rings > 1 ? `<b>합 ${r1(ev.sum)}${mid}${end}</b>` : '';
  const top = (n, full) => all.slice(0, n).map(x => `${symName(x.sym)} ${shapeName(x)} ${full ? `${r1(x.val)}×${r1(x.mult)}${x.by > 1 ? '×' + r1(x.by) : ''}${x.why.length ? ` (${1 + x.why.length}번 울림)` : ''}=` : ''}${r1(x.pts)}`).join(', ') + (all.length > n ? ` 외 ${all.length - n}개` : '');
  const each = sum(ev.steps.map(x => ' × ' + r2(x[1])).join('')), once = sum(ev.steps.length ? ' × ' + r2(ev.steps.reduce((a, x) => a * x[1], 1)) : ''), two = (a, b) => a + (b && '<br>' + b); // each: 곱한 것을 하나씩, once: 모두 곱한 값 하나로
  log(two(top(2, true), each), two(top(1, true), each), two(top(1, true), once), two(top(1), each), two(top(1), once), once || top(1));
}
// 점수가 난 뒤에 일어난 일을 [수하물, 알리는 말]로 모은다
function notesOf(ev) {
  const has = id => ev.pops.includes(id), out = [];
  if (ev.stamps) out.push(['punch', `도장 칸에서 스탬프 ${ev.stamps}개를 받았습니다.`]);
  if (ev.safe) out.push(['safe', `${ro(nameOf(via('safe')))} 이자 ${fmt(ev.safe)}토큰을 받았습니다.`]);
  if (has('popper')) out.push(['popper', `${nameOf(via('popper'))}${josa(nameOf(via('popper')), '이', '가')} 터져 그림값이 올랐습니다.`]);
  if (has('ink')) out.push(['ink', '잉크가 번져 모양 배수가 올랐습니다.']);
  if (has('badge')) out.push(['badge', '별 배지가 빛나 전체 배수가 올랐습니다.']);
  if (ev.sparks) out.push([ev.sparks[0], `전지 칸이 ${names(ev.sparks)}${josa(names(ev.sparks), '을', '를')} 충전했습니다.`]);
  if (ev.wick) out.push(['wick', '심지가 타올라 어둠이 걷혔습니다.']);
  if (ev.key) out.push(['key', '태엽이 감겨 한 번 더 넘길 수 있습니다.']);
  if (ev.twin) out.push(['twins', `${nameOf(via('twins'))} 덕분에 한 번 더 넘길 수 있습니다.`]);
  if (ev.gone.length) out.push([null, `${names(ev.gone)}${josa(names(ev.gone), '을', '를')} 다 썼습니다.`]);
  return out;
}
const EARLY = ['coin', 'chili', 'peas', 'beanbag']; // 표시판이 돌기 전에 확률로 터지는 것
async function flipOnce() {
  const rd = run.rd, fare = fareFor(run), hand0 = rd.hand, dark0 = rd.gauge, left0 = rd.left, on0 = ready(run).length, ev = flip(run, holdSel); if (!ev) return;
  const early = ev.pops.filter(id => EARLY.includes(id));
  save(); holdSel = -1; view = { hand: hand0, gauge: dark0, on: on0, left: left0 - 1 + early.filter(id => id !== 'chili').length }; Board.mark = null; $('#log').textContent = ''; Board.held = ev.held; Board.ice = ev.iced ? ev.held : -1;
  meter(0, early.length ? names(early) + ' 터짐' : ev.pity ? '기적이 다가온다' : '이번 넘기기'); if (early.length) { early.forEach(ping); Snd.ring(2); } drawPlay(); Board.ice = ev.iced ? ev.held : -1;
  const power = Lever.power; Lever.power = 0; await Board.flipTo(ev.board, { held: ev.held, late: nearBig(ev.board), mods: ev.mods, power });
  Board.held = Board.ice = -1;
  if (ev.tunnels) {
    Snd.tunnel(ev.tunnels); Scene.tun = performance.now(); blink('blink'); view.gauge = dark0 + ev.tunnels; drawPlay();
    Board.mark = { cells: ev.board.map((x, i) => x === TUNNEL ? i : -1).filter(i => i >= 0), red: true }; Board.kick(); await wait(ev.black ? 620 : 380); Board.mark = null; Board.kick();
  }
  if (ev.black) { // 정전: 소리가 끊기고 1초 동안 캄캄하다
    Snd.cut(); $('#dark').className = 'dark on'; writeLog(ev); view.hand = rd.hand; drawFare(); await wait(1000); blink('back'); await wait(450); $('#dark').className = 'dark'; say('black'); hint('tunnel');
    return closeRound();
  }
  if (ev.saved) { const lamp = ev.pops.includes('lantern'); ping(lamp ? 'lantern' : 'candle'); Snd.ring(0); view.gauge = 0; drawPlay(); say(lamp ? '불이 꺼지려는 순간 등잔이 다시 타올랐습니다.' : '불이 꺼지려는 순간 양초가 대신 탔습니다.'); await wait(420); }
  if (!ev.shapes.length) { meter(ev.tip || '꽝', ev.tip ? '꽝, 빈 병 값' : '이번 넘기기'); Snd.miss(); if (ev.tip) { ping('bottle'); view.hand = hand0 + ev.tip; drawFare(); } writeLog(ev); await wait(260); if (run.miss >= CONFIG.pityFrom) hint('pity'); }
  else {
    const beats = ev.shapes.flatMap(x => [null, ...x.why].map(why => [x, why])), many = beats.length > 16 ? Math.ceil(beats.length / 16) : 1; let acc = 0; // 모양 하나가 여러 번 울리면 그만큼 되풀이한다
    for (let i = 0; i < beats.length; i++) {
      const [x, why] = beats[i]; acc += x.one; if (i % many && i < beats.length - 1) continue; const k = Math.floor(i / many);
      Board.mark = { cells: x.cells, text: '+' + r1(x.one), again: !!why }; Board.burst(x.cells, clamp(Math.round(x.one / 3), 2, 9)); Board.kick(); meter(acc, why ? `${ringName(why)}: 한 번 더` : '이번 넘기기');
      if (why) { ping(why); Snd.ring(k); } else Snd.chime(k); await wait(k < 5 ? 250 : Math.max(60, 250 * Math.pow(0.8, k - 4)));
    }
    Board.mark = null; Board.kick();
    for (let i = 0; i < ev.steps.length; i++) { const [t0, n, id] = ev.steps[i], t = id && via(id) !== id && ITEM[id] && t0 === nameOf(id) ? nameOf(via(id)) : t0; acc *= n; meter(acc, `${t} ×${r2(n)}`); if (id) ping(id); Snd.mult(i); await wait(290); }
    meter(ev.pay, '이번 넘기기'); if (ev.pay) Snd.sum(); writeLog(ev); view.hand = rd.hand; drawFare();
    if (ev.pay >= fare * 0.5) { Snd.whistle(); Scene.boost = performance.now() + 2600; loud = true; if (!calm()) { const w = $('#glow'); w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); } if (store.set.shake && !calm()) { const r = $('#rig'); r.classList.remove('shake'); void r.offsetWidth; r.classList.add('shake'); } await wait(420); }
  }
  const notes = notesOf(ev); if (notes.length) { if (ev.wick) view.gauge = 0; for (const [id] of notes) if (id) ping(id); say(notes.slice(0, 2).map(x => x[1]).join(' ')); if (notes.some(x => x[0])) Snd.ring(4); drawRack(); await wait(240); }
  view = null; if (notes.length) loud = false;
  if (rd.left <= 0) { drawPlay(); if (loud) say('big'); await wait(750); return closeRound(); }
  if (ev.tunnels && hint('tunnel')) return; if (rd.done === 1 && hint('stop')) return; if (notes.length) return;
  if (ev.rings > ev.shapes?.length && hint('ring')) return; if (ev.mods && ev.mods.some(Boolean) && hint('cell')) return;
  if (canHold(rd)) { if (ev.shapes.some(x => x.kind === 'v') && hint('again')) return; if (rd.done >= 2) hint('hold'); }
}
function closeRound() {
  endRound(run); view = null; holdSel = -1; refresh(true); Snd.stamp();
  if (!run.last.black) { if (!hint('settle') && canLeave(run)) hint('early'); }
}
/* ----- 레버: 끌어내리면 표시판이 돈다. 짧게 누르거나 넘기기 버튼을 쓰면 저절로 당겨진다 ----- */
const SWITCH = 'switch' in HTMLInputElement.prototype; let ticEl = null, ticAt = 0; // 진동을 못 쓰는 사파리에서는 스위치를 켤 때의 딸깍을 빌린다
function buzz(p) {
  if (store.set.buzz === false) return; const ua = navigator.userActivation;
  if (navigator.vibrate) { if (!ua || ua.hasBeenActive) try { navigator.vibrate(p); } catch { /* 진동이 없어도 된다 */ } return; }
  const t = performance.now(); if (!SWITCH || Array.isArray(p) || t - ticAt < 45) return; ticAt = t;
  if (!ticEl) { ticEl = document.createElement('label'); ticEl.style.display = 'none'; ticEl.setAttribute('aria-hidden', 'true'); ticEl.innerHTML = '<input type="checkbox" switch tabindex="-1">'; ticEl.addEventListener('click', e => e.stopPropagation()); document.body.append(ticEl); }
  ticEl.click();
}
const Lever = {
  el: $('#lever'), well: $('.lv-well'), knob: $('.lv-knob'), rod: $('.lv-rod'), n: $('#lvN'),
  span: 110, p: 0, v: 0, upAt: -1e9, notch: 0, grab: null, auto: 0, raf: 0, t: 0, want: false, power: 0, cold: false, wait: 0, // p: 0은 맨 위, 1은 맨 아래. cold: 이미 돌렸으니 다시 올라갈 때까지 플랩은 들썩이지 않는다
  size() { const h = this.well.clientHeight; if (!h) return; this.span = clamp(h - this.knob.offsetHeight - 16, 60, innerWidth < 680 || lying.matches ? 112 : 150); this.el.style.setProperty('--s', this.span + 'px'); this.paint(); },
  paint() { // 손잡이가 축을 따라 앞으로 넘어온다: 가운데를 지날 때 가장 가깝고 크다
    const a = (this.p - 0.5) * 2, y = a * this.span / 2, k = 0.9 + 0.17 * Math.sqrt(Math.max(0, 1 - a * a * 0.8)), x = this.grab && this.grab.heavy && !calm() ? Math.sin(this.p * 90) * 1.3 : 0;
    this.knob.style.transform = `translate(${x}px,${y}px) scale(${k})`; this.rod.style.transform = `scaleY(${y / 50})`;
  },
  put(p) { // 손잡이를 옮긴다. 내려가면서 눈금을 지날 때마다 걸린다
    const n = Math.floor(p / 0.18); if (n > this.notch && p < 0.97 && this.grab) { Snd.ratchet(n, this.grab.heavy); buzz(7); } this.notch = n; this.p = p; this.paint();
    if (p < 0.3) this.cold = false; Board.lift = busy || calm() || this.cold ? 0 : clamp(p, 0, 1); Board.kick();
  },
  down(e) {
    if (phase() !== 'flip' || (e.pointerType === 'mouse' && e.button) || this.grab || (!busy && run.rd.left <= 0)) return; e.preventDefault(); try { this.el.setPointerCapture(e.pointerId); } catch { /* 캡처가 안 돼도 끌기는 된다 */ }
    this.auto = 0; this.v = 0; this.grab = { id: e.pointerId, y: e.clientY, p: this.p, t: performance.now(), far: 0, ly: e.clientY, lt: performance.now(), vy: null, armed: true, heavy: risky() }; this.el.classList.add('held'); Snd.click(); // heavy: 정전 위험이 크면 뻑뻑하다
  },
  move(e) {
    const g = this.grab; if (!g || e.pointerId !== g.id) return; const t = performance.now(), dt = Math.max(1, t - g.lt), v = (e.clientY - g.ly) / dt; g.vy = g.vy == null ? v : (g.vy + v) / 2; g.ly = e.clientY; g.lt = t; g.far = Math.max(g.far, Math.abs(e.clientY - g.y));
    const p = g.p + (e.clientY - g.y) / this.span * (g.heavy ? 0.68 : 1); this.put(p > 1 ? 1 + Math.min(0.05, (p - 1) * 0.12) : p < 0 ? Math.max(-0.05, p * 0.12) : p);
    if (g.armed && this.p >= 0.93) { g.armed = false; this.fire(clamp(g.vy / 1.6, 0, 1)); } else if (!g.armed && this.p < 0.3) { g.armed = true; g.heavy = risky(); g.y = e.clientY; g.p = this.p; } // 손을 떼지 않고 올렸다가 다시 당겨도 된다
  },
  up(e) {
    const g = this.grab; if (!g || e.pointerId !== g.id) return; this.grab = null; this.unstay(); this.upAt = performance.now(); this.el.classList.remove('held'); // upAt: 놓을 때 따라오는 클릭이 도는 것을 건너뛰지 않게
    if (e.type === 'pointerup' && g.armed) { // 살짝 누르면 저절로, 확 잡아채면 놓아도 끝까지 내려간다. 끌다가 멈춘 뒤에 놓은 것은 잡아챈 것이 아니다
      if (g.far < 8 && performance.now() - g.t < 400) { this.go(); return ACTS.flip(); } if (this.p > 0.4 && g.vy > this.span * 0.005 && performance.now() - g.lt < 90) { this.p = Math.max(this.p, 0.7); return this.fire(clamp(g.vy / 1.6, 0, 1), true); }
    }
    this.go();
  },
  fire(power, thrown) {
    store.seen.pull = 1; this.el.classList.remove('tip'); this.power = power; this.cold = true; Board.lift = 0; Snd.clunk(0.8 + 0.4 * power); buzz(26); this.jolt(); if (thrown) this.pull();
    if (busy) { this.want = true; hurry(); } else ACTS.flip(true); // 도는 중에 당기면 지금 것을 바로 보여 주고 이어서 돌린다
  },
  held() { return !!this.grab && !this.grab.armed && this.p >= 0.85; },
  stay() { // 당긴 채로 있거나 넘기기 버튼을 누르고 있으면 이어서 돈다. 정전 위험이 크거나 운임이 막 채워졌으면 손님이 정하게 멈춘다
    const ok = () => store.set.stay !== false && !document.hidden && phase() === 'flip' && !busy && !dlg.open && run.rd.left > 0 && !risky() && !canReach() && (this.held() || Press.auto); this.unstay(); if (!ok()) return;
    const ms = hint('stay', true) ? 2600 : Math.max(420, 640 / pace()); this.el.style.setProperty('--w', ms + 'ms'); this.el.classList.add('soon'); // 처음에는 알려 주고 놓을 시간을 넉넉히 준다
    this.wait = setTimeout(() => { this.unstay(); if (!ok()) return; if (!this.held()) this.pull(); Snd.clunk(0.6); buzz(18); ACTS.flip(true); }, ms);
  },
  unstay() { clearTimeout(this.wait); this.el.classList.remove('soon'); },
  jolt() { if (calm()) return; const r = $('#rig'); r.classList.remove('thud', 'shake'); void r.offsetWidth; r.classList.add('thud'); },
  pull() { if (calm()) return; this.auto = performance.now(); this.go(); }, // 저절로 당겨지는 모습만 보여 준다
  go() { if (this.raf) return; this.t = performance.now(); this.raf = requestAnimationFrame(t => this.step(t)); },
  step(now) {
    this.raf = 0; const dt = clamp((now - this.t) / 1000, 0.001, 0.034); this.t = now; if (this.grab) return;
    if (this.auto) { const k = clamp((now - this.auto) / 110, 0, 1); this.put(Math.max(this.p, k * k)); if (now - this.auto > 170) this.auto = 0; return this.go(); }
    if (calm()) { this.v = 0; return this.put(0); }
    for (let i = 0; i < 3; i++) { this.v += (-520 * this.p - 26 * this.v) * dt / 3; this.p += this.v * dt / 3; } // 용수철
    if (this.p < -0.045) { if (this.v < -1.2) Snd.spring(clamp(-this.v / 9, 0.3, 1)); this.p = -0.045; this.v *= -0.32; }
    if (Math.abs(this.p) < 0.002 && Math.abs(this.v) < 0.03) { this.v = 0; return this.put(0); } this.put(this.p); this.go();
  }
};
for (const t of ['down', 'move', 'up']) Lever.el.addEventListener('pointer' + t, e => Lever[t](e)); for (const t of ['pointercancel', 'lostpointercapture']) Lever.el.addEventListener(t, e => Lever.up(e));

// 정전 위험이 클 때는 연달아 누르다가 원치 않게 넘기지 않도록 잠깐 쉰다
let flipEnd = -1e9; const RISK = 0.2, REST = 450, risky = () => phase() === 'flip' && run.rd.hand > 0 && blackoutChance(run, holdSel) >= RISK;
async function act(fn) {
  if (busy) return hurry();
  const t0 = performance.now(); busy = true; fast = false; Lever.unstay(); drawPlay();
  try { await fn(); } catch (e) { console.error(e); view = null; $('#dark').className = 'dark'; refresh(); }
  busy = false; fast = false; view = null; save(); if (phase() === 'flip') { drawPlay(); drawFare(); drawTables(); drawRack(); if (document.activeElement === document.body) $('#bFlip').focus({ preventScroll: true });
    flipEnd = performance.now(); if (risky()) { $('#bFlip').classList.add('rest'); setTimeout(() => $('#bFlip').classList.remove('rest'), REST); } if (canReach() && (!$('#say').classList.contains('hint') || $('#say').classList.contains('off'))) hint('reach'); // 방금 띄운 도움말은 덮지 않는다
    if (loud && hintAt < t0) say('big');
    if (Lever.want) { Lever.want = loud = false; if (run.rd.left > 0 && !risky()) return ACTS.flip(true); } if (hintAt < t0) Lever.stay(); } // 도는 중에 레버를 또 당겨 두었으면 이어서 돌린다. 정전 위험이 커졌으면 멈춰서 다시 묻는다
  Lever.want = false; loud = false;
}

// 넘기기 버튼을 꾹 누르고 있으면 이어서 돈다. 놓을 때 따라오는 클릭은 센 것으로 치지 않는다
const Press = { on: false, auto: false, t: 0, offAt: -1e9 };
$('#bFlip').addEventListener('pointerdown', e => {
  if (e.button || phase() !== 'flip' || store.set.stay === false) return;
  Press.on = true; Press.auto = false; clearTimeout(Press.t); Press.t = setTimeout(() => { if (!Press.on || phase() !== 'flip' || dlg.open) return; if (busy) Press.auto = true; else if (!risky()) { Press.auto = true; ACTS.flip(); } }, 520);
});
document.addEventListener('pointermove', e => { if (!Press.on || Press.auto) return; const r = $('#bFlip').getBoundingClientRect(); if (e.clientX < r.left - 10 || e.clientX > r.right + 10 || e.clientY < r.top - 10 || e.clientY > r.bottom + 10) { clearTimeout(Press.t); Press.on = false; } }, { passive: true }); // 누른 채 밖으로 밀어 내면 취소
for (const t of ['pointerup', 'pointercancel', 'keyup', 'blur', 'visibilitychange']) (t === 'blur' ? window : document).addEventListener(t, () => { if (!Press.on) return; clearTimeout(Press.t); if (Press.auto && t === 'pointerup') Press.offAt = performance.now(); Press.on = Press.auto = false; Lever.unstay(); }, true);

/* ----- 버튼마다 하는 일 ----- */
const makeSeed = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
function begin(dest, diff, pass = store.pass, day = null) { // day: 오늘의 표로 탈 때의 날짜
  const l = store.log; dest = [...String(dest).trim()].slice(0, 8).join(''); store.dest = dest; if (day) { diff = 'normal'; pass = dayPass(day); } else store.diff = diff; l.runs++;
  run = newRun({ seed: day || store.nextSeed || makeSeed(), dest: dest || '집', diff, pass: day || l.pass[pass] ? pass : 'none', day }); if (day) { const r = l.day[day] || (l.day[day] = { n: 0, far: 0, hit: 0, first: 0 }); run.nth = ++r.n; } else store.nextSeed = ''; run.prev = { hit: l.hit, far: l.far }; openRun(run);
  Scene.go(sceneOf()); Scene.leave(); Board.set(Array(CELLS).fill('')); refresh(true); say(run.phase === 'guest' ? '단체로 타셨군요. 일행은 어느 분입니까?' : 'depart'); setTimeout(() => { if (phase() === 'cart') hint('cart'); }, 2600); save();
}
function bestLog() {
  const l = store.log, past = run.phase === 'end' || run.phase === 'arrive' ? run.sec : run.sec - 1; l.hit = Math.max(l.hit, run.best); l.far = Math.max(l.far, past); const r = run.day && l.day[run.day]; if (!r) return; // 오늘의 표: first는 그날 첫 판에서 간 역
  r.far = Math.max(r.far, past); r.hit = Math.max(r.hit, run.best); if (run.nth === 1) r.first = Math.max(r.first, past); const old = Object.keys(l.day).sort(); while (old.length > 14) delete l.day[old.shift()];
}
async function vista(kick, title, text, ms, late = 500) { // 창밖을 크게 펼쳐 보여 준다. 누르면 넘어간다
  if (calm() || document.hidden) return; const c = $('#card'); app.dataset.mode = 'ride'; sheet.innerHTML = ''; c.classList.remove('on'); c.innerHTML = `<p class="n">${kick}</p><h2>${title}</h2><p>${text}</p>${(store.seen.ride || 0) < 2 ? '<p class="skip">화면을 누르면 바로 넘어갑니다</p>' : ''}`; store.seen.ride = (store.seen.ride || 0) + 1; $('#say').classList.add('off'); scrollTo(0, 0); Scene.size();
  await wait(late); c.classList.add('on'); await wait(ms); if (fast) Scene.old = null; // 건너뛰었으면 풍경도 바로 바꾼다
}
async function payFare() {
  const sec = run.sec, name = stationName(sec), o = arrive(run); bestLog();
  if (!o) { store.run = null; app.dataset.phase = 'over'; app.dataset.mode = 'under'; sheet.innerHTML = ''; fit(); Snd.over(); say('over'); await Board.flipTo(words(sec > 8 ? '이름없는별' : '이름없는역')); await wait(900); return refresh(true); }
  const got = passesEarned(run, o).filter(id => !store.log.pass[id]); for (const id of got) store.log.pass[id] = 1; if (got.length) run.got = [...(run.got || []), ...got];
  save(); Scene.arrive(withYeok(name)); drawTrip(); drawFare(); drawRack();
  if (run.phase === 'end') { if (sec === 8) store.log.clears++; if (sec === 16) store.log.edge = (store.log.edge || 0) + 1; Scene.go(sceneOf()); Snd.whistle(); await vista(`${sec}번째 역`, esc(name), ENDS(sec).come, 2600, 1500); app.dataset.phase = 'end'; app.dataset.mode = 'under'; sheet.innerHTML = ''; fit(); await Board.flipTo(arrivalBoard(name)); Snd.end(); say(`${calm() ? ENDS(sec).come : ENDS(sec).bye}${got.length ? ` 분실물 보관소에 ${got.map(id => PASS[id].n).join(', ')}도 있더군요.` : ''}`); await wait(1700); return refresh(true); }
  Snd.station(); app.dataset.mode = 'play'; app.dataset.phase = 'station'; for (const b of holdBtns) b.disabled = true; $('#log').textContent = ''; meter(0, withYeok(name)); $('#mVal').textContent = ''; Board.mark = null; fit(); if (got.length) { Snd.stamp(); say(`분실물 보관소에서 ${got.map(id => `‘${PASS[id].n}’`).join(', ')}${josa(PASS[got[got.length - 1]].n, '을', '를')} 찾았습니다. 다음에 타실 때 쓰세요.`, true); } else if (!o.hammer && run.wallet <= Math.max(1, o.fare * 0.03)) say(run.wallet ? `${fmt(run.wallet)}토큰 남았습니다. 저도 같이 셌습니다.` : '한 푼도 안 남았습니다. 딱 맞추셨군요.'); else say('arrive');
  await Board.flipTo(words(name)); await wait(950); refresh(true); if (!got.length && !(run.offer.some(id => COMP[id] && COMP[id].evil) && hint('evil')) && !hint('comp') && run.stamps >= callCost(run)) hint('call');
}
// 카트가 왔을 때 처음 한 번씩만 알려 준다: 별 올리기, 잘 맞는 짝, 살 수 없을 때 맡기기
const cartHint = () => (packsOf(run).length && hint('pack')) || (run.offer.some(id => owned(run, id)) && hint('star')) || (run.offer.some(id => id && varOf(run, id)) && hint('vary')) || (run.offer.some(id => id && [...(ITEM[id].k || []), ...(ITEM[id].l || [])].includes('ring')) && hint('ring')) || (run.offer.some(id => id && matesOf(run, id).length) && hint('mate')) || (run.offer.every(id => !id || buyBlock(run, id)) && hint('keep')) || (!snackBlock(run) && hint('snack'));
const canTie = id => { const z = packsOf(run).find(x => x.of.includes(id)); if (z && !hint('pack', true)) say(`이제 ${wa(nameOf(z.of[0]))} ${nameOf(z.of[1])}${josa(nameOf(z.of[1]), '을', '를')} 합칠 수 있습니다.`); return !!z; }; // 짝이 막 모였을 때
const focusPick = () => (sheet.querySelector('[data-pick]:not(:disabled)') || sheet.querySelector('[data-main]')).focus({ preventScroll: true });
const pingAt = i => { const el = rack.querySelector(`[data-i="${i}"]`); if (el && !calm()) el.classList.add('ping'); };
const ACTS = {
  set: () => openSettings(),
  board() { // 하던 판이 있으면 한 번 더 확인하고 새로 탄다
    if (phase() !== 'title') return; const s = store.run, b = sheet.querySelector('[data-act=board]');
    if (s && (s.sec > 1 || s.round || s.phase === 'flip') && !b.dataset.sure) { b.dataset.sure = 1; b.innerHTML = `정말 새로 타기<small>한 번 더 누르면 ${s.sec}구간까지 온 판을 지웁니다</small>`; return fit(); }
    begin($('#inDest').value, (sheet.querySelector('[name=diff]:checked') || {}).value || 'normal');
  },
  resume() { if (!store.run) return; run = store.run; restore(); refresh(true); say('다시 앉으셨군요. 이어서 가겠습니다.'); },
  go() {
    if (phase() !== 'cart') return; startRound(run); holdSel = -1; Board.mark = null; Board.set(run.rd.board || Array(CELLS).fill('')); meter(0, '이번 넘기기'); $('#log').textContent = ''; Snd.paper(); refresh(true); save();
    if (run.rd.ice >= 0) log(`${run.rd.ice + 1}열이 얼어붙습니다. 2·3번째 넘기기에서 움직이지 않습니다.`, `${run.rd.ice + 1}열이 2·3번째에 얼어붙습니다.`); else if (buffText()) log(`간식 효과: ${buffText()}`, `간식 효과 ${buffText().split(', ').length}가지가 붙었습니다.`);
    if (!hint('flip') && !(ready(run).length && hint('button')) && roundsLeft(run) === 1 && run.wallet < fareFor(run)) say('tight');
  },
  flip(pulled) { if (phase() !== 'flip' || (!busy && performance.now() - flipEnd < REST && risky())) return; if (pulled !== true && !Lever.grab) { Lever.pull(); if (!busy) { Snd.clunk(0.55); buzz(14); } } act(flipOnce); },
  press() { // 호출 버튼: 충전된 버튼 수하물이 한꺼번에 작동한다
    if (phase() !== 'flip' || busy) return; const x = ready(run).map(y => [y.id, descOf(y).replace('버튼: ', '')]), out = pressButton(run); if (!out) return Snd.deny();
    Snd.press(); save(); drawRack(); drawPlay(); drawFare(); drawTables(); x.forEach(([id]) => ping(id)); const what = n => x.slice(0, n).map(y => y[1]).join('. ') + (x.length > n ? ` 외 ${x.length - n}개` : ''), who = `<b>${names(out)}</b>`;
    log(`${who}<br>${what(2)}`, `${who}<br>${what(1)}`, who, `<b>버튼 수하물 ${x.length}개가 작동했습니다.</b>`);
  },
  stop() { // 마지막 라운드인데 운임이 모자라면 멈추는 순간 판이 끝나므로 한 번 더 확인한다
    if (phase() !== 'flip' || busy || !run.rd.done) return; const b = $('#bStop'), lack = fareFor(run) - settleOf(run).wallet;
    if (lack > 0 && roundsLeft(run) === 1 && !hammerOf(run) && !b.dataset.sure) { b.dataset.sure = 1; b.innerHTML = `정말 멈추기<small>운임 ${fmt(lack)} 모자람</small>`; return Snd.click(); }
    act(async () => { Snd.stamp(); closeRound(); });
  },
  hold(c) { c = +c; if (busy || phase() !== 'flip' || !canHold(run.rd)) return; holdSel = holdSel === c ? -1 : c; Snd.click(); drawPlay(); Board.kick(); },
  next() { openCart(run); Snd.paper(); refresh(true); save(); cartHint(); },
  pay() { act(payFare); },
  buy(id) {
    const o = owned(run, id), va = varOf(run, id), at = spot(cardOf(id)); if (!buy(run, id)) return Snd.deny(); store.log.items[id] = (store.log.items[id] || 0) + 1; Snd.stamp(); refresh(); save();
    fly(id, at); if (ITEM[id].btn && hint('button')) { /* 처음 산 버튼 수하물 */ } else if (!o && canTie(id)) { /* 짝이 모였다고 알려 줬다 */ } else if (o) say(`${ITEM[id].n}에 별이 하나 늘었습니다.`); else if (va) say(`${VARS[va].n} 변종입니다. ${VARS[va].s || VARS[va].d}.`);
    focusPick();
  },
  eat() { // 간식은 그 자리에서 먹는다
    const q = SNACK[run.snack], t = eatSnack(run); if (!t) return Snd.deny(); store.log.items[q.id] = (store.log.items[q.id] || 0) + 1; Snd.bite(); refresh(); save(); if (run.comps.rabbit) ping('rabbit'); say(`${run.comps.rabbit ? '' : `${q.n} 여기 있습니다. `}${t}${/[.]$/.test(t) ? '' : '.'}${run.comps.rabbit ? ` 달토끼가 전체 배수를 ${r2(0.15 * run.comps.rabbit)} 올렸습니다.` : ''}`); focusPick();
  },
  keep(id) { // 다음 카트까지 맡아 두기
    if (phase() !== 'cart') return; keepItem(run, id); Snd.click(); refresh(); save(); say(run.keep ? '맡아 두겠습니다. 다음 카트에도 그대로 가져오겠습니다.' : '알겠습니다. 맡아 두지 않겠습니다.');
    const b = sheet.querySelector(`[data-act="keep:${id}"]`); if (b) b.focus({ preventScroll: true });
  },
  join(id) { const z = joinOf(run, id); if (z) { store.log.items[id] = (store.log.items[id] || 0) + (canJoin(run, id) ? 1 : 0); ACTS.pack(z.id, null, id); } },
  pack(id, _, buying) { // 수하물 둘을 꾸러미 하나로. buying: 사는 동시에 합칠 것
    const z = ITEM[id], had = owned(run, id), at = z.of.map(k => spot(k === buying ? cardOf(k) : slotOf(k))), x = buying ? join(run, buying) : pack(run, id); if (!x) return Snd.deny(); store.log.met[id] = 1; store.log.items[id] = (store.log.items[id] || 0) + 1; dlg.close(); Snd.tie(); refresh(); save(); fly(id, ...at);
    say(`${wa(nameOf(z.of[0]))} ${nameOf(z.of[1])}${josa(nameOf(z.of[1]), '을', '를')} ${had ? `더해 ${z.n}${josa(z.n, '이', '가')} ${'★'.repeat(x.lv)}이 되었습니다.` : `합쳐 ${z.n}${josa(z.n, '을', '를')} 만들었습니다.`}`); focusPick();
  },
  trade(id) { openTrade(id); },
  swap(a) {
    const [i, id] = a.split(','), old = run.shelf[+i], at = spot(cardOf(id)); if (!swap(run, +i, id)) return Snd.deny(); store.log.items[id] = (store.log.items[id] || 0) + 1; dlg.close(); Snd.stamp(); refresh(); save();
    fly(id, at); if (!canTie(id)) say(`${ITEM[old.id].n} 자리에 ${ITEM[id].n}${josa(ITEM[id].n, '을', '를')} 올렸습니다.`); focusPick();
  },
  passes: () => openPasses(), pass(id) { if (id !== 'none' && !store.log.pass[id]) return; store.pass = id; save(); Snd.stamp(); dlg.close(); const e = $('#passNow'); if (e) e.textContent = PASS[id].n; },
  item(id) { openCodex(id); }, copySave: (_, b) => copySave(b), loadSave: (_, b) => loadSave(b),
  reroll() { if (!reroll(run)) return Snd.deny(); Snd.paper(); refresh(); save(); sheet.querySelector('[data-act=reroll]:not(:disabled), [data-main]').focus({ preventScroll: true }); cartHint(); },
  call() { // 다른 손님 부르기
    if (phase() !== 'arrive' && phase() !== 'guest') return; if (!callComps(run)) return Snd.deny(); Snd.station(); refresh(); save(); (sheet.querySelector('[data-act=call]:not(:disabled)') || sheet.querySelector('[data-focus]')).focus({ preventScroll: true });
  },
  comp(id) { // 손님을 고르거나(id) 혼자 앉는다(빈 글자)
    const was = run.shelf.map(x => ({ ...x })), old = x => was.find(y => y.id === x.id), had = [run.wallet, run.stamps];
    takeComp(run, id || null); if (id) store.log.comps[id] = (store.log.comps[id] || 0) + 1; Snd.click(); refresh(true); save();
    const gone = was.filter(x => !owned(run, x.id)).map(x => x.id), got = run.shelf.filter(x => !old(x)).map(x => x.id), t = [ // 선반이 바뀌었으면 무엇이 바뀌었는지 알려 준다
      gone.length ? `${names(gone)}${josa(names(gone), '이', '가')} 사라졌습니다.` : '', got.length ? `${names(got)}${josa(names(got), '을', '를')} 받았습니다.` : '',
      ...run.shelf.map(x => { const o = old(x); return !o ? '' : x.va !== o.va ? `${nameOf(x.id)}에 ${VARS[x.va].n} 변종이 붙었습니다. ${VARS[x.va].s || VARS[x.va].d}.` : x.lv > o.lv ? `${nameOf(x.id)}${josa(nameOf(x.id), '이', '가')} ${'★'.repeat(x.lv)}이 되었습니다.` : ''; }),
      id === 'gambler' ? `지갑이 ${fmt(had[0])}에서 ${fmt(run.wallet)}토큰이 되었습니다.` : id === 'tout' ? `스탬프가 ${had[1]}개에서 ${run.stamps}개가 되었습니다.` : ''].filter(Boolean).join(' ');
    if (t) say(t); else if (phase() === 'route') { if (!(run.sec > 8 && hint('zone'))) hint('route'); }
  },
  route(id) {
    takeRoute(run, id); const p = placeOf(run.sec), dark = run.sec === darkFrom(run); Snd.paper(); if (p) { if (p.zone) store.log.met['z_' + p.zone.id] = 1; if (p.back) store.log.met.z_back = 1; } save();
    const seat = () => { refresh(true); if (dark) say('dark', true); else if (p) say(p.back ? (p.z === 6 ? MIRROR.say : anyOf(SPACE_LINES.back)) : p.uni > 1 ? 'depart' : p.zone.say); else if (!cartHint()) say('depart'); };
    Scene.go(sceneOf()); Scene.leave(); if (!p || calm()) return seat(); drawTrip();
    const text = [zoneRule(run.sec), run.route === 'main' ? '' : `${routeName(ROUTE[id], run.sec)}: ${ROUTE[id].s}`].filter(Boolean).join('<br>'), late = { rise: 4300, flip: 1300 }[Scene.old && Scene.kind] || 500;
    act(async () => { await vista(`${run.sec}구간`, placeName(run.sec), text, 2900, late); seat(); });
  },
  loop() { const e = ENDS(run.sec); continueLoop(run); refresh(true); save(); say(e.say, true); },
  again() { begin(run.dest === '집' && !store.dest ? '' : run.dest, run.diff, run.pass, run.day); },
  today: () => openToday(),
  ride(_, b) { // 오늘의 표로 타기. 하던 판이 있으면 한 번 더 확인한다
    if (phase() !== 'title') return; const s = store.run, k = dayKey(); if (s && s.day === k) { dlg.close(); return ACTS.resume(); }
    if (s && (s.sec > 1 || s.round || s.phase === 'flip') && !b.dataset.sure) { b.dataset.sure = 1; b.innerHTML = `정말 타기<small>한 번 더 누르면 ${s.sec}구간까지 온 판을 지웁니다</small>`; return; }
    dlg.close(); begin($('#inDest').value, 'normal', 'none', k);
  },
  copyDay(k, b) { const t = dayShare(k); if (!canShare()) return copyText(t, b); navigator.share({ text: t }).catch(e => { if (e.name !== 'AbortError') copyText(t, b); }); }, // 휴대폰에서는 보내기 창을 연다. 막혀 있으면 복사한다
  home() { if (run && run.phase === 'end') store.run = null; run = null; Scene.leave(); Scene.go(sceneOf()); titleBoard(); refresh(); save(); scrollTo(0, 0); },
  slot(i) { openSlot(+i); }, journal: k => openJournal(k),
  riders() { const t = passOf(run); openDialog(t.id === 'none' ? '합승객' : '승차권과 합승객', `<ul class="who">${t.id === 'none' ? '' : `<li class="tk">${svg(PASS_ART[t.id])}<span><b>${t.n}</b>${t.d}</span></li>`}${Object.entries(run.comps).map(([k, n]) => `<li>${svg(COMP_ART[k])}<span><b>${COMP[k].n}${n > 1 ? ` ${n}명` : ''}</b>${bold(COMP[k].d)}${crowd(COMP[k], n)}</span></li>`).join('')}</ul>`); },
  sets() { const s = calc(run); openDialog('세트 효과', `<p>같은 묶음 수하물을 ${s.need}개 올리면 켜지고, ${s.bigNeed}개를 올리면 더 커집니다.</p>${Object.entries(TAGS).map(([k, t]) => `<div><h3 style="--c:var(--${k})">${svg(TAG_ART[k], 'tg')}${t.n} <small class="n">${s.tags[k]}개</small></h3><ul class="lv two">${[[s.need, t.set, 1], [s.bigNeed, t.big, 2]].map(([n, d, l]) => `<li class="${s.sets[k] === l ? 'on' : ''}"><span>${n}개</span><span>${d}</span></li>`).join('')}</ul></div>`).join('')}`); },
  peek(id) { openDialog(id === 'tSym' ? '그림표' : '모양표', `${placeOf(run.sec) && !between() ? `<p><b>${placeName(run.sec)}</b> ${zoneRule(run.sec)}</p>` : ''}${run.route === 'main' || between() ? '' : `<p><b>${routeName(ROUTE[run.route], run.sec)}</b> ${ROUTE[run.route].d}</p>`}<div class="dlgplate"><div class="plate">${$('#' + id).innerHTML}</div></div>`); },
  sell(i, b) {
    const it = run.shelf[+i]; if (!it) return; if ((it.lv > 1 || it.va) && !b.dataset.sure) { b.dataset.sure = 1; b.innerHTML = `정말 팔기<small>스탬프 +${sellPrice(it)}</small>`; return; } // 애써 키운 것은 한 번 더 확인한다
    const m = it.id === 'scale' ? 0 : calc(run).scale, p = sell(run, +i); dlg.close(); Snd.paper(); refresh(); save(); if (m) pingAt(run.shelf.findIndex(x => x.id === 'scale')); say(`${ITEM[it.id].n} 값으로 스탬프 ${p}개를 받았습니다.${m ? ` 고물 저울 덕분에 전체 배수가 ${r2(m)} 올랐습니다.` : ''}`);
  },
  move(a) { const [i, d] = a.split(',').map(Number); moveItem(run, i, i + d); Snd.click(); refresh(); save(); openSlot(i + d); },
  closeDlg: () => dlg.close(), howto: () => openDialog('게임 방법', rulesHTML()), leave() { dlg.close(); ACTS.home(); }, quit(_, b) { if (!b.dataset.sure) { b.dataset.sure = 1; b.innerHTML = '정말 그만두기<small>한 번 더 누르면 지웁니다</small>'; return; } dlg.close(); store.run = null; ACTS.home(); store.run = null; save(); refresh(); },
  copySeed(_, b) { const s = run ? run.seed : ''; Promise.resolve().then(() => navigator.clipboard.writeText(s)).then(() => { b.textContent = '복사했습니다'; }, () => { b.textContent = s; }); },
  rules: () => openTests(), sim: () => openSim()
};
function restore() { // 저장된 판을 다시 열 때 표시판과 창밖을 맞춘다
  Board.mark = null; holdSel = -1; const rd = run.rd; Scene.go(sceneOf(), true);
  if (run.phase === 'arrive' || run.phase === 'route' || run.phase === 'end') { const n = stationName(run.phase === 'route' ? run.sec - 1 : run.sec); Board.set(run.phase === 'end' ? arrivalBoard(n) : words(n)); Scene.arrive(withYeok(n), performance.now() - 5000); } else { Board.set(rd && rd.board ? rd.board : Array(CELLS).fill(''), rd && rd.mods); Scene.sign = null; }
  if (run.phase === 'flip' && (rd.black || rd.left <= 0)) endRound(run); // 마지막 넘기기 도중에 닫혔던 판
  if (run.phase === 'flip') { meter(rd.last || 0, '이번 넘기기'); $('#log').textContent = ''; }
}

/* ----- 설정, 일지, 수하물, 테스트 창 ----- */
function openDialog(title, html) {
  dlg.innerHTML = `<div class="dh"><h2>${title}</h2><button type="button" data-act="closeDlg" aria-label="닫기">${svg(ICON.close)}</button></div><div class="db">${html}</div>`; dlg.setAttribute('aria-label', title);
  if (!dlg.open) dlg.showModal(); dlg.focus({ preventScroll: true }); dlg.scrollTop = 0; // 닫기 버튼 대신 창 자체에 초점을 둔다
}
const lvList = (id, lv, va) => ITEM[id].v.length < 2 ? '' : `<ul class="lv">${ITEM[id].v.map((_, k) => { const x = { id, lv: k + 1, va }; return `<li class="${k + 1 === lv ? 'on' : ''}"><span class="star">${'★'.repeat(k + 1)}</span><span>${bold(descOf(x).replace(/칸\([^)]*\)/, '칸'))}</span></li>`; }).join('')}</ul>`;
const cellNote = d => { const t = d.d(d.v[0]), k = [GOLD, STAMP, ECHO, SPARK].find(i => t.includes(CELL[i].n)); return k ? `<p class="cellnote">${svg(CELL_ART[k].art)}<span><b>${CELL[k].n}</b> ${CELL[k].d}</span></p>` : ''; };
// 이 수하물로 만들 수 있는 꾸러미. 짝이 선반에 있고 카트가 왔을 때면 바로 합칠 수 있다. buying: 가득 찬 선반에서 카트의 것을 사면서 합칠 때
function packBox(id, buying) {
  const z = CONFIG.packs && BUNDLES.find(q => q.of.includes(id)); if (!z) return ''; const other = z.of.find(k => k !== id), have = owned(run, other), cart = phase() === 'cart', cost = packCost(run), r = buying ? withNew(run, id) : run, p = buying ? priceOf(run, id) : 0, lack = [run.stamps < p ? `스탬프 ${p - run.stamps}개 모자람` : '', run.wallet < cost ? `${fmt(cost - run.wallet)}토큰 모자람` : ''].filter(Boolean).join(', ');
  if (!have || !cart) return `<p class="lead">${wa(ITEM[other].n)} 합치면 <b>${z.n}</b>${josa(z.n, '이', '가')} 됩니다.${have ? ' 간식 카트가 왔을 때 합칠 수 있습니다.' : ''}<br>${z.n}: ${z.d(z.v[0])}</p>`;
  const x = packed(r, z.id), full = !packsOf(r).includes(z), va = VARS[x.va]; return `<div class="packs"><div><span class="pic">${svg(ITEM_ART[z.id])}</span><div><h3>${z.n} ${'★'.repeat(x.lv)}</h3><p>${bold(descOf(x))}</p>${va ? `<p class="vn">${vaTag(x.va)}${va.s || va.d}</p>` : ''}</div><button class="btn go" type="button" data-act="${buying ? 'join:' + id : 'pack:' + z.id}" ${full || lack ? 'disabled' : ''}>${full ? '이미 ★★★입니다' : `${buying ? '사서 ' : ''}${wa(nameOf(other))} 합치기<small>${buying ? `스탬프 ${p}, ` : ''}${fmt(cost)}토큰${lack ? ` (${lack})` : ''}</small>`}</button></div></div>`;
}
function openSlot(i) {
  const it = run.shelf[i]; if (!it) return; const d = ITEM[it.id], cart = phase() === 'cart', s = calc(run), near = [run.shelf[i - 1], run.shelf[i + 1]].filter(Boolean), warm = x => tagsOf(x.id).includes('food') && (ITEM[x.id].k || []).includes('num'), heat = near.filter(warm).map(x => ITEM[x.id].n), nx = run.shelf[i + 1], va = VARS[it.va];
  const facts = [...[...new Set(tagsOf(it.id))].map(k => { const t = TAGS[k], on = s.tags[k]; return s.sets[k] === 2 ? `선반에 ${t.n} ${on}개. ${t.big}` : s.sets[k] ? `선반에 ${t.n} ${on}개로 세트 효과가 켜져 있습니다. ${s.bigNeed}개를 모으면 ${t.big}` : `선반에 ${t.n} ${on}개. ${s.need}개를 모으면 ${t.set}`; }), // 두 묶음에 걸친 꾸러미는 둘 다
    d.btn ? `<b>${it.ch ? '충전되어 있습니다.' : '충전이 필요합니다.'}</b> ${d.btn === 'round' || s.charge ? '라운드마다' : '구간마다'} 다시 충전됩니다.` : '', d.uses ? `<b>앞으로 ${it.n}번</b> 쓰면 없어집니다.` : '', d.melt && it.n ? `<b>${it.n}라운드만큼 녹았습니다.</b>` : '',
    warm(it) && near.some(x => x.id === 'thermos') ? '<b>보온병 옆이라 숫자가 커져 있습니다.</b>' : '', it.id === 'thermos' ? (heat.length ? `지금 키우는 것: <b>${heat.join(', ')}</b>` : '양옆에 숫자를 키울 먹거리가 없습니다.') : '', it.id === 'umbrella' || it.id === 'rainyset' ? `지금까지 우산 그림값 +${r2(run.umb)}` : '',
    ['lunch', 'emptybag', 'photo', 'album', 'icebar', 'scrapbook', 'quilt'].includes(it.id) ? `지금 더하는 전체 배수: <b>+${r2(s.part[i] || 0)}</b>` : '', it.id === 'scale' || it.id === 'badge' ? `이번 판에 지금까지 쌓인 전체 배수: <b>+${r2(run.perm ? run.perm.mult : 0)}</b>` : '', it.id === 'icepurse' ? `지금 더하는 이자율: <b>+${pct(Math.max(0, powerOf(it) - d.melt * (it.n || 0)))}p</b>` : '',
    it.id === 'ribbon' ? (s.part[i] ? `지금 더하는 전체 배수: <b>+${r2(s.part[i])}</b>` : `아직 없는 묶음: <b>${Object.keys(TAGS).filter(k => !s.tags[k]).map(k => TAGS[k].n).join(', ')}</b>`) : '', it.id.startsWith('post_') && run.perm && run.perm.w[d.sym] ? `이번 판에 지금까지 ${SYMBOLS[d.sym].n}${josa(SYMBOLS[d.sym].n, '이', '가')} <b>+${r2(run.perm.w[d.sym])}</b> 더 나옵니다.` : '', it.id === 'hammer' || it.id === 'rescue' ? `앞으로 ${powerOf(it) - (it.used || 0)}번 더 통과할 수 있습니다.` : '', d.of ? `<b>${d.of.map(k => ITEM[k].n).join(', ')}</b>${josa(ITEM[d.of[1]].n, '을', '를')} 합친 것입니다. 세트를 셀 때는 두 개로 칩니다.` : '',
    it.id === 'carbon' ? (canCopy(nx) ? `지금은 <b>${ITEM[nx.id].n}</b>의 효과를 한 번 더 내고 있습니다.` : '바로 오른쪽에 베낄 수 있는 수하물이 없습니다.') : ''].filter(Boolean);
  const box = d.of ? '' : packBox(it.id), tied = box.startsWith('<div'); // 지금 합칠 수 있으면 맨 위에 보여 준다
  openDialog(d.n, `<div class="big"><span class="pic">${svg(ITEM_ART[it.id])}</span><div><p>${kindOf(d)}</p>${facts.map(x => `<p>${x}</p>`).join('')}</div></div>${va ? `<p class="vn">${vaTag(it.va)}${va.d}</p>` : ''}
  ${tied ? box : ''}${lvList(it.id, it.lv, it.va) || `<p>${descOf(it)}</p>`}${cellNote(d)}${tied ? '' : box}
  ${cart ? `<div class="row"><button class="btn alt" type="button" data-act="move:${i},-1" ${i ? '' : 'disabled'}>왼쪽으로</button><button class="btn alt" type="button" data-act="move:${i},1" ${i < run.shelf.length - 1 ? '' : 'disabled'}>오른쪽으로</button><button class="btn alt" type="button" data-act="sell:${i}">팔기<small>스탬프 +${sellPrice(it)}</small></button></div>` : '<p class="lead">팔기와 자리 바꾸기는 간식 카트가 왔을 때 할 수 있습니다.</p>'}`);
}
function rulesHTML() { // 숫자는 CONFIG에서 가져오므로 규칙을 고치면 설명도 따라 바뀐다
  const C = CONFIG, part = (t, a) => `<h3>${t}</h3><ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>`;
  return glue(`<div class="rules">${part('한 판', [`한 구간은 ${C.rounds}라운드입니다. 그 안에 운임을 모으면 다음 역으로 갑니다. 여덟 번째 역이 종점입니다.`, `라운드마다 간식 카트가 먼저 오고, 그다음 레버를 당겨 표시판을 ${C.flips}번 넘깁니다.`, `운임이 일찍 모이면 바로 출발할 수 있습니다. 건너뛴 라운드마다 스탬프 ${C.stampPerSkippedRound}개를 받습니다.`, `역에 도착할 때마다 도장 값으로 스탬프 ${C.stampPerStation}개를 받습니다.`])}
  ${part('점수', ['같은 그림이 가로, 세로, 대각선으로 3칸 이상 이어지거나 2×2로 모이면 점수가 납니다.', '점수는 그림값 × 모양 배수입니다. 한 번에 여러 모양이 나오면 모두 더한 뒤 전체 배수를 곱합니다.', `다섯 칸짜리 지그재그는 ×${C.zig}, 십자는 ×${C.cross}, 스무 칸이 모두 같은 만석은 ×${C.full}입니다.`, `행운 1마다 칸 하나가 이웃 칸의 그림을 따라 해서 그림이 더 잘 이어집니다. 꽝이 ${C.pityFrom}번 이어지면 행운이 저절로 붙습니다.`])}
  ${part('손과 지갑', [`넘겨서 얻은 토큰은 손에 있다가 라운드가 끝나면 지갑으로 들어갑니다. 그때 지갑의 ${pct(C.interest)}를 이자로 받습니다. 운임 막대 끝의 옅은 빗금이 지금 멈추면 붙을 이자입니다.`, `그만 넘기기를 누르면 라운드를 일찍 끝냅니다. 남은 넘기기 ${C.leftoverPerStamp}번마다 스탬프 1개를 받습니다(라운드당 ${C.leftoverMax}개까지).`])}
  ${part('터널과 정전', [`터널은 ${C.darkFrom}구간부터 나오고 갈수록 잦아집니다. 노선도에 검은 선으로 표시된 구간입니다. 그 앞은 짐을 갖추는 구간입니다.`, `터널이 나온 칸만큼 어둠이 쌓입니다. ${C.darkLimit}칸이 차면 정전되어 손에 든 토큰을 잃고 라운드가 끝납니다. 위험해 보이면 그만 넘기세요.`])}
  ${part('빌드 짜는 법', ['키울 그림을 하나 정하세요. 그림값을 올리거나 그 그림이 더 자주 나오게 합니다. 여러 그림을 같이 키우면 서로 자리를 빼앗아 약해집니다.', '거기에 모양 배수를 얹으세요. 그림값과 모양 배수는 서로 곱해집니다.', '남는 칸은 행운, 넘기기, 붙잡기처럼 점수가 자주 나게 하는 수하물로 채우면 좋습니다.', '‘잘 맞음’이라고 적힌 수하물과 손님은 지금 가진 것과 서로 힘을 키웁니다. 카트의 맨 윗자리에는 선반과 어울리는 수하물이 나옵니다.'])}
  ${part('붙잡기', [`표시판 아래 집게를 누르면 그 열은 이번 넘기기에서 움직이지 않습니다. 라운드마다 ${C.holds}번 쓸 수 있고, 첫 넘기기에는 쓸 수 없습니다.`, '세로로 이어진 열은 집게에 노란 줄이 생깁니다. 그 열을 붙잡으면 다음에도 같은 점수가 납니다. 붙잡은 열의 터널도 다시 셉니다.'])}
  ${part('간식 카트', [`스탬프로 수하물을 삽니다. 마음에 드는 것이 없으면 카트를 다시 부를 수 있습니다. 값은 스탬프 ${C.rerollCost}개이고, 한 카트에서 ${C.rerollStep}번 부를 때마다 1개씩 오릅니다.`, '스탬프가 모자라면 그림 아래 맡기기를 누르세요. 한 번에 하나씩, 살 때까지 카트에 남아 있습니다.', '선반이 가득 차면 사기 대신 바꾸기가 나옵니다. 고른 수하물을 팔고 그 자리에 올립니다. 판 값은 원래 값의 절반입니다.', '맨 아래 간식은 선반에 올리지 않고 그 자리에서 먹습니다. 이번 라운드에만 효과가 있는 것이 많습니다.'])}
  ${part('수하물', ['수하물은 선반에 있는 동안 계속 효과를 냅니다. 같은 것을 또 사면 ★이 올라 효과가 커집니다(★3까지).', `같은 묶음을 ${C.setNeed}개 모으면 세트 효과가 켜지고, ${C.setBig}개를 모으면 더 커집니다. 어느 묶음인지는 선반 앞턱의 이름표에 그려져 있습니다. ${Object.entries(TAGS).map(([k, t]) => `<span class="nb" style="--c:var(--${k})">${svg(TAG_ART[k], 'tg')}${t.n}:</span> ${t.set}`).join(', ')}.`, '빨간 호출 버튼을 누르면 충전된 버튼 수하물이 한꺼번에 작동합니다. 라운드마다 충전되는 것과 구간마다 충전되는 것이 있습니다.', '몇 번 쓰면 없어지거나 조금씩 녹는 것도 있습니다. 남은 횟수는 선반의 그림 귀퉁이에 적혀 있습니다.', `‘더 자주 나온다 (+7)’의 숫자는 그 그림의 몫에 더해집니다. 처음 몫은 ${SYMBOLS.map(s => `${s.n} ${s.w}`).join(', ')}, 터널은 ${C.darkFrom}구간에 ${C.tunnelBase}이고 구간마다 ${C.tunnelStep}씩 늘어납니다.`])}
  ${part('꾸러미', [`정해진 두 수하물이 선반에 함께 있으면 꾸러미 하나로 합칠 수 있습니다. 모두 ${BUNDLES.length}가지입니다. 둘을 따로 둘 때보다 세고, 선반을 한 칸만 차지합니다.`, `카트가 왔을 때 끈 표시가 붙은 수하물을 누르세요. 값은 스탬프가 아니라 토큰입니다. 첫 꾸러미는 그 구간 운임의 ${pct(C.packFare)}이고, 만들 때마다 ${pct(C.packFare)}씩 더 비싸집니다.`, '★은 더 높은 쪽을 따르고, 변종은 하나만 남습니다. 같은 꾸러미를 또 만들면 ★이 오릅니다. 선반이 가득 차 있어도 짝을 사면서 바로 합칠 수 있습니다.', '카트에서 ‘합치면’이라고 적힌 것을 찾아보세요. 어떤 짝이 있는지는 운행 일지의 꾸러미에 모입니다.'])}
  ${part('변종', [`${C.varFrom}구간부터 카트에 변종이 가끔 섞여 나옵니다. 같은 수하물에 효과가 하나 더 붙은 것입니다.`, ...Object.keys(VARS).map(k => vaTag(k) + VARS[k].d)])}
  ${part('한 번 더 울림과 특수 칸', [`모양이 한 번 더 울리면 그 점수를 한 번 더 받습니다. 한 번에 ${C.manyRings}번 이상 울려야 힘을 내는 수하물도 있습니다.`, ...[GOLD, STAMP, ECHO, SPARK].map(k => `<b>${CELL[k].n}</b> ${CELL[k].d}`), `특수 칸은 점수가 난 모양에 들어 있을 때만 효과가 있습니다. 도장 칸은 라운드당 ${C.stampCellCap}개, 전지 칸은 ${C.sparkCellCap}개까지입니다.`, `넘기기를 아무리 늘려도 한 라운드에 ${C.flipCap}번까지만 넘길 수 있습니다.`])}
  ${part('합승객', ['역마다 손님을 한 명 태울 수 있습니다. 효과는 이번 판 내내, 노선의 규칙은 그 구간에만 적용됩니다.', `마음에 드는 손님이 없으면 스탬프를 내고 다른 손님을 부를 수 있습니다. 뒤쪽 역으로 갈수록, 한 역에서 여러 번 부를수록 비싸집니다. 아무도 태우지 않고 혼자 앉으면 스탬프 ${C.stampAlone}개를 받습니다.`, '정전을 겪으면 다음 역에는 위험한 손님만 찾아옵니다. 받을 것도 크고 잃을 것도 큽니다. 다른 손님을 부르면 보통 손님이 옵니다.'])}
  ${part('종점 다음', [`종점에서 내리지 않고 우주선으로 갈아탈 수 있습니다. 구름 위에서 지구 궤도, 달, 화성, 목성, 토성, 성운을 지나 우주 끝까지 갑니다. 운임은 역마다 ${C.spaceGrowth}배가 되고, 이자는 라운드마다 운임의 ${pct(C.loopInterestCap)}까지만 붙습니다.`, `구역마다 규칙이 하나씩 있습니다. ${ZONES.map(z => `<b>${z.n}</b> ${z.s}`).join(', ')}.`, `우주 끝을 지나면 거울 우주를 거꾸로 돌아옵니다. 이때부터 운임은 역마다 ${C.mirrorGrowth}배입니다. ${MIRROR.d}.`, '우주에서만 만나는 손님도 있습니다.'])}
  ${part('승차권', ['조건을 채우면 분실물 보관소에서 승차권을 줍습니다. 처음 화면에서 한 장을 고르면 그 판의 규칙이 바뀝니다. 고르지 않아도 됩니다.', '오늘의 표는 날마다 한 장씩 새로 나옵니다. 승차권이 정해져 있고, 같은 날에는 누가 타도 카트와 손님, 표시판의 운이 같습니다. 친구와 기록을 겨룰 때 쓰세요.'])}
  ${part('빠르게 하기', ['레버를 당긴 채로 있거나 넘기기 버튼을 꾹 누르고 있으면 이어서 돕니다. 정전 위험이 크거나 운임이 모이면 저절로 멈춥니다. 설정에서 끌 수 있습니다.', '표시판이 도는 동안 넘기기 버튼이나 표시판을 누르면 바로 결과가 나옵니다. 설정에서 속도를 4배까지 올릴 수 있습니다.', '키보드: 스페이스 넘기기, 1~5 열 붙잡기, S 그만 넘기기, E 호출 버튼, 1~4 수하물·간식·손님·노선 고르기, R 카트나 손님 다시 부르기, Esc 설정'])}</div>`);
}
function openSettings() {
  const s = store.set;
  openDialog('설정', `<label class="rg" for="vSfx">효과음<input type="range" id="vSfx" min="0" max="100" value="${s.sfx * 100}"></label><label class="rg" for="vBgm">배경음<input type="range" id="vBgm" min="0" max="100" value="${s.bgm * 100}"></label>
  <label class="ck" for="cMute"><input type="checkbox" id="cMute" ${s.mute ? 'checked' : ''}>음소거</label>
  <div><h3>연출 속도</h3><div class="seg" style="margin-top:6px">${[1, 2, 4].map(v => `<label><input type="radio" name="spd" id="spd${v}" value="${v}" ${s.speed === v ? 'checked' : ''}>${v}배</label>`).join('')}</div></div>
  <div><label class="ck" for="cShake"><input type="checkbox" id="cShake" ${s.shake ? 'checked' : ''}>큰 점수에서 화면 흔들기</label>${navigator.vibrate || SWITCH ? `<label class="ck" for="cBuzz"><input type="checkbox" id="cBuzz" ${s.buzz !== false ? 'checked' : ''}>레버를 당길 때 진동</label>` : ''}<label class="ck" for="cStay"><input type="checkbox" id="cStay" ${s.stay !== false ? 'checked' : ''}>당긴 채로 있으면 이어서 돌리기</label><label class="ck" for="cLeft"><input type="checkbox" id="cLeft" ${s.lefty ? 'checked' : ''}>레버를 왼쪽에 두기 (왼손잡이)</label><label class="ck" for="cCalm"><input type="checkbox" id="cCalm" ${calm() ? 'checked' : ''}>움직임 줄이기</label></div>
  <details><summary>게임 방법</summary>${rulesHTML()}</details>
  <details><summary>기록 옮기기</summary><div class="db" style="padding:6px 0 0"><p class="lead">기록은 여는 곳마다 따로 저장됩니다. 코드를 복사해 다른 기기의 이 칸에 붙여 넣으면 하던 판과 운행 일지가 그대로 옮겨집니다.</p><button class="btn alt" type="button" data-act="copySave">내 기록 복사하기</button><label for="inSave">받은 코드</label><textarea id="inSave" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="MUIM1로 시작하는 코드"></textarea><button class="btn alt" type="button" data-act="loadSave">이 코드로 바꾸기</button><p id="saveMsg" role="status"></p></div></details>
  <details><summary>씨앗값과 점검 도구</summary><div class="db" style="padding:10px 0 0">${run ? `<div class="seedbox"><span>이번 판 씨앗값 <b class="n">${esc(run.seed)}</b></span><button class="btn alt" type="button" data-act="copySeed">복사</button></div>` : ''}<div class="seedbox"><label for="inSeed">다음 판 씨앗값</label><input type="text" id="inSeed" maxlength="20" autocomplete="off" placeholder="비우면 무작위" value="${esc(store.nextSeed)}"></div><div class="row"><button class="btn alt" type="button" data-act="rules">규칙 검사</button><button class="btn alt" type="button" data-act="sim">자동 플레이</button></div></div></details>
  ${run && run.phase !== 'over' ? `<div class="row">${run.phase === 'end' ? '' : '<button class="btn alt" type="button" data-act="leave">처음 화면으로<small>이 판은 저장됩니다</small></button>'}<button class="btn alt" type="button" data-act="quit">이번 판 그만두기<small>이 판을 지웁니다</small></button></div>` : ''}`);
}
dlg.addEventListener('input', e => {
  const t = e.target, s = store.set;
  if (t.id === 'vSfx') { s.sfx = t.value / 100; Snd.apply(); Snd.click(); } else if (t.id === 'vBgm') { s.bgm = t.value / 100; Snd.apply(); }
  else if (t.id === 'cMute') { s.mute = t.checked; Snd.apply(); } else if (t.id === 'cShake') s.shake = t.checked; else if (t.id === 'cBuzz') { s.buzz = t.checked; buzz(26); } else if (t.id === 'cStay') s.stay = t.checked; else if (t.id === 'cLeft') { s.lefty = t.checked; fit(); } else if (t.id === 'cCalm') s.calm = t.checked;
  else if (t.name === 'spd') s.speed = +t.value; else if (t.id === 'inSeed') store.nextSeed = t.value.trim();
  save();
});
const PAGES = { ...Object.fromEntries(Object.entries(TAGS).map(([k, t]) => [k, [t.n, ITEMS.filter(i => i.t === k), ITEM_ART]])), bundle: ['꾸러미', BUNDLES, ITEM_ART], snack: ['간식', SNACKS, SNACK_ART], comp: ['합승객', COMPS, COMP_ART], space: ['우주', SPOTS] }; let page = 'food';
function paintSpots() { for (const c of dlg.querySelectorAll('canvas[data-spot]')) { const z = SPOT[c.dataset.spot], w = c.clientWidth || 90, h = c.clientHeight || 64, d = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d'); c.width = w * d; c.height = h * d; g.scale(d, d); if (z.back) { g.translate(w, 0); g.scale(-1, 1); } c.style.filter = dyeOf(z); paintSpace(g, w, h, z.zone, 'main', 700, 0.8, 3000); } }
function openJournal(k) {
  const l = store.log; if (PAGES[k]) page = k; const [name, list, art] = PAGES[page];
  const met = a => `${a.filter(x => l.met[x.id]).length}/${a.length}`, have = PASSES.filter(p => p.id !== 'none' && l.pass[p.id]).length, all = Object.entries(PAGES).flatMap(([id, p]) => id === 'space' || id === 'bundle' ? [] : p[1]);
  openDialog('운행 일지', `<div class="scroll"><table><tbody><tr><td>탄 횟수</td><td class="n">${l.runs}번</td></tr><tr><td>가장 멀리 간 역</td><td class="n">${l.far}번째</td></tr><tr><td>종점 도착</td><td class="n">${l.clears}번</td></tr>${l.edge ? `<tr><td>우주 끝 도착</td><td class="n">${l.edge}번</td></tr>` : ''}<tr><td>최고 한 방</td><td class="n">${fmt(l.hit)}</td></tr><tr><td>주운 승차권</td><td class="n">${have}/${PASSES.length - 1}장</td></tr><tr><td>만난 수하물, 간식, 손님</td><td class="n">${met(all)}</td></tr><tr><td>만든 꾸러미</td><td class="n">${met(BUNDLES)}</td></tr></tbody></table></div>
  <div class="tabs" role="group" aria-label="도감 나누어 보기">${Object.entries(PAGES).map(([id, p]) => `<button type="button" data-act="journal:${id}" aria-pressed="${id === page}">${p[0]}<small class="n">${met(p[1])}</small></button>`).join('')}</div>
  <p class="lead">${page === 'space' ? '종점에서 우주선으로 갈아타면 갈 수 있습니다. 가 본 곳을 누르면 규칙을 볼 수 있습니다.' : page === 'bundle' ? '두 수하물을 선반에 모아 합치면 됩니다. 만난 적 있는 재료만 이름이 보입니다.' : '만난 것을 누르면 효과를 볼 수 있습니다.'}</p>
  <ul class="jr" aria-label="${name}">${list.map(x => x.of && !l.met[x.id] ? `<li class="rc"><span class="pic">?</span>${x.of.map(k => l.met[k] ? nameOf(k) : '?').join(' + ')}</li>` : l.met[x.id] ? `<li${x.of ? ' class="pack"' : ''}><button type="button" data-act="item:${x.id}">${art ? `<span class="pic ${page === 'comp' ? 'p' : ''}">${svg(art[x.id])}</span>` : `<canvas data-spot="${x.id}" aria-hidden="true"></canvas>`}${x.n}</button></li>` : `<li><span class="pic">?</span>${art ? '아직 못 만남' : '아직 못 가 봄'}</li>`).join('')}</ul>`); paintSpots();
}
function openCodex(id) { // 일지에서 고른 수하물, 간식, 손님의 설명
  const l = store.log, d = ITEM[id], c = COMP[id], q = SNACK[id], z = SPOT[id], back = '<button class="btn alt" type="button" data-act="journal">일지로 돌아가기</button>'; if (z) { openDialog(z.n, `<canvas class="view" data-spot="${id}" aria-hidden="true"></canvas><p>${z.d}.</p>${z.st ? `<p class="lead">${withYeok(z.st)}까지 가는 구간입니다.</p>` : '<p class="lead">우주 끝을 지나면 이어지는 돌아오는 길입니다.</p>'}${back}`); return paintSpots(); } if (!d && !c && !q) return;
  const all = [...ITEMS, ...COMPS, ...ROUTES].filter(x => isMate(id, x.id)), met = all.filter(x => ROUTE[x.id] || store.log.met[x.id]), more = all.length - met.length; // 아직 못 본 짝은 이름을 가린다
  const pairs = all.length ? `<p class="lead">잘 맞는 짝: ${[...met.slice(0, 12).map(x => x.n), ...(met.length > 12 ? [`그 밖에 ${met.length - 12}개`] : []), ...(more ? [`아직 못 본 것 ${more}개`] : [])].join(', ')}</p>` : '';
  if (q) openDialog(q.n, `<div class="big"><span class="pic">${svg(SNACK_ART[id])}</span><div><p>바로 먹는 간식, 스탬프 ${q.p}</p><p>${q.d}</p><p>지금까지 ${store.log.items[id] || 0}번 샀습니다.</p></div></div>${back}`);
  else if (d && d.of) openDialog(d.n, `<div class="big"><span class="pic">${svg(ITEM_ART[id])}</span><div><p>${kindOf(d)}</p><p>${d.of.map(k => ITEM[k].n).join(' + ')}</p><p>지금까지 ${store.log.items[id] || 0}번 만들었습니다.</p></div></div>${lvList(id, 0) || `<p>${d.d(d.v[0])}</p>`}${cellNote(d)}${back}`);
  else if (d) openDialog(d.n, `<div class="big"><span class="pic">${svg(ITEM_ART[id])}</span><div><p>${TAGS[d.t].n} (${RARITY[d.r]}), 스탬프 ${d.p}</p><p>${TAGS[d.t].n} ${CONFIG.setNeed}개를 모으면 ${TAGS[d.t].set}</p><p>지금까지 ${store.log.items[id] || 0}번 샀습니다.</p></div></div>${lvList(id, 0) || `<p>${d.d(d.v[0])}</p>`}${cellNote(d)}${CONFIG.packs && BUNDLES.some(z => z.of.includes(id)) ? BUNDLES.filter(z => z.of.includes(id)).map(z => { const o = z.of.find(k => k !== id); return `<p class="lead">${l.met[o] ? wa(ITEM[o].n) : '아직 못 만난 수하물과'} 합치면 ${l.met[z.id] ? `${z.n}: ${z.d(z.v[0])}` : '꾸러미가 됩니다.'}</p>`; }).join('') : ''}${pairs}${back}`);
  else openDialog(c.n, `<ul class="who"><li>${svg(COMP_ART[id])}<span>${c.d}<br>“${c.q}”<br>지금까지 ${store.log.comps[id] || 0}번 함께 탔습니다.</span></li></ul>${c.space ? '<p class="lead">종점 뒤 우주에서만 만날 수 있습니다.</p>' : c.evil ? '<p class="lead">정전을 겪고 온 역에서 만날 수 있습니다.</p>' : ''}${pairs}${back}`);
}
// 오늘의 표: 같은 날에는 누가 타도 운이 같아 친구와 겨룰 수 있다
const dayText = k => `${+k.slice(5, 7)}월 ${+k.slice(7)}일`, dayAt = n => n ? `${n}번째 역` : '첫 구간', dayNote = r => r ? dayAt(r.far) : '아직 안 탐', dayLine = r => !r ? '' : r.n > 1 ? `첫 판 ${dayAt(r.first)}, 가장 멀리 ${dayAt(r.far)} (${r.n}번 탐)` : dayAt(r.far) + '까지';
const HOME = 'https://kongbop.github.io/muim-seungcha/'; // 결과에 붙이는 주소. 친구도 바로 탈 수 있게
const dayShare = k => { const r = store.log.day[k] || { n: 0, far: 0, hit: 0, first: 0 }, a = Math.min(8, r.far); return `무임승차 ${dayText(k)}의 표 (${PASS[dayPass(k)].n})\n${'🟠'.repeat(a)}${'⚪'.repeat(8 - a)}${r.far > 8 ? ` 🚀+${r.far - 8}` : ''}\n${dayLine(r)}, 최고 한 방 ${fmt(r.hit)}\n${HOME}`; };
const canShare = () => !!navigator.share && matchMedia('(pointer: coarse)').matches;
function copyText(t, b) { // 복사가 막힌 곳에서는 글을 꺼내 보여 준다
  const show = () => { let x = (b.closest('.db') || sheet).querySelector('.copied'); if (!x) { x = document.createElement('textarea'); x.className = 'copied'; x.rows = 5; x.readOnly = true; x.setAttribute('aria-label', '복사할 글'); (b.closest('.row,.goal') || b).after(x); } x.value = t; x.focus(); x.select(); };
  Promise.resolve().then(() => navigator.clipboard.writeText(t)).then(() => { b.textContent = '복사했습니다'; }, show);
}
function openToday() {
  const k = dayKey(), l = store.log.day, r = l[k], p = PASS[dayPass(k)], s = store.run, mine = s && s.day === k, old = Object.keys(l).filter(d => d !== k).sort().reverse().slice(0, 7);
  openDialog('오늘의 표', `<p class="lead">날마다 새로 나오는 표입니다. 같은 날에는 누가 타도 카트와 손님, 표시판의 운이 똑같습니다. 친구와 누가 더 멀리 가는지 겨뤄 보세요.</p>
  <div class="passes"><div class="pass on"><span class="stub">${svg(PASS_ART[p.id])}</span><span><b>${dayText(k)}의 표: ${p.n}</b>${p.d}<em>난이도는 보통입니다.</em></span></div></div>
  ${r ? `<div class="scroll"><table><tbody><tr><td>오늘 첫 판</td><td class="n">${dayAt(r.first)}</td></tr><tr><td>오늘 가장 멀리 간 곳</td><td class="n">${dayAt(r.far)}</td></tr><tr><td>최고 한 방</td><td class="n">${fmt(r.hit)}</td></tr><tr><td>탄 횟수</td><td class="n">${r.n}번</td></tr></tbody></table></div>` : ''}
  <div class="row">${r ? `<button class="btn alt" type="button" data-act="copyDay:${k}">${canShare() ? '결과 보내기' : '결과 복사하기'}</button>` : ''}<button class="btn go" type="button" data-act="ride">${mine ? `이어 타기<small>${s.sec}구간</small>` : r ? '다시 타기' : '타기'}</button></div>
  ${old.length ? `<div><h3>지난 표</h3><div class="scroll"><table><tbody>${old.map(d => `<tr><td>${dayText(d)}, ${PASS[dayPass(d)].n}</td><td class="n">${dayAt(l[d].far)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`);
}
function openPasses() {
  const l = store.log;
  openDialog('승차권', `<p class="lead">누군가 두고 내린 표입니다. 조건을 채우면 분실물 보관소에서 찾을 수 있고, 새로 탈 때 한 장을 골라 규칙을 바꿔 탈 수 있습니다.</p><div class="passes">${PASSES.map(p => {
    const ok = p.id === 'none' || l.pass[p.id], on = store.pass === p.id, text = `<span class="stub">${svg(PASS_ART[p.id])}</span><span><b>${p.n}</b>${p.d}${ok ? '' : `<em>얻는 법: ${p.how}</em>`}</span>`;
    return ok ? `<button type="button" class="pass${on ? ' on' : ''}" data-act="pass:${p.id}" aria-pressed="${on}">${text}</button>` : `<div class="pass lock">${text}</div>`; }).join('')}</div>`);
}
function openTrade(id) { // 선반이 가득 찼을 때 무엇을 내릴지 고른다
  if (!ITEM[id] || !run.offer.includes(id)) return; const d = ITEM[id], a = calc(run).sets, p = priceOf(run, id), neo = make(id, varOf(run, id)), va = VARS[neo.va], box = joinOf(run, id) ? packBox(id, true) : '';
  openDialog(box ? '합치거나 바꾸기' : '무엇과 바꿀까요?', `<div class="big"><span class="pic">${svg(ITEM_ART[id])}</span><div><p><b>${d.n}</b> ${TAGS[d.t].n} (${RARITY[d.r]})</p><p>${bold(descOf(neo))}</p>${va ? `<p class="vn">${vaTag(neo.va)}${va.d}</p>` : ''}<p>스탬프 ${p}</p></div></div>${box ? box + '<h3>다른 수하물과 바꾸기</h3>' : ''}<p class="lead">고른 수하물을 팔고 그 자리에 새것을 올립니다. 지금 스탬프는 ${run.stamps}개입니다.</p>
  <div class="passes">${run.shelf.map((it, i) => { const x = ITEM[it.id], b = calc({ ...run, shelf: run.shelf.map((y, j) => j === i ? neo : y) }).sets, left = run.stamps + sellPrice(it) - p, ok = canSwap(run, i, id), set = Object.keys(TAGS).flatMap(k => b[k] < a[k] ? [`<em class="no">${TAGS[k].n} ${a[k] === 2 ? '5개 세트' : '세트'}가 풀립니다</em>`] : b[k] > a[k] ? [`<em class="ok">${TAGS[k].n} ${b[k] === 2 ? '5개 세트' : '세트'} 완성: ${b[k] === 2 ? TAGS[k].big : TAGS[k].set}</em>`] : []).join('');
    return `<button type="button" class="pass" data-act="swap:${i},${id}" ${ok ? '' : 'disabled'}><span class="stub">${svg(ITEM_ART[it.id])}</span><span><b>${vaTag(it.va)}${x.n} ${'★'.repeat(it.lv)}</b>${descOf(it)}${set}<em>팔면 스탬프 +${sellPrice(it)}, ${left < 0 ? `${-left}개 모자람` : ok ? `바꾸고 나면 ${left}개` : '이것을 내려도 자리가 나지 않음'}</em></span></button>`; }).join('')}</div>`);
}

/* ----- 기록 옮기기: 여는 곳마다 저장이 따로라서, 글자 코드로 들고 다닌다 ----- */
const hashText = t => (seedToInt(t) >>> 0).toString(36);
const b64 = u => { let t = ''; for (let i = 0; i < u.length; i += 4096) t += String.fromCharCode(...u.subarray(i, i + 4096)); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const through = async (u, T, kind) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new T(kind))).arrayBuffer());
async function makeCode() {
  const raw = new TextEncoder().encode(JSON.stringify({ log: store.log, seen: store.seen, dest: store.dest, diff: store.diff, pass: store.pass, run: run && run.phase !== 'over' ? run : store.run })); let kind = 'p', u = raw;
  if (window.CompressionStream) try { u = await through(raw, CompressionStream, 'deflate-raw'); kind = 'z'; } catch { u = raw; }
  const body = kind + b64(u); return `MUIM1.${body}.${hashText(body)}`;
}
// 밖에서 온 글이므로 믿지 않는다: 글자는 걸러 내고, 숫자와 이름은 이 게임에 있는 것만 받는다
const clean = (x, d = 0) => typeof x === 'string' ? x.replace(/[<>&"'`\\]/g, '').slice(0, 60) : typeof x === 'number' ? (Number.isFinite(x) ? x : 0) : typeof x === 'boolean' ? x : Array.isArray(x) ? (d > 6 ? [] : x.slice(0, 60).map(y => clean(y, d + 1))) : x && typeof x === 'object' && d < 7 ? Object.fromEntries(Object.entries(x).filter(([k]) => /^[a-zA-Z]\w{0,15}$/.test(k)).slice(0, 300).map(([k, v]) => [k, clean(v, d + 1)])) : null;
const whole = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const nums = (o, keys, hi = 9999) => keys.every(k => o[k] == null || (typeof o[k] === 'number' && o[k] >= 0 && o[k] <= hi));
function okRun(r) {
  if (!r || r.v !== 1 || !CONFIG.difficulty[r.diff] || !ROUTE[r.route] || !whole(r.sec, 1, 9999) || !whole(r.round, 0, 9) || !whole(r.slots, 3, CONFIG.maxSlots) || !whole(r.rng, -(2 ** 31), 2 ** 31) || !(r.wallet >= 0) || !(r.stamps >= 0) || !(r.umb >= 0) || typeof r.seed !== 'string' || typeof r.dest !== 'string') return false;
  if (!Array.isArray(r.shelf) || !r.shelf.every(x => x && ITEM[x.id] && whole(x.lv, 1, maxLv(x.id)) && (x.va == null || VARS[x.va]) && nums(x, ['n', 'ch', 'used'])) || usedSlots(r) > r.slots || r.shelf.length > r.slots + 20 || new Set(r.shelf.map(x => x.id)).size !== r.shelf.length) return false;
  if (!r.comps || !Object.entries(r.comps).every(([k, n]) => COMP[k] && whole(n, 1, 999)) || !Array.isArray(r.offer)) return false;
  if (r.perm != null && !(Array.isArray(r.perm.w) && r.perm.w.length === SYMBOLS.length && r.perm.w.every(x => x >= 0 && x <= 9999) && r.perm.mult >= 0 && r.perm.mult <= 9999)) return false;
  if ((r.snack != null && !SNACK[r.snack]) || (r.buff != null && !(typeof r.buff === 'object' && ['luck', 'flips', 'holds', 'first', 'bonus', 'limit', 'gold'].every(k => r.buff[k] >= 0 && r.buff[k] <= 9999))) || !nums(r, ['fareCut', 'miss', 'held', 'calls', 'rolls', 'sale', 'saleNext', 'saleSec', 'coupon', 'less', 'lessNext', 'blackouts', 'flips', 'best', 'ate', 'rings', 'packs', 'fv', 'nth'], 1e300)) return false;
  if (r.day != null && !/^d\d{8}$/.test(r.day)) return false;
  if (r.vars != null && !Object.entries(r.vars).every(([k, v]) => ITEM[k] && VARS[v])) return false;
  const all = f => r.offer.length > 0 && r.offer.every(f), board = b => b == null || (Array.isArray(b) && b.length === CELLS && b.every(x => whole(x, 0, TUNNEL))), rd = r.rd;
  if (rd && !(board(rd.board) && board(rd.mods) && ['left', 'holds', 'gauge', 'seen', 'done', 'key'].every(k => whole(rd[k], 0, 999)) && nums(rd, ['duds', 'streak', 'twin', 'safe', 'stamped', 'guard']) && (rd.fx == null || ['luck', 'sym', 'shape', 'warm', 'cool'].every(k => rd.fx[k] >= 0 && rd.fx[k] <= 9999)) && rd.hand >= 0 && rd.last >= 0 && Array.isArray(rd.cols) && rd.cols.every(c => whole(c, 0, 4)) && whole(rd.ice, -1, 4))) return false;
  return { cart: () => all(x => x === null || ITEM[x]), flip: () => !!rd && (rd.done === 0 || !!rd.board), settle: () => !!r.last && !!rd, arrive: () => !!r.last && all(x => COMP[x]), guest: () => all(x => COMP[x]), route: () => all(x => ROUTE[x]), end: () => !!r.last }[r.phase]?.() || false;
}
async function readCode(text) { // 앞뒤에 다른 글이 붙어 있거나 줄이 나뉘어 있어도 코드만 골라 읽는다
  const m = /MUIM1\.([pz])([\w-]+)\.([0-9a-z]+)/.exec(String(text).replace(/\s+/g, '')); if (!m || hashText(m[1] + m[2]) !== m[3]) return null;
  try {
    let u = unb64(m[2]); if (m[1] === 'z') u = await through(u, DecompressionStream, 'deflate-raw'); const o = JSON.parse(new TextDecoder().decode(u)), c = clean(o), l = c.log || {}, n = x => Number.isFinite(x) && x > 0 ? x : 0, map = (x, ok) => Object.fromEntries(Object.entries(x || {}).filter(([k, v]) => ok(k) && n(v)));
    const known = k => ITEM[k] || COMP[k] || SNACK[k] || SPOT[k];
    return { log: { items: map(l.items, k => ITEM[k] || SNACK[k]), comps: map(l.comps, k => COMP[k]), met: map(l.met, known), pass: map(l.pass, k => PASS[k]), runs: n(l.runs), clears: n(l.clears), edge: n(l.edge), far: n(l.far), hit: n(l.hit), day: Object.fromEntries(Object.entries(l.day || {}).filter(([k, v]) => /^d\d{8}$/.test(k) && v && typeof v === 'object').slice(-14).map(([k, v]) => [k, { n: n(v.n), far: n(v.far), hit: n(v.hit), first: n(v.first) }])) }, seen: map(c.seen, k => HINTS[k] || k === 'pull' || k === 'ride'), dest: [...String(c.dest || '')].slice(0, 8).join(''), diff: CONFIG.difficulty[c.diff] ? c.diff : 'normal', pass: PASS[c.pass] ? c.pass : 'none', run: okRun(c.run) ? c.run : null };
  } catch { return null; }
}
const tell = t => { const e = $('#saveMsg'); if (e) e.textContent = t; };
async function copySave(b) {
  const code = await makeCode(), box = $('#inSave'); if (!box) return;
  try { await navigator.clipboard.writeText(code); tell('복사했습니다. 옮길 기기에서 이 칸을 열고 붙여 넣으세요.'); } catch { box.value = code; box.focus(); box.select(); tell('아래 코드를 전부 복사해서 옮길 기기의 같은 칸에 붙여 넣으세요.'); }
}
async function loadSave(b) {
  const box = $('#inSave'), o = await readCode(box.value); if (!o) { delete b.dataset.sure; b.textContent = '이 코드로 바꾸기'; return tell(box.value.trim() ? '읽을 수 없는 코드입니다. 처음부터 끝까지 빠짐없이 복사했는지 확인해 주세요.' : '먼저 코드를 붙여 넣으세요.'); }
  const sign = box.value.trim(); if (b.dataset.sure !== sign) { b.dataset.sure = sign; b.textContent = '지금 기록을 지우고 바꾸기'; return tell(`받은 기록: 탄 횟수 ${o.log.runs}번, 가장 멀리 ${o.log.far}번째 역${o.run ? `, 이어 탈 판 ${o.run.sec}구간` : ''}. 바꾸면 이 기기의 기록은 사라집니다.`); }
  if (busy) return; Object.assign(store, { log: o.log, seen: o.seen, dest: o.dest, diff: o.diff, pass: o.pass, run: o.run }); merge({}); run = null; dlg.close(); Scene.sign = null; Scene.go(sceneOf(), true); titleBoard(); refresh(); save(); scrollTo(0, 0); say('기록을 옮겨 왔습니다. 이어서 타시면 됩니다.');
}
function openTests() {
  const t = TESTS.map(runTest), st = STAT_TESTS.map(([k, h, dh, a, da]) => { const r = statTest(k, 100000); return { k, r, h, dh, a, da, ok: Math.abs(r.hit - h) <= dh && Math.abs(r.avg - a) <= da }; }), all = t.every(x => x.ok) && st.every(x => x.ok), m = ok => `<td class="${ok ? 'ok' : 'no'}">${ok ? '통과' : '실패'}</td>`;
  openDialog('규칙 검사', `<p><b class="${all ? 'ok' : 'no'}">${all ? '모두 통과했습니다.' : '실패한 항목이 있습니다.'}</b></p><div class="scroll"><table><thead><tr><th>표시판과 조건</th><th>정답</th><th>결과</th><th><span class="hide">판정</span></th></tr></thead><tbody>${t.map((x, i) => `<tr><td>${i + 1}. ${x.text.replace(/\//g, ' ')}${x.note === '없음' ? '' : `<br>${x.note}`}</td><td>${x.want}</td><td>${x.got}</td>${m(x.ok)}</tr>`).join('')}</tbody></table></div>
  <div class="scroll"><table><thead><tr><th>10만 번 통계</th><th>점수 나는 비율</th><th>평균</th><th><span class="hide">판정</span></th></tr></thead><tbody>${st.map(x => `<tr><td>행운 ${x.k}</td><td>${x.r.hit.toFixed(1)}% (${x.h}±${x.dh})</td><td>${x.r.avg.toFixed(2)} (${x.a}±${x.da})</td>${m(x.ok)}</tr>`).join('')}</tbody></table></div>`);
}
async function openSim() {
  const N = 1000, res = BOT_NAMES.map(() => Array(9).fill(0));
  openDialog('자동 플레이', `<p id="simMsg">준비하고 있습니다.</p><div class="scroll"><table><thead><tr><th>방식</th>${[1, 2, 3, 4, 5, 6, 7, 8].map(k => `<th>${k}역</th>`).join('')}</tr></thead><tbody id="simBody"></tbody></table></div><p class="lead">세 방식 모두 노선과 합승객은 무작위로 고르고 일찍 출발하지 않습니다. 기준: 아무것도 안 사면 3역 10% 이하, 아무거나 사면 8역 5% 이하, 계획적으로 사면 8역 7~15%.</p>`);
  for (let m = 0; m < 3; m++) for (let i = 0; i < N;) {
    const t0 = performance.now(); while (i < N && performance.now() - t0 < 24) { const d = botRun(m, `sim${m}-${i}`); for (let k = 1; k <= d; k++) res[m][k]++; i++; }
    const msg = $('#simMsg'); if (!msg) return; msg.textContent = `${BOT_NAMES[m]}: ${i} / ${N}판`; $('#simBody').innerHTML = res.slice(0, m + 1).map((r, j) => `<tr><td>${BOT_NAMES[j]}</td>${r.slice(1).map(x => `<td>${(x / (j === m ? i : N) * 100).toFixed(0)}%</td>`).join('')}</tr>`).join('');
    await new Promise(r => setTimeout(r));
  }
  const ok = res[0][3] <= N * 0.1 && res[1][8] <= N * 0.05 && res[2][8] >= N * 0.07 && res[2][8] <= N * 0.15, msg = $('#simMsg'); if (msg) msg.innerHTML = `<b class="${ok ? 'ok' : 'no'}">${ok ? '세 방식 모두 기준 안에 있습니다.' : '기준을 벗어난 방식이 있습니다.'}</b>`;
}

/* ----- 입력 ----- */
let downAt = { x: -1, y: -1 }; document.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY }; }, { passive: true, capture: true }); // 안에서 끌다가 밖에서 놓은 것은 닫기가 아니다
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (e.target === dlg) { const q = dlg.getBoundingClientRect(), out = p => p.x < q.left || p.x > q.right || p.y < q.top || p.y > q.bottom; if (out({ x: e.clientX, y: e.clientY }) && out(downAt)) dlg.close(); return; } if (!b || b.disabled) { if (busy && !dlg.open && (app.dataset.mode === 'ride' || (e.target.closest('#rig') && !e.target.closest('#lever') && performance.now() - Lever.upAt > 80))) hurry(); return; } if (b.dataset.drag) { delete b.dataset.drag; return; } if (sheet.contains(b) && tooSoon()) return; const [a, x] = b.dataset.act.split(/:(.*)/s); if (a === 'flip' && performance.now() - Press.offAt < 90) return; if (busy && !['set', 'closeDlg', 'slot', 'peek', 'sets', 'riders', 'copySeed'].includes(a)) return hurry(); ACTS[a](x, b); });
sheet.addEventListener('input', e => { if (e.target.id === 'inDest') store.dest = e.target.value; if (e.target.name === 'diff') store.diff = e.target.value; });
Board.el.addEventListener('pointerup', e => { if (phase() !== 'flip') return; if (busy) return hurry(); const r = Board.el.getBoundingClientRect(); ACTS.hold(clamp(Math.floor((e.clientX - r.left) / (r.width / 5)), 0, 4)); });
for (const t of ['pointerdown', 'pointerup', 'click', 'keydown']) document.addEventListener(t, () => Snd.init(), { passive: true, capture: true });
document.addEventListener('keydown', e => {
  if (e.target.id === 'inDest' && e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!e.repeat) ACTS.board(); return; } // 한글 조합 중의 엔터는 넘긴다
  if (e.repeat && (e.code === 'Space' || e.key === 'Enter') && !e.target.matches('input,textarea')) e.preventDefault(); // 누르고 있던 키가 새로 뜬 화면의 단추까지 누르지 않게
  if (e.ctrlKey || e.metaKey || e.altKey || dlg.open || e.target.matches('input[type=text],textarea')) return;
  const ph = phase(), n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
  if (e.key === 'Escape') { e.preventDefault(); return openSettings(); }
  if (ph === 'flip' && e.repeat && (e.code === 'Space' || (e.key === 'Enter' && e.target.id === 'bFlip'))) { e.preventDefault(); if (!Press.auto) { Press.on = Press.auto = true; if (!busy) Lever.stay(); } return; } // 스페이스나 엔터를 누르고 있어도 이어서 돈다
  if (busy) { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) hurry(); } return; }
  if (ph === 'flip') { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) ACTS.flip(); } else if (n) ACTS.hold(n[1] - 1); else if (e.code === 'KeyS') ACTS.stop(); else if (e.code === 'KeyE') { if (!e.repeat) ACTS.press(); } return; }
  if (ph === 'title') return;
  // 단축키로 사거나 다시 부른 뒤에는 다음 단추로 초점을 옮긴다. 그대로 두면 스페이스가 방금 누른 것을 또 누른다
  const rest = () => { if (phase() === ph && !dlg.open) (sheet.querySelector('[data-main]:not(:disabled)') || sheet.querySelector('[data-focus]'))?.focus({ preventScroll: true }); };
  if (n) { const card = sheet.querySelectorAll('.picks > *')[n[1] - 1], b = card && (card.matches('[data-pick]') ? card : card.querySelector('[data-pick]')); if (card) { if (!b || b.disabled) Snd.deny(); else b.click(); rest(); } } // 산 자리가 비어도 번호는 밀리지 않는다
  else if (e.code === 'KeyR') { if (ph === 'cart') ACTS.reroll(); else ACTS.call(); rest(); }
  else if (e.code === 'Space' && !e.target.closest('button,summary,a,input')) { e.preventDefault(); const m = sheet.querySelector('[data-main]'); if (m && !e.repeat) m.click(); }
});
document.addEventListener('keyup', e => { if (e.code === 'Space' && phase() === 'flip' && !dlg.open) e.preventDefault(); });
/* 선반 끌어서 자리 바꾸기 */
let drag = null;
rack.addEventListener('pointerdown', e => { const s = e.target.closest('.slot.full'); if (s && phase() === 'cart' && !busy) drag = { s, i: +s.dataset.i, x: e.clientX, y: e.clientY, two: rack.querySelector('.slots').offsetHeight > s.offsetHeight * 1.6, to: -1, id: e.pointerId, on: false }; });
rack.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = drag.two ? e.clientY - drag.y : 0; // 두 줄로 놓인 선반에서는 위아래로도 옮긴다
  if (!drag.on) { if (Math.abs(dx) < 9) return; drag.on = true; drag.s.classList.add('drag'); try { drag.s.setPointerCapture(e.pointerId); } catch { /* 캡처가 안 돼도 끌기는 된다 */ } }
  drag.s.style.transform = `translate(${dx}px,${dy - 6}px)`; drag.to = -1;
  rack.querySelectorAll('.slot').forEach((el, i) => { const r = el.getBoundingClientRect(), me = i === drag.i, hit = !me && i < run.shelf.length && e.clientX > r.left && e.clientX < r.right && (!drag.two || (e.clientY > r.top && e.clientY < r.bottom)); el.classList.toggle('aim', hit); if (hit) drag.to = i; });
});
for (const t of ['pointerup', 'pointercancel']) rack.addEventListener(t, () => { if (!drag) return; const d = drag; drag = null; if (!d.on) return; d.s.dataset.drag = 1; if (t === 'pointerup' && d.to >= 0) { moveItem(run, d.i, d.to); Snd.click(); save(); } setTimeout(() => { rack.shown = ''; refresh(); }); });
let resizeT = 0; addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (phase() === 'route' && !busy) drawSheet(); fit(); }, 80); });
still.addEventListener?.('change', () => Scene.draw(performance.now()));

/* ----- 시작 화면의 표시판 ----- */
function titleBoard() { // 첫 화면: 표시판이 차르르 넘어가며 이름이 나타난다
  const any = () => Array.from({ length: CELLS }, () => Math.floor(Math.random() * 7)), k = any(); ['무', '임', '승', '차', UMB].forEach((c, i) => { k[5 + i] = c; }); Board.mark = null; holdSel = -1; Board.set(any()); Board.flipTo(k, { quiet: true });
}
setInterval(() => { if (run || document.hidden || calm() || dlg.open || Board.anim) return; const i = [0, 1, 2, 3, 4, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19][Math.floor(Math.random() * 15)], k = Board.keys.slice(); k[i] = (k[i] + 1 + Math.floor(Math.random() * 6)) % 7; Board.flipTo(k, { only: new Set([i]), quiet: true }); }, 1900);

function boot(d) {
  $('#bSet').innerHTML = svg(ICON.gear); $('#cap').innerHTML = svg(CONDUCTOR);
  if (d && d.keep) merge(d.keep); if (d && d.dest != null) { store.dest = d.dest; store.diff = d.diff || 'normal'; }
  if (d && d.run && d.run.v === 1) { run = upgrade(d.run); restore(); } else titleBoard();
  refresh(); requestAnimationFrame(t => Scene.frame(t));
  if (document.fonts && document.fonts.load) document.fonts.load('30px Musign', '무임승차').then(() => { Board.tiles.clear(); fit(); Board.kick(); }, () => {}); // 간판 글씨가 준비되면 표시판 글자를 다시 새긴다
  const q = location.search + location.hash; if (/[?&#]test/.test(q)) openTests(); else if (/[?&#]sim/.test(q)) openSim();
}
// 새 버전이 올라와 화면이 다시 열려도 하던 판을 이어 간다
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => JSON.parse(JSON.stringify({ run, dest: store.dest, diff: store.diff, keep: store })));
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
</script>
</body>
</html>
