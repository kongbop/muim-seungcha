// src를 고친 뒤 `node build.js`를 돌리면 게임이 새로 만들어진다.
//   index.html, sw.js, manifest.webmanifest : 이 저장소의 주소로 열리는 휴대폰용 앱
//   out/무임승차.html : 컴퓨터에서 두 번 눌러 여는 파일 하나
//   out/index.html    : 앱 기능을 뺀 게임만 (링크로 나누는 판)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const at = f => path.join(__dirname, f), rd = f => fs.readFileSync(at(f), 'utf8'), wr = (f, t) => { fs.writeFileSync(at(f), t); console.log(f, Buffer.byteLength(t)); };
const base = ['src/0-top.html', 'src/1-head.html', 'src/2-rules.js', 'src/3-art.js', 'src/4-sound.js', 'src/5-ui.js'].map(rd).join('');
const swap = (s, a, b, n = 1) => { const k = s.split(a).length - 1; if (k !== n) throw Error(`바꿀 곳이 ${n}군데여야 하는데 ${k}군데입니다: ${a.slice(0, 60)}`); return s.split(a).join(b); };
const DESC = '표 없이 탄 야간열차에서 표시판을 넘겨 토큰을 모으고, 역마다 오르는 운임을 내며 종점까지 가는 1인용 게임', meta = /<meta name="claude:search"[^>]*>\n/.exec(base)[0];
const icon = 'data:image/svg+xml,' + encodeURIComponent(rd('src/icon.svg').replace(/\n\s*/g, ''));
fs.mkdirSync(at('out'), { recursive: true }); wr('out/index.html', base);

// 1) 컴퓨터용 파일: 게임은 그대로, 탭 아이콘만 더한다
wr('out/무임승차.html', swap(base, meta, `<meta name="description" content="${DESC}">\n<link rel="icon" href="${icon}">\n`));

// 2) 홈 화면 앱
let s = swap(base, meta, `<meta name="description" content="${DESC}">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#2C4B3C">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="icons/favicon-64.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="무임승차">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
`);
s = swap(s, 'content="width=device-width,initial-scale=1"', 'content="width=device-width,initial-scale=1,viewport-fit=cover"');
s = swap(s, '</style>\n</head>', rd('src/6-app.css') + '</style>\n</head>');
s = swap(s, 'function fit() {', 'function fit() { const see = inner();');
s = swap(s, 'innerWidth * 0.46', 'see.w * 0.46'); s = swap(s, '(innerHeight - others', '(see.h - others'); s = swap(s, 'innerHeight - app.scrollHeight', 'see.h - app.scrollHeight'); s = swap(s, 'under && innerHeight < 801', 'under && see.h < 801');
s = swap(s, '// 새 버전이 올라와 화면이 다시 열려도', rd('src/6-app.js') + '// 새 버전이 올라와 화면이 다시 열려도');
s = swap(s, "return openSettings(); }", "return ACTS.set(); }"); // Esc로 열어도 오프라인 항목이 보이게
// 덧붙이는 코드가 게임의 이름을 덮어쓰지 않는지 (설정만 일부러 감싼다)
{ const add = rd('src/6-app.js'), css = rd('src/6-app.css'), hit = [];
  for (const [, n] of add.matchAll(/ACTS\.(\w+)\s*=/g)) if (n !== 'set' && new RegExp(`(data-act="?|[\\s{,(])${n}(\\(|:|"|\\s|=)`).test(base)) hit.push('동작 ' + n);
  for (const [, n] of add.matchAll(/^(?:async )?(?:const|let|var|function)\s+([\w$]+)/gm)) if (new RegExp(`(?:const|let|var|function)\\s+${n}\\b`).test(base)) hit.push('이름 ' + n);
  for (const [, n] of css.matchAll(/^\.([a-z]+)/gm)) if (new RegExp(`(class="[^"]*\\b${n}\\b|\\.${n}[\\s{.:,])`).test(base)) hit.push('모양 ' + n);
  if (hit.length) throw Error('게임과 겹치는 이름: ' + hit.join(', ')); }
const ver = crypto.createHash('sha256').update(s).digest('hex').slice(0, 7); s = swap(s, '@VER@', ver);
wr('index.html', s);
wr('sw.js', `// 무임승차 오프라인 지원. 버전 ${ver}
// 게임 화면 전체를 이 파일 안에 담아 둔다. 같은 주소를 쓰는 다른 앱이 캐시를 비워도 지워지지 않는다.
// 게임을 고치면 index.html과 이 파일을 함께 바꿔야 한다.
const BASE = new URL('./', self.location).pathname;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const p = new URL(e.request.url).pathname;
  if (e.request.mode === 'navigate' && (p === BASE || p === BASE + 'index.html')) e.respondWith(new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
});
const PAGE = ${JSON.stringify(s)};
`);
wr('manifest.webmanifest', JSON.stringify({ name: '무임승차', short_name: '무임승차', description: DESC, lang: 'ko', start_url: './', scope: './', display: 'standalone', orientation: 'any', background_color: '#14332B', theme_color: '#2C4B3C', categories: ['games'],
  icons: [['icon-192', '192x192', 'any'], ['icon-512', '512x512', 'any'], ['icon-maskable-512', '512x512', 'maskable']].map(([f, z, p]) => ({ src: `icons/${f}.png`, sizes: z, type: 'image/png', purpose: p })) }, null, 2) + '\n');
console.log('버전', ver);
