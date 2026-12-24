
/* ----- 홈 화면 앱: 인터넷 없이 열기 ----- */
const VER = '@VER@';
const inApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const worker = (() => { try { return navigator.serviceWorker || null; } catch { return null; } })(); // 막힌 창에서는 건드리기만 해도 오류가 난다
const Off = { st: worker ? 'wait' : 'no', newer: false, ask: null }; // wait 저장 중, ready 저장됨, no 저장할 수 없음
const HOW = '홈 화면에 추가하는 방법';
function offNote() {
  const text = t => `<p role="status">${t}</p>`, btn = (act, t, s) => `<button class="btn alt" type="button" data-act="${act}">${t}<small>${s}</small></button>`;
  const body = Off.newer ? btn('newVer', '새 버전 적용하기', '받아 두었습니다. 하던 판은 그대로 있습니다')
    : Off.st === 'no' ? text('이 화면에서는 오프라인용으로 저장되지 않습니다. 사파리나 크롬에서 이 주소를 열어 주세요.')
    : !inApp && Off.ask ? btn('install', '앱으로 설치하기', '인터넷 없이도 열립니다')
    : !inApp && iOS ? btn('addHome', HOW, '추가하면 인터넷 없이도 열립니다')
    : Off.st === 'wait' ? text('인터넷 없이도 열리도록 저장하고 있습니다.')
    : inApp && store.seen.off ? '' : text(inApp ? '저장했습니다. 이제 인터넷 없이도 열립니다.' : '저장했습니다. 이제 인터넷 없이도 이 주소가 열립니다.');
  return `<div class="offline"${body ? '' : ' hidden'}>${body}</div>`;
}
function offDraw() { const el = sheet.querySelector('.offline'); if (!el) return; const h = el.offsetHeight; el.outerHTML = offNote(); if (sheet.querySelector('.offline').offsetHeight !== h) fit(); } // 역 이름을 쓰는 중일 수 있어 안내만 바꾼다
{ const title = SHEETS.title; SHEETS.title = () => title() + offNote(); }
ACTS.set = () => {
  openSettings(); const all = dlg.querySelectorAll('.db > details'); if (!all.length) return;
  all[all.length - 1].insertAdjacentHTML('afterend', `<details><summary>오프라인</summary><div class="db" style="padding:6px 0 0"><p>${Off.st === 'ready' ? '저장되어 있습니다. 인터넷 없이도 열립니다.' : Off.st === 'wait' ? '저장하고 있습니다.' : '이 화면에서는 저장되지 않습니다. 사파리나 크롬에서 열어 주세요.'} 버전 <span class="n">${VER}</span></p>${!inApp && iOS ? `<button class="btn alt" type="button" data-act="addHome">${HOW}</button>` : ''}</div></details>`);
};
ACTS.addHome = () => openDialog('홈 화면에 추가하기', `<ol class="todo"><li><p>주소창 옆의 점 세 개 버튼을 누르고 ‘공유’를 누릅니다. 공유 버튼이 바로 보이면 그 버튼을 누릅니다.</p></li><li><p>목록을 내려 ‘홈 화면에 추가’를 누릅니다.</p></li><li><p>‘웹 앱으로 열기’를 켠 채로 ‘추가’를 누릅니다.</p></li><li><p>인터넷이 될 때 홈 화면의 아이콘으로 한 번 엽니다. 시작 화면에 ‘저장했습니다’가 보이면, 다음부터는 인터넷 없이도 열립니다.</p></li></ol><p class="lead">홈 화면 앱의 기록은 사파리와 따로 저장됩니다. 하던 판은 설정의 ‘기록 옮기기’로 가져갈 수 있습니다.</p>`);
ACTS.install = async () => { const a = Off.ask; Off.ask = null; if (a) { a.prompt(); await a.userChoice; } offDraw(); };
ACTS.newVer = () => { save(); location.reload(); };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); Off.ask = e; offDraw(); });
addEventListener('appinstalled', () => { Off.ask = null; offDraw(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && inApp && Off.st === 'ready' && !store.seen.off) { store.seen.off = 1; save(); } }); // 저장 안내는 처음 한 번만
if (Off.st === 'wait') {
  const old = !!worker.controller;
  worker.addEventListener('controllerchange', () => { if (old) { Off.newer = true; offDraw(); } });
  worker.register('sw.js').then(() => worker.ready).then(() => { Off.st = 'ready'; offDraw(); }, () => { Off.st = worker.controller ? 'ready' : 'no'; offDraw(); });
  if (inApp && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // 기기 용량이 모자라도 기록을 지우지 말아 달라고 요청
}

/* 노치와 홈 막대를 뺀 실제 높이. ‘세로가 짧은 휴대폰’ 배치도 이 높이로 고른다 */
const shortPhone = [...document.styleSheets].flatMap(s => [...s.cssRules]).find(r => r.media && /max-width:\s*679px.*max-height:\s*770px/.test(r.media.mediaText));
let cutY = 0;
function inner() {
  const c = getComputedStyle(document.body), y = parseFloat(c.paddingTop) + parseFloat(c.paddingBottom);
  if (y !== cutY) { cutY = y; shortPhone.media.mediaText = `(max-width:679px) and (min-height:541px) and (max-height:${770 + y}px)`; }
  return { w: innerWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), h: innerHeight - y };
}
for (const t of [300, 1200]) setTimeout(() => fit(), t); // 홈 화면에서 막 켰을 때 화면 크기가 늦게 정해지는 기기가 있다

