import { createScene } from './scene.js';
import { audio } from './audio.js';

const $ = (id) => document.getElementById(id);
const STORE_KEY = 'christmas-raffle-v1';

// ---------------- 상태 ----------------
const uid = () => Math.random().toString(36).slice(2, 10);
const DEFAULT = () => ({
  settings: {
    title: '성탄 축하 발표회',
    subtitle: 'Merry Christmas',
    start: 1,
    end: 100,
    exclude: '',
    gifts: [
      { id: uid(), name: '행운상 · 과자 선물세트', qty: 10, tier: 1 },
      { id: uid(), name: '3등 · 문화상품권', qty: 5, tier: 1 },
      { id: uid(), name: '2등 · 무선 이어폰', qty: 2, tier: 2 },
      { id: uid(), name: '1등 · 특별 선물', qty: 1, tier: 3 },
    ],
    allowDup: false,
    duration: 5,
    bloom: true,
    giftFont: 150,
    sfx: true,
    bgm: true,
    ver: 2,
  },
  results: [], // {id, giftId, giftName, number, time}
  absent: [], // 불참 처리된 번호
  currentGiftId: null,
});

let state = load();
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      const d = DEFAULT();
      const st = { ...d.settings, ...(s.settings || {}) };
      if (!s.settings || !s.settings.ver) {
        // 이전 버전에서 넘어온 설정: 캐롤을 켜고 등급을 순서대로 자동 지정
        st.bgm = true;
        st.ver = 2;
        const n = st.gifts.length;
        st.gifts = st.gifts.map((g, i) => ({ ...g, tier: g.tier || (i === n - 1 && n >= 2 ? 3 : i === n - 2 && n >= 3 ? 2 : 1) }));
      }
      return { ...d, ...s, settings: st };
    }
  } catch (e) { /* 저장소를 못 쓰면 기본값 */ }
  return DEFAULT();
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 무시 */ }
}

// "3, 7, 20-25" → Set
function parseNumbers(text) {
  const set = new Set();
  String(text || '').split(/[,\s]+/).forEach((part) => {
    if (!part) return;
    const m = part.match(/^(-?\d+)\s*[-~]\s*(-?\d+)$/);
    if (m) {
      let a = +m[1], b = +m[2];
      if (a > b) [a, b] = [b, a];
      if (b - a > 100000) return;
      for (let i = a; i <= b; i++) set.add(i);
    } else if (/^-?\d+$/.test(part)) set.add(+part);
  });
  return set;
}

function pool() {
  const { start, end, exclude, allowDup } = state.settings;
  const ex = parseNumbers(exclude);
  const absent = new Set(state.absent);
  const won = new Set(allowDup ? [] : state.results.map((r) => r.number));
  const out = [];
  const a = Math.min(start, end), b = Math.max(start, end);
  for (let i = a; i <= b && out.length < 200000; i++) if (!ex.has(i) && !absent.has(i) && !won.has(i)) out.push(i);
  return out;
}

function remainingOf(gift) {
  return Math.max(0, gift.qty - state.results.filter((r) => r.giftId === gift.id).length);
}

function currentGift() {
  const gifts = state.settings.gifts;
  let g = gifts.find((x) => x.id === state.currentGiftId);
  if (!g || remainingOf(g) === 0) g = gifts.find((x) => remainingOf(x) > 0) || g || gifts[0];
  if (g) state.currentGiftId = g.id;
  return g;
}

function randInt(n) {
  if (window.crypto && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / n) * n;
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  }
  return Math.floor(Math.random() * n);
}
function pickMany(arr, k) {
  const a = arr.slice();
  const out = [];
  for (let i = 0; i < k && a.length; i++) out.push(a.splice(randInt(a.length), 1)[0]);
  return out;
}

const TIERS = { 1: '일반', 2: '특별', 3: '대상' };
const stars = (t) => '★'.repeat(t || 1);
const tierOf = (g) => Math.min(3, Math.max(1, +(g && g.tier) || 1));

// ---------------- 3D 장면 ----------------
let scene3d = null;
try {
  scene3d = createScene($('scene'), { onBoom: () => audio.boom(0.7) });
  scene3d.setBloom(state.settings.bloom);
} catch (e) {
  console.error(e);
  $('nowebgl').hidden = false;
  document.body.classList.add('no3d');
  setTimeout(() => ($('nowebgl').hidden = true), 6000);
}
const S3 = {
  startDraw: (s, t) => scene3d && scene3d.startDraw(s, t),
  reveal: (...a) => scene3d && scene3d.reveal(...a),
  updateCard: (...a) => scene3d && scene3d.updateCard(...a),
  celebrate: (big) => scene3d && scene3d.celebrate(big),
  close: () => scene3d && scene3d.close(),
};

// ---------------- 화면 갱신 ----------------
function toast(msg, ms = 2400) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderHeader() {
  $('titleText').textContent = state.settings.title || '';
  $('subtitleText').textContent = state.settings.subtitle || '';
  document.title = `${state.settings.title || '성탄'} · 선물 추첨`;
  applyGiftFont();
}

function applyGiftFont() {
  const v = Math.min(250, Math.max(100, +state.settings.giftFont || 150));
  document.documentElement.style.setProperty('--gs', v / 100);
}
function nudgeGiftFont(d) {
  state.settings.giftFont = Math.min(250, Math.max(100, (+state.settings.giftFont || 150) + d));
  applyGiftFont();
  save();
  toast(`선물 이름 글자 크기 ${state.settings.giftFont}%`, 1200);
}

function renderPanel() {
  const sel = $('giftSelect');
  const gifts = state.settings.gifts;
  const cur = currentGift();
  sel.innerHTML = gifts.map((g) => {
    const r = remainingOf(g);
    return `<option value="${g.id}" ${g.id === (cur && cur.id) ? 'selected' : ''}>${r === 0 ? '✔ ' : stars(tierOf(g)) + ' '}${esc(g.name)} (${r}/${g.qty})</option>`;
  }).join('');
  const p = pool().length;
  const rem = cur ? remainingOf(cur) : 0;
  const allDone = gifts.every((g) => remainingOf(g) === 0);
  $('remainText').innerHTML = cur ? `<span class="tier t${tierOf(cur)}">${TIERS[tierOf(cur)]}</span> 남은 수량 <b>${rem}</b> / ${cur.qty}` : '선물을 설정해 주세요';
  $('poolText').textContent = `추첨 대상 ${p}명`;
  const cnt = $('cntInput');
  cnt.max = Math.max(1, rem);
  if (+cnt.value > rem) cnt.value = Math.max(1, rem);
  if (+cnt.value < 1 || !cnt.value) cnt.value = 1;
  const btn = $('drawBtn');
  btn.disabled = !cur || rem === 0 || p === 0;
  btn.querySelector('span').textContent = allDone && gifts.length ? '🎄 추첨 완료!' : '🎁 추첨하기';
  $('resultCount').textContent = state.results.length;
  $('btnSfx').classList.toggle('off', !state.settings.sfx);
  $('btnBgm').classList.toggle('off', !audio.bgmOn);
  $('btnBgm').title = audio.bgmOn ? `배경 캐롤 끄기 (M) · ♪ ${audio.songTitle}` : '배경 캐롤 켜기 (M)';
}

function renderDrawer() {
  const body = $('drawerBody');
  if (!state.results.length) {
    body.innerHTML = '<div class="empty">아직 당첨 결과가 없습니다.<br>🎁 추첨하기를 눌러 시작하세요!</div>';
    return;
  }
  const groups = [];
  const byGift = new Map();
  state.results.forEach((r) => {
    if (!byGift.has(r.giftId)) { byGift.set(r.giftId, { name: r.giftName, items: [] }); groups.push(r.giftId); }
    byGift.get(r.giftId).items.push(r);
  });
  // 설정의 선물 순서대로
  const order = state.settings.gifts.map((g) => g.id);
  groups.sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999));
  body.innerHTML = groups.map((gid) => {
    const g = byGift.get(gid);
    const gift = state.settings.gifts.find((x) => x.id === gid);
    const name = gift ? gift.name : g.name;
    return `<div class="rg"><h3>${esc(name)}<span>${g.items.length}${gift ? ' / ' + gift.qty : ''}명</span></h3><div class="list">${
      g.items.map((r) => `<span class="w">${r.number}번<button data-del="${r.id}" title="당첨 취소">✕</button></span>`).join('')
    }</div></div>`;
  }).join('');
}

function renderAll() {
  renderHeader();
  renderPanel();
  renderDrawer();
  save();
}

// ---------------- 추첨 ----------------
let busy = false;
let lastDraw = null; // {gift, resultIds: []}

function chipSizeClass(n) {
  return n === 1 ? 'size-1' : n <= 3 ? 'size-2' : n <= 10 ? 'size-3' : 'size-4';
}

async function draw() {
  if (busy) return;
  const gift = currentGift();
  if (!gift) return toast('설정에서 선물을 먼저 추가해 주세요.');
  const rem = remainingOf(gift);
  if (rem === 0) return toast('이 선물은 모두 추첨되었습니다.');
  let p = pool();
  if (!p.length) return toast('추첨할 수 있는 번호가 없습니다. 번호 설정을 확인하세요.');
  let k = Math.max(1, Math.min(+$('cntInput').value || 1, rem));
  if (k > p.length) { toast(`남은 번호가 ${p.length}개뿐이라 ${p.length}명만 뽑습니다.`); k = p.length; }

  busy = true;
  audio.unlock();
  const tier = tierOf(gift);
  document.body.classList.remove('tier-1', 'tier-2', 'tier-3');
  document.body.classList.add('drawing', 'tier-' + tier);
  // 등급이 높을수록 뜸을 더 들임
  const dur = state.settings.duration + (tier - 1) * 1.5;
  const intro = tier === 3 ? 2.6 : tier === 2 ? 1.4 : 0;
  S3.startDraw(intro + dur, tier);
  audio.duck(tier === 3 ? 0 : 0.3);
  audio.riser(intro + dur, tier);

  if (intro) {
    $('introTitle').textContent = tier === 3 ? '🏆 대상 추첨 🏆' : '✨ 특별상 추첨 ✨';
    $('introGift').textContent = gift.name;
    $('intro').hidden = false;
    await new Promise((r) => setTimeout(r, intro * 1000));
    $('intro').hidden = true;
  }

  // 미리 결과 결정 (공정한 무작위)
  const winners = pickMany(p, k);

  const roller = $('roller');
  $('rollLabel').textContent = `${tier > 1 ? stars(tier) + ' ' : ''}${gift.name}${k > 1 ? ` · ${k}명` : ''}`;
  roller.hidden = false;
  const num = $('rollNum');
  const t0 = performance.now();
  await new Promise((resolve) => {
    const step = () => {
      const el = (performance.now() - t0) / 1000;
      if (el >= dur) return resolve();
      const prog = el / dur;
      num.textContent = p[randInt(p.length)];
      num.classList.remove('bump'); void num.offsetWidth; num.classList.add('bump');
      audio.tick(0.8 + prog * 0.8);
      setTimeout(step, 45 + Math.pow(prog, 3) * 380);
    };
    step();
  });
  roller.hidden = true;

  const time = new Date().toISOString();
  const ids = winners.map((n) => {
    const r = { id: uid(), giftId: gift.id, giftName: gift.name, number: n, time };
    state.results.push(r);
    return r.id;
  });
  lastDraw = { gift, ids };
  save();

  if (tier >= 2) {
    const fl = $('flash');
    fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
  }
  showResult();
  audio.fanfare(tier);
  document.body.classList.remove('drawing');
  document.body.classList.add('showing');
}

function cardTextFor(gift, nums) {
  if (nums.length === 1) return [String(nums[0]), '번 당첨!', gift.name];
  return [`${nums.length}명`, '당첨!', gift.name];
}

function showResult(rerender = false) {
  const { gift, ids } = lastDraw;
  const res = ids.map((id) => state.results.find((r) => r.id === id)).filter(Boolean);
  const nums = res.map((r) => r.number);
  if (!rerender) S3.reveal(...cardTextFor(gift, nums));
  else S3.updateCard(...cardTextFor(gift, nums));
  const tier = tierOf(gift);
  $('resCongrats').textContent = tier === 3 ? '🏆 대상 당첨을 축하합니다! 🏆' : tier === 2 ? '✨ 특별상 당첨을 축하합니다! ✨' : '🎉 축하합니다! 🎉';
  $('result').className = 'glass t' + tier;
  $('resGift').innerHTML = `<b>${esc(gift.name)}</b> 당첨`;
  const chips = $('resChips');
  chips.className = 'chips ' + chipSizeClass(res.length);
  chips.innerHTML = res.map((r, i) => `<div class="chip" style="animation-delay:${Math.min(i * 60, 1200)}ms" data-id="${r.id}"><div class="num">${r.number}</div><button class="absent" data-absent="${r.id}">불참·다시뽑기</button></div>`).join('');
  $('result').hidden = false;
  renderPanel();
  renderDrawer();
}

// 불참 → 해당 번호 제외하고 한 명 다시 뽑기
function redrawOne(resultId) {
  const idx = state.results.findIndex((r) => r.id === resultId);
  if (idx < 0) return;
  const old = state.results[idx];
  if (!state.absent.includes(old.number)) state.absent.push(old.number);
  state.results.splice(idx, 1);
  const p = pool();
  const chip = document.querySelector(`.chip[data-id="${resultId}"]`);
  if (!p.length) {
    lastDraw.ids = lastDraw.ids.filter((x) => x !== resultId);
    if (chip) chip.remove();
    toast('다시 뽑을 수 있는 번호가 없습니다.');
    save(); renderPanel(); renderDrawer();
    return;
  }
  const n = p[randInt(p.length)];
  const r = { ...old, id: uid(), number: n, time: new Date().toISOString() };
  state.results.splice(idx, 0, r);
  lastDraw.ids = lastDraw.ids.map((x) => (x === resultId ? r.id : x));
  save();
  // 칩에서 짧게 굴리는 연출
  if (chip) {
    chip.dataset.id = r.id;
    chip.querySelector('.absent').dataset.absent = r.id;
    chip.querySelector('.absent').disabled = true;
    chip.classList.add('rolling');
    const numEl = chip.querySelector('.num');
    let c = 0;
    const iv = setInterval(() => {
      numEl.textContent = p[randInt(p.length)];
      audio.tick(1.2);
      if (++c > 16) {
        clearInterval(iv);
        numEl.textContent = n;
        chip.classList.remove('rolling');
        chip.querySelector('.absent').disabled = false;
        chip.style.animation = 'none'; void chip.offsetWidth; chip.style.animation = '';
        audio.chime();
        S3.updateCard(...cardTextFor(lastDraw.gift, lastDraw.ids.map((id) => state.results.find((x) => x.id === id).number)));
        S3.celebrate(tierOf(lastDraw.gift) === 3);
      }
    }, 70);
  }
  toast(`${old.number}번 불참 처리 → 다시 뽑습니다`);
  renderPanel(); renderDrawer();
}

function closeResult() {
  if ($('result').hidden) return;
  $('result').hidden = true;
  document.body.classList.remove('showing');
  S3.close();
  audio.duck(1);
  busy = false;
  // 다음 선물로 자동 이동
  const g = lastDraw && lastDraw.gift;
  if (g && remainingOf(g) === 0) {
    const next = state.settings.gifts.find((x) => remainingOf(x) > 0);
    if (next) { state.currentGiftId = next.id; setTimeout(() => toast(`다음 선물: ${next.name}`), 400); }
    else setTimeout(() => { toast('🎄 모든 선물 추첨이 끝났습니다! 메리 크리스마스! 🎄', 5000); S3.celebrate(true); }, 500);
  }
  $('cntInput').value = 1;
  renderAll();
}

// ---------------- 결과 서랍 ----------------
function toggleDrawer(open) {
  const d = $('drawer');
  const o = open ?? !d.classList.contains('open');
  d.classList.toggle('open', o);
  d.setAttribute('aria-hidden', String(!o));
  if (o) renderDrawer();
}

function resultsText() {
  const lines = [`${state.settings.title} 선물 추첨 결과`, ''];
  const gifts = state.settings.gifts.slice();
  state.results.forEach((r) => { if (!gifts.find((g) => g.id === r.giftId)) gifts.push({ id: r.giftId, name: r.giftName }); });
  gifts.forEach((g) => {
    const nums = state.results.filter((r) => r.giftId === g.id).map((r) => r.number);
    if (nums.length) lines.push(`${g.name}: ${nums.map((n) => n + '번').join(', ')}`);
  });
  return lines.join('\n');
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

function confirmBox(text) {
  return new Promise((resolve) => {
    $('confirmText').textContent = text;
    $('confirm').hidden = false;
    const done = (v) => { $('confirm').hidden = true; $('confirmYes').onclick = $('confirmNo').onclick = null; resolve(v); };
    $('confirmYes').onclick = () => done(true);
    $('confirmNo').onclick = () => done(false);
  });
}

// ---------------- 설정 ----------------
let draft = null;

function openSettings() {
  if (busy) return;
  draft = JSON.parse(JSON.stringify(state.settings));
  $('setTitle').value = draft.title;
  $('setSubtitle').value = draft.subtitle;
  $('setStart').value = draft.start;
  $('setEnd').value = draft.end;
  $('setExclude').value = draft.exclude;
  $('setAllowDup').checked = draft.allowDup;
  $('setDuration').value = draft.duration;
  $('setDurationVal').textContent = draft.duration;
  $('setBloom').checked = draft.bloom;
  $('setGiftFont').value = draft.giftFont;
  $('setGiftFontVal').textContent = draft.giftFont;
  $('giftBulk').hidden = true;
  renderGiftRows();
  updatePoolPreview();
  $('settings').hidden = false;
  setTimeout(() => $('setTitle').focus(), 50);
}

function renderGiftRows() {
  $('giftRows').innerHTML = draft.gifts.map((g, i) => {
    const used = state.results.filter((r) => r.giftId === g.id).length;
    return `<div class="gift-row" data-i="${i}">
      <div class="ord"><button data-up="${i}" title="위로" ${i === 0 ? 'disabled' : ''}>▲</button><button data-down="${i}" title="아래로" ${i === draft.gifts.length - 1 ? 'disabled' : ''}>▼</button></div>
      <input type="text" data-name="${i}" value="${esc(g.name)}" placeholder="선물 이름">
      <select data-tier="${i}" title="등급이 높을수록 연출이 화려해집니다">${[1, 2, 3].map((t) => `<option value="${t}" ${tierOf(g) === t ? 'selected' : ''}>${stars(t)} ${TIERS[t]}</option>`).join('')}</select>
      <input type="number" data-qty="${i}" value="${g.qty}" min="1" title="${used ? `이미 ${used}명 추첨됨` : ''}">
      <button class="del" data-delg="${i}" title="삭제">🗑</button>
    </div>`;
  }).join('') || '<p class="help">선물이 없습니다. ＋ 선물 추가를 눌러 주세요.</p>';
  const total = draft.gifts.reduce((s, g) => s + (+g.qty || 0), 0);
  $('giftSummary').innerHTML = `선물 ${draft.gifts.length}종, 총 <b>${total}</b>개`;
  updatePoolPreview();
}

function updatePoolPreview() {
  const s = +$('setStart').value, e = +$('setEnd').value;
  const ex = parseNumbers($('setExclude').value);
  let n = 0;
  const a = Math.min(s, e), b = Math.max(s, e);
  for (let i = a; i <= b && i - a < 200000; i++) if (!ex.has(i)) n++;
  const total = draft ? draft.gifts.reduce((t, g) => t + (+g.qty || 0), 0) : 0;
  $('setPoolPreview').innerHTML = `→ 추첨 대상 <b>${n}</b>명${total > n && !$('setAllowDup').checked ? ` <span style="color:#ff9aa5">(선물 ${total}개보다 적어요)</span>` : ''}`;
}

function saveSettings() {
  const start = parseInt($('setStart').value, 10);
  const end = parseInt($('setEnd').value, 10);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return toast('시작 번호와 끝 번호를 입력해 주세요.');
  if (Math.abs(end - start) > 100000) return toast('번호 범위가 너무 큽니다 (최대 10만 개).');
  const gifts = draft.gifts
    .map((g) => ({ ...g, name: String(g.name || '').trim(), qty: Math.max(1, parseInt(g.qty, 10) || 1), tier: tierOf(g) }))
    .filter((g) => g.name);
  if (!gifts.length) return toast('선물을 하나 이상 입력해 주세요.');
  state.settings = {
    ...state.settings,
    title: $('setTitle').value.trim(),
    subtitle: $('setSubtitle').value.trim(),
    start: Math.min(start, end),
    end: Math.max(start, end),
    exclude: $('setExclude').value.trim(),
    gifts,
    allowDup: $('setAllowDup').checked,
    duration: +$('setDuration').value,
    bloom: $('setBloom').checked,
    giftFont: +$('setGiftFont').value,
  };
  if (scene3d) scene3d.setBloom(state.settings.bloom);
  closeSettings();
  renderAll();
  toast('설정을 저장했습니다.');
}

// ---------------- 이벤트 ----------------
$('drawBtn').onclick = draw;
$('resOk').onclick = closeResult;
$('resChips').onclick = (e) => {
  const b = e.target.closest('[data-absent]');
  if (b && !b.disabled) redrawOne(b.dataset.absent);
};
$('giftSelect').onchange = (e) => { state.currentGiftId = e.target.value; $('cntInput').value = 1; renderAll(); };
$('cntMinus').onclick = () => { $('cntInput').value = Math.max(1, (+$('cntInput').value || 1) - 1); };
$('cntPlus').onclick = () => { $('cntInput').value = Math.min(+$('cntInput').max || 1, (+$('cntInput').value || 1) + 1); };
$('cntInput').onchange = renderPanel;
$('cntAll').onclick = () => { const g = currentGift(); if (g) $('cntInput').value = Math.max(1, remainingOf(g)); };

$('btnResults').onclick = () => toggleDrawer();
$('drawerClose').onclick = () => toggleDrawer(false);
$('drawerBody').onclick = async (e) => {
  const b = e.target.closest('[data-del]');
  if (!b) return;
  const r = state.results.find((x) => x.id === b.dataset.del);
  if (r && await confirmBox(`${r.giftName}의 ${r.number}번 당첨을 취소할까요?`)) {
    state.results = state.results.filter((x) => x.id !== r.id);
    renderAll();
  }
};
$('btnCsv').onclick = () => {
  const rows = [['순서', '선물', '번호', '시각']];
  state.results.forEach((r, i) => rows.push([i + 1, r.giftName, r.number, new Date(r.time).toLocaleString('ko-KR')]));
  const csv = '﻿' + rows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  download(`선물추첨결과_${stamp()}.csv`, csv, 'text/csv;charset=utf-8');
};
$('btnCopy').onclick = async () => {
  const text = resultsText();
  try { await navigator.clipboard.writeText(text); toast('결과를 복사했습니다.'); }
  catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('결과를 복사했습니다.'); } catch (_) { toast('복사하지 못했습니다.'); }
    ta.remove();
  }
};
$('btnResetResults').onclick = async () => {
  if (!state.results.length && !state.absent.length) return toast('초기화할 결과가 없습니다.');
  if (await confirmBox('모든 당첨 결과와 불참 기록을 지울까요?\n(설정은 그대로 유지됩니다)')) {
    state.results = []; state.absent = []; state.currentGiftId = null;
    renderAll(); toast('결과를 초기화했습니다.');
  }
};

$('btnSettings').onclick = openSettings;
function closeSettings() { $('settings').hidden = true; applyGiftFont(); if (document.activeElement) document.activeElement.blur(); }
$('setClose').onclick = $('setCancel').onclick = closeSettings;
$('setSave').onclick = saveSettings;
['setStart', 'setEnd', 'setExclude', 'setAllowDup'].forEach((id) => $(id).addEventListener('input', updatePoolPreview));
$('setDuration').oninput = (e) => ($('setDurationVal').textContent = e.target.value);
$('setGiftFont').oninput = (e) => {
  $('setGiftFontVal').textContent = e.target.value;
  document.documentElement.style.setProperty('--gs', e.target.value / 100);
};
$('giftRows').addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.name !== undefined) draft.gifts[+t.dataset.name].name = t.value;
  if (t.dataset.tier !== undefined) draft.gifts[+t.dataset.tier].tier = +t.value;
  if (t.dataset.qty !== undefined) {
    draft.gifts[+t.dataset.qty].qty = t.value;
    const total = draft.gifts.reduce((s, g) => s + (+g.qty || 0), 0);
    $('giftSummary').innerHTML = `선물 ${draft.gifts.length}종, 총 <b>${total}</b>개`;
    updatePoolPreview();
  }
});
$('giftRows').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const swap = (i, j) => { [draft.gifts[i], draft.gifts[j]] = [draft.gifts[j], draft.gifts[i]]; renderGiftRows(); };
  if (b.dataset.up) swap(+b.dataset.up, +b.dataset.up - 1);
  else if (b.dataset.down) swap(+b.dataset.down, +b.dataset.down + 1);
  else if (b.dataset.delg !== undefined) { draft.gifts.splice(+b.dataset.delg, 1); renderGiftRows(); }
});
$('giftAdd').onclick = () => {
  draft.gifts.push({ id: uid(), name: '', qty: 1, tier: 1 });
  renderGiftRows();
  const inputs = $('giftRows').querySelectorAll('input[type=text]');
  inputs[inputs.length - 1].focus();
};
$('giftBulkToggle').onclick = () => {
  const b = $('giftBulk');
  b.hidden = !b.hidden;
  if (!b.hidden) $('giftBulkText').value = draft.gifts.map((g) => `${g.name}, ${g.qty}, ${TIERS[tierOf(g)]}`).join('\n');
};
$('giftBulkApply').onclick = () => {
  const lines = $('giftBulkText').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const tierWord = { 1: 1, 2: 2, 3: 3, '일반': 1, '특별': 2, '대상': 3 };
  const gifts = lines.map((l) => {
    const m = l.match(/^(.*?)[,\t]\s*(\d+)\s*(?:개|명)?\s*(?:[,\t]\s*(일반|특별|대상|[123]))?\s*$/);
    const name = (m ? m[1] : l).trim();
    const qty = m ? +m[2] : 1;
    const old = draft.gifts.find((g) => g.name === name);
    const tier = m && m[3] ? tierWord[m[3]] : old ? tierOf(old) : 1;
    return { id: old ? old.id : uid(), name, qty, tier };
  }).filter((g) => g.name);
  if (!gifts.length) return toast('입력된 선물이 없습니다.');
  draft.gifts = gifts;
  renderGiftRows();
  $('giftBulk').hidden = true;
};
$('btnExport').onclick = () => download(`선물추첨_설정_${stamp()}.json`, JSON.stringify({ app: 'christmas-raffle', version: 1, ...state }, null, 2), 'application/json');
$('btnImport').onclick = () => $('importFile').click();
$('importFile').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data.settings || !Array.isArray(data.settings.gifts)) throw new Error('형식 오류');
    const d = DEFAULT();
    state = { ...d, results: data.results || [], absent: data.absent || [], currentGiftId: data.currentGiftId || null, settings: { ...d.settings, ...data.settings } };
    renderAll();
    openSettings();
    toast('파일에서 불러왔습니다.');
  } catch (err) { toast('불러올 수 없는 파일입니다.'); }
};
$('btnDefaults').onclick = async () => {
  if (await confirmBox('모든 설정과 결과를 처음 상태로 되돌릴까요?')) {
    state = DEFAULT();
    renderAll();
    openSettings();
  }
};

$('btnSfx').onclick = () => { state.settings.sfx = audio.sfx = !state.settings.sfx; audio.unlock(); audio.chime(); renderAll(); };
$('btnBgm').onclick = () => {
  if (audio.bgmOn) audio.stopBgm(); else audio.startBgm();
  state.settings.bgm = audio.bgmOn;
  renderAll();
};
$('btnFull').onclick = toggleFull;
function toggleFull() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
  else document.exitFullscreen && document.exitFullscreen();
}

document.addEventListener('keydown', (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName) && document.activeElement.type !== 'checkbox';
  if (e.key === 'Escape') {
    if (!$('confirm').hidden) return $('confirmNo').click();
    if (!$('settings').hidden) return closeSettings();
    if ($('drawer').classList.contains('open')) return toggleDrawer(false);
    return;
  }
  if (!$('confirm').hidden) { if (e.key === 'Enter') { e.preventDefault(); $('confirmYes').click(); } return; }
  if (!$('settings').hidden) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveSettings();
    return;
  }
  if (typing && e.key !== 'Enter') return;
  if (e.key === '+' || e.key === '=') { e.preventDefault(); return nudgeGiftFont(10); }
  if (e.key === '-' || e.key === '_') { e.preventDefault(); return nudgeGiftFont(-10); }
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (!$('result').hidden) closeResult();
    else if (!busy && !$('drawBtn').disabled) { document.activeElement && document.activeElement.blur(); draw(); }
    return;
  }
  if (busy) return;
  const k = e.key.toLowerCase();
  if (k === 's' || k === 'ㄴ') openSettings();
  else if (k === 'r' || k === 'ㄱ') toggleDrawer();
  else if (k === 'f' || k === 'ㄹ') toggleFull();
  else if (k === 'm' || k === 'ㅡ') $('btnBgm').click();
});

// 첫 클릭 때 오디오 활성화 (브라우저 정책)
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

// exe(로컬 서버)로 실행 중일 때 창이 열려 있음을 알림
if (location.protocol.startsWith('http') && /^(127\.0\.0\.1|localhost)$/.test(location.hostname)) {
  const ping = () => fetch('/__alive', { cache: 'no-store' }).catch(() => {});
  ping();
  setInterval(ping, 5000);
}

audio.sfx = state.settings.sfx;
audio.onSong = (title) => { renderPanel(); if (!busy) toast(`♪ ${title}`, 2000); };
// 배경 캐롤: 켜져 있으면 바로 재생 (브라우저가 막으면 첫 클릭·키 입력 때 시작)
if (state.settings.bgm) {
  audio.startBgm();
  const kick = () => audio.unlock();
  window.addEventListener('keydown', kick, { once: true });
}
renderAll();
