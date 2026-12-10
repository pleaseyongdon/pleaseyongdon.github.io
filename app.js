// 이 파일이 하는 일: 용돈 청구서의 동작. 웹 뼈대 (개발부 037)에서 나옴.
// 흐름: 설정(사는 곳·통학·말투) → 엄마 심사(항목마다 방어/인정) → 청구서(이미지 저장·카톡 문구 복사).
// 저장은 이 기기 localStorage뿐이다. 서버도, 계정도 없다. 외부 요청은 방문·쓰임 집계(GoatCounter) 하나뿐이고 고른 내용은 안 보낸다 (맨 아래 evMark).
// 금액은 "적게·보통·많이" 세 단계 대략치다. 공식 통계가 아니다 (화면에도 그렇게 적음).
(() => {
'use strict';
const KEY = 'yongdon-v1';
const $ = id => document.getElementById(id);
const won = n => n.toLocaleString('ko-KR') + '원';
const pick = a => a[Math.floor(Math.random() * a.length)];

// ---- 설정 질문 ----
const SLIDES = [
  { key: 'home', opts: ['집에서 통학', '자취', '기숙사'] },
  { key: 'go', opts: ['걸어서', '버스·지하철', '기차·광역버스'] },
  { key: 'tone', opts: ['반말', '존댓말'] },
];

// ---- 항목: 금액 3단계 [적게, 보통, 많이], 엄마 공격, 내 방어 ----
// only: 이 사는 곳일 때만 나옴. amt가 함수면 설정에 따라 다름.
const ITEMS = [
  { id: 'food', name: '식비', amt: s => s.home === '자취' ? [350000, 450000, 600000] : s.home === '기숙사' ? [200000, 300000, 400000] : [150000, 250000, 350000],
    mom: ['학식 먹으면 되잖아. 이게 왜 이렇게 많아?', '집밥이 최고야. 반찬 싸 줄게.'], me: '학식도 이제 6천 원이에요' },
  { id: 'move', name: '교통비', skip: s => s.go === '걸어서', amt: s => s.go === '기차·광역버스' ? [120000, 180000, 250000] : [50000, 70000, 90000],
    mom: ['걸어 다녀. 건강에도 좋고.', '엄마 때는 버스비도 아꼈어.'], me: '학교까지 걸으면 1시간이에요' },
  { id: 'phone', name: '휴대폰 요금', amt: () => [30000, 50000, 80000],
    mom: ['알뜰폰 쓰라니까.', '와이파이 되는 데서만 써.'], me: '약정이 아직 남았어요' },
  { id: 'cafe', name: '커피·간식', amt: () => [30000, 60000, 100000],
    mom: ['커피는 집에서 타 마셔.', '하루 한 잔씩 마시면 그게 얼마야?'], me: '카페가 제 도서관이에요' },
  { id: 'meet', name: '모임·술자리', amt: () => [50000, 100000, 150000],
    mom: ['술은 무슨 술이야. 공부하러 갔지.', '모임은 한 달에 한 번이면 충분해.'], me: '새터·MT는 인맥이에요' },
  { id: 'book', name: '교재·학용품', amt: () => [20000, 40000, 60000],
    mom: ['선배한테 물려받아.', '도서관에서 빌려 봐.'], me: '개정판이 나왔대요' },
  { id: 'daily', name: '생필품', only: '자취', amt: () => [30000, 50000, 80000],
    mom: ['집에 있는 거 챙겨 가.', '휴지는 엄마가 한 박스 보내 줄게.'], me: '세제랑 휴지는 매달 떨어져요' },
  { id: 'sub', name: '구독(음악·영상)', amt: () => [10000, 15000, 25000],
    mom: ['그걸 돈 내고 봐?', '광고 좀 보면 되잖아.'], me: '과제할 때 음악은 필수예요' },
  { id: 'look', name: '옷·미용', amt: () => [30000, 60000, 100000],
    mom: ['작년에 산 거 입어.', '머리는 엄마가 잘라 줄까?'], me: '새내기 첫인상은 한 번뿐이에요' },
  { id: 'emer', name: '비상금', amt: () => [30000, 50000, 100000],
    mom: ['비상금이 왜 필요해? 엄마한테 말해.', '비상금은 비상일 때 주는 거야.'], me: '엄마한테 말하기 전에 쓰는 돈이에요' },
];
const OK_LINES = ['…알았다. 대신 영수증 가져와.', '이번 달만이다.', '그래, 아껴 써.', '말은 잘하네. 통과.', '아빠한테는 비밀이다.'];
const CUT_LINES = ['그래, 잘 생각했다.', '역시 우리 애.', '그 돈 모으면 금방이야.'];

// ---- 저장 ----
// st = { home, go, tone, res: { itemId: { lv: 0~2, ok: true|false } } }
function clean(o) {
  o = o && typeof o === 'object' ? o : {}; const st = { res: {} };
  for (const s of SLIDES) if (s.opts.includes(o[s.key])) st[s.key] = o[s.key];
  const r = o.res && typeof o.res === 'object' ? o.res : {};
  for (const it of ITEMS) { const x = r[it.id]; if (x && [0, 1, 2].includes(x.lv) && typeof x.ok === 'boolean') st.res[it.id] = { lv: x.lv, ok: x.ok }; }
  return st;
}
function load() { try { return clean(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return clean({}); } }
let st = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { say('저장하지 못했어요. 사생활 보호 모드인지 확인해 주세요.'); } }
const setupDone = () => SLIDES.every(s => st[s.key]);
const items = () => ITEMS.filter(it => (!it.only || it.only === st.home) && !(it.skip && it.skip(st)));
const ready = () => setupDone() && items().every(it => st.res[it.id]);

// ---- 화면 ----
let screen = 'setup', slide = 0, ji = 0, lv = 1;
function show() { for (const id of ['setup', 'judge', 'home', 'more']) $(id).hidden = screen !== id; window.scrollTo(0, 0); }
function say(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { el.hidden = true; }, 2500); }

function drawSetup() {
  $('dots').innerHTML = SLIDES.map((_, i) => '<i class="' + (i === slide ? 'on' : '') + '"></i>').join('');
  for (const el of document.querySelectorAll('[data-slide]')) el.hidden = +el.dataset.slide !== slide;
  const s = SLIDES[slide], box = $('pick' + slide);
  box.innerHTML = '';
  for (const o of s.opts) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = o;
    b.setAttribute('aria-pressed', String(st[s.key] === o));
    b.onclick = () => { st[s.key] = o; save(); drawSetup(); };
    box.appendChild(b);
  }
  $('back').hidden = slide === 0;
  $('next').textContent = slide === SLIDES.length - 1 ? '엄마 심사 받기' : '다음';
  $('setupErr').textContent = '';
}
function openSetup() { slide = 0; screen = 'setup'; show(); drawSetup(); }
$('back').onclick = () => { if (slide > 0) { slide--; drawSetup(); } };
$('next').onclick = () => {
  if (!st[SLIDES[slide].key]) { $('setupErr').textContent = '하나를 골라 주세요.'; return; }
  if (slide < SLIDES.length - 1) { slide++; drawSetup(); } else startJudge();
};

// ---- 엄마 심사 ----
function startJudge() { st.res = {}; save(); ji = 0; screen = 'judge'; show(); drawJudge(); }
function drawJudge() {
  const list = items(), it = list[ji], a = it.amt(st);
  lv = 1;
  $('jStep').textContent = '엄마 심사 ' + (ji + 1) + ' / ' + list.length;
  $('jName').textContent = it.name;
  const box = $('jAmt'); box.innerHTML = '';
  ['적게', '보통', '많이'].forEach((lab, i) => {
    const b = document.createElement('button'); b.type = 'button';
    b.innerHTML = '<small>' + lab + '</small><br>' + won(a[i]);
    b.setAttribute('aria-pressed', String(i === lv));
    b.onclick = () => { lv = i; for (const x of box.children) x.setAttribute('aria-pressed', String(x === b)); };
    box.appendChild(b);
  });
  $('jMom').textContent = '엄마: ' + pick(it.mom);
  $('jMe').hidden = true; $('jActs').hidden = false; $('jNext').hidden = true;
  $('jDefend').textContent = '방어: "' + it.me + '"';
  for (const b of box.children) b.disabled = false;
}
function decide(ok) {
  const list = items(), it = list[ji];
  st.res[it.id] = { lv, ok }; save();
  $('jMe').textContent = ok ? '나: ' + it.me : '나: 인정할게요. 포기!';
  $('jMe').hidden = false;
  $('jMom').textContent = '엄마: ' + pick(ok ? OK_LINES : CUT_LINES);
  $('jActs').hidden = true;
  for (const b of $('jAmt').children) b.disabled = true;
  $('jNext').textContent = ji === list.length - 1 ? '청구서 받기' : '다음 항목';
  $('jNext').hidden = false;
}
$('jDefend').onclick = () => decide(true);
$('jGive').onclick = () => decide(false);
$('jNext').onclick = () => { if (ji < items().length - 1) { ji++; drawJudge(); } else { evMark('use-receipt', false); render(); } };

// ---- 청구서 ----
function bill() {
  const rows = items().map(it => ({ name: it.name, amt: it.amt(st)[st.res[it.id].lv], ok: st.res[it.id].ok }));
  const kept = rows.filter(r => r.ok);
  return { rows, kept, total: kept.reduce((t, r) => t + r.amt, 0), cut: rows.filter(r => !r.ok) };
}
function today() { const d = new Date(); return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.'; }
function render() {
  const b = bill();
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  $('receipt').innerHTML =
    '<p class="rt">용 돈 청 구 서</p><p class="rd">' + today() + ' · ' + esc(st.home) + ' · ' + esc(st.go) + '</p><hr>' +
    b.rows.map(r => '<p class="rr' + (r.ok ? '' : ' cut') + '"><span>' + esc(r.name) + (r.ok ? '' : ' <em>엄마 컷</em>') + '</span><span>' + won(r.amt) + '</span></p>').join('') +
    '<hr><p class="rr tot"><span>한 달 청구액</span><span>' + won(b.total) + '</span></p>' +
    '<p class="rd">엄마 심사 통과 ' + b.kept.length + ' / ' + b.rows.length + '</p>' +
    '<p class="sign">결재: 엄마 ________</p><p class="rd small">금액은 대략치예요. 월세·등록금은 빠져 있어요.</p>';
  screen = 'home'; show();
}
function kakao() {
  const b = bill(), ban = st.tone === '반말';
  const man = n => (n % 10000 === 0 ? (n / 10000) + '만' : n.toLocaleString('ko-KR')) + '원';
  const lines = [ban ? '엄마 나 한 달 생활비 정리해 봤어' : '엄마, 저 한 달 생활비 정리해 봤어요', ''];
  for (const r of b.kept) lines.push('- ' + r.name + ' ' + man(r.amt));
  lines.push('', (ban ? '합치면 한 달에 ' + man(b.total) + '이야' : '합치면 한 달에 ' + man(b.total) + '이에요'));
  if (b.cut.length) {
    const names = b.cut.map(r => r.name).join(', ');
    const last = names.replace(/[^가-힣]+$/, '').slice(-1), jong = last ? (last.charCodeAt(0) - 0xac00) % 28 !== 0 : true;
    lines.push(names + (jong ? '은' : '는') + (ban ? ' 내가 포기했어 ㅎㅎ' : ' 제가 포기했어요 ㅎㅎ'));
  }
  lines.push(ban ? '검토 부탁해 🙏' : '검토 부탁드려요 🙏');
  return lines.join('\n');
}
$('copyKakao').onclick = async () => {
  const t = kakao();
  try { await navigator.clipboard.writeText(t); say('복사했어요. 카톡에 붙여 넣으세요.'); }
  catch (e) { prompt('아래 글을 길게 눌러 복사하세요.', t); }
};
function drawImage() {
  const b = bill(), W = 720, pad = 48, lh = 52;
  const H = pad * 2 + 200 + b.rows.length * lh + 260;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), F = 'system-ui, "Malgun Gothic", sans-serif';
  g.fillStyle = '#efeee9'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff'; g.fillRect(pad - 16, pad - 16, W - 2 * pad + 32, H - 2 * pad + 32);
  g.fillStyle = '#26282c'; g.textAlign = 'center';
  g.font = '800 44px ' + F; g.fillText('용 돈 청 구 서', W / 2, pad + 50);
  g.font = '24px ' + F; g.fillStyle = '#868a91'; g.fillText(today() + ' · ' + st.home + ' · ' + st.go, W / 2, pad + 96);
  let y = pad + 150;
  const dash = () => { g.strokeStyle = '#bbb'; g.setLineDash([8, 8]); g.beginPath(); g.moveTo(pad, y); g.lineTo(W - pad, y); g.stroke(); g.setLineDash([]); };
  dash(); y += 50;
  for (const r of b.rows) {
    g.textAlign = 'left'; g.font = '28px ' + F; g.fillStyle = r.ok ? '#26282c' : '#b0b3b8';
    g.fillText(r.name + (r.ok ? '' : '  (엄마 컷)'), pad, y);
    g.textAlign = 'right'; g.fillText(won(r.amt), W - pad, y);
    if (!r.ok) { g.strokeStyle = '#c0503a'; g.lineWidth = 3; g.beginPath(); g.moveTo(pad, y - 10); g.lineTo(W - pad, y - 10); g.stroke(); g.lineWidth = 1; }
    y += lh;
  }
  y -= 20; dash(); y += 60;
  g.fillStyle = '#26282c'; g.font = '800 34px ' + F; g.textAlign = 'left'; g.fillText('한 달 청구액', pad, y);
  g.textAlign = 'right'; g.fillText(won(b.total), W - pad, y);
  y += 56; g.textAlign = 'center'; g.font = '26px ' + F; g.fillStyle = '#3567a8';
  g.fillText('엄마 심사 통과 ' + b.kept.length + ' / ' + b.rows.length, W / 2, y);
  y += 70; g.fillStyle = '#26282c'; g.font = '28px ' + F; g.fillText('결재: 엄마 ____________', W / 2, y);
  if (/^https?:$/.test(location.protocol)) { g.font = '20px ' + F; g.fillStyle = '#b0b3b8'; g.fillText(location.host + ' 에서 만든 청구서', W / 2, H - pad + 4); }
  return c;
}
$('saveImg').onclick = () => {
  const c = drawImage();
  c.toBlob(async blob => {
    if (!blob) { say('이미지를 만들지 못했어요.'); return; }
    const file = new File([blob], '용돈청구서.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '용돈청구서.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, 'image/png');
};
$('again').onclick = () => startJudge();
$('toMore').onclick = () => { screen = 'more'; show(); };
$('fromMore').onclick = () => { if (ready()) render(); else openSetup(); };
$('redo').onclick = () => openSetup();

// ---- 백업 ----
$('backup').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(st)], { type: 'application/json' }));
  a.download = KEY + '-백업-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('rsFile').onchange = async () => {
  try { st = clean(JSON.parse(await $('rsFile').files[0].text())); save(); if (ready()) { render(); say('불러왔어요.'); } else openSetup(); }
  catch (e) { say('파일을 읽지 못했어요. 이 앱의 백업 파일(.json)인지 확인해 주세요.'); }
};
$('reset').onclick = () => { if (!confirm('이 기기에 저장된 기록을 전부 지울까요?')) return; try { localStorage.removeItem(KEY); } catch (e) {} st = clean({}); openSetup(); };

// ---- 앱으로 설치 (PWA) ----
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
let installEv = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; $('installBtn').hidden = false; });
$('installBtn').onclick = async () => { if (!installEv) return; installEv.prompt(); await installEv.userChoice.catch(() => {}); installEv = null; $('installBtn').hidden = true; };

// ---- 쓰임 집계: 고른 내용 없이 이름만, 기기당 하루 1번 (방문 성적 036이 읽음) ----
// use-setup = 처음 청구서까지 감 / use-return = 그 뒤 다른 날 다시 엶 / use-receipt = 그날 청구서를 받음
const EVK = KEY + '-ev-';
function evDay() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function evMark(name, once) {
  const t = evDay(); let last = null;
  try { last = localStorage.getItem(EVK + name); } catch (e) { return; }
  if (once ? last : last === t) return;
  try { localStorage.setItem(EVK + name, t); } catch (e) { return; }
  let tries = 0;
  (function go() {
    if (window.goatcounter && window.goatcounter.count) { try { window.goatcounter.count({ path: name, title: name, event: true }); } catch (e) {} return; }
    if (++tries < 20) setTimeout(go, 500);
  })();
}
let wasReady = ready();
if (wasReady) {
  let first = null; try { first = localStorage.getItem(EVK + 'use-setup'); } catch (e) {}
  if (!first) evMark('use-setup', true); else if (first !== evDay()) evMark('use-return', false);
}
const save0 = save;
save = function () { save0(); if (!wasReady && ready()) { wasReady = true; evMark('use-setup', true); } };

if (ready()) render(); else openSetup();
})();
