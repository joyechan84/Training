(() => {
  "use strict";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 */ } },
  };
  const won = (n) => Math.round(n).toLocaleString("ko-KR");
  const pct = (r, digits = 1) => (r > 0 ? "+" : "") + (r * 100).toFixed(digits) + "%";
  const dirClass = (r, eps = 0.001) => (r > eps ? "up" : r < -eps ? "down" : "flat");
  const arrow = (r, eps = 0.001) => (r > eps ? "▲" : r < -eps ? "▼" : "–");

  async function loadJSON(path) {
    const r = await fetch(path + "?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) throw new Error(path + " " + r.status);
    return r.json();
  }

  /* ---------------- 탭 ---------------- */
  $$(".tab-btn").forEach((b) => b.addEventListener("click", () => {
    $$(".tab-btn").forEach((x) => x.classList.toggle("active", x === b));
    $$(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + b.dataset.view));
    store.set("lv-tab", b.dataset.view);
  }));
  $(`.tab-btn[data-view="${store.get("lv-tab", "news")}"]`)?.click();

  /* ================= 뉴스 ================= */
  const KINDS = [
    { id: "all", label: "전체" },
    { id: "cattle", label: "🐂 한우·소", re: /한우|육우|소고기|쇠고기|송아지|럼피스킨|beef|cattle/i },
    { id: "pig", label: "🐖 돼지", re: /돼지|양돈|한돈|돈육|아프리카돼지열병|ASF|pork|swine|\bpigs?\b/i },
    { id: "poultry", label: "🐔 닭·오리·계란", re: /닭|가금|육계|산란계|계란|달걀|오리|조류인플루엔자|poultry|egg|chicken|avian/i },
    { id: "dairy", label: "🐄 젖소·우유", re: /젖소|낙농|우유|원유|유제품|dairy|milk/i },
    { id: "disease", label: "🚨 방역", cat: "방역·질병" },
    { id: "price", label: "💰 가격·수급", cat: "수급·가격", re: /가격|수급|시세|도매가/ },
    { id: "policy", label: "📋 정책·지원", cat: "정책·제도", re: /지원사업|정책자금|직불금|보조/ },
  ];
  const ALERT_RE = /발생|확진|의심|이동중지|일시이동|스탠드스틸|살처분|위기경보|심각 단계|주의 단계|경계 단계/;
  const TIER = { gov: "정부·공공", intl: "국제기구", press: "언론" };
  const PAGE = 30;
  const news = { items: [], region: "all", kind: "all", q: "", shown: PAGE, open: new Set() };

  const kindMatch = (n, k) => {
    if (k.id === "all") return true;
    if (k.cat && n.category === k.cat) return true;
    return k.re ? k.re.test(n.title + " " + (n.summary || "")) : false;
  };
  const when = (n) => new Date(n.published || n.firstSeen || 0);
  const kstDay = (d) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
  function dayLabel(d) {
    const diff = Math.round((Date.parse(kstDay(new Date())) - Date.parse(kstDay(d))) / 86400e3);
    if (diff <= 0) return "오늘";
    if (diff === 1) return "어제";
    if (diff < 7) return `${diff}일 전`;
    return kstDay(d).replace(/-/g, ".");
  }

  function base(ignoreKind) {
    const q = news.q.trim().toLowerCase();
    const kind = KINDS.find((k) => k.id === news.kind);
    return news.items.filter((n) =>
      (news.region === "all" || n.region === news.region) &&
      (ignoreKind || kindMatch(n, kind)) &&
      (!q || [n.title, n.title_ko, n.summary, ...(n.ai_summary || []), n.source].join(" ").toLowerCase().includes(q)));
  }

  function renderAlerts() {
    const cutoff = Date.now() - 3 * 86400e3;
    const hits = news.items.filter((n) => n.region === "kr" && when(n).getTime() >= cutoff &&
      (n.category === "방역·질병" || /방역|가축전염병/.test(n.title)) && ALERT_RE.test(n.title)).slice(0, 4);
    $("#alerts").innerHTML = hits.length ? `<div class="alert" role="alert"><h2>🚨 최근 3일 방역 소식</h2><ul>${
      hits.map((n) => `<li><a href="${esc(n.url || n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title_ko || n.title)}</a> <small>(${esc(n.source)}, ${dayLabel(when(n))})</small></li>`).join("")
    }</ul></div>` : "";
  }

  function detail(n) {
    const sum = n.ai_summary?.length
      ? `<ul class="sum">${n.ai_summary.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`
      : n.lead ? `<p class="lead">${esc(n.lead)}</p><p class="src">자동 요약이 아직 없어 기사 첫 부분을 보여 드립니다.</p>`
      : `<p class="src">요약이 아직 없습니다. 원문에서 내용을 확인해 주세요.</p>`;
    return `<div class="news-body">
      ${sum}
      ${n.impact ? `<p class="impact"><b>농장에서는</b> ${esc(n.impact)}</p>` : ""}
      ${n.title_ko && n.title_ko !== n.title ? `<p class="orig">원래 제목: ${esc(n.title)}</p>` : ""}
      <a class="go" href="${esc(n.url || n.link)}" target="_blank" rel="noopener noreferrer">원문 기사 보기 ↗</a>
      ${n.region === "intl" && n.ai_summary ? '<p class="src">요약과 제목은 AI가 번역했습니다. 정확한 내용은 원문을 확인하세요.</p>' : ""}
    </div>`;
  }

  function renderNews() {
    const pool = base(true);
    $("#news-kinds").innerHTML = KINDS.map((k) => {
      const c = pool.filter((n) => kindMatch(n, k)).length;
      return `<button class="chip ${news.kind === k.id ? "on" : ""}" data-k="${k.id}">${k.label}<span class="n">${c}</span></button>`;
    }).join("");

    const list = base(false);
    const empty = $("#news-empty");
    empty.hidden = list.length > 0;
    empty.textContent = news.items.length
      ? "조건에 맞는 소식이 없습니다."
      : "아직 수집된 소식이 없습니다.\n매일 새벽 자동으로 채워집니다.";

    let html = "", last = null;
    list.slice(0, news.shown).forEach((n) => {
      const label = dayLabel(when(n));
      if (label !== last) { html += `<div class="day-head">${label}</div>`; last = label; }
      const i = news.items.indexOf(n);
      const title = n.title_ko || n.title;
      const open = news.open.has(i);
      html += `<article class="news-item ${open ? "open" : ""}">
        <button class="news-head" data-i="${i}" aria-expanded="${open}">
          <h3>${esc(title)}</h3>
          <div class="meta"><span class="tier tier-${esc(n.tier)}">${TIER[n.tier] || ""}</span><span>${esc(n.source)}</span>
          ${n.region === "intl" ? "<span>· 🌐 해외</span>" : ""}${n.ai_summary ? '<span class="has-sum">· 요약 있음</span>' : ""}
          <span class="chev" aria-hidden="true">${open ? "접기 ▲" : "펼치기 ▼"}</span></div>
        </button>
        ${open ? detail(n) : ""}
      </article>`;
    });
    $("#news-list").innerHTML = html;
    $("#news-more").hidden = list.length <= news.shown;
  }

  $("#news-kinds").addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    news.kind = b.dataset.k; news.shown = PAGE; renderNews();
  });
  $("#news-region").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $$("#news-region button").forEach((x) => x.classList.toggle("on", x === b));
    news.region = b.dataset.v; news.shown = PAGE; renderNews();
  });
  $("#news-search").addEventListener("input", (e) => { news.q = e.target.value; news.shown = PAGE; renderNews(); });
  $("#news-more").addEventListener("click", () => { news.shown += PAGE; renderNews(); });
  $("#news-list").addEventListener("click", (e) => {
    const b = e.target.closest(".news-head"); if (!b) return;
    const i = Number(b.dataset.i);
    news.open.has(i) ? news.open.delete(i) : news.open.add(i);
    renderNews();
  });

  /* ================= 환율·사료비 ================= */
  // 기본 구입가는 대략적인 예시값. 농장주가 실제 단가로 바꿔 입력한다.
  const FEEDS = [
    { id: "hanwoo-fat", label: "한우 비육우", price: 560, tons: 20 },
    { id: "hanwoo-cow", label: "한우 번식우", price: 530, tons: 8 },
    { id: "pig", label: "양돈 (비육돈)", price: 610, tons: 60 },
    { id: "layer", label: "산란계", price: 560, tons: 90 },
    { id: "broiler", label: "육계", price: 640, tons: 80 },
    { id: "dairy", label: "젖소 (착유우)", price: 580, tons: 30 },
  ];
  let market = null;

  // 그래프는 실제 화면 폭(px)으로 그려 글씨 크기가 줄어들지 않게 한다
  function lineChart(el, points, { fmt = (v) => v, height = 190 } = {}) {
    if (points.length < 2) return "";
    const W = Math.max(280, el.clientWidth || 600), H = height, L = 58, R = 12, T = 14, B = 26;
    const ys = points.map((p) => p.y);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    const pad = (hi - lo) * 0.12 || hi * 0.02 || 1;
    lo -= pad; hi += pad;
    const x = (i) => L + (i / (points.length - 1)) * (W - L - R);
    const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join("");
    const area = `${line}L${x(points.length - 1).toFixed(1)},${H - B}L${L},${H - B}Z`;
    const ticks = [0, 0.5, 1].map((t) => lo + pad + t * (hi - lo - 2 * pad));
    const lastP = points[points.length - 1];
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="추이 그래프">
      ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)" />
        <text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join("")}
      <path d="${area}" fill="var(--accent-soft)" />
      <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" />
      <circle cx="${x(points.length - 1)}" cy="${y(lastP.y)}" r="4.5" fill="var(--accent)" />
      <text x="${L}" y="${H - 6}">${esc(points[0].x)}</text>
      <text x="${W - R}" y="${H - 6}" text-anchor="end">${esc(lastP.x)}</text>
    </svg>`;
  }

  function renderFx() {
    const fx = market.fx, d = fx.daily;
    const latest = d[d.length - 1][1], prev = d[d.length - 2]?.[1] ?? latest;
    const monthAgo = d[Math.max(0, d.length - 22)][1];
    const yearAgo = d[Math.max(0, d.length - 250)][1];
    $("#fx-rate").innerHTML = `${latest.toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}<small>원</small>`;
    const delta = (label, ref) => {
      const r = latest / ref - 1;
      return `<span>${label} <span class="${dirClass(r, 0.0005)}">${arrow(r, 0.0005)} ${Math.abs(latest - ref).toFixed(1)}원 (${pct(r)})</span></span>`;
    };
    $("#fx-deltas").innerHTML = delta("전일 대비", prev) + delta("한 달 전보다", monthAgo) + delta("1년 전보다", yearAgo);
    const last90 = d.slice(-65).map(([dt, v]) => ({ x: dt.slice(5).replace("-", "."), y: v }));
    $("#fx-chart").innerHTML = lineChart($("#fx-chart"), last90, { fmt: (v) => Math.round(v).toLocaleString("ko-KR") });
    $("#fx-src").textContent = `최근 3개월 · ${fx.source} · ${fx.latest.date} 기준`;
  }

  function renderOutlook() {
    const e = market.estimate;
    if (!e) { $("#outlook").innerHTML = "<h2>사료 가격 전망</h2><p>계산할 데이터가 부족합니다.</p>"; return; }
    const r = e.feed_price_change;
    const verdict = r > 0.01 ? "오를 가능성이 큽니다" : r < -0.01 ? "내릴 가능성이 큽니다" : "큰 변화 없을 전망입니다";
    const cls = dirClass(r, 0.01);
    $("#outlook").innerHTML = `
      <h2>앞으로 3개월 사료 가격</h2>
      <div class="verdict">배합사료 가격이<br><span class="${cls}">${verdict}</span></div>
      <div><span class="pill ${cls}">예상 변동 ${pct(r)}</span></div>
      <p class="why">사료 원료 수입단가가 ${e.compare_month.replace("-", "년 ")}월보다 <b class="${dirClass(e.import_cost_change)}">${pct(e.import_cost_change)}</b> 변했습니다.
      국제 곡물가 <b class="${dirClass(e.grain_usd_change)}">${pct(e.grain_usd_change)}</b>, 환율 <b class="${dirClass(e.fx_change)}">${pct(e.fx_change)}</b>의 영향입니다.</p>
      <p class="src">${e.basis_month.replace("-", "년 ")}월 원료 가격 기준. 원료값 변화는 보통 2~4개월 뒤 사료 가격에 반영됩니다.</p>`;
  }

  function renderCalc() {
    const kind = FEEDS.find((f) => f.id === $("#calc-kind").value) || FEEDS[0];
    const saved = store.get("lv-calc", {});
    const s = saved[kind.id] || {};
    if (document.activeElement !== $("#calc-price")) $("#calc-price").value = s.price ?? kind.price;
    if (document.activeElement !== $("#calc-tons")) $("#calc-tons").value = s.tons ?? kind.tons;
    const price = Number($("#calc-price").value) || 0, tons = Number($("#calc-tons").value) || 0;
    const now = price * tons * 1000;
    const r = market.estimate?.feed_price_change ?? 0;
    const fx = market.fx.latest.rate;
    const share = market.assumptions?.raw_share ?? 0.65;
    const per10 = now * share * (10 / fx);
    $("#calc-out").innerHTML = `
      <div><span>지금 한 달 사료비</span><b>${won(now)}원</b></div>
      <div><span>3개월 뒤 예상 한 달 사료비</span><b class="${dirClass(r, 0.01)}">${won(now * (1 + r))}원</b></div>
      <div><span>한 달 차이</span><b class="${dirClass(r, 0.01)}">${r >= 0 ? "+" : "−"}${won(Math.abs(now * r))}원</b></div>
      <div><span>환율이 10원 오르면 (한 달)</span><b class="up">+${won(per10)}원</b></div>`;
  }

  function saveCalc() {
    const id = $("#calc-kind").value;
    const all = store.get("lv-calc", {});
    all[id] = { price: Number($("#calc-price").value) || 0, tons: Number($("#calc-tons").value) || 0 };
    all._kind = id;
    store.set("lv-calc", all);
    renderCalc();
  }

  function renderGrains() {
    const rows = Object.values(market.grains.series).map((g) => {
      const m = Object.entries(g.monthly);
      const [lastM, last] = m[m.length - 1];
      const prev = m[Math.max(0, m.length - 4)][1];
      const yr = m[Math.max(0, m.length - 13)][1];
      const r3 = last / prev - 1, r12 = last / yr - 1;
      return `<tr><td>${esc(g.name)}</td><td>${last.toFixed(0)}</td>
        <td class="${dirClass(r3)}">${arrow(r3)} ${pct(r3)}</td><td class="${dirClass(r12)}">${arrow(r12)} ${pct(r12)}</td></tr>`;
    }).join("");
    const lastMonth = Object.keys(Object.values(market.grains.series)[0].monthly).pop();
    $("#grain-table").innerHTML = `<tr><th>품목</th><th>달러/톤</th><th>3개월 전보다</th><th>1년 전보다</th></tr>${rows}`;
    $("#grain-src").textContent = `${lastMonth.replace("-", "년 ")}월 평균 · ${market.grains.source}`;
  }

  function renderCost() {
    const pts = market.import_cost.map((c) => ({ x: c.month.replace("-", "."), y: c.krw_per_ton }));
    $("#cost-chart").innerHTML = lineChart($("#cost-chart"), pts, { fmt: (v) => Math.round(v / 1000).toLocaleString("ko-KR") + "천" });
  }

  function renderHow() {
    const a = market.assumptions, w = a.weights;
    $("#how-list").innerHTML = [
      `국제 곡물가(옥수수 ${w.corn * 100}%, 대두박 ${w.soymeal * 100}%, 소맥 ${w.wheat * 100}% 비율)에 월평균 환율을 곱해 원료 1톤의 원화 가격을 구합니다.`,
      `이 원화 가격이 ${a.lag_months}개월 전보다 얼마나 변했는지 봅니다. 원료는 미리 사 두기 때문에 사료 가격에는 몇 달 늦게 반영됩니다.`,
      `배합사료 가격 중 수입 원료비 비중을 ${Math.round(a.raw_share * 100)}%로 보고, 원료 가격 변화율에 곱해 사료 가격 변화를 추정합니다.`,
      `"환율 10원 상승" 효과 = 한 달 사료비 × ${Math.round(a.raw_share * 100)}% × 10원 ÷ 현재 환율`,
    ].map((t) => `<li>${esc(t)}</li>`).join("");
  }

  function initMarket() {
    $("#calc-kind").innerHTML = FEEDS.map((f) => `<option value="${f.id}">${f.label}</option>`).join("");
    $("#calc-kind").value = store.get("lv-calc", {})._kind || FEEDS[0].id;
    $("#calc-kind").addEventListener("change", () => {
      const all = store.get("lv-calc", {}); all._kind = $("#calc-kind").value; store.set("lv-calc", all);
      renderCalc();
    });
    $("#calc-price").addEventListener("input", saveCalc);
    $("#calc-tons").addEventListener("input", saveCalc);
    renderFx(); renderOutlook(); renderCalc(); renderGrains(); renderCost(); renderHow();
    let t;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { renderFx(); renderCost(); }, 150); });
    // 숨겨진 탭에서는 폭이 0이므로 탭을 열 때 다시 그린다
    $('.tab-btn[data-view="feed"]').addEventListener("click", () => { renderFx(); renderCost(); });
  }

  /* ---------------- 로딩 ---------------- */
  (async () => {
    const [n, m] = await Promise.allSettled([loadJSON("data/news.json"), loadJSON("data/market.json")]);
    if (n.status === "fulfilled") news.items = (n.value.items || []).filter((x) => !x.hidden); // AI가 축산과 무관하다고 본 기사 제외
    renderAlerts(); renderNews();

    if (m.status === "fulfilled" && m.value.fx?.daily?.length) {
      market = m.value;
      initMarket();
      const d = new Date(market.updated);
      $("#updated").textContent = d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) + " 업데이트";
    } else {
      $("#market").hidden = true;
      $("#market-empty").hidden = false;
      $("#market-empty").textContent = "환율·곡물가 데이터가 아직 없습니다.\n매일 새벽 자동으로 채워집니다.";
    }
  })();
})();
