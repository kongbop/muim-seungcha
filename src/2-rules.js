/* ============================================================
   (1) CONFIG: 모든 숫자. 난이도를 바꾸고 싶으면 여기만 고친다.
   ============================================================ */
const CONFIG = {
  rows: 4, cols: 5,
  startStamps: 5, slots: 5, maxSlots: 7,
  flips: 7, minFlips: 3, rounds: 3, holds: 2, darkLimit: 5,
  interest: 0.10, loopInterestCap: 0.3, // 순환선(9구간부터)의 이자는 라운드마다 운임의 30%까지. 없으면 이자만으로 끝없이 버틴다.
  stampPerRound: 1, stampPerStation: 2, leftoverPerStamp: 2, stampPerSkippedRound: 3, rerollCost: 1, callCost: [1, 2, 3], // 손님을 다시 부르는 값은 한 역에서 부를수록 오른다
  darkFrom: 4, tunnelBase: 1, tunnelStep: 0.5, // 터널은 이 구간부터 나온다. 그 앞은 짐을 갖추는 구간
  cartFit: 1, // 카트에서 선반과 어울리는 수하물로 채우는 자리 수
  line: { 3: 1, 4: 3, 5: 6 }, block: 2, full: 30,
  pityFrom: 3, pityLuck: 3, pityStep: 2,
  fares: [30, 80, 180, 340, 650, 1200, 2200, 4000], endlessGrowth: 1.7,
  difficulty: { easy: 0.8, normal: 1, hard: 1.25 },
  rarity: { c: 55, u: 32, r: 11, l: 2 },
  setNeed: 3, keyFlips: 3,
  fit: { own: 1, mate: 2, set: 3, tag: 0.3, clash: 0.3 }
};

/* ============================================================
   (2) DATA: 그림, 수하물, 합승객, 노선
   ============================================================ */
const SYMBOLS = [
  { id: 'tang', n: '귤', w: 20, v: 1 },
  { id: 'egg', n: '달걀', w: 19, v: 1 },
  { id: 'umb', n: '우산', w: 16, v: 2 },
  { id: 'lamp', n: '등불', w: 14, v: 3 },
  { id: 'clock', n: '시계', w: 12, v: 4 },
  { id: 'bag', n: '가방', w: 10, v: 6 },
  { id: 'moon', n: '초승달', w: 7, v: 9 }
];
const TANG = 0, EGG = 1, UMB = 2, LAMP = 3, CLOCK = 4, BAG = 5, MOON = 6, TUNNEL = 7;
const symName = i => i === TUNNEL ? '터널' : SYMBOLS[i].n;

const RARITY = { c: '흔함', u: '보통', r: '희귀', l: '전설' };
const TAGS = {
  food: { n: '먹거리', set: '라운드당 넘기기 +1' },
  light: { n: '빛', set: '터널이 절반만 나옴' },
  tool: { n: '도구', set: '라운드당 붙잡기 +1' },
  junk: { n: '잡동사니', set: '전체 배수 +0.5' }
};
const pct = x => Math.round(x * 100) + '%';

// v는 ★1, ★2, ★3의 값. d는 그 값을 설명하는 문장. s는 선반에 적는 짧은 이름.
const ITEMS = [
  { id: 'net', sym: TANG, n: '귤 한 망', t: 'food', r: 'c', p: 2, v: [1, 2, 4], d: v => `귤과 달걀의 그림값 +${v}` },
  { id: 'noodle', n: '가락국수 한 그릇', s: '가락국수', t: 'food', r: 'c', p: 3, v: [3, 5, 8], d: v => `라운드의 첫 넘기기 점수 ×${v}` },
  { id: 'tea', n: '식은 보리차', t: 'food', r: 'c', p: 2, v: [4, 7, 11], d: v => `바로 앞 넘기기가 꽝이면 이번 행운 +${v}` },
  { id: 'candy', n: '누룽지 사탕', t: 'food', r: 'u', p: 4, v: [2, 4, 6], d: v => `행운 +${v}` },
  { id: 'walnut', n: '호두과자 봉지', s: '호두과자', t: 'food', r: 'c', p: 3, v: [2, 4, 6], d: v => `역에 도착할 때 스탬프 +${v}` },
  { id: 'thermos', n: '보온병', t: 'food', r: 'r', p: 6, v: [2, 3, 4], d: v => `바로 양옆 칸에 있는 먹거리의 숫자를 ${v}배로` },
  { id: 'torch', dark: true, n: '손전등', t: 'light', r: 'c', p: 3, v: [2, 3, 5], d: v => `정전 한도 +${v}` },
  { id: 'oil', sym: LAMP, n: '등유 한 통', t: 'light', r: 'u', p: 4, v: [3, 6, 9], d: v => `등불 그림값 ×${v}` },
  { id: 'glow', dark: true, n: '야광 스티커', t: 'light', r: 'u', p: 4, v: [0.3, 0.6, 1], d: v => `이번 라운드에 나온 터널 1칸마다 전체 배수 +${v}` },
  { id: 'stars', sym: MOON, n: '별자리 지도', t: 'light', r: 'u', p: 4, v: [10, 16, 23], d: v => `초승달이 더 자주 나온다 (+${v})` },
  { id: 'shades', dark: true, n: '검은 안경', t: 'light', r: 'r', p: 4, v: [0.5, 0.75, 1], d: v => `정전이 나도 손에 든 토큰의 ${pct(v)}를 지킨다` },
  { id: 'wick', sym: LAMP, dark: true, n: '꺼지지 않는 심지', s: '심지', t: 'light', r: 'r', p: 5, v: [5, 9, 14], d: v => `등불로 점수가 나면 어둠이 0이 된다. 등불이 더 자주 나온다 (+${v})` },
  { id: 'umbrella', sym: UMB, n: '비닐우산', t: 'tool', r: 'u', p: 4, v: [1, 2, 4], d: v => `우산으로 점수가 난 라운드가 끝날 때마다 우산 그림값 +${v}` },
  { id: 'band', n: '고무줄', t: 'tool', r: 'c', p: 2, v: [2, 3, 5], d: v => `라운드당 붙잡기 +${v}` },
  { id: 'key', sym: CLOCK, n: '태엽 열쇠', t: 'tool', r: 'u', p: 4, v: [6, 11, 16], d: v => `시계가 더 자주 나온다 (+${v}). 시계로 점수가 나면 넘기기 +1 (라운드당 ${CONFIG.keyFlips}번)` },
  { id: 'weight', n: '문진', t: 'tool', r: 'u', p: 4, v: [2, 3, 5], d: v => `붙잡은 열의 칸이 들어간 모양의 점수 ×${v}` },
  { id: 'coupler', n: '연결기', t: 'tool', r: 'r', p: 6, v: [2, 3, 5], d: v => `한 번에 모양이 3개 이상 나오면 그 점수 ×${v}` },
  { id: 'hammer', n: '비상 망치', t: 'tool', r: 'r', p: 6, v: [1, 2, 3], d: v => `운임이 모자라면 지갑을 비우고 통과한다 (${v}번)` },
  { id: 'frame', n: '네모난 액자', t: 'junk', r: 'c', p: 3, v: [4, 8, 13], d: v => `2×2 묶음 배수 +${v}` },
  { id: 'platform', n: '긴 승강장 사진', s: '승강장 사진', t: 'junk', r: 'u', p: 4, v: [2, 4, 7], d: v => `가로줄 배수 +${v}` },
  { id: 'chimney', n: '굴뚝 모형', t: 'junk', r: 'u', p: 4, v: [1.5, 3, 5], d: v => `세로줄 배수 +${v}` },
  { id: 'scarf', n: '빗금 목도리', t: 'junk', r: 'u', p: 4, v: [2.5, 5, 8], d: v => `대각선 줄 배수 +${v}` },
  { id: 'bank', n: '양철 저금통', t: 'junk', r: 'u', p: 4, v: [0.1, 0.2, 0.35], d: v => `이자율 +${pct(v)}p` },
  { id: 'sticker', sym: BAG, n: '여행사 스티커', t: 'junk', r: 'u', p: 5, v: [6, 10, 15], d: v => `가방이 더 자주 나온다 (+${v}). 가방으로 점수가 난 라운드가 끝나면 스탬프 +1` },
  { id: 'timetable', n: '막차 시간표', t: 'junk', r: 'l', p: 9, v: [3, 5, 8], d: v => `정전 없이 라운드가 끝나면 마지막 넘기기 점수를 ${v}번 더 받는다` }
];
const ITEM = Object.fromEntries(ITEMS.map(i => [i.id, i]));

const COMPS = [
  { id: 'granny', n: '귤 파는 할머니', d: '귤과 달걀의 그림값 +1', q: '하나 까 줄까? 손은 따뜻하네.' },
  { id: 'mender', n: '우산 고치는 아저씨', d: '우산이 더 자주 나온다 (+5)', q: '살만 고치면 십 년은 더 씁니다.' },
  { id: 'keeper', n: '등대에서 온 아이', d: '등불이 더 자주 나온다 (+7)', q: '불은 원래 깜빡여야 안심돼요.' },
  { id: 'watch', n: '시계방 주인', d: '라운드당 넘기기 +1', q: '시간은 조금 더 드릴 수 있지요.' },
  { id: 'aunt', n: '짐이 많은 이모', d: '선반 +1칸', q: '거기 좀 비켜 봐, 이것도 올려야 돼.' },
  { id: 'guard', dark: true, n: '야간 경비원', d: '정전 한도 +1', q: '어두운 건 익숙합니다.' },
  { id: 'retired', n: '은퇴한 역무원', d: '다음 구간 운임 -30% (한 번)', q: '표는 내가 한 번 봐 드리지.', once: true },
  { id: 'stamps', n: '도장 수집가', d: '스탬프 +5 (한 번)', q: '이 역 도장, 두 개나 있어요.', once: true },
  { id: 'shadow', dark: true, n: '그림자 손님', d: '전체 배수 +0.5, 대신 터널이 더 자주 나온다 (+1)', q: '……옆에 앉아도 되지?', risk: true },
  { id: 'hasty', n: '성급한 여행자', d: '모든 줄과 2×2의 배수 +1, 대신 라운드당 넘기기 -2', q: '다음 역 아직이에요? 빨리 갑시다!', risk: true }
];
const COMP = Object.fromEntries(COMPS.map(c => [c.id, c]));

const ROUTES = [ // s는 노선도 옆에 적는 짧은 말
  { id: 'main', n: '본선', s: '', d: '특별한 규칙이 없습니다', fare: 1, rounds: 3 },
  { id: 'coast', n: '해안선', s: '초승달이 잦음', d: '초승달이 더 자주 나옵니다 (+7). 운임 +10%', fare: 1.1, rounds: 3 },
  { id: 'mountain', dark: true, n: '산악선', s: '배수 +0.5, 터널이 잦음', d: '전체 배수 +0.5, 대신 터널이 더 자주 나옵니다 (+1.5)', fare: 1, rounds: 3 },
  { id: 'express', n: '급행선', s: '라운드 2번', d: '라운드 2번, 운임 -40%, 도착하면 스탬프 +3', fare: 0.6, rounds: 2, stamps: 3 },
  { id: 'snow', n: '설원선', s: '열 하나가 얼어붙음', d: '라운드마다 열 하나가 얼어 2·3번째 넘기기에서 움직이지 않고, 그때는 붙잡기를 못 씁니다. 도착하면 스탬프 +2', fare: 1, rounds: 3, stamps: 2 },
  { id: 'local', n: '완행선', s: '라운드 4번, 이자 없음', d: '라운드 4번, 이자 없음, 운임 +10%', fare: 1.1, rounds: 4 }
];
const ROUTE = Object.fromEntries(ROUTES.map(r => [r.id, r]));
// 서로 힘을 키워 주는 짝: 수하물, 합승객, 노선. 한쪽에만 적으면 된다. 둘이 같이 있을 때 효과가 따로일 때보다 10% 넘게 커지는 것만 적었다.
const MATES = {
  thermos: ['net', 'noodle', 'tea', 'candy', 'walnut'], candy: ['coupler', 'frame'], tea: ['coupler', 'frame'], coupler: ['frame', 'timetable'], noodle: ['timetable', 'hasty'],
  oil: ['wick', 'keeper'], wick: ['keeper', 'glow', 'shadow', 'mountain'], torch: ['glow', 'shadow', 'mountain'], stars: ['coast'],
  band: ['weight', 'chimney'], weight: ['chimney'], umbrella: ['mender']
};
const isMate = (a, b) => (MATES[a] || []).includes(b) || (MATES[b] || []).includes(a);
const matesOf = (run, id) => [...run.shelf.map(x => x.id), ...Object.keys(run.comps)].filter(x => isMate(id, x)); // 지금 가진 것 가운데 id의 짝
// 승차권: 누군가 두고 내린 표. how를 채우면 얻고, 새로 탈 때 한 장을 골라 그 판의 규칙을 바꾼다.
const PASSES = [
  { id: 'none', n: '표 없음', d: '기본 규칙 그대로 탑니다' },
  { id: 'stand', n: '입석표', d: '시작 스탬프 +4, 대신 선반 -1칸', how: '3번째 역에 도착하기', stamps: 4, slots: -1 },
  { id: 'student', n: '학생 할인권', d: '운임 -25%, 대신 이자 없음', how: '라운드를 2번 이상 남기고 일찍 출발하기', fare: 0.75, noInterest: true },
  { id: 'oneway', n: '편도표', d: '행운 +1, 대신 라운드당 붙잡기 -2', how: '붙잡기를 한 번도 쓰지 않고 4번째 역에 도착하기', luck: 1, holds: -2 },
  { id: 'night', n: '심야 승차권', d: '전체 배수 +0.3, 대신 터널이 1구간부터 나오고 정전 한도 -1', how: '정전을 한 번도 겪지 않고 6번째 역에 도착하기', bonus: 0.3, limit: -1, darkFrom: 1 },
  { id: 'group', n: '단체표', d: '손님 한 명을 태우고 출발, 대신 라운드당 넘기기 -1', how: '6번째 역에 도착하기', guest: true, flips: -1 },
  { id: 'sleeper', n: '침대칸표', d: '구간마다 라운드 +1, 대신 라운드당 넘기기 -2, 운임 +40%', how: '종점에 도착하기', rounds: 1, flips: -2, fare: 1.4 }
];
const PASS = Object.fromEntries(PASSES.map(p => [p.id, p]));
const passOf = run => PASS[run.pass] || PASS.none;
const PASS_WHEN = { // 역에 도착한 순간에 확인한다. o는 arrive()의 결과
  stand: r => r.sec >= 3, student: (r, o) => o.skipped >= 2, oneway: r => r.sec >= 4 && r.held === 0,
  night: r => r.sec >= 6 && r.blackouts === 0, group: r => r.sec >= 6, sleeper: r => r.sec >= 8
};
const passesEarned = (run, o) => PASSES.filter(p => PASS_WHEN[p.id] && PASS_WHEN[p.id](run, o)).map(p => p.id);
const STATIONS = ['안개나루', '솔고개', '억새울', '물그림자', '긴다리', '눈섬', '새벽골'];

/* ============================================================
   (3) 규칙: 화면을 건드리지 않는 함수
   run 객체 하나에 한 판의 모든 상태가 들어 있고, 그대로 JSON으로 저장된다.
   ============================================================ */
const CELLS = CONFIG.rows * CONFIG.cols;
const seedToInt = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h | 0; };
// 난수는 반드시 이 함수로만 뽑는다. 같은 씨앗에 같은 선택이면 같은 판이 된다.
function rnd(run) {
  run.rng = (run.rng + 0x6D2B79F5) | 0;
  let t = Math.imul(run.rng ^ (run.rng >>> 15), 1 | run.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rint = (run, n) => Math.floor(rnd(run) * n);
const pickSome = (run, list, n) => { const a = list.slice(), out = []; while (out.length < n && a.length) out.push(a.splice(rint(run, a.length), 1)[0]); return out; };

function newRun({ seed, dest = '집', diff = 'normal', pass = 'none' }) {
  const p = PASS[pass] || PASS.none;
  return {
    v: 1, seed, rng: seedToInt(seed), dest, diff, pass: p.id,
    sec: 1, round: 0, route: 'main', phase: 'cart',
    wallet: 0, stamps: CONFIG.startStamps + (p.stamps || 0), shelf: [], slots: CONFIG.slots + (p.slots || 0),
    comps: {}, umb: 0, fareCut: 0, miss: 0, keep: null, held: 0,
    offer: [], rd: null, last: null, best: 0, bestText: '', flips: 0, blackouts: 0
  };
}
// 첫 화면을 연다. 단체표는 카트보다 손님을 먼저 고른다.
function openRun(run) {
  if (passOf(run).guest) { run.phase = 'guest'; run.offer = rollComps(run); } else openCart(run);
}

// 터널은 CONFIG.darkFrom 구간부터 나오고, 뒤로 갈수록 잦아진다. 그 전에는 터널이 있어야 쓸모 있는 것(dark)도 나오지 않는다.
const darkFrom = run => passOf(run).darkFrom || CONFIG.darkFrom;
const tunnelAt = (run, sec = run.sec) => sec < darkFrom(run) ? 0 : CONFIG.tunnelBase + CONFIG.tunnelStep * Math.max(0, sec - CONFIG.darkFrom);
const inPlay = (run, x, sec = run.sec) => !x.dark || sec >= darkFrom(run);

// 지금 적용되는 모든 효과를 한곳에서 합친다. 더하기를 먼저, 곱하기를 나중에.
function calc(run, route = run.route) {
  const w = SYMBOLS.map(s => s.w), v = SYMBOLS.map(s => s.v);
  const c = id => run.comps[id] || 0;
  const tags = { food: 0, light: 0, tool: 0, junk: 0 };
  for (const it of run.shelf) tags[ITEM[it.id].t]++;
  const set = t => tags[t] >= CONFIG.setNeed;
  const val = id => { // 선반에 있으면 ★에 맞는 값, 없으면 0. 보온병 옆 먹거리는 곱해진다.
    const i = run.shelf.findIndex(x => x.id === id); if (i < 0) return 0;
    let q = ITEM[id].v[run.shelf[i].lv - 1];
    if (ITEM[id].t === 'food' && id !== 'thermos')
      for (const nb of [run.shelf[i - 1], run.shelf[i + 1]]) if (nb && nb.id === 'thermos') q *= ITEM.thermos.v[nb.lv - 1];
    return q;
  };
  const fruit = val('net') + c('granny');
  v[TANG] += fruit; v[EGG] += fruit; v[UMB] += run.umb;
  v[LAMP] *= val('oil') || 1;
  w[UMB] += 5 * c('mender');
  w[LAMP] += 7 * c('keeper') + val('wick');
  w[MOON] += val('stars') + (route === 'coast' ? 7 : 0);
  w[BAG] += val('sticker'); w[CLOCK] += val('key');
  let tw = tunnelAt(run) && tunnelAt(run) + c('shadow') + (route === 'mountain' ? 1.5 : 0);
  if (set('light')) tw *= 0.5;
  const hasty = c('hasty'), p = passOf(run);
  return {
    w, v, tw, total: w.reduce((a, b) => a + b, 0) + tw, tags,
    bonus: 0.5 * c('shadow') + (route === 'mountain' ? 0.5 : 0) + (set('junk') ? 0.5 : 0) + (p.bonus || 0),
    glow: val('glow'),
    add: { h: val('platform') + hasty, v: val('chimney') + hasty, d: val('scarf') + hasty, b: val('frame') + hasty },
    first: val('noodle') || 1, coupler: val('coupler') || 1, weight: val('weight') || 1,
    luck: val('candy') + (p.luck || 0), tea: val('tea'),
    flips: Math.max(CONFIG.minFlips, CONFIG.flips + c('watch') - 2 * hasty + (set('food') ? 1 : 0) + (p.flips || 0)),
    holds: Math.max(0, CONFIG.holds + val('band') + (set('tool') ? 1 : 0) + (p.holds || 0)),
    limit: CONFIG.darkLimit + val('torch') + c('guard') + (p.limit || 0),
    interest: route === 'local' || p.noInterest ? 0 : CONFIG.interest + val('bank'),
    keep: val('shades'), key: val('key') ? CONFIG.keyFlips : 0, wick: val('wick') > 0,
    umbGain: val('umbrella'), sticker: val('sticker') > 0, encore: val('timetable'), walnut: val('walnut')
  };
}

const baseFare = sec => sec <= 8 ? CONFIG.fares[sec - 1] : CONFIG.fares[7] * Math.pow(CONFIG.endlessGrowth, sec - 8);
const fareAt = (run, sec, route = 'main', cut = 0) =>
  Math.ceil(baseFare(sec) * CONFIG.difficulty[run.diff] * ROUTE[route].fare * (passOf(run).fare || 1) * (1 - cut) - 1e-9);
const fareFor = (run, route = run.route) => fareAt(run, run.sec, route, run.fareCut);
const roundsFor = (run, route = run.route) => ROUTE[route].rounds + (passOf(run).rounds || 0);

const NEAR = Array.from({ length: CELLS }, (_, i) => {
  const r = Math.floor(i / CONFIG.cols), c = i % CONFIG.cols, o = [];
  if (r > 0) o.push(i - CONFIG.cols); if (r < CONFIG.rows - 1) o.push(i + CONFIG.cols);
  if (c > 0) o.push(i - 1); if (c < CONFIG.cols - 1) o.push(i + 1);
  return o;
});
function drawBoard(run, s, luck, prev, held) {
  const b = new Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    if (held >= 0 && i % CONFIG.cols === held) { b[i] = prev[i]; continue; }
    let x = rnd(run) * s.total, k = 0;
    while (k < TUNNEL && (x -= s.w[k]) >= 0) k++;
    b[i] = k;
  }
  for (let n = 0; n < luck; n++) { // 행운: 무작위 칸이 이웃 그림을 따라 한다
    const i = rint(run, CELLS), nb = NEAR[i], j = nb[rint(run, nb.length)];
    if ((held >= 0 && i % CONFIG.cols === held) || b[i] === TUNNEL || b[j] === TUNNEL) continue;
    b[i] = b[j];
  }
  return b;
}

const DIRS = [['h', 0, 1], ['v', 1, 0], ['d', 1, 1], ['d', 1, -1]];
function findShapes(b) {
  const R = CONFIG.rows, C = CONFIG.cols, out = [];
  const at = (r, c) => r >= 0 && r < R && c >= 0 && c < C ? b[r * C + c] : -1;
  for (const [kind, dr, dc] of DIRS) for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const s = at(r, c);
    if (s === TUNNEL || at(r - dr, c - dc) === s) continue; // 줄의 시작 칸에서만 센다
    const cells = [];
    for (let y = r, x = c; at(y, x) === s; y += dr, x += dc) cells.push(y * C + x);
    if (cells.length >= 3) out.push({ kind, len: cells.length, sym: s, cells });
  }
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
    const i = r * C + c, s = b[i];
    if (s !== TUNNEL && b[i + 1] === s && b[i + C] === s && b[i + C + 1] === s) out.push({ kind: 'b', len: 4, sym: s, cells: [i, i + 1, i + C, i + C + 1] });
  }
  if (b[0] !== TUNNEL && b.every(x => x === b[0])) out.push({ kind: 'f', len: CELLS, sym: b[0], cells: b.map((_, i) => i) });
  return out;
}
const KIND = { h: '가로', v: '세로', d: '대각선', b: '2×2', f: '만석' };
const shapeName = x => x.kind === 'b' ? '2×2 묶음' : x.kind === 'f' ? '만석' : `${KIND[x.kind]} ${x.len}칸`;

// 모양별 점수를 더하고, 전체 배수와 곱하기 효과를 곱한 뒤, 맨 끝에서 한 번만 버린다
function scoreBoard(b, s, { held = -1, seen = 0, first = false } = {}) {
  const shapes = findShapes(b); let sum = 0;
  for (const x of shapes) {
    x.val = s.v[x.sym];
    x.mult = x.kind === 'f' ? CONFIG.full : x.kind === 'b' ? CONFIG.block + s.add.b : CONFIG.line[x.len] + s.add[x.kind];
    x.by = held >= 0 && s.weight > 1 && x.cells.some(i => i % CONFIG.cols === held) ? s.weight : 1;
    x.pts = x.val * x.mult * x.by; sum += x.pts;
  }
  const steps = [], all = 1 + s.bonus + s.glow * seen; let pay = sum;
  if (shapes.length) {
    if (all !== 1) { pay *= all; steps.push(['전체 배수', all]); }
    if (first && s.first > 1) { pay *= s.first; steps.push(['첫 넘기기', s.first]); }
    if (shapes.length >= 3 && s.coupler > 1) { pay *= s.coupler; steps.push(['연결기', s.coupler]); }
  }
  return { shapes, sum, steps, pay: Math.floor(pay + 1e-9) };
}

const pityOf = run => run.miss >= CONFIG.pityFrom ? CONFIG.pityLuck + CONFIG.pityStep * (run.miss - CONFIG.pityFrom) : 0;

function openCart(run) { run.phase = 'cart'; run.offer = rollCart(run); }
function startRound(run) {
  const s = calc(run);
  run.phase = 'flip';
  run.rd = {
    left: s.flips, holds: s.holds, hand: 0, gauge: 0, seen: 0, done: 0, key: 0, last: 0,
    umb: false, bag: false, black: false, lost: 0, cols: [],
    ice: run.route === 'snow' ? rint(run, CONFIG.cols) : -1,
    board: run.rd ? run.rd.board : null
  };
}
const iceNow = rd => rd.ice >= 0 && rd.done >= 1 && rd.done < 3; // 2번째와 3번째 넘기기
const canHold = rd => rd.done >= 1 && rd.holds > 0 && !iceNow(rd);

// 넘기기 한 번. 기획서 7장의 순서 그대로.
function flip(run, hold = -1) {
  const rd = run.rd, s = calc(run);
  if (!rd || rd.black || rd.left <= 0) return null;
  let held = -1; const iced = iceNow(rd);
  if (iced) held = rd.ice; else if (hold >= 0 && canHold(rd)) { held = hold; rd.holds--; run.held = (run.held || 0) + 1; }
  const pity = pityOf(run), luck = s.luck + (run.miss > 0 ? s.tea : 0) + pity;
  const prev = rd.board, board = drawBoard(run, s, luck, prev, held);   // 1) 뽑기 2) 행운
  rd.left--; rd.done++; rd.board = board; run.flips++;
  const tunnels = board.filter(x => x === TUNNEL).length;               // 3) 터널
  rd.gauge += tunnels; rd.seen += tunnels;
  const ev = { board, prev, held, iced, luck, pity, tunnels, first: rd.done === 1, black: false };
  if (rd.gauge >= s.limit) {                                            // 4) 정전
    const kept = Math.floor(rd.hand * s.keep + 1e-9);
    ev.black = rd.black = true; ev.lost = rd.lost = rd.hand - kept; rd.hand = kept; run.blackouts++;
    return ev;
  }
  const sc = scoreBoard(board, s, { held, seen: rd.seen, first: ev.first }); // 5) 점수
  Object.assign(ev, sc);
  rd.hand += sc.pay; rd.last = sc.pay;
  run.miss = sc.shapes.length ? 0 : run.miss + 1;                       // 6) 연속 꽝
  const has = k => sc.shapes.some(x => x.sym === k);                    // 7) 점수가 난 뒤
  if (has(UMB)) rd.umb = true;
  if (has(BAG)) rd.bag = true;
  if (has(LAMP) && s.wick && rd.gauge > 0) { rd.gauge = 0; ev.wick = true; }
  if (has(CLOCK) && rd.key < s.key) { rd.key++; rd.left++; ev.key = true; }
  rd.cols = sc.shapes.filter(x => x.kind === 'v').map(x => x.cells[0] % CONFIG.cols);
  if (sc.pay > run.best) { const x = sc.shapes.reduce((a, b) => b.pts > a.pts ? b : a), n = sc.shapes.length - 1; run.best = sc.pay; run.bestText = `${symName(x.sym)} ${shapeName(x)}${n ? ` 외 ${n}개` : ''}`; }
  return ev;
}

// 다음 넘기기에서 정전될 확률 (붙잡은 열의 터널은 확정, 나머지는 이항분포)
function blackoutChance(run, hold = -1) {
  const rd = run.rd, s = calc(run); if (!rd || rd.left <= 0) return 0;
  const col = iceNow(rd) ? rd.ice : hold >= 0 && canHold(rd) ? hold : -1;
  let n = CELLS, sure = 0;
  if (col >= 0) { n -= CONFIG.rows; for (let r = 0; r < CONFIG.rows; r++) if (rd.board[r * CONFIG.cols + col] === TUNNEL) sure++; }
  const need = s.limit - rd.gauge - sure, p = s.tw / s.total;
  if (need <= 0) return 1;
  let q = Math.pow(1 - p, n), cum = q;
  for (let i = 1; i < need; i++) { q = q * (n - i + 1) / i * p / (1 - p); cum += q; }
  return Math.max(0, 1 - cum);
}
const stopStamps = rd => rd.black ? 0 : Math.floor(rd.left / CONFIG.leftoverPerStamp);

function interestOn(run, w, s = calc(run)) { // 지갑에 w가 있을 때 붙는 이자. 순환선에서는 운임의 30%까지
  const n = Math.floor(w * s.interest + 1e-9), cap = run.sec > 8 ? Math.floor(fareFor(run) * CONFIG.loopInterestCap) : Infinity;
  return n > cap ? { n: cap, capped: true } : { n };
}
// 지금 라운드를 끝내면 지갑이 얼마가 되는지. 정산과 화면의 예고가 이 계산을 함께 쓴다.
function settleOf(run, s = calc(run)) {
  const rd = run.rd, o = { black: rd.black, lost: rd.lost, hand: rd.hand, rate: s.interest, encoreN: s.encore };
  o.encore = !rd.black && s.encore ? s.encore * rd.last : 0;
  const w = run.wallet + rd.hand + o.encore, i = interestOn(run, w, s); o.interest = i.n; if (i.capped) o.capped = true;
  o.wallet = w + o.interest; return o;
}
function endRound(run) { // 라운드 정산
  const rd = run.rd, s = calc(run), o = settleOf(run, s); run.wallet = o.wallet;
  o.base = CONFIG.stampPerRound; o.left = stopStamps(rd); o.sticker = rd.bag && s.sticker ? 1 : 0;
  run.stamps += o.base + o.left + o.sticker;
  o.umb = rd.umb ? s.umbGain : 0; run.umb += o.umb;
  run.round++; run.last = o; run.phase = 'settle';
  return o;
}
const roundsLeft = run => roundsFor(run) - run.round;
const canLeave = run => run.phase === 'settle' && roundsLeft(run) > 0 && run.wallet >= fareFor(run);

function arrive(run) { // 운임을 내고 역에 도착. 모자라면 게임 오버.
  const fare = fareFor(run), s = calc(run), skipped = roundsLeft(run), o = { fare, skipped, hammer: false };
  if (run.wallet < fare) {
    const h = run.shelf.find(x => x.id === 'hammer');
    if (!h) { run.phase = 'over'; run.last = { fare, short: fare - run.wallet }; return null; }
    h.used = (h.used || 0) + 1; o.hammer = true; o.hammerLeft = ITEM.hammer.v[h.lv - 1] - h.used;
    if (o.hammerLeft <= 0) run.shelf = run.shelf.filter(x => x !== h);
    run.wallet = 0;
  } else run.wallet -= fare;
  o.station = CONFIG.stampPerStation; o.skip = skipped * CONFIG.stampPerSkippedRound; o.route = ROUTE[run.route].stamps || 0; o.walnut = s.walnut;
  run.stamps += o.station + o.skip + o.route + o.walnut;
  run.fareCut = 0; run.last = o;
  if (run.sec === 8) { run.phase = 'end'; run.offer = []; }
  else { run.phase = 'arrive'; run.offer = rollComps(run); }
  return o;
}
function continueLoop(run) { // 엔딩 뒤 순환선: 8번째 역에서도 손님을 태우고 이어 간다
  run.phase = 'arrive'; run.offer = rollComps(run);
}
const rollComps = (run, seen = []) => pickSome(run, COMPS.filter(c => (c.id !== 'aunt' || run.slots < CONFIG.maxSlots) && !seen.includes(c.id) && inPlay(run, c, run.phase === 'guest' ? run.sec : run.sec + 1)).map(c => c.id), 3);
const callCost = run => CONFIG.callCost[Math.min(run.calls || 0, CONFIG.callCost.length - 1)];
function callComps(run) { // 다른 손님 부르기. 방금 본 셋은 빼고 새로 온다
  const n = callCost(run); if (run.stamps < n) return false;
  run.stamps -= n; run.calls = (run.calls || 0) + 1; run.offer = rollComps(run, run.offer); return true;
}
function takeComp(run, id) {
  if (id === 'aunt') run.slots = Math.min(CONFIG.maxSlots, run.slots + 1);
  else if (id === 'retired') run.fareCut = 0.3;
  else if (id === 'stamps') run.stamps += 5;
  run.comps[id] = (run.comps[id] || 0) + 1; run.calls = 0;
  if (run.phase === 'guest') return openCart(run); // 단체표: 1구간을 떠나기 전에 태운 손님
  run.sec++; run.phase = 'route'; run.offer = pickSome(run, ROUTES.filter(r => inPlay(run, r)).map(r => r.id), 2);
}
function takeRoute(run, id) { run.route = id; run.round = 0; openCart(run); }

// 선반과 얼마나 어울리는지: 같은 것(★), 짝, 모으는 묶음 순서로 크다
function fitOf(run, id) {
  const F = CONFIG.fit, it = ITEM[id]; if (owned(run, id)) return F.own;
  const same = run.shelf.filter(x => ITEM[x.id].t === it.t).length, n = (matesOf(run, id).length ? F.mate : 0) + (same >= 2 ? F.set : same ? F.tag : 0);
  return it.sym != null && run.shelf.some(x => ITEM[x.id].sym != null && ITEM[x.id].sym !== it.sym) ? n * F.clash : n; // 다른 그림을 키우는 것은 덜 어울린다
}
function rollCart(run) {
  let pool = ITEMS.filter(i => { const o = owned(run, i.id); return o ? o.lv < 3 : i.id === run.keep || inPlay(run, i); }); const out = [];
  const kept = pool.some(i => i.id === run.keep) ? run.keep : (run.keep = null), at = Math.max(0, run.offer.indexOf(kept)); // 맡겨 둔 수하물은 있던 자리에 그대로 남는다
  if (kept) pool = pool.filter(i => i.id !== kept);
  const draw = w => { const list = pool.filter(i => w(i) > 0); if (!list.length) return false; let x = rnd(run) * list.reduce((a, i) => a + w(i), 0), k = 0; while (k < list.length - 1 && (x -= w(list[k])) >= 0) k++; out.push(list[k].id); pool = pool.filter(i => i !== list[k]); return true; };
  for (let i = 0; i < CONFIG.cartFit && run.shelf.length; i++) draw(i => CONFIG.rarity[i.r] * fitOf(run, i.id)); // 앞자리는 선반과 어울리는 것으로
  while (out.length < (kept ? 2 : 3) && draw(i => CONFIG.rarity[i.r]));
  if (kept) out.splice(at, 0, kept);
  return out;
}
function keepItem(run, id) { run.keep = run.keep === id || !run.offer.includes(id) ? null : id; } // 한 번에 하나. 다시 누르면 풀린다
const owned = (run, id) => run.shelf.find(x => x.id === id);
const buyBlock = (run, id) => { const o = owned(run, id); return o && o.lv >= 3 ? 'max' : run.stamps < ITEM[id].p ? 'stamps' : !o && run.shelf.length >= run.slots ? 'full' : ''; };
function buy(run, id) {
  if (buyBlock(run, id)) return false;
  run.stamps -= ITEM[id].p; const o = owned(run, id);
  if (o) o.lv++; else run.shelf.push({ id, lv: 1 });
  run.offer = run.offer.map(x => x === id ? null : x); if (run.keep === id) run.keep = null;
  return true;
}
const sellPrice = it => Math.floor(ITEM[it.id].p * it.lv / 2);
function sell(run, i) { const it = run.shelf[i]; if (!it) return 0; const p = sellPrice(it); run.stamps += p; run.shelf.splice(i, 1); return p; }
// 선반이 가득 찼을 때: 하나를 팔고 그 자리에 새 수하물을 올린다
const canSwap = (run, i, id) => !!run.shelf[i] && !owned(run, id) && run.offer.includes(id) && run.stamps + sellPrice(run.shelf[i]) >= ITEM[id].p;
function swap(run, i, id) {
  if (!canSwap(run, i, id)) return false; const it = run.shelf[i];
  run.stamps += sellPrice(it) - ITEM[id].p; run.shelf[i] = { id, lv: 1 };
  run.offer = run.offer.map(x => x === id ? null : x); if (run.keep === id) run.keep = null;
  return true;
}
function reroll(run) { if (run.stamps < CONFIG.rerollCost) return false; run.stamps -= CONFIG.rerollCost; run.offer = rollCart(run); return true; }
function moveItem(run, from, to) { const [x] = run.shelf.splice(from, 1); run.shelf.splice(to, 0, x); }

/* ----- 자체 테스트 (기획서 16장) ----- */
const CODE = { 귤: 0, 알: 1, 우: 2, 등: 3, 시: 4, 가: 5, 달: 6, 터: 7 };
const TESTS = [
  ['귤알우등시/가달귤알우/등시가달귤/알우등시가', 0],
  ['귤귤귤등시/가달알우등/등시가달알/알우등시가', 1],
  ['우우우우우/가달알등시/등시가달알/알귤등시가', 12],
  ['달귤알등시/달가우등귤/달시가알우/달우등시가', 27],
  ['귤알우등가/달시시귤알/우시시가달/알우등귤가', 8],
  ['귤알우시가/등등등달알/등등등가귤/알우시귤달', 18],
  ['가알우등시/귤가달우알/등시가달귤/알우등시알', 6],
  ['우우터우우/가달알등시/등시가달알/알귤등시가', 0],
  ['귤귤귤귤귤/귤귤귤귤귤/귤귤귤귤귤/귤귤귤귤귤', 109],
  ['우우우우우/가달알등시/등시가달알/알귤등시가', 24, { shelf: ['platform'], comps: { shadow: 1 }, t: '긴 승강장 사진, 그림자 손님' }],
  ['귤알우시가/등등등달알/등등등가귤/알우시귤달', 108, { shelf: ['oil', 'coupler'], t: '등유 한 통, 연결기' }],
  ['귤귤귤등시/가달알우등/등시가달알/알우등시가', 18, { shelf: ['net', 'thermos', 'noodle'], first: true, t: '첫 넘기기, 귤 한 망·보온병·가락국수' }],
  ['달귤알등시/달가우등귤/달시가알우/달우등시가', 54, { shelf: ['weight'], held: 0, t: '맨 왼쪽 열 붙잡음, 문진' }]
];
function runTest([text, want, o = {}]) {
  const run = newRun({ seed: 'test' });
  run.shelf = (o.shelf || []).map(id => ({ id, lv: 1 })); run.comps = o.comps || {};
  const b = [...text.replace(/\//g, '')].map(c => CODE[c]);
  const got = scoreBoard(b, calc(run), { held: o.held ?? -1, first: !!o.first }).pay;
  return { text, want, got, note: o.t || '없음', ok: got === want };
}
const STAT_TESTS = [[0, 56, 1, 1.96, 0.05], [4, 78.5, 1, 4.66, 0.1], [8, 90, 1, 7.88, 0.15]];
function statTest(luck, n, seed = 'stat') {
  const run = newRun({ seed: seed + luck }); run.sec = CONFIG.darkFrom; const s = calc(run); let hit = 0, sum = 0; // 터널이 막 나오기 시작하는 구간
  for (let i = 0; i < n; i++) { const r = scoreBoard(drawBoard(run, s, luck, null, -1), s); if (r.shapes.length) hit++; sum += r.pay; }
  return { hit: hit / n * 100, avg: sum / n };
}

/* ----- 자동 플레이 (기획서 16장): 0 아무것도 안 삼, 1 아무거나 삼, 2 계획적으로 삼 ----- */
const BOT_NAMES = ['아무것도 안 삼', '아무거나 삼', '계획적으로 삼'];
function botShop(run, mode) {
  if (mode === 0) return;
  if (mode === 1) { const a = run.offer.filter(id => !buyBlock(run, id)); if (a.length) buy(run, a[rint(run, a.length)]); return; }
  for (let tries = 0; ; tries++) {
    for (;;) {
      const tags = calc(run).tags; let best = null, bs = 0;
      for (const id of run.offer) { if (!id || buyBlock(run, id)) continue; const sc = owned(run, id) ? 100 : 10 * tags[ITEM[id].t] + 1; if (sc > bs) { bs = sc; best = id; } }
      if (!best) break; buy(run, best);
    }
    if (run.stamps < 5 || tries >= 3) break;
    reroll(run);
  }
}
function botRun(mode, seed) { // 몇 번째 역까지 통과했는지 돌려준다
  const run = newRun({ seed }); openCart(run);
  for (;;) {
    botShop(run, mode); startRound(run); const rd = run.rd, s = calc(run), p = s.tw / s.total;
    while (rd.left > 0 && !rd.black) {
      let hold = -1;
      if (mode === 2 && rd.done) {
        let q = Math.pow(1 - p, CELLS), cum = q; const need = s.limit - rd.gauge;
        for (let i = 1; i < need; i++) { q = q * (CELLS - i + 1) / i * p / (1 - p); cum += q; }
        const pb = Math.max(0, 1 - cum);
        if (rd.hand > 0 && pb * (1 - s.keep) * rd.hand > (1 - pb) * rd.hand / rd.done) break;
        if (rd.cols.length && canHold(rd)) hold = rd.cols[rd.cols.length - 1];
      }
      flip(run, hold);
    }
    endRound(run);
    if (roundsLeft(run) > 0) { openCart(run); continue; }
    if (!arrive(run)) return run.sec - 1;
    if (run.phase === 'end') return 8;
    takeComp(run, run.offer[rint(run, run.offer.length)]);
    takeRoute(run, run.offer[rint(run, 2)]);
  }
}
