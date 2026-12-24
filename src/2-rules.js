/* ============================================================
   (1) CONFIG: 모든 숫자. 난이도를 바꾸고 싶으면 여기만 고친다.
   ============================================================ */
const CONFIG = {
  rows: 4, cols: 5,
  startStamps: 5, slots: 7, maxSlots: 10,
  flips: 7, minFlips: 3, rounds: 3, holds: 2, darkLimit: 5,
  interest: 0.10, loopInterestCap: 0.3, // 종점 뒤(9구간부터)의 이자는 라운드마다 운임의 30%까지. 없으면 이자만으로 끝없이 버틴다.
  stampPerRound: 1, stampPerStation: 2, leftoverPerStamp: 2, leftoverMax: 5, stampPerSkippedRound: 3, stampAlone: 2,
  rerollCost: 1, rerollStep: 3, callStep: 2, // 카트는 한 번에 3번 넘게 부르면, 손님은 뒤쪽 역으로 갈수록 비싸진다
  darkFrom: 4, tunnelBase: 1, tunnelStep: 0.5, tunnelSpace: 0.25, // 터널은 이 구간부터 나온다. 그 앞은 짐을 갖추는 구간. 종점 뒤로는 천천히 늘어난다
  cartSize: 3, cartFit: 1, cartOwn: 0.35, snack: true, varChance: 0.13, varFrom: 2, // 진열: 어울리는 것 한 자리, 가끔 가진 것(★) 한 자리, 나머지는 아무거나, 그리고 간식 한 자리
  line: { 3: 1, 4: 3, 5: 6 }, block: 2, zig: 4, cross: 5, full: 30, bigShapes: true,
  pityFrom: 3, pityLuck: 3, pityStep: 2,
  fares: [30, 80, 200, 420, 920, 2050, 4650, 10600], spaceGrowth: 2, mirrorGrowth: 2.2, // 종점 뒤로 역마다 몇 배가 되는지: 우주로 나아갈 때, 우주 끝을 지난 뒤
  oldFares: [30, 80, 180, 340, 650, 1200, 2200, 4000], // 선반이 5칸이던 때 시작한 판은 그때의 운임으로 끝까지 간다
  difficulty: { easy: 0.7, normal: 1, hard: 1.35 },
  prev: { fares: [30, 80, 200, 420, 900, 1950, 4200, 9200], difficulty: { easy: 0.8, normal: 1, hard: 1.25 } }, // 꾸러미가 생기기 전에 시작한 판의 운임. 하던 판의 운임이 도중에 오르지 않게 그대로 둔다
  rarity: { c: 55, u: 32, r: 11, l: 2 },
  setNeed: 3, setBig: 5, manyRings: 3, stampCellCap: 3, sparkCellCap: 3, flipCap: 99, ringCap: 30,
  packs: true, packFare: 0.2, // 꾸러미 하나를 합치는 값: 그 구간 운임의 이만큼. 만들 때마다 이만큼씩 더 비싸진다
  fit: { own: 1, mate: 2, set: 3, tag: 0.3, clash: 0.3, pack: 6 } // 카트의 앞자리에 잘 나오는 정도: pack은 가진 것과 합칠 수 있는 짝
};

/* ============================================================
   (2) DATA: 그림, 수하물, 간식, 합승객, 노선, 승차권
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
const WARM = [TANG, EGG, LAMP, BAG]; // 주황 신호등이 울리는 그림. 나머지(우산, 시계, 초승달)는 파란 신호등
// 특수 칸: 그림 위에 덧붙는 효과. 점수가 난 모양에 들어 있어야 듣는다.
const GOLD = 1, STAMP = 2, ECHO = 3, SPARK = 4;
const CELL = { [GOLD]: { n: '금빛 칸', d: '1칸마다 그 모양의 점수 +100%' }, [STAMP]: { n: '도장 칸', d: '점수가 나면 스탬프 +1' }, [ECHO]: { n: '메아리 칸', d: '그 모양이 한 번 더 울린다' }, [SPARK]: { n: '전지 칸', d: '점수가 나면 버튼 수하물 1개 충전' } };

const RARITY = { c: '흔함', u: '보통', r: '희귀', l: '전설', b: '꾸러미' };
const TAGS = {
  food: { n: '먹거리', set: '라운드당 넘기기 +1', big: '라운드당 넘기기 +3' },
  light: { n: '빛', set: '등불과 초승달의 그림값 +3, 터널이 절반만 나옴', big: '등불과 초승달의 그림값 +10, 터널이 절반만 나옴' },
  tool: { n: '도구', set: '라운드당 붙잡기 +1', big: '라운드당 붙잡기 +3' },
  junk: { n: '잡동사니', set: '전체 배수 +0.5', big: '전체 배수 +1.5' }
};
const pct = x => Math.round(x * 100) + '%';

// 수하물. v는 ★1, ★2, ★3의 값, d는 그 값을 설명하는 문장, s는 선반에 적는 짧은 이름.
// f(s, v, c)는 선반에 있는 동안 계산에 더하는 일. c.k는 보온병이 곱한 수, c.x는 선반의 그 칸
// btn은 호출 버튼으로 쓰는 것('round' 라운드마다, 'sec' 구간마다 충전)이고 use(run, v)가 그 일이다. uses는 몇 번 쓰면 없어지는지
// from/dark는 나오기 시작하는 구간, sym은 키우는 그림, k는 짝을 찾는 낱말(가진 것), l은 어울리는 낱말(바라는 것)
const eul = n => (n.charCodeAt(n.length - 1) - 0xAC00) % 28 ? '이' : '가';
const ITEMS = [
  // ---------- 먹거리
  { id: 'net', sym: TANG, n: '귤 한 망', t: 'food', r: 'c', p: 2, v: [1, 3, 5], k: ['TANG:v', 'num'], d: v => `귤과 달걀의 그림값 +${v}`, f: (s, v) => { s.v[TANG] += v; s.v[EGG] += v; } },
  { id: 'eggs', sym: TANG, n: '삶은 달걀', t: 'food', r: 'c', p: 2, v: [1, 2, 4], k: ['TANG:v', 'num'], d: v => `달걀의 그림값 +${v}, 더 자주 나온다 (+5)`, f: (s, v, c) => { s.v[EGG] += v; s.w[EGG] += 5 * c.k; } },
  { id: 'noodle', n: '가락국수 한 그릇', s: '가락국수', t: 'food', r: 'c', p: 3, v: [4, 7, 11], k: ['first', 'num'], l: ['short'], d: v => `라운드의 첫 넘기기 점수 ×${v}`, f: (s, v) => { s.first *= v; } },
  { id: 'soda', n: '병 사이다', t: 'food', r: 'c', p: 3, v: [3, 5, 8], k: ['last', 'num'], l: ['last'], d: v => `라운드의 마지막 넘기기 점수 ×${v}`, f: (s, v) => { s.last *= v; } },
  { id: 'tea', n: '식은 보리차', t: 'food', r: 'c', p: 2, v: [4, 7, 11], k: ['luck', 'num'], d: v => `꽝이 난 바로 다음 넘기기에 행운 +${v}`, f: (s, v) => { s.tea += v; } },
  { id: 'candy', n: '누룽지 사탕', t: 'food', r: 'u', p: 4, v: [2, 4, 6], k: ['luck', 'num'], d: v => `행운 +${v}`, f: (s, v) => { s.luck += v; } },
  { id: 'caramel', n: '캐러멜 한 갑', s: '캐러멜', t: 'food', r: 'c', p: 2, v: [3, 5, 7], uses: 20, k: ['luck', 'num'], d: v => `행운 +${v}. 넘길 때마다 하나씩 먹어 20번이면 없어진다`, f: (s, v, c) => { s.luck += v; if (!c.copy) s.eat.push(c.x); } },
  { id: 'chili', n: '고추과자', t: 'food', r: 'c', p: 2, v: [6, 9, 13], uses: 12, k: ['odds', 'num'], d: v => `25% 확률로 그 넘기기에 행운 +${v}. 12번 먹으면 없어진다`, f: (s, v, c) => { s.rand.push({ id: 'chili', p: 0.25, luck: v, x: c.copy ? null : c.x }); } },
  { id: 'peas', n: '완두 튀김', t: 'food', r: 'c', p: 2, v: [8, 14, 24], uses: v => v, k: ['odds'], d: v => `25% 확률로 넘기기 +1. ${v}번 먹으면 없어진다`, f: (s, v, c) => { s.rand.push({ id: 'peas', p: 0.25, flip: 1, x: c.copy ? null : c.x }); } },
  { id: 'walnut', n: '호두과자 봉지', s: '호두과자', t: 'food', r: 'c', p: 3, v: [2, 4, 6], k: ['num'], d: v => `역에 도착할 때 스탬프 +${v}`, f: (s, v) => { s.walnut += v; } },
  { id: 'coffee', n: '캔커피', t: 'food', r: 'u', p: 4, v: [3, 5, 8], k: ['num'], d: v => `라운드당 넘기기 +${v}`, f: (s, v) => { s.flips += v; } },
  { id: 'potato', n: '군고구마', t: 'food', r: 'u', p: 4, v: [0.5, 0.9, 1.4], k: ['num'], d: v => `꽝이 날 때마다 그 라운드의 전체 배수 +${v}`, f: (s, v) => { s.dud += v; } },
  { id: 'squid', n: '마른오징어', t: 'food', r: 'u', p: 4, v: [0.1, 0.2, 0.3], k: ['num'], d: v => `넘길 때마다 그 라운드의 전체 배수 +${v}`, f: (s, v) => { s.chew += v; } },
  { id: 'gimbap', n: '김밥 한 줄', s: '김밥', t: 'food', r: 'u', p: 3, v: [2, 3, 5], k: ['num'], d: v => `4칸 이상 이어진 모양의 점수 ×${v}`, f: (s, v) => { s.long *= v; } },
  { id: 'icebar', n: '얼음과자', t: 'food', r: 'u', p: 3, v: [0.8, 1.3, 2], melt: 0.1, k: ['num'], d: v => `전체 배수 +${v}. 라운드가 끝날 때마다 0.1씩 녹는다`, f: (s, v, c) => { s.bonus += Math.max(0, v - 0.1 * (c.x.n || 0)); } },
  { id: 'starcandy', sym: MOON, n: '별사탕', t: 'food', r: 'u', p: 3, v: [5, 10, 17], k: ['MOON:v', 'num'], d: v => `초승달의 그림값 +${v}, 더 자주 나온다 (+3)`, f: (s, v, c) => { s.v[MOON] += v; s.w[MOON] += 3 * c.k; } },
  { id: 'popper', n: '뻥튀기', t: 'food', r: 'r', p: 5, v: [2, 2.5, 3], from: 2, k: ['num'], l: ['ring', 'luck'], d: v => `한 번에 3번 이상 울리면 그 라운드 동안 모든 그림값 ×${v}`, f: (s, v) => { s.popper *= v; } },
  { id: 'lunch', n: '기차 도시락', s: '도시락', t: 'food', r: 'r', p: 5, v: [0.25, 0.4, 0.65], k: ['num'], d: v => `선반의 먹거리 1개마다 전체 배수 +${v}`, f: (s, v, c) => { s.bonus += v * c.tags.food; } },
  { id: 'thermos', n: '보온병', t: 'food', r: 'r', p: 6, v: [2, 3, 4], l: ['num'], d: v => `바로 양옆 칸에 있는 먹거리의 숫자를 ${v}배로` },
  // ---------- 빛
  { id: 'reading', n: '독서등', t: 'light', r: 'c', p: 3, v: [1.3, 1.6, 2], d: v => `터널이 없는 넘기기의 점수 ×${v}`, f: (s, v) => { s.clear *= v; } },
  { id: 'torch', dark: true, n: '손전등', t: 'light', r: 'c', p: 3, v: [2, 3, 4], l: ['tunnel'], d: v => `정전 한도 +${v}`, f: (s, v) => { s.limit += v; } },
  { id: 'candle', dark: true, n: '양초 한 토막', s: '양초', t: 'light', r: 'c', p: 2, v: [1, 2, 4], uses: v => v, d: v => `정전되는 순간 대신 타서 막아 준다. ${v}번 막으면 없어진다`, f: (s, v, c) => { s.candle.push(c.x); } },
  { id: 'oil', sym: LAMP, n: '등유 한 통', t: 'light', r: 'u', p: 4, v: [3, 4.5, 6], k: ['LAMP:v'], d: v => `등불의 그림값 ×${v}`, f: (s, v) => { s.vm[LAMP] *= v; } },
  { id: 'postcard', sym: LAMP, n: '등대 엽서', t: 'light', r: 'u', p: 4, v: [9, 15, 21], k: ['LAMP:w'], d: v => `등불의 그림값 +1, 더 자주 나온다 (+${v})`, f: (s, v) => { s.v[LAMP] += 1; s.w[LAMP] += v; } },
  { id: 'stars', sym: MOON, n: '별자리 지도', t: 'light', r: 'u', p: 4, v: [10, 16, 23], k: ['MOON:w'], d: v => `초승달이 더 자주 나온다 (+${v})`, f: (s, v) => { s.w[MOON] += v; } },
  { id: 'glow', dark: true, n: '야광 스티커', t: 'light', r: 'u', p: 4, v: [0.3, 0.6, 1], d: v => `이번 라운드에 나온 터널 1칸마다 전체 배수 +${v}`, f: (s, v) => { s.glow += v; } },
  { id: 'bulbs', n: '꼬마전구', t: 'light', r: 'u', p: 4, v: [2, 3, 4.5], l: ['luck'], d: v => `서로 다른 그림 2가지 이상으로 점수가 나면 그 점수 ×${v}`, f: (s, v) => { s.mixed *= v; } },
  { id: 'goldleaf', n: '금박지', t: 'light', r: 'u', p: 4, v: [5, 9, 14], from: 2, k: ['odds'], d: v => `칸마다 ${v}% 확률로 금빛 칸(점수 +100%)이 된다`, f: (s, v) => { s.cell.gold += v / 100; } },
  { id: 'fireflies', n: '반딧불이 병', t: 'light', r: 'u', p: 3, v: [8, 13, 20], from: 2, k: ['odds'], l: ['btn'], d: v => `칸마다 ${v}% 확률로 전지 칸(버튼 1개 충전)이 된다`, f: (s, v) => { s.cell.spark += v / 100; } },
  { id: 'window', n: '이중 창문', t: 'light', r: 'u', p: 4, v: [2, 3, 5], from: 2, k: ['last', 'ring'], l: ['last'], d: v => `라운드의 마지막 넘기기에 난 모양이 ${v}번 더 울린다`, f: (s, v) => { s.ring.last += v; } },
  { id: 'warmsig', n: '주황 신호등', t: 'light', r: 'r', p: 5, v: [1, 2, 3], from: 2, btn: 'sec', k: ['btn', 'ring'], d: v => `버튼: 이번 라운드 동안 귤, 달걀, 등불, 가방 모양이 ${v}번 더 울린다`, use: (run, v) => { run.rd.fx.warm += v; } },
  { id: 'coolsig', n: '파란 신호등', t: 'light', r: 'r', p: 5, v: [2, 3, 5], from: 2, btn: 'sec', k: ['btn', 'ring'], d: v => `버튼: 이번 라운드 동안 우산, 시계, 초승달 모양이 ${v}번 더 울린다`, use: (run, v) => { run.rd.fx.cool += v; } },
  { id: 'switch', dark: true, n: '비상등 스위치', s: '비상등', t: 'light', r: 'u', p: 3, v: [1], max: 1, btn: 'round', k: ['btn'], d: () => '버튼: 쌓인 어둠을 0으로 되돌린다', use: run => { run.rd.gauge = 0; } },
  { id: 'shades', dark: true, n: '검은 안경', t: 'light', r: 'r', p: 4, v: [0.5, 0.75, 1], d: v => `정전이 나도 손에 든 토큰의 ${pct(v)}를 지킨다`, f: (s, v) => { s.keep = 1 - (1 - s.keep) * (1 - v); } },
  { id: 'wick', dark: true, sym: LAMP, n: '꺼지지 않는 심지', s: '심지', t: 'light', r: 'r', p: 5, v: [5, 9, 14], k: ['LAMP:w'], l: ['tunnel'], d: v => `등불로 점수가 나면 어둠이 0이 된다. 등불이 더 자주 나온다 (+${v})`, f: (s, v) => { s.w[LAMP] += v; s.wick = true; } },
  { id: 'mirror', n: '접는 손거울', s: '손거울', t: 'light', r: 'l', p: 9, v: [0, 0.6, 1.2], d: v => `오른쪽 두 열이 왼쪽 두 열을 거울처럼 비춘다${v ? `. 전체 배수 +${v}` : ''}`, f: (s, v) => { s.mirror = true; s.bonus += v; } },
  // ---------- 도구
  { id: 'band', n: '고무줄', t: 'tool', r: 'c', p: 2, v: [2, 3, 5], k: ['hold'], d: v => `라운드당 붙잡기 +${v}`, f: (s, v) => { s.holds += v; } },
  { id: 'pin', n: '옷핀', t: 'tool', r: 'c', p: 3, v: [3, 5, 8], l: ['hold'], d: v => `붙잡기를 쓴 넘기기에 행운 +${v}`, f: (s, v) => { s.pin += v; } },
  { id: 'whistle', n: '호루라기', t: 'tool', r: 'c', p: 2, v: [5, 8, 12], btn: 'round', k: ['btn', 'luck'], d: v => `버튼: 다음 넘기기에 행운 +${v}`, use: (run, v) => { run.rd.fx.luck += v; } },
  { id: 'umbrella', sym: UMB, n: '비닐우산', t: 'tool', r: 'u', p: 4, v: [1, 2, 4], k: ['UMB:v'], d: v => `우산으로 점수가 난 라운드가 끝날 때마다 우산 그림값 +${v}`, f: (s, v) => { s.umbGain += v; } },
  { id: 'boots', sym: UMB, n: '노란 장화', t: 'tool', r: 'u', p: 4, v: [7, 12, 18], k: ['UMB:w'], d: v => `우산의 그림값 +2, 더 자주 나온다 (+${v})`, f: (s, v) => { s.v[UMB] += 2; s.w[UMB] += v; } },
  { id: 'key', sym: CLOCK, n: '태엽 열쇠', t: 'tool', r: 'u', p: 4, v: [11, 18, 26], k: ['CLOCK:w'], d: v => `시계가 더 자주 나온다 (+${v}). 시계로 점수가 나면 넘기기 +1 (라운드당 3번)`, f: (s, v) => { s.w[CLOCK] += v; s.key += 3; } },
  { id: 'pocket', sym: CLOCK, n: '회중시계', t: 'tool', r: 'u', p: 4, v: [6, 12, 20], k: ['CLOCK:v'], d: v => `시계의 그림값 +${v}, 더 자주 나온다 (+4)`, f: (s, v) => { s.v[CLOCK] += v; s.w[CLOCK] += 4; } },
  { id: 'weight', n: '문진', t: 'tool', r: 'u', p: 4, v: [2, 3, 5], l: ['hold', 'vert'], d: v => `붙잡은 열의 칸이 들어간 모양의 점수 ×${v}`, f: (s, v) => { s.weight *= v; } },
  { id: 'recorder', n: '녹음기', t: 'tool', r: 'u', p: 5, v: [1, 2, 3], from: 2, k: ['ring'], l: ['hold', 'vert'], d: v => `붙잡은 열의 칸이 들어간 모양이 ${v}번 더 울린다`, f: (s, v) => { s.ring.held += v; } },
  { id: 'smallbell', n: '작은 종', t: 'tool', r: 'u', p: 5, v: [1, 2, 3], from: 2, k: ['ring', 'vert'], l: ['hold', 'vert'], d: v => `세로줄이 ${v}번 더 울린다`, f: (s, v) => { s.ring.v += v; } },
  { id: 'bell', n: '비상벨', t: 'tool', r: 'u', p: 3, v: [4, 6, 9], btn: 'sec', k: ['btn'], d: v => `버튼: 이번 라운드의 넘기기 +${v}`, use: (run, v) => { moreFlips(run.rd, v); } },
  { id: 'dynamo', n: '손 발전기', t: 'tool', r: 'u', p: 3, v: [1, 2, 4], from: 2, l: ['btn'], d: v => `라운드가 끝날 때마다 다 쓴 버튼 수하물 ${v}개를 충전한다`, f: (s, v) => { s.dynamo += v; } },
  { id: 'punch', n: '개표 가위', t: 'tool', r: 'u', p: 4, v: [1, 1.5, 2], from: 2, k: ['odds'], d: (v, x) => `수하물을 살 때마다 도장 칸(스탬프 +1)이 나올 확률 +${v}%p (지금 ${Math.min(15, 3 + v * ((x && x.n) || 0))}%, 15%까지)`, f: (s, v, c) => { s.cell.stamp += Math.min(15, 3 + v * (c.x.n || 0)) / 100; } },
  { id: 'coupler', n: '연결기', t: 'tool', r: 'r', p: 6, v: [2, 3, 5], l: ['ring', 'luck'], d: v => `한 번에 3번 이상 울리면 그 점수 ×${v}`, f: (s, v) => { s.coupler *= v; } },
  { id: 'loupe', n: '돋보기', t: 'tool', r: 'r', p: 6, v: [2, 3, 4], d: v => `모양이 하나만 나오면 그 점수 ×${v}`, f: (s, v) => { s.single *= v; } },
  { id: 'conch', n: '메아리 소라', t: 'tool', r: 'r', p: 6, v: [1, 2, 3], from: 2, k: ['ring'], d: v => `넘길 때마다 점수가 가장 큰 모양이 ${v}번 더 울린다`, f: (s, v) => { s.ring.best += v; } },
  { id: 'bigswitch', n: '큰 스위치', t: 'tool', r: 'r', p: 5, v: [1, 2, 3], from: 2, l: ['btn'], d: v => `호출 버튼을 누르면 버튼 수하물이 ${v}번 더 작동한다`, f: (s, v) => { s.big += v; } },
  { id: 'hammer', n: '비상 망치', t: 'tool', r: 'r', p: 6, v: [1, 2, 3], d: v => `운임이 모자라면 지갑을 비우고 통과한다 (${v}번)` },
  { id: 'carbon', n: '먹지', t: 'tool', r: 'r', p: 7, v: [1], max: 1, from: 2, d: () => '바로 오른쪽 수하물과 같은 효과를 한 번 더 낸다 (버튼 수하물은 안 됨)' },
  // ---------- 잡동사니
  { id: 'bottle', n: '빈 병', t: 'junk', r: 'c', p: 2, v: [3, 8, 20], d: v => `꽝이 날 때마다 토큰 +${v}`, f: (s, v) => { s.bottle += v; } },
  { id: 'frame', n: '네모난 액자', t: 'junk', r: 'c', p: 3, v: [4, 8, 13], k: ['block'], l: ['block', 'luck'], d: v => `2×2 묶음 배수 +${v}`, f: (s, v) => { s.add.b += v; } },
  { id: 'emptybag', n: '텅 빈 가방', t: 'junk', r: 'c', p: 3, v: [0.1, 0.17, 0.27], d: v => `선반의 빈 칸 1개마다 전체 배수 +${v}`, f: (s, v, c) => { s.bonus += v * Math.max(0, c.run.slots - usedSlots(c.run)); } },
  { id: 'button', n: '행운 단추', t: 'junk', r: 'c', p: 3, v: [5, 8, 12], k: ['last'], l: ['last'], d: v => `라운드의 마지막 넘기기에 행운 +${v}`, f: (s, v) => { s.lastLuck += v; } },
  { id: 'coin', n: '찌그러진 동전', t: 'junk', r: 'c', p: 2, v: [10, 16, 24], k: ['odds'], d: v => `${v}% 확률로 넘기기 +1, 그 넘기기에 행운 +4`, f: (s, v) => { s.rand.push({ id: 'coin', p: v / 100, luck: 4, flip: 1 }); } },
  { id: 'platform', n: '긴 승강장 사진', s: '승강장 사진', t: 'junk', r: 'u', p: 4, v: [2, 4, 7], d: v => `가로줄 배수 +${v}`, f: (s, v) => { s.add.h += v; } },
  { id: 'chimney', n: '굴뚝 모형', t: 'junk', r: 'u', p: 4, v: [1.5, 3, 5], k: ['vert'], l: ['hold'], d: v => `세로줄 배수 +${v}`, f: (s, v) => { s.add.v += v; } },
  { id: 'scarf', n: '빗금 목도리', t: 'junk', r: 'u', p: 4, v: [2.5, 5, 8], d: v => `대각선 줄 배수 +${v}`, f: (s, v) => { s.add.d += v; } },
  { id: 'twins', n: '쌍둥이 인형', t: 'junk', r: 'u', p: 4, v: [2, 4, 7], k: ['block'], l: ['block', 'luck'], d: v => `2×2 묶음 배수 +${v}. 2×2로 점수가 나면 넘기기 +1 (라운드당 3번)`, f: (s, v) => { s.add.b += v; s.twin += 3; } },
  { id: 'tamb', n: '탬버린', t: 'junk', r: 'u', p: 4, v: [1, 2, 3], from: 2, k: ['ring', 'block'], l: ['block', 'luck'], d: v => `2×2 묶음이 ${v}번 더 울린다`, f: (s, v) => { s.ring.b += v; } },
  { id: 'nametag', sym: BAG, n: '가방 이름표', s: '이름표', t: 'junk', r: 'u', p: 4, v: [5, 10, 18], k: ['BAG:v'], d: v => `가방의 그림값 +${v}, 더 자주 나온다 (+3)`, f: (s, v) => { s.v[BAG] += v; s.w[BAG] += 3; } },
  { id: 'sticker', sym: BAG, n: '여행사 스티커', t: 'junk', r: 'u', p: 5, v: [6, 10, 15], k: ['BAG:w'], d: v => `가방이 더 자주 나온다 (+${v}). 가방으로 점수가 난 라운드가 끝나면 스탬프 +1`, f: (s, v) => { s.w[BAG] += v; s.sticker++; } },
  { id: 'bank', n: '양철 저금통', t: 'junk', r: 'u', p: 4, v: [0.1, 0.2, 0.35], k: ['money'], l: ['money'], d: v => `이자율 +${pct(v)}p`, f: (s, v) => { s.interest += v; } },
  { id: 'icepurse', n: '얼음 지갑', t: 'junk', r: 'u', p: 3, v: [0.2, 0.32, 0.46], melt: 0.02, k: ['money'], l: ['money'], d: v => `이자율 +${pct(v)}p. 라운드가 끝날 때마다 2%p씩 녹는다`, f: (s, v, c) => { s.interest += Math.max(0, v - 0.02 * (c.x.n || 0)); } },
  { id: 'safe', n: '금고 열쇠', t: 'junk', r: 'u', p: 4, v: [1, 2, 3], from: 2, k: ['money'], l: ['ring', 'luck', 'money'], d: v => `한 번에 3번 이상 울리면 지갑의 이자를 바로 한 번 더 받는다 (라운드당 ${v}번)`, f: (s, v) => { s.safe += v; } },
  { id: 'photo', n: '단체 사진', t: 'junk', r: 'u', p: 4, v: [0.1, 0.18, 0.3], d: v => `함께 탄 손님 1명마다 전체 배수 +${v}`, f: (s, v, c) => { s.bonus += v * c.riders; } },
  { id: 'album', n: '도장 책', t: 'junk', r: 'u', p: 4, v: [0.05, 0.08, 0.12], d: v => `가진 스탬프 1개마다 전체 배수 +${v} (20개까지)`, f: (s, v, c) => { s.bonus += v * Math.min(20, c.run.stamps); } },
  { id: 'scale', n: '고물 저울', t: 'junk', r: 'u', p: 4, v: [0.1, 0.16, 0.25], d: v => `수하물을 팔 때마다 이번 판 내내 전체 배수 +${v}`, f: (s, v) => { s.scale += v; } },
  { id: 'beads', n: '구슬 꿰미', t: 'junk', r: 'u', p: 4, v: [0.2, 0.35, 0.55], l: ['luck'], d: v => `점수가 이어질 때마다 전체 배수 +${v}. 꽝이 나거나 라운드가 끝나면 0`, f: (s, v) => { s.beads += v; } },
  { id: 'ribbon', n: '네 색 리본', t: 'junk', r: 'u', p: 4, v: [0.6, 1, 1.6], d: v => `네 묶음의 수하물이 모두 있으면 전체 배수 +${v}`, f: (s, v, c) => { if (Object.values(c.tags).every(n => n > 0)) s.bonus += v; } },
  { id: 'ink', n: '번진 잉크', t: 'junk', r: 'u', p: 4, v: [1, 2, 3], from: 2, l: ['ring', 'luck'], d: v => `한 번에 3번 이상 울리면 그 라운드 동안 모든 모양의 배수 +${v}`, f: (s, v) => { s.ink += v; } },
  { id: 'echosticker', n: '메아리 스티커', t: 'junk', r: 'u', p: 4, v: [5, 9, 14], from: 2, k: ['odds', 'ring'], d: v => `칸마다 ${v}% 확률로 메아리 칸(한 번 더 울림)이 된다`, f: (s, v) => { s.cell.echo += v / 100; } },
  { id: 'trunk', n: '무거운 트렁크', s: '트렁크', t: 'junk', r: 'u', p: 3, v: [0.6, 1, 1.6], bad: true, d: v => `전체 배수 +${v}. 대신 라운드당 붙잡기 -1`, f: (s, v) => { s.bonus += v; s.holds -= 1; } },
  { id: 'blackbag', n: '검은 봉투', t: 'junk', r: 'r', p: 4, v: [0.9, 1.5, 2.3], bad: true, d: v => `전체 배수 +${v}. 대신 이자가 없다`, f: (s, v) => { s.bonus += v; s.noInterest = true; } },
  { id: 'stopclock', n: '멈춘 시계', t: 'junk', r: 'r', p: 6, v: [1.5, 1.9, 2.4], bad: true, k: ['short'], d: v => `모든 점수 ×${v}. 대신 라운드당 넘기기 -2`, f: (s, v) => { s.all *= v; s.flips -= 2; } },
  { id: 'rainbow', n: '쌍무지개 엽서', t: 'junk', r: 'r', p: 4, v: [1.5, 2, 2.5], from: 2, l: ['odds'], d: v => `확률로 일어나는 효과와 특수 칸의 확률이 ${v}배`, f: (s, v) => { s.odds *= v; } },
  { id: 'badge', n: '별 배지', t: 'junk', r: 'r', p: 5, v: [0.08, 0.14, 0.2], from: 2, l: ['ring', 'luck'], d: v => `한 번에 4번 이상 울릴 때마다 이번 판 내내 전체 배수 +${v}`, f: (s, v) => { s.badge += v; } },
  { id: 'timetable', n: '막차 시간표', t: 'junk', r: 'l', p: 9, v: [3, 5, 8], k: ['short'], l: ['first', 'last'], d: v => `정전 없이 라운드가 끝나면 마지막 넘기기 점수를 ${v}번 더 받는다`, f: (s, v) => { s.encore += v; } },
  // ---------- 그림마다 하나씩: 우표(버튼으로 이번 판 내내 더 자주)와 금빛(확률로 점수 두 배)
  ...[['TANG', TANG, 'food'], ['EGG', EGG, 'food'], ['UMB', UMB, 'tool'], ['LAMP', LAMP, 'light'], ['CLOCK', CLOCK, 'tool'], ['BAG', BAG, 'junk'], ['MOON', MOON, 'light']].flatMap(([key, i, t]) => {
    const y = SYMBOLS[i], sym = i === EGG ? TANG : i, g = sym === TANG ? 'TANG' : key;
    return [
      { id: 'post_' + y.id, sym, n: y.n + ' 우표', t, r: 'u', p: 3, v: [3, 4, 6], btn: 'sec', k: ['btn', g + ':w'], art: ['post', y.id], d: v => `버튼: 이번 판 내내 ${y.n}${eul(y.n)} 더 자주 나온다 (+${v})`, use: (run, v) => { permOf(run).w[i] += v; } },
      { id: 'gold_' + y.id, sym, n: '금빛 ' + y.n, t, r: 'u', p: 3, v: [20, 32, 48], from: 2, k: t === 'food' ? ['odds', 'num', g + ':g'] : ['odds', g + ':g'], art: ['gold', y.id], d: v => `${y.n}${eul(y.n)} ${v}% 확률로 금빛 칸(점수 +100%)이 된다`, f: (s, v) => { s.cell.sym[i] += v / 100; } }
    ];
  })
];
const ITEM = Object.fromEntries(ITEMS.map(i => [i.id, i]));
// 꾸러미: 정해진 두 수하물(of)을 합친 것. 카트에는 나오지 않고 선반에서 직접 합친다. 한 칸만 차지하고, 세트를 셀 때는 재료 둘로 친다
const n2 = x => Math.round(x * 100) / 100;
const bowOdds = v => Math.round(v / 5 + 17) / 10; // 황금 무지개: 다른 확률을 몇 배로
const BUNDLES = [
  { id: 'picnic', of: ['net', 'eggs'], n: '소풍 바구니', sym: TANG, v: [3, 6, 11], k: ['TANG:v', 'num'], d: v => `귤과 달걀의 그림값 +${v}, 더 자주 나온다 (+5)`, f: (s, v, c) => { for (const i of [TANG, EGG]) { s.v[i] += v; s.w[i] += 5 * c.k; } } },
  { id: 'barley', of: ['tea', 'thermos'], n: '따끈한 보리차', s: '보리차', v: [3, 5, 8], k: ['luck', 'num'], d: v => `행운 +${v}. 꽝이 난 바로 다음 넘기기에는 행운 +${n2(v * 2)} 더`, f: (s, v) => { s.luck += v; s.tea += v * 2; } },
  { id: 'allnight', of: ['coffee', 'bell'], n: '밤샘 세트', v: [8, 12, 18], k: ['num'], d: v => `라운드당 넘기기 +${v}`, f: (s, v) => { s.flips += v; } },
  { id: 'fullset', of: ['noodle', 'soda'], n: '가락국수 정식', s: '국수 정식', v: [6, 10, 16], k: ['first', 'last', 'num'], l: ['short', 'last'], d: v => `라운드의 첫 넘기기와 마지막 넘기기 점수 ×${v}`, f: (s, v) => { s.first *= v; s.last *= v; } },
  { id: 'lastwin', of: ['button', 'window'], n: '막차의 창가', s: '막차 창가', v: [8, 12, 18], k: ['last', 'ring'], l: ['last'], d: v => `라운드의 마지막 넘기기에 행운 +${v}, 난 모양이 ${Math.round(v / 3)}번 더 울린다`, f: (s, v) => { s.lastLuck += v; s.ring.last += Math.round(v / 3); } },
  { id: 'lighthouse', of: ['oil', 'postcard'], n: '등대 모형', sym: LAMP, v: [4, 6, 8], k: ['LAMP:v', 'LAMP:w'], d: v => `등불의 그림값 ×${v}, 더 자주 나온다 (+${v * 3})`, f: (s, v) => { s.vm[LAMP] *= v; s.w[LAMP] += v * 3; } },
  { id: 'milkyway', of: ['starcandy', 'stars'], n: '은하수 병', sym: MOON, v: [9, 16, 25], k: ['MOON:v', 'MOON:w', 'num'], d: v => `초승달의 그림값 +${v}, 더 자주 나온다 (+${Math.round(v * 0.7 + 8)})`, f: (s, v) => { s.v[MOON] += v; s.w[MOON] += Math.round(v * 0.7 + 8); } },
  { id: 'rainyset', of: ['umbrella', 'boots'], n: '장마 세트', sym: UMB, v: [1.5, 2.5, 4], k: ['UMB:v', 'UMB:w'], d: v => `우산의 그림값 +${n2(v * 2 + 1)}, 더 자주 나온다 (+${n2(v * 4 + 2)}). 우산으로 점수가 난 라운드가 끝날 때마다 우산 그림값 +${v}`, f: (s, v) => { s.v[UMB] += n2(v * 2 + 1); s.w[UMB] += n2(v * 4 + 2); s.umbGain += v; } },
  { id: 'clocktower', of: ['key', 'pocket'], n: '시계탑 모형', s: '시계탑', sym: CLOCK, v: [8, 15, 23], k: ['CLOCK:v', 'CLOCK:w'], d: v => `시계의 그림값 +${v}, 더 자주 나온다 (+${n2(v + 8)}). 시계로 점수가 나면 넘기기 +1 (라운드당 5번)`, f: (s, v) => { s.v[CLOCK] += v; s.w[CLOCK] += n2(v + 8); s.key += 5; } },
  { id: 'worldbag', of: ['nametag', 'sticker'], n: '세계 일주 가방', s: '일주 가방', sym: BAG, v: [8, 14, 22], k: ['BAG:v', 'BAG:w'], d: v => `가방의 그림값 +${v}, 더 자주 나온다 (+${Math.round(v * 0.6 + 6)}). 가방으로 점수가 난 라운드가 끝나면 스탬프 +2`, f: (s, v) => { s.v[BAG] += v; s.w[BAG] += Math.round(v * 0.6 + 6); s.sticker += 2; } },
  { id: 'echobox', of: ['conch', 'echosticker'], n: '산울림 상자', s: '산울림', v: [2, 3, 4], k: ['odds', 'ring'], d: v => `넘길 때마다 점수가 가장 큰 모양이 ${v}번 더 울린다. 칸마다 ${v * 4}% 확률로 메아리 칸(한 번 더 울림)이 된다`, f: (s, v) => { s.ring.best += v; s.cell.echo += v * 0.04; } },
  { id: 'belltape', of: ['smallbell', 'recorder'], n: '종소리 테이프', s: '종소리', v: [2, 3, 4], k: ['ring', 'vert'], l: ['hold', 'vert'], d: v => `세로줄이 ${v}번 더 울린다. 붙잡은 열의 칸이 들어간 모양도 ${v}번 더 울린다`, f: (s, v) => { s.ring.v += v; s.ring.held += v; } },
  { id: 'knot', of: ['band', 'pin'], n: '매듭진 끈', v: [3, 4, 6], k: ['hold'], l: ['hold'], d: v => `라운드당 붙잡기 +${v}. 붙잡기를 쓴 넘기기에 행운 +${n2(v * 2 - 1)}`, f: (s, v) => { s.holds += v; s.pin += n2(v * 2 - 1); } },
  { id: 'family', of: ['frame', 'twins'], n: '가족사진 액자', s: '가족사진', v: [10, 20, 32], k: ['block'], l: ['block', 'luck'], d: v => `2×2 묶음 배수 +${v}. 2×2로 점수가 나면 넘기기 +1 (라운드당 5번)`, f: (s, v) => { s.add.b += v; s.twin += 5; } },
  { id: 'toytrain', of: ['platform', 'chimney'], n: '장난감 기차', v: [3, 5, 9], k: ['vert'], l: ['hold'], d: v => `가로줄과 세로줄 배수 +${v}`, f: (s, v) => { s.add.h += v; s.add.v += v; } },
  { id: 'goldbow', of: ['goldleaf', 'rainbow'], n: '황금 무지개', v: [16, 30, 48], k: ['odds'], l: ['odds'], d: v => `칸마다 ${Math.min(60, v)}% 확률로 금빛 칸(점수 +100%)이 된다. 확률로 일어나는 다른 효과와 특수 칸의 확률이 ${bowOdds(v)}배`, f: (s, v) => { s.odds *= bowOdds(v); s.cell.gold += v / 100 / bowOdds(v); } },
  { id: 'scrapbook', of: ['photo', 'album'], n: '여행 앨범', v: [0.2, 0.34, 0.54], d: v => `함께 탄 손님 1명마다 전체 배수 +${v}, 가진 스탬프 1개마다 +${n2(v / 2)} (20개까지)`, f: (s, v, c) => { s.bonus += v * c.riders + n2(v / 2) * Math.min(20, c.run.stamps); } },
  { id: 'shadytrunk', of: ['trunk', 'blackbag'], n: '수상한 트렁크', s: '수상한 짐', v: [2.1, 3.4, 5.2], bad: true, d: v => `전체 배수 +${v}. 대신 이자가 없다`, f: (s, v) => { s.bonus += v; s.noInterest = true; } },
  { id: 'dudsack', of: ['potato', 'bottle'], n: '꽝 모음 자루', s: '꽝 자루', v: [0.8, 1.4, 2.2], k: ['num'], d: v => `꽝이 날 때마다 그 라운드의 전체 배수 +${v}, 바로 다음 넘기기에 행운 +${n2(v * 5)}`, f: (s, v) => { s.dud += v; s.tea += v * 5; } },
  { id: 'squidstring', of: ['squid', 'beads'], n: '오징어 꿰미', s: '꿰미', v: [0.25, 0.4, 0.6], k: ['num'], l: ['luck'], d: v => `넘길 때마다 그 라운드의 전체 배수 +${v}. 점수가 이어질 때마다 +${v} 더, 꽝이 나면 이어진 만큼은 0`, f: (s, v) => { s.chew += v; s.beads += v; } },
  { id: 'vault', of: ['bank', 'safe'], n: '움직이는 금고', s: '금고', v: [0.2, 0.35, 0.55], k: ['money'], l: ['ring', 'luck', 'money'], d: v => `이자율 +${pct(v)}p. 한 번에 3번 이상 울리면 지갑의 이자를 바로 한 번 더 받는다 (라운드당 3번)`, f: (s, v) => { s.interest += v; s.safe += 3; } },
  { id: 'lantern', of: ['candle', 'torch'], n: '꺼지지 않는 등잔', s: '등잔', dark: true, v: [3, 4, 6], l: ['tunnel'], d: v => `정전 한도 +${v}. 라운드마다 정전을 1번 막아 준다`, f: (s, v) => { s.limit += v; s.guard += 1; } },
  { id: 'signal3', of: ['warmsig', 'coolsig'], n: '세 색 신호등', s: '신호등', v: [3, 5, 7], btn: 'sec', k: ['btn', 'ring'], d: v => `버튼: 이번 라운드 동안 모든 모양이 ${v}번 더 울린다`, use: (run, v) => { run.rd.fx.warm += v; run.rd.fx.cool += v; } },
  { id: 'kaleido', of: ['loupe', 'bulbs'], n: '만화경', v: [2.8, 4, 5.5], l: ['luck'], d: v => `모양이 하나만 나오거나, 서로 다른 그림 2가지 이상으로 점수가 나면 그 점수 ×${v}`, f: (s, v) => { s.single *= v; s.mixed *= v; } },
  { id: 'firework', of: ['popper', 'ink'], n: '폭죽 뻥튀기', s: '폭죽', v: [1.5, 2.5, 4], k: ['num'], l: ['ring', 'luck'], d: v => `한 번에 3번 이상 울리면 그 라운드 동안 모든 그림값 ×${n2(v / 2 + 1.75)}, 모든 모양의 배수 +${v}`, f: (s, v) => { s.popper *= n2(v / 2 + 1.75); s.ink += v; } },
  { id: 'powerplant', of: ['dynamo', 'bigswitch'], n: '휴대용 발전소', s: '발전소', v: [2, 3, 4], l: ['btn'], d: v => `호출 버튼을 누르면 버튼 수하물이 ${v}번 더 작동한다. 라운드가 끝날 때마다 버튼 수하물이 모두 충전된다`, f: (s, v) => { s.big += v; s.dynamo += 99; } },
  { id: 'nightlight', of: ['reading', 'glow'], n: '야광 독서등', dark: true, v: [1.5, 1.9, 2.5], d: v => `터널이 없는 넘기기의 점수 ×${v}. 이번 라운드에 나온 터널 1칸마다 전체 배수 +${n2(v - 1)}`, f: (s, v) => { s.clear *= v; s.glow += n2(v - 1); } },
  { id: 'rescue', of: ['hammer', 'shades'], n: '비상 탈출 가방', s: '탈출 가방', dark: true, v: [2, 3, 4], d: v => `운임이 모자라면 지갑을 비우고 통과한다 (${v}번). 정전이 나도 손에 든 토큰을 모두 지킨다`, f: s => { s.keep = 1; } },
  { id: 'beanbag', of: ['coin', 'peas'], n: '콩 주머니', v: [28, 36, 46], k: ['odds'], d: v => `${v}% 확률로 넘기기 +1, 그 넘기기에 행운 +6`, f: (s, v) => { s.rand.push({ id: 'beanbag', p: v / 100, luck: 6, flip: 1 }); } },
  { id: 'quilt', of: ['scarf', 'ribbon'], n: '네 색 조각보', s: '조각보', v: [4, 8, 13], d: v => `대각선 줄 배수 +${v}. 네 묶음의 수하물이 모두 있으면 전체 배수 +${n2(v / 5)}`, f: (s, v, c) => { s.add.d += v; if (Object.values(c.tags).every(n => n > 0)) s.bonus += n2(v / 5); } }
];
for (const z of BUNDLES) { const [a, b] = z.of.map(id => ITEM[id]); Object.assign(z, { t: a.t, t2: b.t, r: 'b', p: a.p + b.p }); ITEM[z.id] = z; }
const tagsOf = id => ITEM[id].t2 ? [ITEM[id].t, ITEM[id].t2] : [ITEM[id].t];
const recipeOf = (a, b) => BUNDLES.find(z => a !== b && z.of.includes(a) && z.of.includes(b)); // 이 둘을 합치면 되는 꾸러미
const maxLv = id => ITEM[id].max || 3;
const valueAt = (id, lv) => ITEM[id].v[Math.min(lv, ITEM[id].v.length) - 1];

// 변종: 카트에 가끔 섞여 나온다. 같은 수하물에 효과가 하나 더 붙는다. w는 나오는 비율, k는 그 수하물의 숫자를 몇 배로 하는지
const VARS = {
  gold: { n: '황금', w: 28, d: '전체 배수 +0.2', f: s => { s.bonus += 0.2; } },
  lucky: { n: '복덩이', w: 24, d: '행운 +1', f: s => { s.luck += 1; } },
  inked: { n: '도장', w: 16, s: '역마다 스탬프 +1', d: '역에 도착할 때 스탬프 +1', f: s => { s.walnut += 1; } },
  quick: { n: '재빠름', w: 13, d: '라운드당 넘기기 +1', f: s => { s.flips += 1; } },
  sticky: { n: '끈끈함', w: 11, d: '라운드당 붙잡기 +1', f: s => { s.holds += 1; } },
  giant: { n: '커다람', w: 11, s: '숫자 1.5배', d: '이 수하물의 숫자가 1.5배로 커진다', k: 1.5 },
  stained: { n: '얼룩', w: 11, s: '숫자 2배, 운임 +6%', d: '이 수하물의 숫자가 2배가 된다. 대신 운임 +6%', k: 2, fare: 0.06, bad: true },
  feather: { n: '가벼움', w: 7, s: '선반 칸을 안 씀', d: '선반 칸을 차지하지 않는다' }
};
const canVary = (id, va) => !VARS[va].k || !!(ITEM[id].f || ITEM[id].use) && !ITEM[id].max && id !== 'mirror' && id !== 'shades'; // 키울 숫자가 없는 것은 숫자 변종이 안 된다
function rollVar(run, id) { const list = Object.keys(VARS).filter(k => canVary(id, k)); let x = rnd(run) * list.reduce((a, k) => a + VARS[k].w, 0), i = 0; while (i < list.length - 1 && (x -= VARS[list[i]].w) >= 0) i++; return list[i]; }
const powerOf = (x, lv = x.lv) => { const k = x.va && VARS[x.va] && VARS[x.va].k, v = valueAt(x.id, lv); return !k ? v : ITEM[x.id].v.every(Number.isInteger) ? Math.ceil(v * k - 1e-9) : Math.round(v * k * 100) / 100; }; // ★과 변종까지 넣은 값. 횟수처럼 정수인 것은 올림
const canCopy = x => !!x && !!ITEM[x.id].f && !['candle', 'mirror', 'rescue'].includes(x.id); // 먹지가 베낄 수 있는 것. 버튼으로 쓰는 것, 양초와 손거울처럼 둘이 되어도 똑같은 것은 안 된다
const warmAt = (shelf, i) => !tagsOf(shelf[i].id).includes('food') ? 1 : [shelf[i - 1], shelf[i + 1]].reduce((k, y) => y && y.id === 'thermos' ? k * valueAt('thermos', y.lv) : k, 1); // 보온병 옆 먹거리의 숫자가 몇 배가 되는지
const usedSlots = run => run.shelf.filter(x => x.va !== 'feather').length;

// 간식: 선반에 올리지 않고 사는 자리에서 먹는다. 카트에 늘 하나씩 나온다. ok가 있으면 그때만 나온다
const buffOf = run => run.buff || (run.buff = { luck: 0, flips: 0, holds: 0, first: 1, bonus: 0, limit: 0, gold: 0 });
const SNACKS = [
  { id: 'bungeo', n: '붕어빵', p: 1, d: '이번 라운드에 행운 +3', use: run => { buffOf(run).luck += 3; } },
  { id: 'sikhye', n: '식혜 한 컵', p: 2, d: '이번 라운드에 넘기기 +2', use: run => { buffOf(run).flips += 2; } },
  { id: 'jelly', n: '과일 젤리', p: 1, d: '이번 라운드에 붙잡기 +3', use: run => { buffOf(run).holds += 3; } },
  { id: 'bun', n: '찐빵', p: 1, d: '이번 라운드의 첫 넘기기 점수 ×3', use: run => { buffOf(run).first *= 3; } },
  { id: 'drop', n: '눈깔사탕', p: 1, d: '이번 라운드에 전체 배수 +0.5', use: run => { buffOf(run).bonus += 0.5; } },
  { id: 'goldcandy', n: '금박 사탕', p: 2, d: '이번 라운드에 칸마다 12% 확률로 금빛 칸(점수 +100%)이 된다', say: '이번 라운드에 금빛 칸이 12% 확률로 나옵니다.', use: run => { buffOf(run).gold += 0.12; } },
  { id: 'gum', dark: true, n: '졸음 껌', p: 1, d: '이번 라운드에 정전 한도 +2', use: run => { buffOf(run).limit += 2; } },
  { id: 'dalgona', n: '달고나 뽑기', p: 1, d: '절반의 확률로 스탬프 3개', use: run => { const ok = rnd(run) < 0.5; if (ok) run.stamps += 3; return ok ? '뽑기에 성공해 스탬프 3개를 받았습니다.' : '달고나가 부러졌습니다.'; } },
  { id: 'coupon', n: '스탬프 쿠폰', p: 2, d: '다음 역에 도착하면 스탬프 5개', say: '다음 역에 도착하면 스탬프 5개를 드립니다.', use: run => { run.coupon = (run.coupon || 0) + 5; } },
  { id: 'choco', n: '초콜릿 동전', p: 3, d: '이번 운임의 20%를 토큰으로 바로 받는다', use: run => { const n = Math.ceil(fareFor(run) * 0.2); run.wallet += n; return `지갑에 ${n}토큰을 넣었습니다.`; } },
  { id: 'flyer', n: '할인 전단', p: 1, d: '다음 카트의 수하물 값이 모두 1씩 싸진다', say: '다음 카트에서는 수하물 값을 모두 1씩 깎아 드립니다.', use: run => { run.saleNext = 1; } },
  { id: 'battery', n: '건전지', p: 1, d: '버튼 수하물을 모두 충전한다', say: '버튼 수하물을 모두 충전했습니다.', ok: run => run.shelf.some(x => ITEM[x.id].btn && !x.ch), use: run => { for (const x of run.shelf) if (ITEM[x.id].btn) x.ch = 1; } },
  { id: 'cloth', n: '넓은 보자기', p: 5, d: '선반 +1칸', say: '선반이 한 칸 늘었습니다.', ok: run => run.slots < CONFIG.maxSlots && usedSlots(run) >= run.slots - 1, use: run => { run.slots = Math.min(CONFIG.maxSlots, run.slots + 1); } }
];
const SNACK = Object.fromEntries(SNACKS.map(x => [x.id, x]));

// 합승객. f는 함께 타는 동안의 효과(n은 같은 손님을 만난 수), on은 태울 때 한 번. evil은 정전을 겪은 뒤에만 찾아온다
const COMPS = [
  { id: 'granny', sym: TANG, k: ['TANG:v'], n: '귤 파는 할머니', d: '귤과 달걀의 그림값 +1', q: '하나 까 줄까? 손은 따뜻하네.', f: (s, n) => { s.v[TANG] += n; s.v[EGG] += n; } },
  { id: 'mender', sym: UMB, k: ['UMB:w'], n: '우산 고치는 아저씨', d: '우산이 더 자주 나온다 (+9)', q: '살만 고치면 십 년은 더 씁니다.', f: (s, n) => { s.w[UMB] += 9 * n; } },
  { id: 'keeper', sym: LAMP, k: ['LAMP:w'], n: '등대에서 온 아이', d: '등불이 더 자주 나온다 (+11)', q: '불은 원래 깜빡여야 안심돼요.', f: (s, n) => { s.w[LAMP] += 11 * n; } },
  { id: 'stargazer', sym: MOON, k: ['MOON:w'], n: '별 보는 아이', d: '초승달이 더 자주 나온다 (+7)', q: '저기 저 별은 아직 이름이 없어요.', f: (s, n) => { s.w[MOON] += 7 * n; } },
  { id: 'postman', sym: BAG, k: ['BAG:w'], n: '우편배달부', d: '가방이 더 자주 나온다 (+6)', q: '이 편지, 주소가 종점이네요.', f: (s, n) => { s.w[BAG] += 6 * n; } },
  { id: 'collector', sym: CLOCK, k: ['CLOCK:v'], n: '시계 수집가', d: '시계의 그림값 +8', q: '이건 1분에 60초를 정확히 갑니다.', f: (s, n) => { s.v[CLOCK] += 8 * n; } },
  { id: 'watch', n: '시계방 주인', d: '라운드당 넘기기 +2', q: '시간은 조금 더 드릴 수 있지요.', f: (s, n) => { s.flips += 2 * n; } },
  { id: 'napper', k: ['hold'], n: '조는 학생', d: '라운드당 붙잡기 +2', q: '……다음 역에서 깨워 주세요.', f: (s, n) => { s.holds += 2 * n; } },
  { id: 'aunt', n: '짐이 많은 이모', d: '선반 +1칸', q: '거기 좀 비켜 봐, 이것도 올려야 돼.', ok: run => run.slots < CONFIG.maxSlots, on: run => { run.slots = Math.min(CONFIG.maxSlots, run.slots + 1); } },
  { id: 'coach', n: '체조 선생', d: '3칸으로 이어진 줄의 배수 +1', q: '허리 펴고, 하나 둘 셋!', f: (s, n) => { s.small += n; } },
  { id: 'carpenter', n: '줄자 든 목수', d: '4칸 이상 이어진 모양의 배수 +3', q: '길이는 길수록 좋은 법이지요.', f: (s, n) => { s.large += 3 * n; } },
  { id: 'singer', k: ['ring'], n: '떠돌이 악사', d: '라운드의 첫 넘기기에 난 모양이 두 번 더 울린다', q: '첫 소절은 세 번 부르는 겁니다.', f: (s, n) => { s.ring.first += 2 * n; } },
  { id: 'goldsmith', k: ['odds'], n: '금 세공사', d: '칸마다 4% 확률로 금빛 칸(점수 +100%)이 된다', q: '조금만 문지르면 빛이 나요.', f: (s, n) => { s.cell.gold += 0.04 * n; } },
  { id: 'banker', k: ['money'], n: '은행원', d: '이자율 +10%p', q: '티끌도 매일 모으면 산입니다.', f: (s, n) => { s.interest += 0.1 * n; } },
  { id: 'cheer', n: '응원단장', d: '전체 배수 +0.4', q: '할 수 있다! 조용히, 할 수 있다.', f: (s, n) => { s.bonus += 0.4 * n; } },
  { id: 'electrician', l: ['btn'], n: '전기 기사', d: '버튼 수하물이 라운드마다 모두 충전된다', q: '두꺼비집부터 봅시다.', ok: run => !run.comps.electrician && run.shelf.some(x => ITEM[x.id].btn), f: s => { s.charge = true; } },
  { id: 'tailor', n: '재단사', d: '묶음 세트가 수하물 1개 적어도 켜진다', q: '한 치수쯤은 제가 줄여 드리죠.', ok: run => !run.comps.tailor },
  { id: 'haggler', n: '흥정하는 상인', d: '다음 구간 동안 카트의 수하물 값이 모두 1씩 싸진다', q: '에이, 두 개 살 테니 깎아 줘요.', once: true, on: run => { run.saleSec = run.phase === 'guest' ? run.sec : run.sec + 1; } },
  { id: 'engraver', n: '각인사', d: '선반의 수하물 하나에 무작위 변종이 붙는다', q: '이름을 새겨 드릴까요, 운을 새겨 드릴까요?', once: true, ok: run => run.shelf.some(x => !x.va), on: run => { const c = run.shelf.filter(x => !x.va), x = c[rint(run, c.length)]; x.va = rollVar(run, x.id); } },
  { id: 'guard', dark: true, n: '야간 경비원', d: '정전 한도 +1', q: '어두운 건 익숙합니다.', f: (s, n) => { s.limit += n; } },
  { id: 'retired', n: '은퇴한 역무원', d: '다음 구간 운임 -30% (한 번)', q: '표는 내가 한 번 봐 드리지.', once: true, on: run => { run.fareCut = 0.3; } },
  { id: 'stamps', n: '도장 수집가', d: '스탬프 +5 (한 번)', q: '이 역 도장, 두 개나 있어요.', once: true, on: run => { run.stamps += 5; } },
  { id: 'hasty', k: ['short'], n: '성급한 여행자', d: '모든 줄과 2×2의 배수 +1, 대신 라운드당 넘기기 -2', q: '다음 역 아직이에요? 빨리 갑시다!', risk: true, f: (s, n) => { for (const k of 'hvdb') s.add[k] += n; s.flips -= 2 * n; } },
  { id: 'shadow', evil: true, k: ['tunnel'], n: '그림자 손님', d: '전체 배수 +1, 대신 터널이 더 자주 나온다 (+1)', q: '……옆에 앉아도 되지?', risk: true, f: (s, n) => { s.bonus += n; s.tunnel += n; } },
  { id: 'gambler', evil: true, n: '노름꾼', d: '지갑의 토큰이 두 배, 대신 스탬프를 모두 잃는다', q: '한 판만 더 하지. 딱 한 판.', risk: true, once: true, on: run => { run.wallet *= 2; run.stamps = 0; } },
  { id: 'tout', evil: true, n: '암표상', d: '스탬프가 두 배(최대 +30), 대신 지갑이 0이 된다', q: '도장이라면 얼마든지 있어.', risk: true, once: true, on: run => { run.stamps += Math.min(30, run.stamps); run.wallet = 0; } },
  { id: 'junkman', evil: true, n: '고물 장수', d: '무작위 수하물 2개를 그냥 준다, 대신 스탬프를 모두 잃는다', q: '어디서 났는지는 묻지 말고.', risk: true, once: true, ok: run => usedSlots(run) <= run.slots - 2, on: run => { run.stamps = 0; const pool = ITEMS.filter(i => !owned(run, i.id) && inPlay(run, i, run.sec + 1)); for (let k = 0; k < 2 && usedSlots(run) < run.slots && pool.length; k++) place(run, pool.splice(rint(run, pool.length), 1)[0].id); } },
  { id: 'timeman', evil: true, n: '시간 장수', d: '라운드당 넘기기 +3, 대신 이번 판 내내 운임 +12%', q: '시간은 돈이라고들 하더군.', risk: true, f: (s, n) => { s.flips += 3 * n; } },
  { id: 'fogman', evil: true, n: '안개 장수', d: '귤과 달걀이 절반만 나온다, 대신 선반의 수하물 하나가 사라진다', q: '안 보이면 없는 거나 같지.', risk: true, ok: run => run.shelf.length > 0, on: run => { run.shelf.splice(rint(run, run.shelf.length), 1); }, f: (s, n) => { s.wm[TANG] *= 0.5 ** n; s.wm[EGG] *= 0.5 ** n; } },
  { id: 'polisher', evil: true, n: '구두닦이', d: '선반의 수하물 하나가 ★★★이 된다, 대신 다음 구간의 라운드 -1', q: '반짝이게 해 줄게. 대신 좀 걸려.', risk: true, once: true, ok: run => run.shelf.some(x => x.lv < maxLv(x.id)), on: run => { const c = run.shelf.filter(x => x.lv < maxLv(x.id)), x = c[rint(run, c.length)]; x.lv = maxLv(x.id); fill(x); run.lessNext = 1; } },
  // 종점 뒤, 우주로 나아가는 길에서만 만나는 손님
  { id: 'rabbit', space: true, k: ['snack'], n: '달토끼', d: '간식을 먹을 때마다 이번 판 내내 전체 배수 +0.15', q: '떡은 하나만 집으세요. 두 개는 무거워요.' },
  { id: 'astronaut', space: true, k: ['hold'], n: '길 잃은 우주 비행사', d: '라운드당 넘기기 +2, 붙잡기 +1', q: '교신이 끊긴 지 3년째입니다. 지금 몇 시입니까?', f: (s, n) => { s.flips += 2 * n; s.holds += n; } },
  { id: 'starman', space: true, k: ['odds'], n: '별똥별 줍는 할아버지', d: '칸마다 4% 확률로 도장 칸(스탬프 +1)이 된다', q: '떨어진 별은 먼저 줍는 사람 거야.', f: (s, n) => { s.cell.stamp += 0.04 * n; } },
  { id: 'alien', space: true, n: '외계인 관광객', d: '모든 그림의 그림값 +3', q: '이것이 지구의 귤입니까? 사진 한 장만요.', f: (s, n) => { for (let i = 0; i < 7; i++) s.v[i] += 3 * n; } },
  { id: 'robot', space: true, n: '고장 난 로봇', d: '라운드의 마지막 넘기기 점수 ×3', q: '삐. 좌석을 찾을 수 없습니다. 서서 갑니다. 삐.', f: (s, n) => { s.last *= 1 + 2 * n; } },
  { id: 'comet', space: true, n: '혜성 배달부', d: '역에 도착할 때마다 스탬프 +3', q: '76년에 한 번 들릅니다. 서명 부탁드려요.', f: (s, n) => { s.walnut += 3 * n; } },
  { id: 'hole', evil: true, space: true, n: '검은 구멍', d: '전체 배수 +3, 대신 선반의 수하물 2개가 사라진다', q: '빨려 들어가는 건 금방이야.', risk: true, ok: run => run.shelf.length > 1, on: run => { for (let k = 0; k < 2; k++) run.shelf.splice(rint(run, run.shelf.length), 1); }, f: (s, n) => { s.bonus += 3 * n; } }
];
const COMP = Object.fromEntries(COMPS.map(c => [c.id, c]));

const ROUTES = [ // s는 노선도 옆에 적는 짧은 말
  { id: 'main', n: '본선', sp: '은하 본선', s: '', d: '특별한 규칙이 없습니다', fare: 1, rounds: 3 },
  { id: 'coast', sym: MOON, k: ['MOON:w'], n: '해안선', sp: '달빛 항로', s: '초승달이 잦음', d: '초승달이 더 자주 나옵니다 (+7). 운임 +10%', fare: 1.1, rounds: 3 },
  { id: 'mountain', dark: true, k: ['tunnel'], n: '산악선', sp: '운석 항로', s: '배수 +0.5, 터널이 잦음', d: '전체 배수 +0.5, 대신 터널이 더 자주 나옵니다 (+1.5)', fare: 1, rounds: 3 },
  { id: 'express', n: '급행선', sp: '초광속 항로', s: '라운드 2번', d: '라운드 2번, 운임 -40%, 도착하면 스탬프 +3', fare: 0.6, rounds: 2, stamps: 3 },
  { id: 'snow', n: '설원선', sp: '얼음 항로', s: '열 하나가 얼어붙음', d: '라운드마다 열 하나가 얼어 2·3번째 넘기기에서 움직이지 않고, 그때는 붙잡기를 못 씁니다. 도착하면 스탬프 +2', fare: 1, rounds: 3, stamps: 2 },
  { id: 'local', n: '완행선', sp: '표류 항로', s: '라운드 4번, 이자 없음', d: '라운드 4번, 이자 없음, 운임 +10%', fare: 1.1, rounds: 4 }
];
const ROUTE = Object.fromEntries(ROUTES.map(r => [r.id, r]));
const routeName = (r, sec) => sec > 8 ? r.sp : r.n;
// 종점 뒤: 9~16구간은 땅을 떠나 우주 끝까지 나아가고, 17~24구간은 거울 우주를 지나 거꾸로 돌아온다. 그다음은 다음 우주. 구역마다 규칙이 하나씩 붙는다
const ZONES = [
  { id: 'cloud', n: '구름 위', st: '구름마루', s: '넘기기 +1', d: '비구름 위로 올라갑니다. 라운드당 넘기기 +1', say: '비구름 위로 올라왔습니다. 여기부터는 우산이 필요 없습니다.', f: s => { s.flips += 1; } },
  { id: 'orbit', n: '지구 궤도', st: '푸른테두리', s: '붙잡기 +2', d: '무중력이라 붙잡기 쉽습니다. 라운드당 붙잡기 +2', say: '창밖으로 지구가 보입니다. 두고 오신 것이 있어도 이제는 못 돌아갑니다.', f: s => { s.holds += 2; } },
  { id: 'moon', n: '달', st: '달맞이', s: '초승달 값 +12', d: '달이 코앞입니다. 초승달의 그림값 +12, 더 자주 나옴 (+8)', say: '달입니다. 토끼는 정말 있습니다. 표도 잘 삽니다.', f: s => { s.v[MOON] += 12; s.w[MOON] += 8; } },
  { id: 'mars', n: '화성', st: '붉은모래', s: '메아리 칸 4%', d: '협곡에 소리가 되돌아옵니다. 칸마다 4% 확률로 메아리 칸(한 번 더 울림)', say: '화성입니다. 먼지가 많으니 창문은 꼭 닫아 두세요.', f: s => { s.cell.echo += 0.04; } },
  { id: 'jupiter', n: '목성', st: '큰바람', s: '배수 +1.5, 넘기기 -1', d: '몸이 무거워집니다. 전체 배수 +1.5, 대신 라운드당 넘기기 -1', say: '목성입니다. 몸이 무거워지셔도 운임은 그대로 받습니다.', f: s => { s.bonus += 1.5; s.flips -= 1; } },
  { id: 'saturn', n: '토성', st: '고리나루', s: '가로줄 배수 +2', d: '고리를 따라 달립니다. 가로로 이어진 줄의 배수 +2', say: '토성의 고리 위를 지납니다. 얼음이니 미끄러지지 마세요.', f: s => { s.add.h += 2; } },
  { id: 'nebula', n: '성운', st: '별마당', s: '금빛 칸 6%', d: '별이 태어나는 곳입니다. 칸마다 6% 확률로 금빛 칸(점수 +100%)', say: '별이 태어나는 곳입니다. 조용히 지나가겠습니다.', f: s => { s.cell.gold += 0.06; } },
  { id: 'edge', n: '우주 끝', st: '우주끝', s: '배수 +3, 터널이 잦음', d: '빛도 빠져나오지 못하는 곳입니다. 전체 배수 +3, 대신 터널이 더 자주 나옴 (+2)', say: '빛도 못 빠져나오는 곳을 지납니다. 열차는 빠져나갑니다. 아마도요.', f: s => { s.bonus += 3; s.tunnel += 2; } }
];
const MIRROR = { s: '거울 표시판', d: '거울 우주에서는 오른쪽 두 열이 왼쪽 두 열을 비춥니다', say: '창밖이 뒤집혔습니다. 놀라지 마세요. 뒤집힌 쪽이 저희일 수도 있습니다.' };
const SPOTS = [...ZONES.map(z => ({ id: 'z_' + z.id, n: z.n, d: z.d, st: z.st, zone: z.id })), { id: 'z_back', n: '거울 우주', d: MIRROR.d, zone: 'nebula', back: true }], SPOT = Object.fromEntries(SPOTS.map(z => [z.id, z])); // 일지에 남는 가 본 곳
// 몇 번째 우주의 어느 구역인지. back은 거울 우주(돌아오는 길), z가 -1이면 거꾸로 된 땅
function placeOf(sec) { if (sec <= 8) return null; const k = (sec - 9) % 16, back = k > 7, z = back ? 14 - k : k; return { uni: Math.floor((sec - 9) / 16) + 1, back, z, zone: ZONES[z] || null }; }
// 서로 힘을 키워 주는 짝. 가진 낱말(k)이 상대가 바라는 낱말(l)이거나, 같은 그림의 값·확률·금빛을 나눠 키우는 사이
const ANY = id => ITEM[id] || COMP[id] || ROUTE[id];
const roleOf = x => (x.k || []).filter(q => q.includes(':'));
function isMate(a, b) {
  const x = ANY(a), y = ANY(b); if (!x || !y || a === b) return false; const hit = (p, q) => (p.k || []).some(w => (q.l || []).includes(w));
  return (CONFIG.packs && !!recipeOf(a, b)) || hit(x, y) || hit(y, x) || (x.sym != null && x.sym === y.sym && roleOf(x).some(p => roleOf(y).some(q => p !== q)));
}
const matesOf = (run, id) => [...run.shelf.map(x => x.id), ...Object.keys(run.comps)].filter(x => isMate(id, x)); // 지금 가진 것 가운데 id의 짝
// 승차권: 누군가 두고 내린 표. how를 채우면 얻고, 새로 탈 때 한 장을 골라 그 판의 규칙을 바꾼다.
const PASSES = [
  { id: 'none', n: '표 없음', d: '기본 규칙 그대로 탑니다' },
  { id: 'stand', n: '입석표', d: '시작 스탬프 +4, 대신 선반 -1칸', how: '3번째 역에 도착하기', stamps: 4, slots: -1 },
  { id: 'student', n: '학생 할인권', d: '운임 -25%, 대신 이자 없음', how: '라운드를 2번 이상 남기고 일찍 출발하기', fare: 0.75, noInterest: true },
  { id: 'dining', n: '식당차표', d: '간식이 모두 스탬프 1개, 대신 시작 스탬프 -2', how: '한 판에 간식을 8번 먹기', snack: 1, stamps: -2 },
  { id: 'oneway', n: '편도표', d: '행운 +1, 대신 라운드당 붙잡기 -2', how: '붙잡기를 한 번도 쓰지 않고 4번째 역에 도착하기', luck: 1, holds: -2 },
  { id: 'first', n: '특실표', d: '선반 +2칸, 대신 운임 +20%', how: '수하물 8개를 싣고 역에 도착하기', slots: 2, fare: 1.2 },
  { id: 'vary', n: '수집가표', d: '변종이 3배 자주 나온다, 대신 카트를 다시 부르는 값 +1', how: '변종 수하물 3개를 싣고 역에 도착하기', vary: 3, reroll: 1 },
  { id: 'night', n: '심야 승차권', d: '전체 배수 +0.3, 대신 터널이 1구간부터 나오고 정전 한도 -1', how: '정전을 한 번도 겪지 않고 6번째 역에 도착하기', bonus: 0.3, limit: -1, darkFrom: 1 },
  { id: 'group', n: '단체표', d: '손님 한 명을 태우고 출발, 대신 라운드당 넘기기 -1', how: '6번째 역에 도착하기', guest: true, flips: -1 },
  { id: 'echo', n: '메아리표', d: '칸마다 6% 확률로 메아리 칸(한 번 더 울림)이 된다, 대신 라운드당 넘기기 -1', how: '한 번에 10번 이상 울리기', echo: 0.06, flips: -1 },
  { id: 'risky', n: '위험 승차권', d: '전체 배수 +0.5, 대신 역마다 위험한 손님만 찾아온다', how: '한 판에 위험한 손님을 3명 태우기', bonus: 0.5, evil: true },
  { id: 'galaxy', n: '은하 승차권', d: '우주 손님이 처음부터 찾아온다, 대신 운임 +20%', how: '종점을 지나 달맞이역에 도착하기', space: true, fare: 1.2 },
  { id: 'sleeper', n: '침대칸표', d: '구간마다 라운드 +1, 대신 라운드당 넘기기 -2, 운임 +40%', how: '종점에 도착하기', rounds: 1, flips: -2, fare: 1.4 }
];
const PASS = Object.fromEntries(PASSES.map(p => [p.id, p]));
const passOf = run => PASS[run.pass] || PASS.none;
const PASS_WHEN = { // 역에 도착한 순간에 확인한다. o는 arrive()의 결과
  stand: r => r.sec >= 3, student: (r, o) => o.skipped >= 2, oneway: r => r.sec >= 4 && r.held === 0,
  night: r => r.sec >= 6 && r.blackouts === 0, group: r => r.sec >= 6, sleeper: r => r.sec >= 8,
  dining: r => (r.ate || 0) >= 8, first: r => r.shelf.length >= 8, vary: r => r.shelf.filter(x => x.va).length >= 3, echo: r => (r.rings || 0) >= 10,
  galaxy: r => r.sec >= 11, risky: r => Object.entries(r.comps).reduce((a, [k, n]) => a + (COMP[k].evil ? n : 0), 0) >= 3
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

// 오늘의 표: 날짜마다 씨앗과 승차권이 정해진 판. 같은 날에는 누가 타도 카트, 손님, 표시판의 운이 같다
const dayKey = (d = new Date()) => 'd' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
const dayPass = day => { // 승차권 13가지를 섞어 하루에 하나씩. 13일 동안 모두 한 번씩 나온다
  const n = Math.floor(Date.UTC(+day.slice(1, 5), +day.slice(5, 7) - 1, +day.slice(7)) / 864e5), m = PASSES.length; return pickSome({ rng: seedToInt('표 묶음 ' + Math.floor(n / m)) }, PASSES.map(p => p.id), m)[n % m];
};
const luckAt = (run, key) => { if (run.day) run.rng = seedToInt(`${run.seed} ${key}`); }; // 앞에서 몇 번을 넘겼든 다음 카트와 라운드의 운이 달라지지 않게 한다
function newRun({ seed, dest = '집', diff = 'normal', pass = 'none', day = null }) {
  const p = PASS[pass] || PASS.none;
  return {
    v: 1, fv: 2, seed, rng: seedToInt(seed), dest, diff, pass: p.id, day,
    sec: 1, round: 0, route: 'main', phase: 'cart',
    wallet: 0, stamps: CONFIG.startStamps + (p.stamps || 0), shelf: [], slots: CONFIG.slots + (p.slots || 0),
    comps: {}, umb: 0, fareCut: 0, miss: 0, keep: null, held: 0, perm: { w: SYMBOLS.map(() => 0), mult: 0 },
    offer: [], snack: null, rd: null, last: null, best: 0, bestText: '', flips: 0, blackouts: 0
  };
}
const permOf = run => run.perm || (run.perm = { w: SYMBOLS.map(() => 0), mult: 0 }); // 이번 판 내내 남는 것 (예전에 저장한 판에는 없다)
// 첫 화면을 연다. 단체표는 카트보다 손님을 먼저 고른다.
function openRun(run) {
  if (passOf(run).guest) { luckAt(run, 'g'); run.phase = 'guest'; run.offer = rollComps(run); } else openCart(run);
}

// 터널은 CONFIG.darkFrom 구간부터 나오고, 뒤로 갈수록 잦아진다. 그 전에는 터널이 있어야 쓸모 있는 것(dark)도 나오지 않는다.
const darkFrom = run => passOf(run).darkFrom || CONFIG.darkFrom;
const tunnelAt = (run, sec = run.sec) => sec < darkFrom(run) ? 0 : CONFIG.tunnelBase + CONFIG.tunnelStep * Math.max(0, Math.min(8, sec) - CONFIG.darkFrom) + CONFIG.tunnelSpace * Math.max(0, sec - 8);
const inPlay = (run, x, sec = run.sec) => (!x.dark || sec >= darkFrom(run)) && (!x.from || sec >= x.from) && (!x.space || sec > 8 || !!passOf(run).space);

// 지금 적용되는 모든 효과를 한곳에서 합친다. 더하기를 먼저, 곱하기를 나중에.
function calc(run, route = run.route) {
  const p = passOf(run), tags = { food: 0, light: 0, tool: 0, junk: 0 }, z = SYMBOLS.map(() => 0), pw = (run.perm && run.perm.w) || z;
  for (const x of run.shelf) for (const t of tagsOf(x.id)) tags[t]++; // 꾸러미는 재료 둘로 센다
  const s = {
    tags, w: SYMBOLS.map((x, i) => x.w + pw[i]), v: SYMBOLS.map(x => x.v), vm: SYMBOLS.map(() => 1), wm: SYMBOLS.map(() => 1), tunnel: 0,
    bonus: p.bonus || 0, glow: 0, dud: 0, chew: 0, beads: 0, all: 1, add: { h: 0, v: 0, d: 0, b: 0 }, small: 0, large: 0,
    first: 1, last: 1, coupler: 1, single: 1, mixed: 1, clear: 1, weight: 1, long: 1,
    luck: p.luck || 0, tea: 0, pin: 0, lastLuck: 0, flips: CONFIG.flips + (p.flips || 0), holds: CONFIG.holds + (p.holds || 0), limit: CONFIG.darkLimit + (p.limit || 0),
    interest: CONFIG.interest, noInterest: false, keep: 0, key: 0, wick: false, twin: 0, umbGain: 0, sticker: 0, encore: 0, walnut: 0, bottle: 0,
    ring: { best: 0, v: 0, b: 0, held: 0, first: 0, last: 0, warm: 0, cool: 0 }, cell: { gold: 0, sym: SYMBOLS.map(() => 0), stamp: 0, echo: p.echo || 0, spark: 0 }, odds: 1,
    rand: [], eat: [], candle: [], guard: 0, popper: 1, ink: 0, safe: 0, badge: 0, big: 0, dynamo: 0, scale: 0, mirror: false, charge: false, part: []
  };
  const riders = Object.values(run.comps).reduce((a, n) => a + n, 0);
  const apply = (x, i, copy) => { // 선반의 한 칸. 보온병 옆 먹거리는 숫자가 곱해진다
    const it = ITEM[x.id]; if (!it.f) return; const k = warmAt(run.shelf, i), was = s.bonus;
    it.f(s, powerOf(x) * k, { run, x, k, tags, riders, copy }); s.part[i] = (s.part[i] || 0) + s.bonus - was; // part: 이 칸이 지금 전체 배수에 더하는 몫
  };
  for (const x of run.shelf) if (x.va && VARS[x.va] && VARS[x.va].f) VARS[x.va].f(s);
  run.shelf.forEach((x, i) => { apply(x, i); if (x.id === 'carbon' && canCopy(run.shelf[i + 1])) apply(run.shelf[i + 1], i + 1, true); }); // 먹지는 오른쪽 것을 한 번 더
  for (const id in run.comps) if (COMP[id] && COMP[id].f) COMP[id].f(s, run.comps[id]);
  const need = CONFIG.setNeed - (run.comps.tailor ? 1 : 0), bigNeed = CONFIG.setBig - (run.comps.tailor ? 1 : 0), lv = s.sets = {};
  for (const t in tags) lv[t] = tags[t] >= bigNeed ? 2 : tags[t] >= need ? 1 : 0;
  s.need = need; s.bigNeed = bigNeed;
  s.flips += [0, 1, 3][lv.food]; s.holds += [0, 1, 3][lv.tool]; s.bonus += [0, 0.5, 1.5][lv.junk]; const glow = CONFIG.lightSet === false ? 0 : [0, 3, 10][lv.light]; s.v[LAMP] += glow; s.v[MOON] += glow;
  if (route === 'coast') s.w[MOON] += 7; if (route === 'mountain') s.bonus += 0.5;
  const at = run.phase === 'arrive' || run.phase === 'end' ? null : placeOf(run.sec); if (at) { if (at.zone) at.zone.f(s); if (at.back) s.mirror = true; } // 종점 뒤의 구역 규칙. 역에 서 있는 동안은 없다
  s.v[UMB] += run.umb; s.bonus += (run.perm && run.perm.mult) || 0;
  const b = run.buff, fx = run.phase === 'flip' && run.rd && run.rd.fx;
  if (b) { s.luck += b.luck; s.flips += b.flips; s.holds += b.holds; s.first *= b.first; s.bonus += b.bonus; s.limit += b.limit; s.cell.gold += b.gold; }
  if (fx) { for (let i = 0; i < 7; i++) s.vm[i] *= fx.sym; for (const k in s.add) s.add[k] += fx.shape; s.big5 = fx.shape; s.ring.warm += fx.warm; s.ring.cool += fx.cool; }
  for (let i = 0; i < 7; i++) { s.w[i] *= s.wm[i]; s.v[i] *= s.vm[i]; }
  s.tw = tunnelAt(run) && tunnelAt(run) + s.tunnel + (route === 'mountain' ? 1.5 : 0); if (lv.light) s.tw *= 0.5;
  s.total = s.w.reduce((a, x) => a + x, 0) + s.tw;
  s.flips = Math.max(CONFIG.minFlips, s.flips); s.holds = Math.max(0, s.holds);
  if (route === 'local' || p.noInterest || s.noInterest) s.interest = 0;
  const c = s.cell; for (const k of ['gold', 'stamp', 'echo', 'spark']) c[k] = Math.min(0.6, c[k] * s.odds); c.sym = c.sym.map(x => Math.min(1, x * s.odds));
  s.cells = c.gold + c.stamp + c.echo + c.spark + c.sym.reduce((a, x) => a + x, 0) > 0;
  return s;
}

const ruleOf = run => run && !run.fv ? CONFIG.prev : CONFIG; // fv: 운임표 번호. 없으면 예전 판
const baseFare = (sec, run) => { const f = run && run.old ? CONFIG.oldFares : ruleOf(run).fares; return sec <= 8 ? f[sec - 1] : f[7] * Math.pow(CONFIG.spaceGrowth, Math.min(8, sec - 8)) * Math.pow(CONFIG.mirrorGrowth, Math.max(0, sec - 16)); };
const fareAt = (run, sec, route = 'main', cut = 0) =>
  Math.ceil(baseFare(sec, run) * ruleOf(run).difficulty[run.diff] * ROUTE[route].fare * (passOf(run).fare || 1) * (1 + 0.12 * (run.comps.timeman || 0) + run.shelf.reduce((a, x) => a + ((x.va && VARS[x.va] && VARS[x.va].fare) || 0), 0)) * (1 - cut) - 1e-9);
const fareFor = (run, route = run.route) => fareAt(run, run.sec, route, run.fareCut);
const roundsFor = (run, route = run.route) => Math.max(1, ROUTE[route].rounds + (passOf(run).rounds || 0) - (run.less || 0));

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
  if (s.mirror) for (let r = 0; r < CONFIG.rows; r++) for (const c of [3, 4]) if (c !== held) b[r * CONFIG.cols + c] = b[r * CONFIG.cols + 4 - c]; // 손거울: 붙잡은 열은 그대로 둔다
  return b;
}
// 특수 칸: 그림이 정해진 뒤 칸마다 한 번씩 뽑는다. 붙잡은 열의 칸은 그대로 남는다
function drawCells(run, s, b, prev, held) {
  if (!s.cells && !(prev && held >= 0)) return null;
  const c = s.cell, m = Array(CELLS).fill(0);
  for (let i = 0; i < CELLS; i++) {
    const col = i % CONFIG.cols; if (b[i] === TUNNEL) continue;
    if (col === held) { m[i] = prev ? prev[i] : 0; continue; }
    if (s.mirror && col > 2) { m[i] = m[i - col + 4 - col]; continue; }
    let x = rnd(run); m[i] = (x -= c.gold + c.sym[b[i]]) < 0 ? GOLD : (x -= c.stamp) < 0 ? STAMP : (x -= c.echo) < 0 ? ECHO : (x -= c.spark) < 0 ? SPARK : 0;
  }
  return m;
}

const DIRS = [['h', 0, 1], ['v', 1, 0], ['d', 1, 1], ['d', 1, -1]];
// 다섯 칸짜리 모양: 지그재그(가로로 한 칸씩 오르내림)와 십자
const BIG5 = []; for (let r = 0; r < CONFIG.rows - 1; r++) for (const up of [0, 1]) BIG5.push(['z', [0, 1, 2, 3, 4].map(c => (r + ((c + up) % 2)) * CONFIG.cols + c)]);
for (let r = 1; r < CONFIG.rows - 1; r++) for (let c = 1; c < CONFIG.cols - 1; c++) { const i = r * CONFIG.cols + c; BIG5.push(['p', [i, i - CONFIG.cols, i + CONFIG.cols, i - 1, i + 1]]); }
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
  if (CONFIG.bigShapes) for (const [kind, cells] of BIG5) { const s = b[cells[0]]; if (s !== TUNNEL && cells.every(i => b[i] === s)) out.push({ kind, len: 5, sym: s, cells }); }
  if (b[0] !== TUNNEL && b.every(x => x === b[0])) out.push({ kind: 'f', len: CELLS, sym: b[0], cells: b.map((_, i) => i) });
  return out;
}
const KIND = { h: '가로', v: '세로', d: '대각선', b: '2×2', z: '지그재그', p: '십자', f: '만석' };
const shapeName = x => x.kind === 'b' ? '2×2 묶음' : x.kind === 'f' ? '만석' : `${KIND[x.kind]} ${x.len}칸`;
const isLong = x => x.kind !== 'b' && x.kind !== 'f' && x.len >= 4;

// 모양마다 그림값 × 모양 배수를 내고, 한 번 더 울리는 만큼 더한 뒤, 전체 배수와 곱하기 효과를 곱한다. 버림은 맨 끝에서 한 번만.
// more: 라운드 안에서 쌓인 전체 배수, mods: 특수 칸
function scoreBoard(b, s, { held = -1, seen = 0, first = false, last = false, more = 0, mods = null } = {}) {
  const shapes = findShapes(b); let sum = 0, rings = 0, top = null;
  for (const x of shapes) {
    const inHeld = held >= 0 && x.cells.some(i => i % CONFIG.cols === held), count = k => mods ? x.cells.filter(i => mods[i] === k).length : 0, up = s.big5 || 0;
    x.val = s.v[x.sym];
    x.mult = x.kind === 'f' ? CONFIG.full : x.kind === 'b' ? CONFIG.block + s.add.b : x.kind === 'z' ? CONFIG.zig + up : x.kind === 'p' ? CONFIG.cross + up : CONFIG.line[x.len] + s.add[x.kind];
    if (x.len === 3) x.mult += s.small; else if (isLong(x)) x.mult += s.large;
    x.by = (inHeld ? s.weight : 1) * (isLong(x) ? s.long : 1) * (1 + count(GOLD));
    x.one = x.val * x.mult * x.by; x.why = [];
    const again = (n, id) => { for (let k = 0; k < n && x.why.length < CONFIG.ringCap; k++) x.why.push(id); };
    if (x.kind === 'v') again(s.ring.v, 'smallbell'); if (x.kind === 'b') again(s.ring.b, 'tamb'); if (inHeld) again(s.ring.held, 'recorder');
    if (first) again(s.ring.first, 'singer'); if (last) again(s.ring.last, 'window'); if (WARM.includes(x.sym)) again(s.ring.warm, 'warmsig'); else again(s.ring.cool, 'coolsig');
    again(Math.min(2, count(ECHO)), 'echo'); if (!top || x.one > top.one) top = x;
  }
  if (top) for (let k = 0; k < s.ring.best && top.why.length < CONFIG.ringCap; k++) top.why.push('conch');
  for (const x of shapes) { x.pts = x.one * (1 + x.why.length); sum += x.pts; rings += 1 + x.why.length; }
  const steps = [], all = 1 + s.bonus + s.glow * seen + more; let pay = sum;
  const by = (n, t, id) => { if (n !== 1) { pay *= n; steps.push([t, n, id]); } };
  if (shapes.length) {
    by(all, '전체 배수'); if (first) by(s.first, '첫 넘기기', 'noodle'); if (last) by(s.last, '마지막 넘기기', 'soda');
    if (rings >= CONFIG.manyRings) by(s.coupler, '연결기', 'coupler'); if (shapes.length === 1) by(s.single, '돋보기', 'loupe');
    if (shapes.some(x => x.sym !== shapes[0].sym)) by(s.mixed, '꼬마전구', 'bulbs'); if (!b.includes(TUNNEL)) by(s.clear, '독서등', 'reading'); by(s.all, '멈춘 시계', 'stopclock');
  }
  return { shapes, sum, steps, rings, pay: Math.floor(pay + 1e-9) };
}

const pityOf = run => run.miss >= CONFIG.pityFrom ? CONFIG.pityLuck + CONFIG.pityStep * (run.miss - CONFIG.pityFrom) : 0;

function openCart(run) { luckAt(run, `c${run.sec}.${run.round}`); run.phase = 'cart'; run.sale = run.saleNext || 0; run.saleNext = 0; run.rolls = 0; run.offer = rollCart(run); run.snack = rollSnack(run); }
const chargeAll = (run, every) => { for (const x of run.shelf) { const b = ITEM[x.id].btn; if (b && (every || b === 'round')) x.ch = 1; } };
const moreFlips = (rd, n) => { rd.left += Math.max(0, Math.min(n, CONFIG.flipCap - rd.done - rd.left)); }; // 한 라운드에 넘길 수 있는 횟수에는 끝이 있다
function startRound(run) {
  luckAt(run, `r${run.sec}.${run.round}`); run.phase = 'flip';
  run.rd = { left: 0, holds: 0, hand: 0, gauge: 0, seen: 0, done: 0, key: 0, last: 0, umb: false, bag: false, black: false, lost: 0, cols: [], ice: -1, board: run.rd ? run.rd.board : null, mods: null, fx: { luck: 0, sym: 1, shape: 0, warm: 0, cool: 0 } };
  const s = calc(run); chargeAll(run, s.charge); moreFlips(run.rd, s.flips); run.rd.holds = s.holds; if (run.route === 'snow') run.rd.ice = rint(run, CONFIG.cols);
}
// 라운드 안에서 쌓이는 전체 배수: 군고구마(꽝), 마른오징어(넘긴 횟수), 구슬 꿰미(이어진 점수)
const roundMult = (rd, s, n = rd.done) => s.dud * (rd.duds || 0) + s.chew * n + s.beads * (rd.streak || 0);
const iceNow = rd => rd.ice >= 0 && rd.done >= 1 && rd.done < 3; // 2번째와 3번째 넘기기
const canHold = rd => rd.done >= 1 && rd.holds > 0 && !iceNow(rd);
// 몇 번 쓰면 없어지는 것: 한 번 쓰고, 다 쓰면 선반에서 치운다
function spend(run, x, ev) { if (!x || x.n == null) return; if (--x.n <= 0) { run.shelf = run.shelf.filter(y => y !== x); ev.gone.push(x.id); } }
const chargeOne = (run, sec) => { const a = run.shelf.filter(y => ITEM[y.id].btn && !y.ch), x = a.find(y => ITEM[y.id].btn === 'sec') || (sec ? null : a[0]); if (x) x.ch = 1; return x; }; // 구간마다 충전되는 버튼을 먼저. sec: 라운드마다 저절로 충전될 것은 건너뛴다

// 넘기기 한 번. 기획서 7장의 순서 그대로.
function flip(run, hold = -1) {
  const rd = run.rd, s = calc(run);
  if (!rd || rd.black || rd.left <= 0) return null;
  let held = -1; const iced = iceNow(rd), fx = rd.fx || (rd.fx = { luck: 0, sym: 1, shape: 0, warm: 0, cool: 0 });
  if (iced) held = rd.ice; else if (hold >= 0 && canHold(rd)) { held = hold; rd.holds--; run.held = (run.held || 0) + 1; }
  const ev = { prev: rd.board, held, iced, first: rd.done === 0, black: false, pops: [], gone: [] };
  const pity = pityOf(run); let luck = s.luck + (run.miss > 0 ? s.tea : 0) + (held >= 0 && !iced ? s.pin : 0) + pity + fx.luck; fx.luck = 0;
  rd.left--; rd.done++; run.flips++;
  for (const q of s.rand) if (rnd(run) < Math.min(1, q.p * s.odds)) { luck += q.luck || 0; moreFlips(rd, q.flip || 0); ev.pops.push(q.id); spend(run, q.x, ev); } // 확률로 터지는 것
  const last = rd.left === 0; if (last) luck += s.lastLuck; for (const x of s.eat) spend(run, x, ev);
  const board = drawBoard(run, s, luck, ev.prev, held), mods = drawCells(run, s, board, rd.mods, held); // 1) 뽑기 2) 행운, 특수 칸
  rd.board = board; rd.mods = mods;
  const tunnels = board.filter(x => x === TUNNEL).length;               // 3) 터널
  rd.gauge += tunnels; rd.seen += tunnels; Object.assign(ev, { board, mods, luck, pity, tunnels, last });
  if (rd.gauge >= s.limit) {                                            // 4) 정전. 등잔이 먼저 막고(라운드마다 한 번), 그다음 양초가 대신 탄다
    if ((rd.guard || 0) < s.guard) { rd.guard = (rd.guard || 0) + 1; rd.gauge = 0; ev.saved = true; ev.pops.push('lantern'); }
    else if (s.candle.length) { rd.gauge = 0; ev.saved = true; ev.pops.push('candle'); spend(run, s.candle[0], ev); }
    else {
      const kept = Math.floor(rd.hand * s.keep + 1e-9);
      ev.black = rd.black = true; ev.lost = rd.lost = rd.hand - kept; rd.hand = kept; run.blackouts++; run.evil = CONFIG.evil !== false;
      return ev;
    }
  }
  const sc = scoreBoard(board, s, { held, seen: rd.seen, first: ev.first, last, more: roundMult(rd, s), mods }); // 5) 점수
  Object.assign(ev, sc);
  rd.hand += sc.pay; rd.last = sc.pay; run.rings = Math.max(run.rings || 0, sc.rings);
  run.miss = sc.shapes.length ? 0 : run.miss + 1;                       // 6) 연속 꽝
  if (sc.shapes.length) rd.streak = (rd.streak || 0) + 1; else { rd.streak = 0; rd.duds = (rd.duds || 0) + 1; if (s.bottle) { rd.hand += s.bottle; ev.tip = s.bottle; } }
  const has = k => sc.shapes.some(x => x.sym === k);                    // 7) 점수가 난 뒤
  if (has(UMB)) rd.umb = true;
  if (has(BAG)) rd.bag = true;
  if (has(LAMP) && s.wick && rd.gauge > 0) { rd.gauge = 0; ev.wick = true; }
  if (has(CLOCK) && rd.key < s.key) { rd.key++; moreFlips(rd, 1); ev.key = true; }
  if (s.twin && (rd.twin || 0) < s.twin && sc.shapes.some(x => x.kind === 'b')) { rd.twin = (rd.twin || 0) + 1; moreFlips(rd, 1); ev.twin = true; }
  if (sc.rings >= CONFIG.manyRings) {                                   // 8) 한 번에 여러 번 울렸을 때
    if (s.popper > fx.sym) { fx.sym = s.popper; ev.pops.push('popper'); }
    if (s.ink) { fx.shape += s.ink; ev.pops.push('ink'); }
    if ((rd.safe || 0) < s.safe) { const n = interestOn(run, run.wallet, s).n; if (n > 0) { rd.safe = (rd.safe || 0) + 1; rd.hand += n; ev.safe = n; ev.pops.push('safe'); } }
  }
  if (sc.rings >= CONFIG.manyRings + 1 && s.badge) { permOf(run).mult += s.badge; ev.pops.push('badge'); }
  if (mods) { // 특수 칸은 점수가 난 모양에 들어 있을 때만
    const hit = [...new Set(sc.shapes.flatMap(x => x.cells))], n = Math.min(hit.filter(i => mods[i] === STAMP).length, CONFIG.stampCellCap - (rd.stamped || 0));
    if (n > 0) { rd.stamped = (rd.stamped || 0) + n; run.stamps += n; ev.stamps = n; }
    for (const i of hit) if (mods[i] === SPARK && (rd.sparked || 0) < CONFIG.sparkCellCap) { const x = chargeOne(run); if (x) { rd.sparked = (rd.sparked || 0) + 1; (ev.sparks = ev.sparks || []).push(x.id); } } // 한도가 없으면 비상벨과 함께 끝없이 이어진다
  }
  rd.cols = sc.shapes.filter(x => x.kind === 'v').map(x => x.cells[0] % CONFIG.cols);
  if (sc.pay > run.best) { const x = sc.shapes.reduce((a, b) => b.pts > a.pts ? b : a), n = sc.shapes.length - 1; run.best = sc.pay; run.bestText = `${symName(x.sym)} ${shapeName(x)}${n ? ` 외 ${n}개` : ''}`; }
  return ev;
}

// 호출 버튼: 충전된 버튼 수하물이 한꺼번에 작동한다
const ready = run => run.shelf.filter(x => ITEM[x.id].btn && x.ch > 0);
function pressButton(run) {
  if (run.phase !== 'flip' || !run.rd || run.rd.black) return null; const list = ready(run); if (!list.length) return null;
  const s = calc(run), out = []; for (const x of list) { x.ch = 0; for (let k = 0; k <= s.big; k++) { ITEM[x.id].use(run, powerOf(x)); out.push(x.id); } }
  return out;
}

const shielded = (rd, s) => s.candle.length > 0 || (rd.guard || 0) < s.guard; // 정전을 대신 막아 줄 것이 남아 있는지
// 다음 넘기기에서 정전될 확률 (붙잡은 열의 터널은 확정, 나머지는 칸마다 따로)
function blackoutChance(run, hold = -1) {
  const rd = run.rd, s = calc(run); if (!rd || rd.left <= 0 || shielded(rd, s)) return 0;
  const col = iceNow(rd) ? rd.ice : hold >= 0 && canHold(rd) ? hold : -1;
  const p = s.tw / s.total, cells = []; let need = s.limit - rd.gauge;
  for (let c = 0; c < CONFIG.cols; c++) { // 손거울이 채우는 열은 건너뛰고, 비춰지는 열은 두 번 센다
    if (s.mirror && c > 2 && c !== col) continue; const k = s.mirror && c < 2 && col !== 4 - c ? 2 : 1;
    for (let r = 0; r < CONFIG.rows; r++) if (c !== col) cells.push(k); else if (rd.board[r * CONFIG.cols + c] === TUNNEL) need -= k;
  }
  if (need <= 0) return 1;
  let q = [1]; for (const k of cells) { const t = Array(need).fill(0); for (let i = 0; i < q.length && i < need; i++) { t[i] += q[i] * (1 - p); if (i + k < need) t[i + k] += q[i] * p; } q = t; }
  return Math.max(0, 1 - q.reduce((a, x) => a + x, 0));
}
const stopStamps = rd => rd.black ? 0 : Math.min(CONFIG.leftoverMax, Math.floor(rd.left / CONFIG.leftoverPerStamp));

function interestOn(run, w, s = calc(run)) { // 지갑에 w가 있을 때 붙는 이자. 종점 뒤로는 운임의 30%까지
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
  o.base = passOf(run).noRoundStamp ? 0 : CONFIG.stampPerRound; o.left = stopStamps(rd); o.sticker = rd.bag ? s.sticker : 0;
  run.stamps += o.base + o.left + o.sticker;
  o.umb = rd.umb ? s.umbGain : 0; run.umb += o.umb;
  for (let k = 0; k < s.dynamo; k++) { const x = chargeOne(run, true); if (!x) break; (o.charged = o.charged || []).push(x.id); }
  run.shelf = run.shelf.filter((x, i, a) => { const m = ITEM[x.id].melt; if (!m) return true; x.n = (x.n || 0) + 1; if (powerOf(x) * warmAt(a, i) - m * x.n > 1e-9) return true; (o.gone = o.gone || []).push(x.id); return false; }); // 녹는 것
  run.buff = null; run.round++; run.last = o; run.phase = 'settle';
  return o;
}
const roundsLeft = run => roundsFor(run) - run.round;
const canLeave = run => run.phase === 'settle' && roundsLeft(run) > 0 && run.wallet >= fareFor(run);

const hammerOf = run => run.shelf.find(x => x.id === 'hammer' || x.id === 'rescue'); // 운임이 모자랄 때 통과시켜 주는 것
function arrive(run) { // 운임을 내고 역에 도착. 모자라면 게임 오버.
  const fare = fareFor(run), s = calc(run), skipped = roundsLeft(run), o = { fare, skipped, hammer: false };
  if (run.wallet < fare) {
    const h = hammerOf(run);
    if (!h) { run.phase = 'over'; run.last = { fare, short: fare - run.wallet }; return null; }
    h.used = (h.used || 0) + 1; o.hammer = true; o.hammerLeft = powerOf(h) - h.used;
    if (o.hammerLeft <= 0) run.shelf = run.shelf.filter(x => x !== h);
    run.wallet = 0;
  } else run.wallet -= fare;
  o.station = CONFIG.stampPerStation; o.skip = skipped * CONFIG.stampPerSkippedRound; o.route = ROUTE[run.route].stamps || 0; o.walnut = s.walnut; o.coupon = run.coupon || 0;
  run.stamps += o.station + o.skip + o.route + o.walnut + o.coupon; run.coupon = 0; run.less = 0;
  run.fareCut = 0; run.last = o;
  if (run.sec % 8 === 0) { run.phase = 'end'; run.offer = []; } // 종점, 우주 끝, 거꾸로 된 종점…
  else { luckAt(run, `a${run.sec}`); run.phase = 'arrive'; run.calls = 0; run.offer = rollComps(run); }
  return o;
}
function continueLoop(run) { // 종점에 내리지 않고 더 간다. 그 역에서도 손님을 태운다
  luckAt(run, `a${run.sec}`); run.phase = 'arrive'; run.calls = 0; run.offer = rollComps(run);
}
// 역에서 고를 손님 셋. 정전을 겪고 온 역에서는 위험한 손님만 기다리고 있다
const evilHere = run => !!run.evil || (!!passOf(run).evil && !run.calls); // 위험 승차권은 부르기 전까지 늘 위험한 손님
function rollComps(run, seen = []) {
  const all = COMPS.filter(c => !!c.evil === evilHere(run) && !seen.includes(c.id) && (!c.ok || c.ok(run)) && inPlay(run, c, run.phase === 'guest' ? run.sec : run.sec + 1)), out = pickSome(run, all.map(c => c.id), 3);
  const far = all.filter(c => c.space); if (far.length && !out.some(id => COMP[id].space)) out[rint(run, out.length)] = far[rint(run, far.length)].id; return out; // 우주에서는 셋 가운데 한 명은 우주 손님
}
const callCost = run => Math.ceil(run.sec / CONFIG.callStep) + (run.calls || 0);
function callComps(run) { // 다른 손님 부르기. 방금 본 셋은 빼고 새로 온다. 위험한 손님 대신 보통 손님이 온다
  const n = callCost(run); if (run.stamps < n) return false;
  run.stamps -= n; run.calls = (run.calls || 0) + 1; run.evil = false; run.offer = rollComps(run, run.offer); return true;
}
function takeComp(run, id) { // id가 없으면 혼자 앉는다
  if (id) { const c = COMP[id]; if (c.on) c.on(run); run.comps[id] = (run.comps[id] || 0) + 1; } else run.stamps += CONFIG.stampAlone;
  run.calls = 0; run.evil = false;
  if (run.phase === 'guest') return openCart(run); // 단체표: 1구간을 떠나기 전에 태운 손님
  run.sec++; run.less = run.lessNext || 0; run.lessNext = 0; luckAt(run, `t${run.sec}`); run.phase = 'route'; run.offer = pickSome(run, ROUTES.filter(r => inPlay(run, r)).map(r => r.id), 2);
}
function takeRoute(run, id) { run.route = id; run.round = 0; chargeAll(run, true); openCart(run); }

// 선반과 얼마나 어울리는지: 같은 것(★), 짝, 모으는 묶음 순서로 크다
function fitOf(run, id) {
  const F = CONFIG.fit, it = ITEM[id]; if (owned(run, id)) return F.own;
  const same = run.shelf.reduce((n, x) => n + tagsOf(x.id).filter(t => t === it.t).length, 0), n = (matesOf(run, id).length ? F.mate : 0) + (same >= 2 ? F.set : same ? F.tag : 0) + (CONFIG.packs && run.shelf.some(x => recipeOf(x.id, id)) ? F.pack : 0);
  return it.sym != null && run.shelf.some(x => ITEM[x.id].sym != null && ITEM[x.id].sym !== it.sym) ? n * F.clash : n; // 다른 그림을 키우는 것은 덜 어울린다
}
function rollCart(run) {
  let pool = ITEMS.filter(i => { const o = owned(run, i.id); return o ? o.lv < maxLv(i.id) : i.id === run.keep || inPlay(run, i); }); const out = [];
  const kept = pool.some(i => i.id === run.keep) ? run.keep : (run.keep = null), at = Math.max(0, run.offer.indexOf(kept)); // 맡겨 둔 수하물은 있던 자리에 그대로 남는다
  if (kept) pool = pool.filter(i => i.id !== kept);
  const draw = w => { const list = pool.filter(i => w(i) > 0); if (!list.length) return false; let x = rnd(run) * list.reduce((a, i) => a + w(i), 0), k = 0; while (k < list.length - 1 && (x -= w(list[k])) >= 0) k++; out.push(list[k].id); pool = pool.filter(i => i !== list[k]); return true; };
  for (let i = 0; i < CONFIG.cartFit && run.shelf.length; i++) draw(i => CONFIG.rarity[i.r] * fitOf(run, i.id)); // 앞자리는 선반과 어울리는 것으로
  if (CONFIG.cartOwn && run.shelf.length && rnd(run) < CONFIG.cartOwn) draw(i => owned(run, i.id) ? 1 : 0); // 가끔 한 자리는 ★을 올릴 수 있는 것으로
  while (out.length < CONFIG.cartSize - (kept ? 1 : 0) && draw(i => CONFIG.rarity[i.r]));
  const vars = {}; if (kept && run.vars && run.vars[kept]) vars[kept] = run.vars[kept]; // 맡겨 둔 것은 변종도 그대로
  if (CONFIG.varChance && run.sec >= CONFIG.varFrom) for (const id of out) if (rnd(run) < CONFIG.varChance * (passOf(run).vary || 1)) vars[id] = rollVar(run, id); run.vars = vars;
  if (kept) out.splice(at, 0, kept);
  return out;
}
const varOf = (run, id) => (run.vars && run.vars[id]) || null;
const rollSnack = run => { if (!CONFIG.snack) return null; const a = SNACKS.filter(x => inPlay(run, x) && (!x.ok || x.ok(run))); return a[rint(run, a.length)].id; };
function keepItem(run, id) { run.keep = run.keep === id || !run.offer.includes(id) ? null : id; } // 한 번에 하나. 다시 누르면 풀린다
const owned = (run, id) => run.shelf.find(x => x.id === id);
const priceOf = (run, id) => Math.max(1, ITEM[id].p - (run.sale || 0) - (run.saleSec === run.sec ? 1 : 0));
const buyBlock = (run, id) => { const o = owned(run, id); return o && o.lv >= maxLv(id) ? 'max' : run.stamps < priceOf(run, id) ? 'stamps' : !o && usedSlots(run) >= run.slots && varOf(run, id) !== 'feather' ? 'full' : ''; };
// 새것으로 채운다: 남은 횟수, 버튼 충전, 녹은 정도
function fill(x) { const it = ITEM[x.id]; if (it.uses) x.n = typeof it.uses === 'function' ? it.uses(powerOf(x)) : it.uses; else if (it.melt) x.n = 0; if (it.btn) x.ch = 1; return x; }
const make = (id, va) => fill(va ? { id, lv: 1, va } : { id, lv: 1 }), place = (run, id, va) => run.shelf.push(make(id, va));
const bought = (run, id) => { run.offer = run.offer.map(x => x === id ? null : x); if (run.keep === id) run.keep = null; for (const x of run.shelf) if (x.id === 'punch') x.n = (x.n || 0) + 1; };
function buy(run, id) {
  if (buyBlock(run, id)) return false;
  run.stamps -= priceOf(run, id); const o = owned(run, id);
  const va = varOf(run, id); if (o) { o.lv++; if (va && !o.va) o.va = va; fill(o); } else place(run, id, va); // 이미 가진 것이면 ★이 오르고, 변종도 옮겨 붙는다
  bought(run, id); return true;
}
const snackPrice = run => passOf(run).snack || SNACK[run.snack].p; // 식당차표가 있으면 모두 1개
const snackBlock = run => !run.snack ? 'sold' : run.stamps < snackPrice(run) ? 'stamps' : '';
function eatSnack(run) { // 간식은 그 자리에서 먹는다. 돌려주는 글은 화면에 보여 줄 결과
  if (snackBlock(run)) return null; const q = SNACK[run.snack]; run.stamps -= snackPrice(run); run.snack = null; run.ate = (run.ate || 0) + 1; if (run.comps.rabbit) permOf(run).mult += 0.15 * run.comps.rabbit; return q.use(run) || q.say || q.d;
}
const sellPrice = it => Math.floor(ITEM[it.id].p * it.lv / 2);
const sold = run => { const m = calc(run).scale; if (m) permOf(run).mult += m; }; // 고물 저울
function sell(run, i) { const it = run.shelf[i]; if (!it) return 0; const p = sellPrice(it); run.stamps += p; run.shelf.splice(i, 1); sold(run); return p; }
// 선반이 가득 찼을 때: 하나를 팔고 그 자리에 새 수하물을 올린다
const canSwap = (run, i, id) => !!run.shelf[i] && !owned(run, id) && run.offer.includes(id) && run.stamps + sellPrice(run.shelf[i]) >= priceOf(run, id) && usedSlots(run) - (run.shelf[i].va !== 'feather') + (varOf(run, id) !== 'feather') <= run.slots;
function swap(run, i, id) {
  if (!canSwap(run, i, id)) return false; const it = run.shelf[i];
  run.stamps += sellPrice(it) - priceOf(run, id); run.shelf.splice(i, 1); sold(run); run.shelf.splice(i, 0, make(id, varOf(run, id))); // 먼저 팔고 그 자리에 올린다
  bought(run, id); return true;
}
// 수하물 합치기: 선반에 재료 둘이 모두 있으면 토큰을 내고 꾸러미 하나로 만든다. 별은 높은 쪽을 따르고 변종은 하나만 남는다
const packCost = run => Math.ceil(fareAt(run, run.sec) * CONFIG.packFare * (1 + (run.packs || 0)));
const packsOf = run => CONFIG.packs ? BUNDLES.filter(z => z.of.every(id => owned(run, id)) && !(owned(run, z.id) && owned(run, z.id).lv >= 3)) : [];
function packed(run, id) { const [a, b] = ITEM[id].of.map(k => owned(run, k)), had = owned(run, id), va = (had && had.va) || [a.va, b.va].find(v => v && canVary(id, v)), x = { id, lv: Math.min(3, had ? Math.max(had.lv + 1, a.lv, b.lv) : Math.max(a.lv, b.lv)) }; if (va) x.va = va; const used = [had, a, b].reduce((n, y) => n + ((y && y.used) || 0), 0); if (used) x.used = used; return fill(x); } // 합치면 무엇이 되는지
function fuse(shelf, id, x) { const out = [...ITEM[id].of, id], at = shelf.findIndex(y => out.includes(y.id)), left = shelf.filter(y => !out.includes(y.id)); left.splice(at, 0, x); return left; } // 재료를 빼고 처음 재료가 있던 자리에 넣는다
function pack(run, id) {
  if (run.phase !== 'cart' || !packsOf(run).some(z => z.id === id) || run.wallet < packCost(run)) return null; const x = packed(run, id);
  run.wallet -= packCost(run); run.packs = (run.packs || 0) + 1; run.shelf = fuse(run.shelf, id, x); return x;
}
// 선반이 가득 차서 짝을 올릴 자리가 없을 때: 사는 동시에 합친다. withNew: 짝을 올려 본 선반
const withNew = (run, id) => ({ ...run, shelf: [...run.shelf, make(id, varOf(run, id))] });
const joinOf = (run, id) => owned(run, id) ? undefined : packsOf(withNew(run, id)).find(z => { const r = withNew(run, id); return z.of.includes(id) && usedSlots({ ...run, shelf: fuse(r.shelf, z.id, packed(r, z.id)) }) <= run.slots; });
const canJoin = (run, id) => !!joinOf(run, id) && run.offer.includes(id) && run.stamps >= priceOf(run, id) && run.wallet >= packCost(run);
function join(run, id) {
  if (run.phase !== 'cart' || !canJoin(run, id)) return null; const z = joinOf(run, id), r = withNew(run, id), x = packed(r, z.id), cost = packCost(run); // 값은 사기 전에 정한다. 새것이 운임을 올리는 변종이어도 적힌 값 그대로
  run.stamps -= priceOf(run, id); bought(run, id); run.wallet -= cost; run.packs = (run.packs || 0) + 1; run.shelf = fuse(r.shelf, z.id, x); return x;
}
const rollCost = run => CONFIG.rerollCost + (passOf(run).reroll || 0) + (CONFIG.rerollStep ? Math.floor((run.rolls || 0) / CONFIG.rerollStep) : 0);
function reroll(run) { const n = rollCost(run); if (run.stamps < n) return false; run.stamps -= n; run.rolls = (run.rolls || 0) + 1; run.offer = rollCart(run); if (CONFIG.snack) run.snack = rollSnack(run); return true; }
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
  ['귤귤귤귤귤/귤귤귤귤귤/귤귤귤귤귤/귤귤귤귤귤', 163],
  ['우우우우우/가달알등시/등시가달알/알귤등시가', 32, { shelf: ['platform'], comps: { shadow: 1 }, t: '긴 승강장 사진, 그림자 손님' }],
  ['귤알우시가/등등등달알/등등등가귤/알우시귤달', 108, { shelf: ['oil', 'coupler'], t: '등유 한 통, 연결기' }],
  ['귤귤귤등시/가달알우등/등시가달알/알우등시가', 24, { shelf: ['net', 'thermos', 'noodle'], first: true, t: '첫 넘기기, 귤 한 망·보온병·가락국수' }],
  ['달귤알등시/달가우등귤/달시가알우/달우등시가', 54, { shelf: ['weight'], held: 0, t: '맨 왼쪽 열 붙잡음, 문진' }]
];
function runTest([text, want, o = {}]) {
  const run = newRun({ seed: 'test' });
  run.shelf = (o.shelf || []).map(id => ({ id, lv: 1 })); run.comps = o.comps || {};
  const b = [...text.replace(/\//g, '')].map(c => CODE[c]);
  const got = scoreBoard(b, calc(run), { held: o.held ?? -1, first: !!o.first }).pay;
  return { text, want, got, note: o.t || '없음', ok: got === want };
}
const STAT_TESTS = [[0, 56, 1, 2.02, 0.05], [4, 78.5, 1, 4.83, 0.1], [8, 89.6, 1, 8.28, 0.15]]; // 따로 짠 프로그램으로 80만 번 넘겨 구한 값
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
